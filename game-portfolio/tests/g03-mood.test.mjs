// G03: mood design that can be checked mechanically: state-driven audio, light, camera,
// shake rules, parallax layers, and pacing that shifts across the three acts.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, openGame, ROOT } from './helpers.mjs';
import { runBot } from './bot.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

const snap = () => ({ act: __game.act, mood: __game.mood, tension: __game.tension, fuel: __game.fuel, light: __game.lightRadius,
  dark: LTL.S.darkA, audio: __game.audioParams, pal: LTL.paletteAt(__game.mood), shades: __game.shades.length });

test('audio parameters, darkness, light, and palette all change between acts', async () => {
  const shots = [];
  for (const steps of [3000, 12000, 18600]) {
    const { page, errors, context } = await openGame(browser);
    await page.evaluate(runBot, { maxSteps: steps });
    shots.push(await page.evaluate(snap));
    assert.deepEqual(errors, []); await context.close();
  }
  const [d, n, w] = shots;
  assert.deepEqual(shots.map((s) => s.act), [1, 2, 3]);
  console.log('acts: ' + shots.map((s) => `act ${s.act} chord ${s.audio.chord} cutoff ${s.audio.cutoff.toFixed(0)} Hz drone ${s.audio.drone.toFixed(2)} ` +
    `sparkle ${s.audio.sparkle.toFixed(2)} dark ${s.dark.toFixed(2)} light ${s.light.toFixed(0)} px tension ${s.tension.toFixed(2)}`).join(' | '));
  assert.deepEqual(shots.map((s) => s.audio.chord), [0, 1, 2], 'chord follows the act');
  assert.ok(n.audio.cutoff < d.audio.cutoff * 0.8 && w.audio.cutoff > d.audio.cutoff * 1.3, 'filter closes at night and opens at dawn');
  assert.ok(d.audio.drone < 0.02 && n.audio.drone > 0.15 && w.audio.drone < n.audio.drone * 0.6, 'drone belongs to the night');
  assert.ok(n.audio.sparkle < d.audio.sparkle && w.audio.sparkle > d.audio.sparkle, 'melody thins at night, fills at dawn');
  assert.ok(n.audio.wind > d.audio.wind, 'wind rises at night');
  assert.ok(d.dark < 0.5 && n.dark > 0.9 && w.dark < 0.5, 'darkness: light, heavy, lifting');
  assert.ok(n.tension > d.tension + 0.2, 'tension rises into the night');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(n.pal.skyLow) < lum(d.pal.skyLow) && lum(w.pal.skyLow) > lum(d.pal.skyLow), 'sky darkens, then opens');
});

test('light radius follows fuel at night, and a hush zone silences the pad', async () => {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate((bot) => {
    const g = __game; (0, eval)('(' + bot + ')')({ maxSteps: 9000 });
    g.setInput({}); g.step(60);
    const a = { fuel: g.fuel, light: g.lightRadius };
    for (let i = 0; i < 3; i++) { g.setInput({ action: true }); g.step(1); g.setInput({}); g.step(90); } // three flares burn light
    g.step(60);
    const b = { fuel: g.fuel, light: g.lightRadius };
    const loud = LTL.audio.compute(Object.assign({}, LTL.S, { hush: 0 })).pad, quiet = LTL.audio.compute(Object.assign({}, LTL.S, { hush: 1 })).pad;
    const calm = LTL.audio.compute(Object.assign({}, LTL.S, { danger: 0, fuel: 0.8, hush: 0 })).pulse, scared = LTL.audio.compute(Object.assign({}, LTL.S, { danger: 1 })).pulse;
    return { a, b, loud, quiet, calm, scared, zones: g.level.zones.map((z) => [z.name, z.tension, z.hush]) };
  }, runBot.toString());
  console.log(`night light: ${r.a.light.toFixed(0)} px at ${(r.a.fuel * 100).toFixed(0)}% fuel, ${r.b.light.toFixed(0)} px at ${(r.b.fuel * 100).toFixed(0)}%; pad ${r.loud.toFixed(2)} vs hushed ${r.quiet.toFixed(3)}; heartbeat ${r.calm} vs ${r.scared.toFixed(0)} bpm`);
  assert.ok(r.b.fuel < r.a.fuel - 0.2 && r.b.light < r.a.light - 10, 'less fuel, smaller light');
  assert.ok(r.quiet < r.loud * 0.15, 'hush removes the pad'); assert.ok(r.calm === 0 && r.scared > 90, 'heartbeat only under threat');
  const t = Object.fromEntries(r.zones.map((z) => [z[0], z[1]]));
  assert.ok(t.shore < t.nightfall && t.nightfall < t.deep && t.pocket < t.deep && t.deep < t.wrecks && t.wrecks < t.longdark && t.climb < t.nightfall, 'authored tension curve: rise, dip, peak, release');
  assert.equal(r.zones.filter((z) => z[2] === 1).length, 1, 'one hush zone before dawn');
  assert.deepEqual(errors, []);
});

