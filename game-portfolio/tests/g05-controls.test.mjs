// G05: tight controls with keyboard and gamepad; restart in one key; pause.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openGame } from './helpers.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });
const st = (page) => page.evaluate(() => ({ state: __game.state, paused: __game.paused, steps: __game.steps, play: __game.playSeconds, p: __game.player }));

test('keyboard: Enter starts, arrows and A/D move, Space and Z jump, X flares', async () => {
  const { page, errors } = await openGame(browser);
  assert.equal((await st(page)).state, 'title');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => __game.state === 'play');
  const x0 = (await st(page)).p.x;
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(600); await page.keyboard.up('ArrowRight');
  const x1 = (await st(page)).p.x;
  await page.keyboard.down('KeyA'); await page.waitForTimeout(400); await page.keyboard.up('KeyA');
  await page.waitForTimeout(200);
  const s2 = await st(page);
  assert.ok(x1 > x0 + 20, `moved right ${x1 - x0}`); assert.ok(s2.p.x < x1 - 8, 'A moves left'); assert.equal(s2.p.facing, -1);
  assert.ok(Math.abs(s2.p.vx) < 0.01, 'stops fully after release (no sliding)');
  for (const key of ['Space', 'KeyZ']) {
    await page.keyboard.down(key);
    await page.waitForFunction(() => !__game.player.grounded, null, { timeout: 2000 });
    await page.keyboard.up(key);
    await page.waitForFunction(() => __game.player.grounded, null, { timeout: 3000 });
  }
  const f0 = await page.evaluate(() => __game.fuel);
  await page.keyboard.press('KeyX'); await page.waitForTimeout(150);
  const f1 = await page.evaluate(() => ({ fuel: __game.fuel, trauma: __game.camera.trauma }));
  assert.ok(f1.fuel < f0 - 0.05, 'flare spends light');
  console.log(`keyboard: right ${(x1 - x0).toFixed(0)} px in 0.6 s, left ok, Space and Z jump, X flare cost ${(f0 - f1.fuel).toFixed(2)}`);
  assert.deepEqual(errors, []);
});

test('pause with P and Esc freezes the simulation; R restarts in one key press', async () => {
  const { page, errors } = await openGame(browser);
  await page.keyboard.press('Enter');
  await page.keyboard.down('KeyD'); await page.waitForTimeout(700);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => __game.paused);
  const a = await st(page); await page.waitForTimeout(400); const b = await st(page);
  assert.equal(a.steps, b.steps, 'no steps while paused'); assert.equal(a.p.x, b.p.x);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !__game.paused);
  await page.waitForTimeout(300);
  const c = await st(page);
  assert.ok(c.steps > b.steps && c.p.x > b.p.x, 'resumes');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(100);
  const d = await st(page);
  assert.equal(d.state, 'play'); assert.ok(d.play < 0.5, 'run clock reset'); assert.ok(Math.abs(d.p.x) < 5, 'back at the start');
  // R also works from pause, and leaves the game unpaused
  await page.keyboard.press('KeyP'); await page.waitForFunction(() => __game.paused);
  await page.keyboard.press('KeyR'); await page.waitForTimeout(100);
  const e = await st(page);
  assert.equal(e.paused, false); assert.equal(e.state, 'play');
  console.log(`pause: steps frozen at ${a.steps} for 400 ms; restart: play clock ${d.play.toFixed(2)} s, x ${d.p.x.toFixed(1)}`);
  assert.deepEqual(errors, []);
});

