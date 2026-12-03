// C03: the closed form must equal the simulation over a grid of inputs.
// Tolerance: frame numbers, outcome types and the refill flag must be exactly equal.
// Speeds right after the jump within 1e-3 px/s. Look-ahead speed within 1e-2 px/s and distance within 1e-2 px
// (the simulation accumulates 32-bit float rounding over up to 300 frames).
import test from 'node:test';
import assert from 'node:assert/strict';
import { M } from './load-model.mjs';

const frameTimes = ['fna', 'sixtieth'];
const subpixels = [0, 0.5, -0.5, 0.25, -0.3, 0.49, -0.49];

test('closed form equals simulation over the grid', () => {
  let cases = 0, maxLanding = 0;
  const bad = [];
  for (const frameTime of frameTimes) for (const diagonal of ['unit', 'full'])
    for (const direction of ['down-left', 'down-right', 'left', 'right']) {
      const horizontal = direction === 'left' || direction === 'right';
      for (let height = 0; height <= (horizontal ? 0 : 60); height += 1)
        for (const subpixel of (height === 0 ? [0] : subpixels))
          for (let jumpFrame = 0; jumpFrame <= 30; jumpFrame += 1) {
            const input = { height, direction, jumpFrame, frameTime, diagonal, subpixel,
              hold: ['forward', 'neutral', 'back'][(jumpFrame + height) % 3], followFrames: (jumpFrame * 7 + height * 3) % 61 };
            const r = M.compare(input);
            cases += 1;
            if (r.closed.landFrame !== null) maxLanding = Math.max(maxLanding, height);
            if (!r.ok && bad.length < 5) bad.push(JSON.stringify(input) + ' ' + r.diffs.join(','));
          }
    }
  assert.deepEqual(bad, []);
  assert.ok(cases > 100000, 'grid size ' + cases);
  assert.ok(maxLanding < 55, 'grid goes beyond the highest start that still lands: ' + maxLanding);
});

test('closed form equals simulation with freeze frames counted, pre-crouch, and odd frames', () => {
  const bad = [];
  for (const frameTime of frameTimes) for (const preDuck of [false, true]) for (const numbering of ['active', 'real'])
    for (const direction of ['down-right', 'left']) for (const height of [0, 1, 2, 3, 8, 27, 28, 29, 40, 41, 500, 100000])
      for (const jumpFrame of [null, -600, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 40, 599, 600]) {
        const input = { height, direction, jumpFrame, frameTime, preDuck, numbering, followFrames: 300 };
        const r = M.compare(input);
        if (!r.ok && bad.length < 5) bad.push(JSON.stringify(input) + ' ' + r.diffs.join(','));
      }
  assert.deepEqual(bad, []);
});

test('window formula: first = landing + 1, last = dash end, extended from max(refill, first)', () => {
  for (const frameTime of frameTimes) for (let height = 3; height <= 60; height += 1) for (const subpixel of subpixels) {
    const base = { height, direction: 'down-right', frameTime, subpixel };
    const c = M.closedForm(base);
    const good = [], ext = [];
    for (let j = 0; j <= 22; j += 1) {
      const o = M.simulate({ ...base, jumpFrame: j }).outcome;
      if (o.type === 'super_ducked') { good.push(j); if (o.dashRefilled) ext.push(j); }
    }
    if (c.window === null) { assert.deepEqual(good, [], 'no window at height ' + height); assert.ok(height > c.maxHeight); continue; }
    assert.ok(height <= c.maxHeight);
    assert.equal(c.window.first, c.landFrame + 1);
    assert.equal(good[0], c.window.first);
    assert.equal(good[good.length - 1], c.window.last);
    assert.equal(good.length, c.window.last - c.window.first + 1);
    assert.equal(ext[0], c.window.extFirst);
    assert.equal(c.window.extFirst, Math.max(c.refillTimerFrame, c.window.first));
    assert.ok(c.landRange.min <= c.landFrame && (c.landRange.max === null || c.landFrame <= c.landRange.max));
  }
});

