const {
    MODES, BALL_RADIUS, HOLE_RADIUS, WALL_HALF, newRun, startRun, pauseRun,
    setTilt, step, scoreTenths, isRecordable,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry, bestTenths
} = LabyrinthLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'labyrinth-';

const I18N = {
    en: {
        time: 'Time', best: 'Best', falls: 'Falls',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        newGame: 'New Game', start: 'Start', pause: 'Pause', resume: 'Resume',
        records: 'Records', leaderboard: 'Leaderboard', gyro: 'Tilt Sensor', gyroOn: 'Sensor On',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Labyrinth Marble board',
        ready: 'Tilt the board! Drag on the maze, use arrow keys / WASD, or tap Tilt Sensor.',
        paused: 'Paused.',
        fell: falls => `Into a hole! Back to start (falls: ${falls}). Clock keeps running.`,
        finished: (time, falls) => `Goal! ${time} · falls ${falls}`,
        inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Abandon this run and start a new maze?',
        confirmMode: 'Switching mode abandons this run. Continue?',
        status: (time, falls) => `${time}, falls ${falls}.`,
        recordLine: (tenths, falls) => `${formatTenths(tenths)} · falls ${falls}`,
        htpTiltTitle: 'Tilt —',
        htpTilt: 'Roll the red ball from the bottom-left start to the green goal hole at the top-right. Drag on the board to tilt it, hold arrow keys / WASD, or tap Tilt Sensor and tilt your phone. The clock starts on your first tilt.',
        htpHoleTitle: 'Holes —',
        htpHole: 'Black holes send the ball back to the start and add one fall; the clock keeps running. Holes never block the only route — a hole-free path to the goal always exists.',
        htpRecordTitle: 'Records —',
        htpRecord: 'Records rank by fastest time, then fewest falls.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 8×10 maze, 6 holes. Hard: 10×13 maze, 12 holes.',
        htpAssistTitle: 'Note —',
        htpAssist: 'Keys: arrows / WASD tilt, Space start/pause, N new game. A run is not saved mid-way; refreshing deals a new maze.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.',
        webglFail: 'WebGL is not available in this browser, so the 3D board cannot be drawn.',
        gyroFail: 'Tilt sensor is not available or permission was denied. Drag or keys still work.'
    },
    ko: {
        time: '시간', best: '최고', falls: '떨어짐',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        newGame: '새 게임', start: '시작', pause: '일시정지', resume: '계속',
        records: '기록 보기', leaderboard: '리더보드', gyro: '기울기 센서', gyroOn: '센서 켜짐',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '미로 구슬 보드',
        ready: '보드를 기울이세요! 미로를 드래그하거나 방향키/WASD, 기울기 센서를 쓰세요.',
        paused: '일시정지 중입니다.',
        fell: falls => `구멍에 빠졌어요! 처음으로 돌아갑니다 (떨어짐 ${falls}회). 시간은 계속 갑니다.`,
        finished: (time, falls) => `골인! ${time} · 떨어짐 ${falls}회`,
        inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '이 런을 버리고 새 미로를 시작할까요?',
        confirmMode: '모드를 바꾸면 이 런이 사라집니다. 계속할까요?',
        status: (time, falls) => `${time}, 떨어짐 ${falls}회.`,
        recordLine: (tenths, falls) => `${formatTenths(tenths)} · 떨어짐 ${falls}회`,
        htpTiltTitle: '기울이기 —',
        htpTilt: '빨간 구슬을 왼쪽 아래 출발점에서 오른쪽 위 초록 골인 구멍까지 굴리세요. 보드를 드래그해 기울이거나 방향키/WASD를 누르고 있거나, 기울기 센서를 켜고 폰을 기울이세요. 처음 기울일 때 시간이 시작됩니다.',
        htpHoleTitle: '구멍 —',
        htpHole: '검은 구멍에 빠지면 출발점으로 돌아가고 떨어짐이 1회 늘어납니다. 시간은 계속 갑니다. 구멍이 유일한 길을 막는 일은 없습니다 — 구멍 없는 골인 경로가 항상 있습니다.',
        htpRecordTitle: '기록 —',
        htpRecord: '기록은 시간 빠른 순, 그다음 떨어짐 적은 순입니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 8×10 미로, 구멍 6개. 어려움: 10×13 미로, 구멍 12개.',
        htpAssistTitle: '참고 —',
        htpAssist: '키: 방향키/WASD 기울이기, 스페이스 시작/일시정지, N 새 게임. 런 중간 저장은 없어 새로고침하면 새 미로가 나옵니다.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.',
        webglFail: '이 브라우저에서는 WebGL을 쓸 수 없어 3D 보드를 그릴 수 없습니다.',
        gyroFail: '기울기 센서를 쓸 수 없거나 권한이 거부됐습니다. 드래그와 키는 그대로 됩니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function formatTenths(tenths) {
    const total = Math.max(0, Math.round(tenths));
    const minutes = Math.floor(total / 600);
    const seconds = Math.floor((total % 600) / 10);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${total % 10}`;
}

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, tenths, falls }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, tenths, falls })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, tenths, falls) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, tenths, falls,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
    getBest(mode) {
        return bestTenths(this.remoteEntries || this.entries, mode);
    }
}

// --- three.js board -------------------------------------------------------
// Logic coordinates: x right, y down, cell units. The 3D board maps x -> x,
// y -> z (towards camera), centred on the origin. logic.js is the source of
// truth; this class only draws state. The whole board group tilts visually
// with the current tilt so the player sees the slope they are applying.
class Board3D {
    constructor(container, onWebglFail) {
        this.container = container;
        this.builtFor = null;
        try {
            this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch (error) {
            console.warn('WebGL unavailable.', error);
            onWebglFail();
            this.renderer = null;
            return;
        }
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0xffe0b2, 1.15));
        const sun = new THREE.DirectionalLight(0xffffff, 2.0);
        sun.position.set(6, 14, 4);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.left = -10;
        sun.shadow.camera.right = 10;
        sun.shadow.camera.top = 12;
        sun.shadow.camera.bottom = -12;
        this.scene.add(sun);

        this.group = new THREE.Group();
        this.scene.add(this.group);
        this.boardGroup = null;

        // The marble: glossy red with a highlight spot so rolling reads.
        this.ball = new THREE.Mesh(
            new THREE.SphereGeometry(BALL_RADIUS, 28, 20),
            new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.25, metalness: 0.1 })
        );
        this.ball.castShadow = true;
        const spot = new THREE.Mesh(
            new THREE.SphereGeometry(BALL_RADIUS * 0.32, 12, 8),
            new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
        );
        spot.position.set(BALL_RADIUS * 0.55, BALL_RADIUS * 0.8, BALL_RADIUS * 0.3);
        this.ball.add(spot);
        this.group.add(this.ball);
        this.lastBallPos = null;

        this.resize();
        if (window.ResizeObserver) {
            new ResizeObserver(() => this.resize()).observe(container);
        }
    }

    get available() { return Boolean(this.renderer); }

    resize() {
        if (!this.renderer) return;
        const width = this.container.clientWidth || 300;
        const height = this.container.clientHeight || 300;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.frameCamera();
    }

    frameCamera() {
        if (!this.maze) return;
        const { cols, rows } = this.maze;
        const fitH = (rows / 2 + 0.75) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        const fitW = (cols / 2 + 0.75) / (Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect);
        const dist = Math.max(fitH, fitW) * 1.0;
        // Slightly angled top-down so walls and holes read as 3D.
        this.camera.position.set(0, dist * 0.92, dist * 0.42);
        this.camera.lookAt(0, 0, rows * 0.02);
    }

    buildBoard(state) {
        if (this.boardGroup) {
            this.group.remove(this.boardGroup);
            this.boardGroup.traverse(obj => {
                if (obj.geometry) obj.geometry.dispose();
                if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                else if (obj.material) obj.material.dispose();
            });
        }
        const { cols, rows } = state.maze;
        this.maze = state.maze;
        const g = new THREE.Group();
        const toX = x => x - cols / 2;
        const toZ = y => y - rows / 2;

        // Wooden base + bright floor inlay (series brightness on the board).
        const base = new THREE.Mesh(
            new THREE.BoxGeometry(cols + 0.7, 0.35, rows + 0.7),
            new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.85 })
        );
        base.position.y = -0.2;
        base.receiveShadow = true;
        g.add(base);
        const floor = new THREE.Mesh(
            new THREE.BoxGeometry(cols, 0.08, rows),
            new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.95 })
        );
        floor.position.y = -0.04;
        floor.receiveShadow = true;
        g.add(floor);
        // Checker tint per cell, very light, to read positions.
        const tintGeo = new THREE.PlaneGeometry(1, 1);
        const tintMat = new THREE.MeshStandardMaterial({ color: 0xffe0b2, roughness: 1 });
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
            if ((c + r) % 2) continue;
            const tile = new THREE.Mesh(tintGeo, tintMat);
            tile.rotation.x = -Math.PI / 2;
            tile.position.set(toX(c + 0.5), 0.005, toZ(r + 0.5));
            tile.receiveShadow = true;
            g.add(tile);
        }

        // Walls: wooden rails, visual thickness = collision thickness.
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.8 });
        const wallTopMat = new THREE.MeshStandardMaterial({ color: 0xa1887f, roughness: 0.7 });
        for (const w of state.walls) {
            const horizontal = w.y1 === w.y2;
            const len = horizontal ? Math.abs(w.x2 - w.x1) : Math.abs(w.y2 - w.y1);
            const mesh = new THREE.Mesh(
                new THREE.BoxGeometry(
                    horizontal ? len + WALL_HALF * 2 : WALL_HALF * 2,
                    0.34,
                    horizontal ? WALL_HALF * 2 : len + WALL_HALF * 2),
                [wallMat, wallMat, wallTopMat, wallMat, wallMat, wallMat]
            );
            mesh.position.set(toX((w.x1 + w.x2) / 2), 0.17, toZ((w.y1 + w.y2) / 2));
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            g.add(mesh);
        }

        // Holes: dark discs with a rim; goal is green-ringed.
        const holeGeo = new THREE.CircleGeometry(HOLE_RADIUS, 28);
        const holeMat = new THREE.MeshBasicMaterial({ color: 0x212121 });
        const rimGeo = new THREE.RingGeometry(HOLE_RADIUS, HOLE_RADIUS + 0.05, 28);
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x4e342e, roughness: 0.9 });
        for (const h of state.holes) {
            const disc = new THREE.Mesh(holeGeo, holeMat);
            disc.rotation.x = -Math.PI / 2;
            disc.position.set(toX(h.x), 0.012, toZ(h.y));
            g.add(disc);
            const rim = new THREE.Mesh(rimGeo, rimMat);
            rim.rotation.x = -Math.PI / 2;
            rim.position.set(toX(h.x), 0.013, toZ(h.y));
            g.add(rim);
        }
        const goalDisc = new THREE.Mesh(holeGeo, holeMat);
        goalDisc.rotation.x = -Math.PI / 2;
        goalDisc.position.set(toX(state.maze.goal[0] + 0.5), 0.012, toZ(state.maze.goal[1] + 0.5));
        g.add(goalDisc);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(HOLE_RADIUS, HOLE_RADIUS + 0.09, 28),
            new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.6 })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(toX(state.maze.goal[0] + 0.5), 0.014, toZ(state.maze.goal[1] + 0.5));
        g.add(goalRing);
        // Start marker.
        const startRing = new THREE.Mesh(
            new THREE.RingGeometry(0.3, 0.38, 28),
            new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.6 })
        );
        startRing.rotation.x = -Math.PI / 2;
        startRing.position.set(toX(state.maze.start[0] + 0.5), 0.014, toZ(state.maze.start[1] + 0.5));
        g.add(startRing);

        this.boardGroup = g;
        this.group.add(g);
        this.builtFor = state;
        this.lastBallPos = null;
        this.frameCamera();
    }

    sync(state) {
        if (!this.available) return;
        if (this.builtFor !== state) this.buildBoard(state);
        const { cols, rows } = state.maze;
        const bx = state.x - cols / 2;
        const bz = state.y - rows / 2;
        // Roll the marble around the axis perpendicular to travel.
        if (this.lastBallPos) {
            const dx = bx - this.lastBallPos.x;
            const dz = bz - this.lastBallPos.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 1e-6 && dist < 1) {
                const axis = new THREE.Vector3(dz / dist, 0, -dx / dist);
                const q = new THREE.Quaternion().setFromAxisAngle(axis, dist / BALL_RADIUS);
                this.ball.quaternion.premultiply(q);
            }
        }
        this.lastBallPos = { x: bx, z: bz };
        const sink = state.fallFlash > 0 ? state.fallFlash * 0.18 : 0;
        this.ball.position.set(bx, BALL_RADIUS - sink, bz);
        // Visual board tilt follows applied tilt (small angle).
        this.group.rotation.z = -state.tiltX * 0.07;
        this.group.rotation.x = state.tiltY * 0.07;
        this.renderer.render(this.scene, this.camera);
    }
}

class LabyrinthGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.state = null;
        this.submitted = true;
        this.generation = 0;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.LABYRINTH_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.keys = new Set();
        this.dragTilt = null;
        this.gyroTilt = null;
        this.gyroBase = null;
        this.initElements();
        this.board3d = new Board3D(this.boardElement, () => {
            this.noticeElement.textContent = t('webglFail');
        });
        this.initLanguage();
        const savedMode = readStorage('mode');
        this.deal(savedMode === 'hard' ? 'hard' : DEFAULT_MODE);
        this.loadRemoteLeaderboard();
        this.lastFrame = performance.now();
        const frame = now => {
            requestAnimationFrame(frame);
            this.tick(now);
        };
        requestAnimationFrame(frame);
    }

    get phase() { return this.state ? this.state.phase : 'ready'; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.timeElement = $('timeCount');
        this.bestElement = $('bestCount');
        this.fallsElement = $('fallsCount');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalFalls = $('finalFalls');
        this.finalTime = $('finalTime');
        this.finalBest = $('finalBest');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.startBtn = $('startBtn');
        this.gyroBtn = $('gyroBtn');

        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.startBtn.addEventListener('click', () => this.toggleStartPause());
        this.gyroBtn.addEventListener('click', () => this.enableGyro());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        // Drag on the board tilts it: offset from drag start = tilt vector.
        let drag = null;
        this.boardElement.addEventListener('pointerdown', event => {
            drag = { startX: event.clientX, startY: event.clientY, moved: false };
            this.boardElement.setPointerCapture(event.pointerId);
        });
        this.boardElement.addEventListener('pointermove', event => {
            if (!drag) return;
            const dx = event.clientX - drag.startX;
            const dy = event.clientY - drag.startY;
            if (Math.hypot(dx, dy) > 6) drag.moved = true;
            if (drag.moved) {
                const scale = 110; // px of drag for full tilt
                this.dragTilt = {
                    x: Math.max(-1, Math.min(1, dx / scale)),
                    y: Math.max(-1, Math.min(1, dy / scale))
                };
            }
        });
        const endDrag = () => {
            if (!drag) return;
            const wasMoved = drag.moved;
            drag = null;
            this.dragTilt = null;
            if (!wasMoved && (this.phase === 'ready' || this.phase === 'paused')) {
                this.toggleStartPause();
            }
        };
        this.boardElement.addEventListener('pointerup', endDrag);
        this.boardElement.addEventListener('pointercancel', endDrag);
        this.boardElement.addEventListener('contextmenu', event => event.preventDefault());

        const tiltKeys = {
            ArrowLeft: 'left', a: 'left', A: 'left',
            ArrowRight: 'right', d: 'right', D: 'right',
            ArrowUp: 'up', w: 'up', W: 'up',
            ArrowDown: 'down', s: 'down', S: 'down'
        };
        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (tiltKeys[event.key]) {
                event.preventDefault();
                this.keys.add(tiltKeys[event.key]);
            } else if (event.key === ' ' || event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
                event.preventDefault();
                this.toggleStartPause();
            } else if (event.key === 'n' || event.key === 'N') this.confirmNewGame();
        });
        document.addEventListener('keyup', event => {
            if (tiltKeys[event.key]) this.keys.delete(tiltKeys[event.key]);
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.phase === 'running') {
                pauseRun(this.state);
                this.noticeElement.textContent = t('paused');
                this.render();
            }
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) {
                if (this.phase === 'running') {
                    pauseRun(this.state);
                    this.render();
                }
                this.howToPlayDialog.showModal();
            }
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    async enableGyro() {
        try {
            if (typeof DeviceOrientationEvent === 'undefined') throw new Error('unsupported');
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                const result = await DeviceOrientationEvent.requestPermission();
                if (result !== 'granted') throw new Error('denied');
            }
            this.gyroBase = null; // recalibrate: current pose = flat
            if (!this.gyroListening) {
                this.gyroListening = true;
                window.addEventListener('deviceorientation', event => {
                    if (event.gamma === null || event.beta === null) return;
                    if (!this.gyroBase) this.gyroBase = { gamma: event.gamma, beta: event.beta };
                    const clamp = v => Math.max(-1, Math.min(1, v / 22)); // 22 degrees = full tilt
                    this.gyroTilt = {
                        x: clamp(event.gamma - this.gyroBase.gamma),
                        y: clamp(event.beta - this.gyroBase.beta)
                    };
                });
            }
            this.gyroBtn.textContent = t('gyroOn');
            this.noticeElement.textContent = t('ready');
        } catch (error) {
            console.warn('Tilt sensor unavailable.', error);
            this.noticeElement.textContent = t('gyroFail');
        }
    }

    currentTilt() {
        if (this.dragTilt) return this.dragTilt;
        if (this.keys.size) {
            return {
                x: (this.keys.has('right') ? 0.85 : 0) - (this.keys.has('left') ? 0.85 : 0),
                y: (this.keys.has('down') ? 0.85 : 0) - (this.keys.has('up') ? 0.85 : 0)
            };
        }
        if (this.gyroTilt) return this.gyroTilt;
        return { x: 0, y: 0 };
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.gyroListening) this.gyroBtn.textContent = t('gyroOn');
        if (this.state && this.phase === 'ready') this.noticeElement.textContent = t('ready');
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        writeStorage('mode', mode);
        this.generation++;
        this.submitted = true;
        this.state = newRun(mode);
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready');
        this.render();
        this.loadRemoteLeaderboard();
    }

    tick(now) {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        if (!this.state || this.gameScreen.classList.contains('hidden')) return;
        if (this.phase === 'ready' || this.phase === 'running') {
            const tilt = this.currentTilt();
            setTilt(this.state, tilt.x, tilt.y);
        }
        if (this.phase === 'running' && !document.hidden) {
            const event = step(this.state, dt);
            if (event === 'fell') this.noticeElement.textContent = t('fell', this.state.falls);
            else if (event === 'finished') this.onFinish();
            else if (this.state.elapsed > 0.1 && this.noticeElement.textContent === t('ready')) {
                this.noticeElement.textContent = '';
            }
        }
        this.board3d.sync(this.state);
        this.render();
    }

    toggleStartPause() {
        if (!this.state || this.phase === 'finished') return;
        if (this.phase === 'running') {
            pauseRun(this.state);
            this.noticeElement.textContent = t('paused');
        } else {
            startRun(this.state);
            this.noticeElement.textContent = '';
        }
        this.render();
    }

    onFinish() {
        this.submitted = !isRecordable(this.state);
        this.noticeElement.textContent = t('finished', formatTenths(scoreTenths(this.state)), this.state.falls);
        this.render();
        const gen = this.generation;
        delay(1100).then(() => { if (gen === this.generation) this.showResult(); });
    }

    isInProgress() {
        return this.state && (this.phase === 'running' || this.phase === 'paused')
            && this.state.elapsed > 0;
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); this.render(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
        this.render();
    }

    showResult() {
        if (this.phase === 'running') pauseRun(this.state);
        const finished = this.phase === 'finished';
        this.resultTitle.textContent = finished
            ? t('finished', formatTenths(scoreTenths(this.state)), this.state.falls)
            : t('inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalFalls.textContent = this.state ? this.state.falls : 0;
        this.finalTime.textContent = formatTenths(this.state ? scoreTenths(this.state) : 0);
        const best = this.leaderboard.getBest(this.mode);
        this.finalBest.textContent = best ? formatTenths(best) : '-';
        this.renderLeaderboard();

        const awaitingName = finished && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', finished);
        if (awaitingName) this.playerNameInput.focus();
        else (finished ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
        this.render();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.phase !== 'finished' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            tenths: scoreTenths(this.state), falls: this.state.falls
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.tenths, result.falls);
        this.nameForm.classList.add('hidden');
        const best = this.leaderboard.getBest(this.mode);
        this.finalBest.textContent = best ? formatTenths(best) : '-';
        this.newGameBtn.focus();
        this.renderLeaderboard();
        this.render();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) {
            this.renderLeaderboard();
            this.render();
        }
    }

    renderLeaderboard() {
        if (!this.leaderboardEntries) return;
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.tenths, entry.falls);
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
        this.board3d.resize();
        if (this.state) this.board3d.sync(this.state);
    }

    render() {
        if (!this.state) return; // language init renders before the first deal
        const tenths = scoreTenths(this.state);
        this.timeElement.textContent = formatTenths(tenths);
        const best = this.leaderboard.getBest(this.mode);
        this.bestElement.textContent = best ? formatTenths(best) : '-';
        this.fallsElement.textContent = this.state.falls;
        this.startBtn.textContent = this.phase === 'running' ? t('pause')
            : this.phase === 'paused' ? t('resume') : t('start');
        this.startBtn.disabled = this.phase === 'finished';
        this.statusElement.textContent = t('status', formatTenths(tenths), this.state.falls);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new LabyrinthGame();
        window.labyrinthGame = game; // exposed for e2e tests and debugging
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
