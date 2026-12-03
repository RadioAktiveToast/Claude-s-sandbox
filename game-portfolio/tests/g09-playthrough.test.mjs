// G09: a full playthrough can be finished.
// A simple rule-based player (tests/bot.mjs) is stepped through the fixed-timestep simulation
// with the test hooks, without waiting for rendering, from the title screen to the ending card.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openGame } from './helpers.mjs';
import { runBot } from './bot.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

test('rule-based player reaches the ending in 5 to 8 simulated minutes', async () => {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate(runBot, { forceFail: false });
  const min = r.playSeconds / 60;
  console.log(`playthrough: finished ${r.finished}, ${r.playSeconds.toFixed(1)} s (${min.toFixed(2)} min), acts ${r.actSeconds.map((s) => s.toFixed(0)).join('/')} s, ` +
    `motes ${r.stats.motes}, fails ${r.stats.fails}, dunks ${r.stats.dunks}, shade hits ${r.stats.hits}, lowest night light ${(r.nightMinFuel * 100).toFixed(0)}%`);
  assert.equal(r.finished, true, 'ending reached: ' + JSON.stringify(r));
  assert.equal(r.state, 'done'); assert.equal(r.act, 3);
  assert.ok(min >= 5 && min <= 8, `playthrough time ${min.toFixed(2)} min`);
  assert.equal(r.stats.fails, 0, 'a careful player does not need to fail');
  assert.ok(r.nightMinFuel < 0.6, 'the night does press on the light');
  for (let i = 0; i < 3; i++) assert.ok(r.actSeconds[i] > 30, 'each act lasts a while');
  assert.deepEqual(errors, []);
});

test('running out of light returns the player to the last cairn, and the game is still completable', async () => {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate(runBot, { forceFail: true });
  console.log(`fail and recover: light burned out at x ${r.respawn.xFail.toFixed(0)}, woke at x ${r.respawn.x.toFixed(0)} (cairn ${r.respawn.checkpoint} at ${r.respawn.cairnX.toFixed(0)}) with ${(r.respawn.fuel * 100).toFixed(0)}% light; ` +
    `then finished ${r.finished} in ${(r.playSeconds / 60).toFixed(2)} min with ${r.stats.fails} fail`);
  assert.equal(r.failInjected, true);
  assert.equal(r.respawn.state, 'play');
  assert.ok(Math.abs(r.respawn.x + 3 - r.respawn.cairnX) < 2, 'woke at the checkpoint cairn');
  assert.equal(r.respawn.checkpoint, r.checkpointAtFail);
  assert.ok(r.respawn.xFail > r.respawn.cairnX + 20, 'the fail happened past the cairn');
  assert.ok(r.respawn.fuel > 0.7, 'light restored');
  assert.equal(r.finished, true, 'still completable after a fail');
  assert.ok(r.stats.fails >= 1);
  assert.deepEqual(errors, []);
});

test('the simulation is deterministic: two runs give the same result', async () => {
  const a = await openGame(browser), b = await openGame(browser);
  const ra = await a.page.evaluate(runBot, { maxSteps: 6000 }), rb = await b.page.evaluate(runBot, { maxSteps: 6000 });
  assert.deepEqual(ra.player, rb.player); assert.equal(ra.fuel, rb.fuel);
});

test('a clumsy player (late and short jumps, random stops, no flares) can lose all light, and still finishes in time', { timeout: 120000 }, async () => {
  const { page, errors } = await openGame(browser);
  const SEEDS = 16, rows = [];
  for (let k = 0; k < SEEDS; k++) {
    await page.reload(); await page.waitForFunction(() => window.__game);
    const r = await page.evaluate(runBot, { clumsy: k, maxSteps: 60 * 60 * 14 });
    rows.push({ fin: r.finished, min: r.playSeconds / 60, fails: r.stats.fails, minFuel: r.stats.minFuel, hits: r.stats.hits });
  }
  const done = rows.filter((r) => r.fin).length, withFail = rows.filter((r) => r.fails > 0).length;
  const fails = rows.reduce((a, r) => a + r.fails, 0) / SEEDS, mean = rows.reduce((a, r) => a + r.min, 0) / SEEDS;
  const max = Math.max(...rows.map((r) => r.min)), lowest = Math.min(...rows.map((r) => r.minFuel));
  console.log(`clumsy bot, ${SEEDS} seeds: completed ${done}/${SEEDS}, runs with a fail ${withFail}, fails per run ${fails.toFixed(2)}, time mean ${mean.toFixed(2)} min, max ${max.toFixed(2)} min, ` +
    `lowest fuel ${lowest.toFixed(3)}, shade hits per run ${(rows.reduce((a, r) => a + r.hits, 0) / SEEDS).toFixed(2)}`);
  assert.equal(done, SEEDS, 'every clumsy run finishes');
  assert.ok(withFail >= 2, 'a careless player really can run out of light');
  assert.ok(withFail <= SEEDS * 0.75, 'but most clumsy runs still clear without a fail');
  assert.ok(lowest <= 0.001);
  assert.ok(mean >= 5 && mean <= 8 && max <= 8.5, `time ${mean.toFixed(2)} mean, ${max.toFixed(2)} max`);
  assert.deepEqual(errors, []);
});
