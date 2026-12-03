// G08: 120 seconds of real-time play with scripted keyboard input.
// Fails on any console error or page error. Frame pacing thresholds (headless Chromium, 60 Hz):
//   median requestAnimationFrame interval at most 17.5 ms
//   at least 95 percent of intervals under 34 ms (two display frames)
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openGame } from './helpers.mjs';

const SECONDS = 120, MEDIAN_MAX_MS = 17.5, UNDER_MS = 34, UNDER_SHARE = 0.95;

test('two minutes of scripted input: no errors, steady frame rate', { timeout: 200000 }, async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await openGame(browser);
    await page.evaluate(() => {
      window.__ft = []; let last = 0;
      const tick = (ts) => { if (last) window.__ft.push(ts - last); last = ts; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const k = page.keyboard, t0 = Date.now(), elapsed = () => (Date.now() - t0) / 1000;
    const seen = { paused: false, restarted: false, acts: new Set(), jumps: 0, flares: 0, muted: false };
    await page.waitForTimeout(1500); // title screen
    await k.press('Enter');
    await k.down('ArrowRight');
    let i = 0;
    while (elapsed() < SECONDS) {
      i++;
      const t = elapsed();
      // jump whenever the bot-free script reaches its beat: a held jump every 0.9 s, a tap in between
      await k.down('Space'); await page.waitForTimeout(i % 3 === 0 ? 60 : 280); await k.up('Space'); seen.jumps++;
      await page.waitForTimeout(320);
      if (i % 7 === 0) { await k.press('KeyX'); seen.flares++; }
      if (i % 11 === 0) { await k.up('ArrowRight'); await k.down('KeyA'); await page.waitForTimeout(350); await k.up('KeyA'); await k.down('ArrowRight'); }
      if (!seen.muted && t > 20) { await k.press('KeyM'); await page.waitForTimeout(300); await k.press('KeyM'); seen.muted = true; }
      if (!seen.paused && t > 40) {
        await k.press('KeyP'); await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => __game.paused), true);
        await page.waitForTimeout(1700); await k.press('KeyP'); await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => __game.paused), false); seen.paused = true;
      }
      if (!seen.restarted && t > 70) {
        const before = await page.evaluate(() => __game.playSeconds);
        await k.press('KeyR'); await page.waitForTimeout(200);
        const after = await page.evaluate(() => __game.playSeconds);
        assert.ok(before > 50 && after < 1, `restart reset the run (${before} to ${after})`); seen.restarted = true;
      }
      seen.acts.add(await page.evaluate(() => __game.state));
    }
    await k.up('ArrowRight');
    const r = await page.evaluate(() => ({ ft: window.__ft, state: __game.state, x: __game.player.x, steps: __game.steps, frames: __game.frames, stats: __game.stats }));
    const ft = r.ft.slice().sort((a, b) => a - b), n = ft.length;
    const median = ft[Math.floor(n / 2)], p95 = ft[Math.floor(n * 0.95)], p99 = ft[Math.floor(n * 0.99)], max = ft[n - 1];
    const under = ft.filter((v) => v < UNDER_MS).length / n, fps = 1000 / (r.ft.reduce((a, b) => a + b, 0) / n);
    console.log(`realtime: ${SECONDS} s, ${n} frames, mean ${fps.toFixed(1)} fps, median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, p99 ${p99.toFixed(2)} ms, max ${max.toFixed(1)} ms, ` +
      `${(under * 100).toFixed(2)}% under ${UNDER_MS} ms; errors ${errors.length}; jumps ${seen.jumps}, flares ${seen.flares}, pause ${seen.paused}, restart ${seen.restarted}; ` +
      `end x ${r.x.toFixed(0)}, dunks ${r.stats.dunks}, fails ${r.stats.fails}`);
    assert.deepEqual(errors, [], 'console or page errors');
    assert.ok(seen.paused && seen.restarted && seen.muted && seen.jumps > 50 && seen.flares > 5);
    assert.ok(n > SECONDS * 50, 'enough frames were produced: ' + n);
    assert.ok(median <= MEDIAN_MAX_MS, `median frame time ${median} ms`);
    assert.ok(under >= UNDER_SHARE, `share of frames under ${UNDER_MS} ms: ${under}`);
    assert.equal(r.state, 'play');
    assert.ok(r.x > 300, 'the scripted player made progress after the restart');
  } finally { await browser.close(); }
});
