const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.LABYRINTH_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(async () => {
    expect(test.info().errors).toEqual([]);
});

async function gotoReady(page) {
    await page.goto('/');
    await expect(page.locator('#board canvas')).toBeVisible();
    await page.waitForFunction(() => window.labyrinthGame && window.labyrinthGame.state);
}

test('deals a ready maze: 3D canvas renders, stats shown, v1 shell cache', async ({ page }) => {
    await gotoReady(page);
    await expect(page.locator('#timeCount')).toHaveText('0:00.0');
    await expect(page.locator('#bestCount')).toHaveText('-');
    await expect(page.locator('#fallsCount')).toHaveText('0');
    await expect(page.locator('#notice')).toContainText('Tilt the board');
    const holes = await page.evaluate(() => window.labyrinthGame.state.holes.length);
    expect(holes).toBe(6);
    await page.waitForTimeout(600);
    const shot = await page.locator('#board').screenshot();
    expect(shot.length).toBeGreaterThan(8000);
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'labyrinth-v1'");
    expect(sw).toContain('three.min.js');
    expect(sw).toContain('apple-touch-icon.png');
});

test('arrow key tilt starts the clock and moves the ball, space pauses', async ({ page }) => {
    await gotoReady(page);
    const startX = await page.evaluate(() => window.labyrinthGame.state.x);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.labyrinthGame.state.phase === 'running'
        && window.labyrinthGame.state.elapsed > 0.3);
    await page.keyboard.up('ArrowRight');
    const moved = await page.evaluate(() => window.labyrinthGame.state.x);
    expect(Math.abs(moved - startX)).toBeGreaterThan(0.01);

    await page.keyboard.press(' ');
    await expect.poll(() => page.evaluate(() => window.labyrinthGame.state.phase)).toBe('paused');
    const frozen = await page.evaluate(() => window.labyrinthGame.state.elapsed);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.labyrinthGame.state.elapsed)).toBe(frozen);
    await expect(page.locator('#startBtn')).toHaveText('Resume');
});

test('drag on the board tilts and starts', async ({ page }) => {
    await gotoReady(page);
    const box = await page.locator('#board').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 - 60, { steps: 8 });
    await page.waitForFunction(() => window.labyrinthGame.state.phase === 'running');
    await page.mouse.up();
});

test('hard mode deals a bigger maze with more holes', async ({ page }) => {
    await gotoReady(page);
    await page.locator('.mode-btn[data-mode="hard"]').click();
    const info = await page.evaluate(() => {
        const s = window.labyrinthGame.state;
        return { cols: s.maze.cols, rows: s.maze.rows, holes: s.holes.length };
    });
    expect(info).toEqual({ cols: 10, rows: 13, holes: 12 });
});

test('falling in a hole respawns; goal shows result and record saves locally', async ({ page }) => {
    await gotoReady(page);
    await page.locator('#startBtn').click();
    await page.evaluate(() => {
        const s = window.labyrinthGame.state;
        s.x = s.holes[0].x; s.y = s.holes[0].y; s.vx = 0; s.vy = 0;
    });
    await expect.poll(() => page.evaluate(() => window.labyrinthGame.state.falls)).toBe(1);
    await expect(page.locator('#fallsCount')).toHaveText('1');

    await page.evaluate(() => {
        const s = window.labyrinthGame.state;
        s.elapsed = Math.max(s.elapsed, 20);
        s.x = s.maze.goal[0] + 0.5; s.y = s.maze.goal[1] + 0.5; s.vx = 0; s.vy = 0;
    });
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#resultTitle')).toContainText('Goal!');
    await expect(page.locator('#nameForm')).toBeVisible();

    await page.locator('#playerName').fill('민수');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('#leaderboardEntries')).toContainText('민수');
    await expect(page.locator('#leaderboardEntries')).toContainText('falls 1');
    const stored = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('labyrinth-leaderboard')));
    expect(stored[0].name).toBe('민수');
    expect(stored[0].tenths).toBeGreaterThan(0);
    expect(stored[0].falls).toBe(1);
    expect(stored[0].mode).toBe('normal');
});

test('records screen, language toggle and how-to-play dialog', async ({ page }) => {
    await gotoReady(page);
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#resultTitle')).toHaveText('In Progress');
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();

    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await expect(page.locator('#startBtn')).toHaveText('시작');

    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('기울이기');
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});
