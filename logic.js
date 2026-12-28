// Labyrinth Marble logic: pure functions shared by browser game and node tests.
// Wooden labyrinth: tilt the board (drag/swipe, device orientation, arrow
// keys / WASD) and roll the ball from the start cell (bottom-left) to the
// goal hole (top-right) through a grid maze. Score is elapsed time
// (tenths of a second); fewer falls breaks ties, then newest, per mode.
// Falling into a hole respawns the ball at the start, adds one fall, and
// the clock keeps running -- that is the penalty.
//
// Fair generation, by construction: the maze is a spanning tree over the
// grid (every cell reachable) with a few extra walls removed for loops.
// Holes are placed only in cells off one shortest start->goal path, and
// generation asserts a start->goal path exists that avoids every hole
// cell, so a careful player can always finish without falling. The tests
// simulate 1,000 mazes per mode for solvability and drive a human-like
// PD autopilot (reaction delay + tilt noise) through the real physics.
//
// Coordinates: x right, y down, in cell units. Cell (c, r) centre is
// (c + 0.5, r + 0.5). Walls are segments on grid lines with thickness.
(function (root, factory) {
    const api = factory();
    root.LabyrinthLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const BALL_RADIUS = 0.22;
    const HOLE_RADIUS = 0.32;      // visual hole radius (cell units)
    const HOLE_CAPTURE = 0.17;     // centre within this of hole centre = fall
    const GOAL_CAPTURE = 0.30;     // goal hole is forgiving
    const WALL_HALF = 0.06;        // half wall thickness
    const TILT_ACCEL = 10;         // cells/s^2 at full tilt
    const DAMPING = 1.1;           // 1/s velocity damping (rolling friction)
    const MAX_SPEED = 4.6;         // cells/s
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20;
    const MAX_TENTHS = 864000;     // 24h in tenths
    const MAX_FALLS = 10000;

    const MODES = {
        normal: { cols: 8, rows: 10, holes: 6, braid: 0.14 },
        hard: { cols: 10, rows: 13, holes: 12, braid: 0.10 }
    };

    function mulberry32(seed) {
        let a = seed | 0;
        return function () {
            a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // Maze: right[c][r] / down[c][r] true when a wall stands on that side.
    function generateMaze(mode, rng) {
        const spec = MODES[mode];
        const { cols, rows } = spec;
        const right = Array.from({ length: cols }, () => Array(rows).fill(true));
        const down = Array.from({ length: cols }, () => Array(rows).fill(true));
        const seen = Array.from({ length: cols }, () => Array(rows).fill(false));
        const stack = [[0, rows - 1]];
        seen[0][rows - 1] = true;
        while (stack.length) {
            const [c, r] = stack[stack.length - 1];
            const next = [];
            if (c > 0 && !seen[c - 1][r]) next.push([c - 1, r, 'L']);
            if (c < cols - 1 && !seen[c + 1][r]) next.push([c + 1, r, 'R']);
            if (r > 0 && !seen[c][r - 1]) next.push([c, r - 1, 'U']);
            if (r < rows - 1 && !seen[c][r + 1]) next.push([c, r + 1, 'D']);
            if (!next.length) { stack.pop(); continue; }
            const [nc, nr, dir] = next[Math.floor(rng() * next.length)];
            if (dir === 'R') right[c][r] = false;
            if (dir === 'L') right[nc][nr] = false;
            if (dir === 'D') down[c][r] = false;
            if (dir === 'U') down[nc][nr] = false;
            seen[nc][nr] = true;
            stack.push([nc, nr]);
        }
        // Braid: remove a few extra walls so there are loops / shortcuts.
        const removable = [];
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
            if (c < cols - 1 && right[c][r]) removable.push(['R', c, r]);
            if (r < rows - 1 && down[c][r]) removable.push(['D', c, r]);
        }
        const extra = Math.round(removable.length * spec.braid);
        for (let i = 0; i < extra && removable.length; i++) {
            const [dir, c, r] = removable.splice(Math.floor(rng() * removable.length), 1)[0];
            if (dir === 'R') right[c][r] = false; else down[c][r] = false;
        }
        return { cols, rows, right, down, start: [0, rows - 1], goal: [cols - 1, 0] };
    }

    function neighbours(maze, c, r) {
        const out = [];
        if (c > 0 && !maze.right[c - 1][r]) out.push([c - 1, r]);
        if (c < maze.cols - 1 && !maze.right[c][r]) out.push([c + 1, r]);
        if (r > 0 && !maze.down[c][r - 1]) out.push([c, r - 1]);
        if (r < maze.rows - 1 && !maze.down[c][r]) out.push([c, r + 1]);
        return out;
    }

    // BFS shortest path start->goal avoiding blocked cells ("c,r" set).
    function findPath(maze, blocked) {
        const key = (c, r) => c + ',' + r;
        const prev = new Map([[key(...maze.start), null]]);
        const queue = [maze.start];
        while (queue.length) {
            const [c, r] = queue.shift();
            if (c === maze.goal[0] && r === maze.goal[1]) {
                const path = [];
                let cur = [c, r];
                while (cur) { path.push(cur); cur = prev.get(key(...cur)); }
                return path.reverse();
            }
            for (const [nc, nr] of neighbours(maze, c, r)) {
                if (prev.has(key(nc, nr))) continue;
                if (blocked && blocked.has(key(nc, nr))) continue;
                prev.set(key(nc, nr), [c, r]);
                queue.push([nc, nr]);
            }
        }
        return null;
    }

    function placeHoles(mode, maze, rng) {
        const spec = MODES[mode];
        const path = findPath(maze, null);
        const onPath = new Set(path.map(([c, r]) => c + ',' + r));
        const candidates = [];
        for (let c = 0; c < maze.cols; c++) for (let r = 0; r < maze.rows; r++) {
            if (onPath.has(c + ',' + r)) continue;
            // Prefer dead ends / quiet cells: weight by low degree.
            const degree = neighbours(maze, c, r).length;
            candidates.push({ c, r, w: degree <= 1 ? 3 : degree === 2 ? 2 : 1 });
        }
        const holes = [];
        while (holes.length < spec.holes && candidates.length) {
            const total = candidates.reduce((s, x) => s + x.w, 0);
            let pick = rng() * total, idx = 0;
            while (pick > candidates[idx].w) { pick -= candidates[idx].w; idx++; }
            const { c, r } = candidates.splice(idx, 1)[0];
            holes.push({ c, r, x: c + 0.5, y: r + 0.5 });
        }
        // Fairness assert: a hole-free route to the goal must exist.
        const blocked = new Set(holes.map(h => h.c + ',' + h.r));
        if (!findPath(maze, blocked)) throw new Error('maze generation invariant violated: no hole-free path');
        return holes;
    }

    // Wall segments for rendering + collision, indexed by nearby cell.
    function buildWalls(maze) {
        const walls = [];
        const add = (x1, y1, x2, y2) => walls.push({ x1, y1, x2, y2 });
        for (let c = 0; c < maze.cols; c++) for (let r = 0; r < maze.rows; r++) {
            if (maze.right[c][r]) add(c + 1, r, c + 1, r + 1);
            if (maze.down[c][r]) add(c, r + 1, c + 1, r + 1);
            if (c === 0) add(0, r, 0, r + 1);
            if (r === 0) add(c, 0, c + 1, 0);
        }
        const byCell = new Map();
        walls.forEach((w, i) => {
            const minC = Math.max(0, Math.floor(Math.min(w.x1, w.x2)) - 1);
            const maxC = Math.min(maze.cols - 1, Math.floor(Math.max(w.x1, w.x2)));
            const minR = Math.max(0, Math.floor(Math.min(w.y1, w.y2)) - 1);
            const maxR = Math.min(maze.rows - 1, Math.floor(Math.max(w.y1, w.y2)));
            for (let c = minC; c <= maxC; c++) for (let r = minR; r <= maxR; r++) {
                const k = c + ',' + r;
                if (!byCell.has(k)) byCell.set(k, []);
                byCell.get(k).push(i);
            }
        });
        return { walls, byCell };
    }

    function newRun(mode, rng = Math.random) {
        if (!MODES[mode]) throw new Error(`unknown mode: ${mode}`);
        const maze = generateMaze(mode, rng);
        const holes = placeHoles(mode, maze, rng);
        const { walls, byCell } = buildWalls(maze);
        return {
            mode, maze, holes, walls, byCell,
            phase: 'ready', // ready | running | paused | finished
            x: maze.start[0] + 0.5, y: maze.start[1] + 0.5,
            vx: 0, vy: 0, tiltX: 0, tiltY: 0,
            elapsed: 0, falls: 0, fallFlash: 0
        };
    }

    function startRun(state) {
        if (state.phase === 'ready' || state.phase === 'paused') state.phase = 'running';
        return state;
    }
    function pauseRun(state) {
        if (state.phase === 'running') state.phase = 'paused';
        return state;
    }
    // Tilt in [-1, 1] each axis. First real tilt starts the clock.
    function setTilt(state, tx, ty) {
        state.tiltX = Math.max(-1, Math.min(1, tx || 0));
        state.tiltY = Math.max(-1, Math.min(1, ty || 0));
        if (state.phase === 'ready' && (Math.abs(state.tiltX) > 0.08 || Math.abs(state.tiltY) > 0.08)) startRun(state);
        return state;
    }

    function collideWalls(state) {
        const c = Math.max(0, Math.min(state.maze.cols - 1, Math.floor(state.x)));
        const r = Math.max(0, Math.min(state.maze.rows - 1, Math.floor(state.y)));
        const idxs = state.byCell.get(c + ',' + r) || [];
        const minDist = BALL_RADIUS + WALL_HALF;
        for (const i of idxs) {
            const w = state.walls[i];
            const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
            const len2 = dx * dx + dy * dy;
            let t = len2 ? ((state.x - w.x1) * dx + (state.y - w.y1) * dy) / len2 : 0;
            t = Math.max(0, Math.min(1, t));
            const px = w.x1 + dx * t, py = w.y1 + dy * t;
            let nx = state.x - px, ny = state.y - py;
            const d = Math.hypot(nx, ny);
            if (d >= minDist || d === 0) continue;
            nx /= d; ny /= d;
            state.x = px + nx * minDist;
            state.y = py + ny * minDist;
            const vn = state.vx * nx + state.vy * ny;
            if (vn < 0) { // cancel inward velocity, tiny bounce
                state.vx -= vn * nx * 1.15;
                state.vy -= vn * ny * 1.15;
            }
        }
    }

    // Advance physics. Returns 'moved' | 'fell' | 'finished' | 'ignored'.
    function step(state, dt) {
        if (state.phase !== 'running' || !(dt > 0)) return 'ignored';
        const steps = Math.max(1, Math.ceil((MAX_SPEED * dt) / 0.05));
        const sub = dt / steps;
        let event = 'moved';
        for (let i = 0; i < steps; i++) {
            state.elapsed += sub;
            state.vx += state.tiltX * TILT_ACCEL * sub;
            state.vy += state.tiltY * TILT_ACCEL * sub;
            const damp = Math.exp(-DAMPING * sub);
            state.vx *= damp; state.vy *= damp;
            const speed = Math.hypot(state.vx, state.vy);
            if (speed > MAX_SPEED) { state.vx *= MAX_SPEED / speed; state.vy *= MAX_SPEED / speed; }
            state.x += state.vx * sub;
            state.y += state.vy * sub;
            collideWalls(state);
            // Goal first: it is a hole too, but a kind one.
            const gx = state.maze.goal[0] + 0.5, gy = state.maze.goal[1] + 0.5;
            if (Math.hypot(state.x - gx, state.y - gy) < GOAL_CAPTURE) {
                state.phase = 'finished';
                return 'finished';
            }
            for (const h of state.holes) {
                if (Math.hypot(state.x - h.x, state.y - h.y) < HOLE_CAPTURE) {
                    state.falls++;
                    state.x = state.maze.start[0] + 0.5;
                    state.y = state.maze.start[1] + 0.5;
                    state.vx = 0; state.vy = 0;
                    state.fallFlash = 1;
                    event = 'fell';
                    break;
                }
            }
        }
        if (state.fallFlash > 0) state.fallFlash = Math.max(0, state.fallFlash - dt * 2);
        return event;
    }

    function scoreTenths(state) { return Math.round(state.elapsed * 10); }
    function isRecordable(state) { return state.phase === 'finished' && scoreTenths(state) > 0; }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }
    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.tenths) && entry.tenths > 0 && entry.tenths <= MAX_TENTHS
            && Number.isInteger(entry.falls) && entry.falls >= 0 && entry.falls <= MAX_FALLS
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }
    // Fastest first, then fewest falls, then newest.
    function compareEntries(a, b) {
        return (a.tenths - b.tenths) || (a.falls - b.falls) || (b.timestamp - a.timestamp);
    }
    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : []).filter(isValidEntry)
            .map(entry => ({
                name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode, tenths: entry.tenths, falls: entry.falls,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp
            })).sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }
    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }
    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }
    function bestTenths(entries, mode) {
        const top = entriesForMode(entries, mode)[0];
        return top ? top.tenths : 0;
    }

    return {
        MODES, BALL_RADIUS, HOLE_RADIUS, HOLE_CAPTURE, GOAL_CAPTURE, WALL_HALF,
        TILT_ACCEL, DAMPING, MAX_SPEED, DEFAULT_PLAYER_NAME, NAME_MAX,
        LEADERBOARD_LIMIT, MAX_TENTHS, MAX_FALLS,
        mulberry32, generateMaze, neighbours, findPath, placeHoles, buildWalls,
        newRun, startRun, pauseRun, setTilt, step,
        scoreTenths, isRecordable, sanitizePlayerName, isValidEntry,
        compareEntries, normalizeEntries, entriesForMode, addLeaderboardEntry, bestTenths
    };
});
