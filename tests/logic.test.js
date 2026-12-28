const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

function quantiles(a) {
    const s = [...a].sort((x, y) => x - y);
    const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    return { min: s[0], p25: q(0.25), med: q(0.5), p75: q(0.75), max: s[s.length - 1] };
}

test('maze generation: 1000 mazes/mode solvable with a hole-free path', () => {
    for (const mode of ['normal', 'hard']) {
        const pathSteps = [];
        for (let i = 0; i < 1000; i++) {
            const s = L.newRun(mode, L.mulberry32(20261228 + i));
            assert.equal(s.holes.length, L.MODES[mode].holes);
            const blocked = new Set(s.holes.map(h => h.c + ',' + h.r));
            assert.ok(!blocked.has(s.maze.start.join(',')));
            assert.ok(!blocked.has(s.maze.goal.join(',')));
            const path = L.findPath(s.maze, blocked);
            assert.ok(path, `${mode} seed ${i} must have a hole-free path`);
            pathSteps.push(path.length - 1);
        }
        const q = quantiles(pathSteps);
        console.log(`${mode} hole-free path steps min/p25/med/p75/max: ${q.min}/${q.p25}/${q.med}/${q.p75}/${q.max}`);
        assert.ok(q.med >= (mode === 'normal' ? 15 : 22));
    }
});

test('human-like autopilot finishes through real physics (300 runs/mode)', () => {
    for (const mode of ['normal', 'hard']) {
        const times = [], falls = [];
        let finished = 0;
        for (let i = 0; i < 300; i++) {
            const rng = L.mulberry32(777000 + i);
            const s = L.newRun(mode, L.mulberry32(20261228 + i));
            const blocked = new Set(s.holes.map(h => h.c + ',' + h.r));
            let path = L.findPath(s.maze, blocked);
            let wi = 1, t = 0, nextTilt = 0;
            L.startRun(s);
            while (s.phase === 'running' && t < 180) {
                if (t >= nextTilt) {
                    nextTilt = t + 0.18; // reaction delay between tilt updates
                    while (wi < path.length - 1
                        && Math.hypot(s.x - (path[wi][0] + 0.5), s.y - (path[wi][1] + 0.5)) < 0.35) wi++;
                    const clamp = v => Math.max(-1, Math.min(1, v));
                    // PD control + tilt noise (human-like, not perfect)
                    L.setTilt(s,
                        clamp(0.55 * (path[wi][0] + 0.5 - s.x) - 0.28 * s.vx + (rng() - 0.5) * 0.3),
                        clamp(0.55 * (path[wi][1] + 0.5 - s.y) - 0.28 * s.vy + (rng() - 0.5) * 0.3));
                }
                if (L.step(s, 1 / 60) === 'fell') { path = L.findPath(s.maze, blocked); wi = 1; }
                t += 1 / 60;
            }
            if (s.phase === 'finished') { finished++; times.push(s.elapsed); falls.push(s.falls); }
        }
        const tq = quantiles(times), fq = quantiles(falls);
        console.log(`${mode} autopilot finished ${finished}/300, time med ${tq.med.toFixed(1)}s (p25 ${tq.p25.toFixed(1)}, p75 ${tq.p75.toFixed(1)}, max ${tq.max.toFixed(1)}), falls med ${fq.med} max ${fq.max}`);
        assert.equal(finished, 300);
    }
});

test('tilt accelerates, walls block, ball stays in board', () => {
    const s = L.newRun('normal', L.mulberry32(1));
    L.setTilt(s, -1, 0); // into the left outer wall
    assert.equal(s.phase, 'running');
    for (let i = 0; i < 600; i++) L.step(s, 1 / 60);
    assert.ok(s.x >= L.BALL_RADIUS + L.WALL_HALF - 1e-6, `x=${s.x}`);
    assert.ok(s.x < 1);
});

test('hole fall respawns at start, counts fall, clock keeps running', () => {
    const s = L.newRun('normal', L.mulberry32(2));
    L.startRun(s);
    s.elapsed = 5;
    s.x = s.holes[0].x; s.y = s.holes[0].y; s.vx = 0; s.vy = 0;
    assert.equal(L.step(s, 1 / 60), 'fell');
    assert.equal(s.falls, 1);
    assert.equal(s.x, s.maze.start[0] + 0.5);
    assert.ok(s.elapsed > 5);
    assert.equal(s.phase, 'running');
});

test('goal finishes and is recordable; pause freezes', () => {
    const s = L.newRun('hard', L.mulberry32(3));
    L.startRun(s);
    s.elapsed = 12.34;
    s.x = s.maze.goal[0] + 0.5; s.y = s.maze.goal[1] + 0.5;
    assert.equal(L.step(s, 1 / 60), 'finished');
    assert.ok(L.isRecordable(s));
    assert.equal(L.scoreTenths(s), 123);

    const p = L.newRun('normal', L.mulberry32(4));
    L.startRun(p); L.pauseRun(p);
    assert.equal(L.step(p, 1), 'ignored');
    assert.equal(p.elapsed, 0);
});

test('leaderboard: time asc, falls asc, per-mode top 20, validation', () => {
    const mk = (tenths, falls, ts, mode = 'normal') => ({ name: 'a', mode, tenths, falls, timestamp: ts });
    const entries = L.normalizeEntries([mk(300, 0, 1), mk(200, 5, 2), mk(200, 1, 3), mk(200, 1, 4),
        mk(0, 0, 5), mk(100, -1, 6), mk(100, 0, 7, 'hard'), null, { mode: 'x' }]);
    assert.deepEqual(entries.map(e => [e.mode, e.tenths, e.falls, e.timestamp]),
        [['normal', 200, 1, 4], ['normal', 200, 1, 3], ['normal', 200, 5, 2], ['normal', 300, 0, 1], ['hard', 100, 0, 7]]);
    assert.equal(L.bestTenths(entries, 'normal'), 200);
    assert.equal(L.sanitizePlayerName('  a\u0001b  '), 'a b');
});
