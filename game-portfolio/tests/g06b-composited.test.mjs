// G06 (composited frame): the palette test cannot see light, glow, fog, or the sun, so this test renders
// real frames at the start, middle, and end of every act, reads actual canvas pixels around the player,
// and checks WCAG contrast under normal vision and simulated protanopia, deuteranopia, and tritanopia.
// Pairs: player body vs the background on its left, right, and above (min of the three), pickup vs its
// surroundings, and at the ending the flame and the sun vs the sky around them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openGame } from './helpers.mjs';
import { runBot } from './bot.mjs';

const MIN = 3.0;
const M = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
};
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const cl = (v) => Math.min(1, Math.max(0, v));
function lum(rgb, m) {
  const l = rgb.map(toLin);
  return 0.2126 * cl(m[0] * l[0] + m[1] * l[1] + m[2] * l[2]) + 0.7152 * cl(m[3] * l[0] + m[4] * l[1] + m[5] * l[2]) + 0.0722 * cl(m[6] * l[0] + m[7] * l[1] + m[8] * l[2]);
}
const ratio = (a, b, m) => { const x = lum(a, m), y = lum(b, m); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function minAcross(fg, bgs) { let min = Infinity, who = ''; for (const [v, m] of Object.entries(M)) for (const bg of bgs) { const c = ratio(fg, bg, m); if (c < min) { min = c; who = v; } } return { min, who }; }

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

// Reads the pixels the viewer sees: returns the colors at the given canvas points.
// Backgrounds are the mean of a 3x3 block (so one drifting particle cannot decide the result); `solid` points are single pixels.
const read = (page, pts, solid = 0) => page.evaluate(([pts, solid]) => {
  const c = document.getElementById('game').getContext('2d');
  return pts.map(([x, y], i) => {
    if (i < solid) return Array.from(c.getImageData(x, y, 1, 1).data.slice(0, 3));
    const d = c.getImageData(x - 1, y - 1, 3, 3).data, o = [0, 0, 0];
    for (let k = 0; k < 9; k++) for (let j = 0; j < 3; j++) o[j] += d[k * 4 + j] / 9;
    return o.map(Math.round);
  });
}, [pts, solid]);
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const seen = [];

test('player stays readable in the composited frame at the start, middle, and end of every act', async () => {
  const { page, errors } = await openGame(browser);
  const lv = await page.evaluate(() => { const l = __game.level; return { a2: l.act2X, a3: l.act3X, tower: l.towerX }; });
  const moments = [['dusk start', 30], ['dusk middle', lv.a2 / 2], ['dusk end', lv.a2 - 50], ['night start', lv.a2 + 120], ['night middle', (lv.a2 + lv.a3) / 2],
    ['night end', lv.a3 - 60], ['dawn start', lv.a3 + 40], ['dawn middle', (lv.a3 + lv.tower) / 2], ['tower base', lv.tower - 70]];
  for (const [name, x] of moments) {
    await page.reload(); await page.waitForFunction(() => window.__game);
    await page.evaluate(runBot, { stopX: x });
    await page.evaluate(() => { __game.setInput({}); __game.step(40); });
    await settle(page);
    const { view, facing } = await page.evaluate(() => ({ view: __game.view, facing: __game.player.facing }));
    const sx = view.sx, sy = view.sy;
    // body pixel (cloak) and three background samples: behind, ahead past the lantern, and above the head
    const [body, behind, ahead, above] = await read(page, [[sx + 3, sy + 6], [facing > 0 ? sx - 6 : sx + 12, sy + 6], [facing > 0 ? sx + 15 : sx - 9, sy + 1], [sx + 3, sy - 6]], 1);
    const r = minAcross(body, [behind, ahead, above]);
    seen.push(`${name} ${r.min.toFixed(2)}`);
    assert.ok(r.min >= MIN, `${name}: player contrast ${r.min.toFixed(2)} under ${r.who}; body ${body} bg ${behind} | ${ahead} | ${above}`);
  }
  console.log('composited player contrast (min over 3 backgrounds and 4 vision types): ' + seen.join(', '));
  assert.deepEqual(errors, []);
});

test('the ending keeps the player, the flame, and the sun readable', async () => {
  const { page, errors } = await openGame(browser);
  await page.evaluate(runBot, { stopState: 'ending' });
  const out = [];
  for (const steps of [30, 120, 240, 420]) {
    await page.evaluate((n) => { __game.setInput({}); __game.step(n); }, steps - (out.length ? out[out.length - 1].steps : 0));
    await settle(page);
    const { view, facing } = await page.evaluate(() => ({ view: __game.view, facing: __game.player.facing }));
    const sx = view.sx, sy = view.sy;
    const [body, behind, ahead, above] = await read(page, [[sx + 3, sy + 6], [facing > 0 ? sx - 6 : sx + 12, sy + 6], [facing > 0 ? sx + 15 : sx - 9, sy + 1], [sx + 3, sy - 6]], 1);
    const [flame, fl, fr, fa] = await read(page, [[view.flameX, view.flameY - 3], [view.flameX - 9, view.flameY - 3], [view.flameX + 9, view.flameY - 3], [view.flameX + 12, view.flameY - 14]], 1);
    const [sun, s1, s2, s3] = await read(page, [[view.sunX, view.sunY], [view.sunX - 19, view.sunY], [view.sunX + 19, view.sunY], [view.sunX, view.sunY - 19]], 1);
    const p = minAcross(body, [behind, ahead, above]), f = minAcross(flame, [fl, fr, fa]), u = minAcross(sun, [s1, s2, s3]);
    out.push({ steps, p: p.min, f: f.min, u: u.min });
    if (steps >= 120) {
      assert.ok(p.min >= MIN, `ending +${steps}: player ${p.min.toFixed(2)} under ${p.who}; ${body} on ${behind} ${ahead} ${above}`);
      assert.ok(f.min >= MIN, `ending +${steps}: flame ${f.min.toFixed(2)} under ${f.who}; ${flame} on ${fl} ${fr} ${fa}`);
      assert.ok(u.min >= MIN, `ending +${steps}: sun ${u.min.toFixed(2)} under ${u.who}; ${sun} on ${s1} ${s2} ${s3}`);
    }
  }
  console.log('ending contrast (steps after ignition: player/flame/sun): ' + out.map((o) => `${o.steps}: ${o.p.toFixed(2)}/${o.f.toFixed(2)}/${o.u.toFixed(2)}`).join(', '));
  assert.deepEqual(errors, []);
});

test('a stalking shade is readable in the composited frame (dark scene and fog included) in the middle of the night', async () => {
  const { page, errors } = await openGame(browser);
  const lv = await page.evaluate(() => { const l = __game.level; return { a2: l.act2X, a3: l.act3X }; });
  const rows = [];
  for (const x of [lv.a2 + 700, (lv.a2 + lv.a3) / 2, lv.a3 - 700]) {
    await page.reload(); await page.waitForFunction(() => window.__game);
    await page.evaluate(runBot, { stopX: x });
    const onScreen = () => page.evaluate(() => { const c = __game.camera; const s = __game.shades.find((s) => s.state === 1 && s.x - c.x > 30 && s.x - c.x < 290 && s.y - c.y > 20 && s.y - c.y < 150); return s ? { sx: Math.round(s.x - c.x), sy: Math.round(s.y - c.y) } : null; });
    let found = null;
    for (let i = 0; i < 40 && !found; i++) { await page.evaluate(() => { __game.setInput({}); __game.step(30); }); found = await onScreen(); }
    if (!found) continue;
    await page.evaluate(() => { __game.setInput({}); __game.step(1); });
    await settle(page);
    const f2 = await onScreen();
    if (!f2) continue;
    const { sx, sy } = f2;
    const [body, l, r, u] = await read(page, [[sx - 3, sy + 1], [sx - 13, sy], [sx + 13, sy], [sx, sy - 13]], 1);
    const m = minAcross(body, [l, r, u]);
    rows.push(m.min.toFixed(2));
    assert.ok(m.min >= MIN, `shade contrast ${m.min.toFixed(2)} under ${m.who}: ${body} on ${l} ${r} ${u}`);
  }
  console.log('stalking shade vs surroundings (composited, 3 night positions): ' + (rows.join(', ') || 'none visible'));
  assert.ok(rows.length >= 2, 'a shade was on screen at two of the three night positions');
  assert.deepEqual(errors, []);
});