test('headline closed-form values', () => {
  const h = M.closedForm({ height: 0, direction: 'down-right', jumpFrame: 7 });
  assert.deepEqual([h.window.first, h.window.plainLast, h.window.extFirst, h.window.last], [2, 6, 7, 11]);
  assert.equal(h.outcome.vx, 325);
  assert.equal(h.outcome.vy, -52.5);
  assert.equal(h.outcome.dashRefilled, true);
  const alt = M.closedForm({ height: 0, direction: 'down-right', frameTime: 'sixtieth' });
  assert.deepEqual([alt.window.first, alt.window.extFirst, alt.window.last], [2, 8, 12]);
  assert.equal(M.closedForm({ height: 8, direction: 'down-left', jumpFrame: 5 }).outcome.vx, -325);
});

test('verify() used by the page reports a match for typical inputs', () => {
  for (const height of [0, 8, 27, 28, 300]) for (const direction of ['down-left', 'right'])
    assert.equal(M.verify({ height, direction, jumpFrame: 7, followFrames: 20 }).ok, true);
});

test('dash floor snap: starts of 1 and 2 px behave as a grounded hyperdash for every subpixel (Player.cs 919 to 925)', () => {
  for (const frameTime of frameTimes) for (const height of [1, 2]) for (const subpixel of subpixels) for (const direction of ['down-left', 'down-right']) {
    const base = { height, direction, subpixel, frameTime };
    const c = M.closedForm(base);
    assert.equal(c.snapped, true);
    assert.equal(c.technique, 'hyperdash');
    const f1 = M.simulate({ ...base, jumpFrame: 1 }).outcome;
    assert.equal(f1.type, 'super_unducked', 'frame 1, height ' + height + ' sub ' + subpixel);
    assert.equal(Math.abs(f1.vx), 260);
    assert.equal(M.simulate({ ...base, jumpFrame: 2 }).outcome.type, 'super_ducked');
    assert.equal(c.window.first, 2);
    assert.equal(M.compare({ ...base, jumpFrame: 1 }).ok, true);
  }
  const free = M.closedForm({ height: 3, direction: 'down-right' });
  assert.equal(free.snapped, false, '3 px is not within snap range');
  assert.equal(free.landFrame, 2);
});

test('float dash length: with float(1/60) the dash lasts 10 subtractions, so the window ends on frame 12', () => {
  const s = M.simulate({ height: 0, direction: 'down-right', frameTime: 'sixtieth', jumpFrame: 12 });
  assert.equal(s.outcome.type, 'super_ducked');
  assert.equal(s.outcome.vx, 325);
  assert.equal(M.simulate({ height: 0, direction: 'down-right', frameTime: 'sixtieth', jumpFrame: 13 }).outcome.type, 'late_normal');
  assert.equal(M.closedForm({ height: 0, frameTime: 'sixtieth' }).dashEndFrame, 12);
  assert.equal(M.closedForm({ height: 0, frameTime: 'fna' }).dashEndFrame, 11);
  assert.equal(M.countdown(0.15, Math.fround(1 / 60)), 10);
  assert.equal(M.countdown(0.15, Math.fround(0.0166667)), 9);
});

test('near half-pixel boundaries the check never claims an exact match it cannot make; elsewhere it is exact', () => {
  // Subpixels chosen so that subpixel + k * fall per frame sits within 1e-7 of a half pixel (the case the verifier found).
  const a = Math.fround(Math.fround(240 * Math.SQRT1_2) * 0.0166667);
  const subs = [];
  for (let k = 1; k <= 4; k += 1) for (const d of [-1e-7, 0, 1e-7, -1e-6, 1e-6]) {
    let x = 0.5 - k * a + d; x -= Math.round(x); if (Math.abs(x) <= 0.5) subs.push(x);
  }
  let boundary = 0;
  for (const subpixel of subs) for (const height of [1, 2, 3, 4, 5, 6, 8, 11, 14]) for (let jumpFrame = 0; jumpFrame <= 13; jumpFrame += 1) {
    const r = M.compare({ height, direction: 'down-right', subpixel, jumpFrame });
    assert.equal(r.ok, true, JSON.stringify({ height, subpixel, jumpFrame }) + ' ' + r.diffs);
    if (r.approx) { boundary += 1; assert.equal(r.closed.nearBoundary, true); }
    if (!r.approx) assert.equal(r.closed.nearBoundary, false);
    const v = M.verify({ height, direction: 'down-right', subpixel, jumpFrame });
    assert.equal(v.ok, true);
  }
  assert.ok(boundary > 0, 'the boundary case was exercised');
  // the verifier's example
  const ex = M.compare({ height: 2, direction: 'down-right', subpixel: -0.328432558967041, jumpFrame: 1 });
  assert.equal(ex.ok, true);
});