test('camera: look-ahead follows facing; shake is zero in calm play, appears on a real event, and decays', async () => {
  const { page, errors } = await openGame(browser);
  const r = await page.evaluate(() => {
    const g = __game, out = {}; g.step(1); g.press('start'); g.step(2);
    let maxCalm = 0;
    for (let i = 0; i < 300; i++) { g.setInput({ x: 1, jump: i % 90 < 12 }); g.step(1); maxCalm = Math.max(maxCalm, g.camera.trauma, Math.abs(g.camera.shakeX), Math.abs(g.camera.shakeY)); }
    out.maxCalm = maxCalm; out.lookRight = g.camera.look;
    const lead = g.player.x + 3 - (g.camera.x + 160); out.playerLeftOfCenter = lead < 0;
    for (let i = 0; i < 200; i++) { g.setInput({ x: -1 }); g.step(1); }
    out.lookLeft = g.camera.look;
    const camBefore = g.camera.x; g.setInput({ x: -0.0001 }); g.step(1); // dead zone: standing still does not move the anchor
    g.setInput({ action: true }); g.step(1); g.setInput({});
    out.traumaAfterFlare = g.camera.trauma; let peak = 0;
    for (let i = 0; i < 20; i++) { g.step(1); peak = Math.max(peak, Math.abs(g.camera.shakeX) + Math.abs(g.camera.shakeY)); }
    out.shakePeak = peak; g.step(120); out.traumaLater = g.camera.trauma; out.shakeLater = Math.abs(g.camera.shakeX) + Math.abs(g.camera.shakeY);
    out.shakeEnabled = g.camera.shakeEnabled;
    return out;
  });
  console.log(`camera: look-ahead ${r.lookRight.toFixed(1)} px right, ${r.lookLeft.toFixed(1)} px left; calm shake ${r.maxCalm}; flare trauma ${r.traumaAfterFlare.toFixed(2)}, peak offset ${r.shakePeak.toFixed(2)} px, after 2 s ${r.shakeLater}`);
  assert.equal(r.maxCalm, 0, 'no shake without an event');
  assert.ok(r.lookRight > 25 && r.lookLeft < -25 && r.playerLeftOfCenter, 'look-ahead leads in the facing direction');
  assert.ok(r.traumaAfterFlare > 0.2 && r.shakePeak > 0.05 && r.shakePeak < 9, 'event shake is present and small');
  assert.equal(r.traumaLater, 0); assert.equal(r.shakeLater, 0);
  assert.equal(r.shakeEnabled, true);
  assert.deepEqual(errors, []);
});

test('prefers-reduced-motion turns screen shake off', async () => {
  const { page, errors } = await openGame(browser, { reducedMotion: 'reduce' });
  const r = await page.evaluate(() => {
    const g = __game; g.step(1); g.press('start'); g.step(2); g.setInput({ action: true }); g.step(1); g.setInput({});
    let peak = 0; const trauma = g.camera.trauma;
    for (let i = 0; i < 30; i++) { g.step(1); peak = Math.max(peak, Math.abs(g.camera.shakeX), Math.abs(g.camera.shakeY)); }
    return { trauma, peak, enabled: g.camera.shakeEnabled };
  });
  console.log(`reduced motion: trauma ${r.trauma.toFixed(2)} but shake offset ${r.peak}`);
  assert.equal(r.enabled, false); assert.ok(r.trauma > 0.2); assert.equal(r.peak, 0);
  assert.deepEqual(errors, []);
});

test('parallax layers scroll at different rates and the darkness mask is used', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  const factors = [...src.matchAll(/camX \* ([\d.]+)/g)].map((m) => +m[1]);
  for (const f of [0.1, 0.45, 1.4]) assert.ok(factors.includes(f), 'layer factor ' + f);
  assert.match(src, /destination-out/); assert.match(src, /'lighter'/);
});

test('rendered frames differ by act: the night frame is much darker than dusk and dawn', async () => {
  const means = [];
  for (const steps of [3000, 12000, 18600]) {
    const { page, context } = await openGame(browser);
    await page.evaluate(runBot, { maxSteps: steps });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    means.push(await page.evaluate(() => { const d = document.getElementById('game').getContext('2d').getImageData(0, 0, 320, 180).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / (d.length / 4); }));
    await context.close();
  }
  console.log(`mean frame brightness (0 to 255): dusk ${means[0].toFixed(1)}, night ${means[1].toFixed(1)}, dawn ${means[2].toFixed(1)}`);
  assert.ok(means[1] < means[0] * 0.6 && means[2] > means[0] && means[2] > means[1] * 3);
});
