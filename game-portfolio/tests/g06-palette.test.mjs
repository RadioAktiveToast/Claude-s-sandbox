// G06: colorblind-safe palette check.
// Simulates protanopia, deuteranopia, and tritanopia with the Machado, Oliveira, Fernandes (2009)
// severity 1.0 matrices on linear RGB, then requires a WCAG contrast ratio of at least
// PALETTE.minContrast (3.0, the WCAG level for non-text shapes) for every gameplay-critical pair.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './helpers.mjs';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/palette.js'), 'utf8'), sandbox);
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/level.js'), 'utf8'), sandbox);
const LTL = sandbox.window.LTL, PAL = LTL.PALETTE;

const M = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
};
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const clamp = (v) => Math.min(1, Math.max(0, v));
function luminance(rgb, m) {
  const l = rgb.map(toLin);
  const r = clamp(m[0] * l[0] + m[1] * l[1] + m[2] * l[2]), g = clamp(m[3] * l[0] + m[4] * l[1] + m[5] * l[2]), b = clamp(m[6] * l[0] + m[7] * l[1] + m[8] * l[2]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b, m) => { const x = luminance(a, m), y = luminance(b, m); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

function pairsFor(act, withHazard) {
  const out = [];
  for (const [a, b] of PAL.criticalPairs) {
    if ((a === 'hazard' || b === 'hazard') && !withHazard) continue;
    if (b === 'background') for (const k of PAL.backgroundKeys) out.push([a, k]); else out.push([a, b]);
  }
  return out;
}

test('WCAG helper matches known values', () => {
  assert.ok(Math.abs(contrast([255, 255, 255], [0, 0, 0], M.normal) - 21) < 1e-9);
  assert.ok(Math.abs(contrast([119, 119, 119], [255, 255, 255], M.normal) - 4.48) < 0.01);
});

test('palette is small and lives in one structure', () => {
  assert.equal(PAL.acts.length, 3);
  assert.equal(PAL.minContrast, 3.0);
  for (const act of PAL.acts) { for (const k of PAL.keys) assert.equal(act[k].length, 3, act.name + '.' + k); assert.ok(PAL.keys.length <= 12); }
});

test('every gameplay-critical pair keeps at least 3.0 contrast in every act under each simulation', () => {
  let min = Infinity, where = '', count = 0;
  for (const act of PAL.acts) for (const [vision, m] of Object.entries(M)) for (const [a, b] of pairsFor(act, act.hasHazard)) {
    const c = contrast(act[a], act[b], m); count++;
    if (c < min) { min = c; where = `${act.name} ${a}/${b} ${vision}`; }
    assert.ok(c >= PAL.minContrast, `${act.name} ${a} vs ${b} under ${vision}: ${c.toFixed(2)}`);
  }
  console.log(`palette: ${count} checks, minimum contrast ${min.toFixed(2)} at ${where} (required ${PAL.minContrast})`);
});

test('player and pickup stay readable through the blends between acts', () => {
  let min = Infinity;
  for (let m = 0; m <= 2.0001; m += 0.05) {
    const p = LTL.paletteAt(m);
    for (const mat of Object.values(M)) for (const who of ['player', 'pickup']) for (const k of PAL.backgroundKeys) {
      const c = contrast(p[who], p[k], mat); min = Math.min(min, c);
      assert.ok(c >= PAL.minContrast, `mood ${m.toFixed(2)} ${who} vs ${k}: ${c.toFixed(2)}`);
    }
  }
  console.log(`blends: minimum contrast ${min.toFixed(2)} across 41 mood steps`);
});

test('hazards exist only in the act whose palette is checked for hazards', () => {
  const lv = LTL.buildLevel(20261116);
  assert.ok(lv.shades.length > 5);
  for (const s of lv.shades) assert.ok(s.hx > lv.act2X && s.hx < lv.act3X, 'shade outside night at x ' + s.hx);
  assert.deepEqual(Array.from(PAL.acts, (a) => a.hasHazard), [false, true, false]);
});

test('shades that are still dissolving at the start of act 3 stay readable against the blended backgrounds', () => {
  // Shades fade for about one second after the player crosses into act 3. Measured: the mood is at most 1.07 while one is visible; the range here is wider.
  let min = Infinity, where = '';
  for (let m = 1; m <= 1.3001; m += 0.02) {
    const p = LTL.paletteAt(m);
    for (const [vision, mat] of Object.entries(M)) for (const k of PAL.backgroundKeys) {
      const c = contrast(p.hazard, p[k], mat);
      if (c < min) { min = c; where = `mood ${m.toFixed(2)} hazard/${k} ${vision}`; }
      assert.ok(c >= PAL.minContrast, `mood ${m.toFixed(2)} hazard vs ${k} under ${vision}: ${c.toFixed(2)}`);
    }
    for (const mat of Object.values(M)) assert.ok(contrast(p.pickup, p.hazard, mat) >= PAL.minContrast, 'pickup vs hazard at mood ' + m.toFixed(2));
  }
  console.log(`dissolving shades (moods 1.0 to 1.3): minimum contrast ${min.toFixed(2)} at ${where}`);
});
