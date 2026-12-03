// G05 (edge cases): stale or swallowed input, click to start and resume, browser shortcuts, pause on blur,
// the gamepad-only sound hint, and render lag at 60 Hz.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openGame } from './helpers.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

// Tracks the lowest vertical speed seen on every rendered frame (a jump shows up as about -183).
const WATCH = () => { window.__minvy = 0; (function t() { window.__minvy = Math.min(window.__minvy, __game.player.vy); requestAnimationFrame(t); })(); };
const minvy = (page) => page.evaluate(() => window.__minvy);

test('the key that starts the game does not also jump (keyboard Space)', async () => {
  const { page, errors } = await openGame(browser);
  await page.evaluate(WATCH);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __game.state === 'play');
  await page.waitForTimeout(400);
  const held = await minvy(page);
  await page.keyboard.up('Space');
  console.log(`Space to start: lowest vertical speed ${held.toFixed(1)} (a jump is about -183)`);
  assert.ok(held > -1, 'no jump on start while Space is held');
  // after release, a fresh press does jump
  await page.waitForTimeout(150);
  await page.keyboard.down('Space'); await page.waitForFunction(() => !__game.player.grounded, null, { timeout: 2000 }); await page.keyboard.up('Space');
  assert.deepEqual(errors, []);
});

test('a jump tapped while paused does not fire on resume', async () => {
  const { page, errors } = await openGame(browser);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => __game.state === 'play'); await page.waitForTimeout(200);
  await page.keyboard.press('KeyP'); await page.waitForFunction(() => __game.paused);
  await page.evaluate(WATCH);
  await page.keyboard.press('Space'); await page.keyboard.press('KeyX');
  const fuel = await page.evaluate(() => __game.fuel);
  await page.keyboard.press('KeyP'); await page.waitForFunction(() => !__game.paused);
  await page.waitForTimeout(400);
  const v = await minvy(page), fuel2 = await page.evaluate(() => __game.fuel);
  console.log(`tap while paused: lowest vertical speed after resume ${v.toFixed(1)}, fuel change ${(fuel2 - fuel).toFixed(3)}`);
  assert.ok(v > -1, 'no jump after resume'); assert.ok(fuel2 > fuel - 0.02, 'no flare after resume');
  assert.deepEqual(errors, []);
});

test('a jump or flare pressed during hit-stop still fires when the freeze ends', async () => {
  const { page, errors } = await openGame(browser);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => __game.state === 'play');
  await page.evaluate(() => { __game.step(0); __game.step(20); LTL.S.hitstop = 4; });
  await page.keyboard.down('Space');
  const r = await page.evaluate(() => { let m = 0; for (let i = 0; i < 12; i++) { __game.step(1); m = Math.min(m, __game.player.vy); } return m; });
  await page.keyboard.up('Space');
  console.log(`jump pressed during hit-stop: lowest vertical speed ${r.toFixed(1)}`);
  assert.ok(r < -100, 'jump fired after the freeze');
  await page.evaluate(() => { __game.step(180); LTL.S.hitstop = 4; });
  const f0 = await page.evaluate(() => __game.fuel);
  await page.keyboard.down('KeyX');
  await page.evaluate(() => __game.step(10));
  await page.keyboard.up('KeyX');
  assert.ok((await page.evaluate(() => __game.fuel)) < f0 - 0.05, 'flare fired after the freeze');
  assert.deepEqual(errors, []);
});

test('click starts the game and resumes from pause', async () => {
  const { page, errors } = await openGame(browser);
  await page.mouse.click(480, 270);
  await page.waitForFunction(() => __game.state === 'play');
  await page.keyboard.press('KeyP'); await page.waitForFunction(() => __game.paused);
  await page.mouse.click(480, 270);
  await page.waitForFunction(() => !__game.paused);
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.deepEqual(errors, []);
});

test('browser shortcuts with Ctrl, Meta, or Alt are left alone; plain keys are still handled', async () => {
  const { page, errors } = await openGame(browser);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => __game.state === 'play'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const send = (code, mods) => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code, key: code, cancelable: true, bubbles: true }, mods))) ; // true when not prevented
    const t0 = __game.playSeconds;
    const out = { ctrlR: send('KeyR', { ctrlKey: true }), metaP: send('KeyP', { metaKey: true }), altD: send('KeyD', { altKey: true }), ctrlP: send('KeyP', { ctrlKey: true }) };
    out.stillRunning = __game.playSeconds >= t0 && !__game.paused;
    out.plainSpace = send('Space', {}); // plain game keys are consumed (prevented)
    return out;
  });
  console.log('shortcut keydown not prevented: ' + JSON.stringify(r));
  assert.deepEqual([r.ctrlR, r.metaP, r.altD, r.ctrlP], [true, true, true, true]);
  assert.ok(r.stillRunning, 'Ctrl+R did not restart and Meta+P did not pause');
  assert.equal(r.plainSpace, false);
  assert.deepEqual(errors, []);
});

test('the game pauses when the window loses focus during play', async () => {
  const { page, errors } = await openGame(browser);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => __game.state === 'play'); await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForFunction(() => __game.paused);
  const a = await page.evaluate(() => __game.steps); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => __game.steps), a, 'fuel and time do not run while unfocused');
  assert.deepEqual(errors, []);
});

test('gamepad-only play shows a sound hint when the browser keeps audio locked, and a key press clears it', async () => {
  const init = () => {
    window.AudioContext = class { constructor() { this.state = 'suspended'; } resume() { return new Promise(() => {}); } }; // a browser that ignores gamepad as a user gesture
    window.webkitAudioContext = undefined;
    const mk = () => ({ pressed: false, touched: false, value: 0 });
    window.__pad = { id: 'Test Pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, mk) };
    navigator.getGamepads = () => [window.__pad];
  };
  const { page, errors } = await openGame(browser, {}, init);
  assert.equal(await page.evaluate(() => __game.soundHint), false, 'no hint before any pad use');
  await page.evaluate(() => { __pad.buttons[9].pressed = true; }); await page.waitForTimeout(150);
  await page.evaluate(() => { __pad.buttons[9].pressed = false; }); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal(await page.evaluate(() => __game.soundHint), true, 'hint shown for a pad-only player with locked audio');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => __game.soundHint), false, 'a key press is the gesture browsers need, so the hint goes away');
  assert.deepEqual(errors, []);
});

test('at 60 Hz every frame shows the newest simulation step (no one-step render lag)', async () => {
  const { page, errors } = await openGame(browser);
  await page.evaluate(() => { window.__alpha = []; const r = LTL.render; LTL.render = (a) => { window.__alpha.push(a); return r(a); }; });
  await page.keyboard.press('Enter'); await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2500); await page.keyboard.up('ArrowRight');
  const a = await page.evaluate(() => window.__alpha.slice(10));
  const share = a.filter((v) => v === 1).length / a.length;
  console.log(`render alpha: ${a.length} frames, ${(share * 100).toFixed(1)}% drawn at the newest step`);
  assert.ok(a.length > 100); assert.ok(share > 0.9, 'share ' + share);
  assert.deepEqual(errors, []);
});