test('feel: variable jump height, coyote time, jump buffering, no sticking on a lip (fixed-step, deterministic)', async () => {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate(() => {
    const g = __game, out = {};
    const start = () => { g.press('restart'); g.step(1); g.setInput({}); g.step(5); };
    const apex = (hold) => { start(); let top = 0; const y0 = g.player.y; for (let i = 0; i < 80; i++) { g.setInput({ jump: i < hold }); g.step(1); top = Math.max(top, y0 - g.player.y); } return top; };
    out.tap = apex(3); out.full = apex(40);
    // time to top speed and to a full stop
    start(); let n = 0; while (g.player.vx < g.tune.run - 0.01 && n < 60) { g.setInput({ x: 1 }); g.step(1); n++; } out.accelSteps = n;
    n = 0; while (Math.abs(g.player.vx) > 0.01 && n < 60) { g.setInput({}); g.step(1); n++; } out.stopSteps = n;
    // coyote: walk off the first channel edge, press jump a few steps after leaving the ground
    const edge = g.level.solids[1].x + g.level.solids[1].w;
    const walkOff = () => { start(); let k = 0; while (g.player.grounded && k < 2000) { g.setInput({ x: 1 }); g.step(1); k++; } return g.player.x > edge - 8; };
    out.leftEdge = walkOff(); g.setInput({ x: 1 }); g.step(3); g.setInput({ x: 1, jump: true }); g.step(2); out.coyote = g.player.vy < 0;
    walkOff(); g.setInput({ x: 1 }); g.step(g.tune.coyoteSteps + 3); g.setInput({ x: 1, jump: true }); g.step(2); out.lateJumpRefused = g.player.vy > 0;
    // buffer: press jump shortly before landing, expect a jump on touchdown without a new press
    start(); g.setInput({ jump: true }); g.step(2); g.setInput({}); let guard = 0;
    while (!(g.player.vy > 0 && g.player.y > -10 - 6) && guard++ < 200) g.step(1);
    out.pressedAirborne = !g.player.grounded; g.setInput({ jump: true }); let jumped = false;
    for (let i = 0; i < 10; i++) { g.step(1); if (g.player.vy < -100) jumped = true; }
    out.buffer = jumped;
    // lip: a jump that clips a step corner by a couple of pixels is carried over it, not stopped
    const si = g.level.solids.findIndex((s, i) => i > 0 && g.level.solids[i - 1].x + g.level.solids[i - 1].w === s.x && s.y < g.level.solids[i - 1].y);
    const stepSolid = g.level.solids[si]; start(); guard = 0;
    while (g.player.x + 6 < stepSolid.x - 3 && guard++ < 3000) { const px = g.player.x + 6; g.setInput({ x: 1, jump: px > edge - 2 && px < edge + 20 }); g.step(1); }
    for (let i = 0; i < 60; i++) { g.setInput({ x: 1, jump: i < 30 }); g.step(1); }
    out.overStep = g.player.x > stepSolid.x + 4 && g.player.grounded && Math.abs(g.player.y + 10 - stepSolid.y) < 0.01;
    return out;
  });
  console.log(`feel: tap jump ${r.tap.toFixed(1)} px vs held ${r.full.toFixed(1)} px; top speed in ${r.accelSteps} steps, stop in ${r.stopSteps}; coyote ${r.coyote}; buffer ${r.buffer}`);
  assert.ok(r.full > 28 && r.full < 40, 'full jump height ' + r.full);
  assert.ok(r.tap < r.full * 0.6, 'tap is clearly lower');
  assert.ok(r.accelSteps <= 8 && r.stopSteps <= 7, 'snappy start and stop');
  assert.ok(r.leftEdge && r.coyote, 'coyote jump works'); assert.ok(r.lateJumpRefused, 'coyote window is short');
  assert.ok(r.pressedAirborne && r.buffer, 'buffered jump fires on landing');
  assert.ok(r.overStep, 'gets over a step without sticking');
  assert.deepEqual(errors, []);
});

test('gamepad (standard mapping): stick, d-pad, A jump, X flare, Start pause, Back restart', async () => {
  const stub = () => {
    const mk = () => ({ pressed: false, touched: false, value: 0 });
    window.__pad = { id: 'Test Pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, mk) };
    navigator.getGamepads = () => [null, window.__pad];
  };
  const { page, errors } = await openGame(browser, {}, stub);
  const btn = (i, v) => page.evaluate(([i, v]) => { __pad.buttons[i].pressed = v; __pad.buttons[i].value = v ? 1 : 0; }, [i, v]);
  const tap = async (i) => { await btn(i, true); await page.waitForTimeout(80); await btn(i, false); await page.waitForTimeout(80); };
  await tap(9);
  assert.equal((await st(page)).state, 'play', 'Start begins');
  await page.evaluate(() => { __pad.axes[0] = 0.1; }); await page.waitForTimeout(250);
  assert.ok(Math.abs((await st(page)).p.x) < 0.5, 'dead zone ignores a drifting stick');
  await page.evaluate(() => { __pad.axes[0] = 1; }); await page.waitForTimeout(500);
  const x1 = (await st(page)).p.x; assert.ok(x1 > 15, 'stick right moves');
  await page.evaluate(() => { __pad.axes[0] = 0; });
  await btn(14, true); await page.waitForTimeout(400); await btn(14, false);
  const s2 = await st(page); assert.ok(s2.p.x < x1 - 8 && s2.p.facing === -1, 'd-pad left moves');
  await btn(0, true); await page.waitForFunction(() => !__game.player.grounded, null, { timeout: 2000 }); await btn(0, false);
  await page.waitForFunction(() => __game.player.grounded);
  const f0 = await page.evaluate(() => __game.fuel); await tap(2);
  assert.ok((await page.evaluate(() => __game.fuel)) < f0 - 0.05, 'X flares');
  await tap(9); assert.equal((await st(page)).paused, true, 'Start pauses');
  await tap(9); assert.equal((await st(page)).paused, false, 'Start resumes');
  await page.waitForTimeout(300); await tap(8);
  const s3 = await st(page); assert.ok(s3.play < 0.6 && Math.abs(s3.p.x) < 5, 'Back restarts');
  console.log(`gamepad: start, dead zone, stick ${x1.toFixed(0)} px, d-pad, A jump, X flare, Start pause/resume, Back restart all ok`);
  assert.deepEqual(errors, []);
});
