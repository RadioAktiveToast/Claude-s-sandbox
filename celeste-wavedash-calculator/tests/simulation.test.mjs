// C02: the frame-stepped simulation against cases traced by hand from Player.cs
// (research/celeste-physics.md section 7). Frames are game frames: 0 = dash input, freeze skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { M } from './load-model.mjs';

const sim = (o) => M.simulate({ direction: 'down-right', height: 0, ...o });

test('freeze skips 3 engine ticks and the dash cooldown ends on frame 12', () => {
  const s = sim({ jumpFrame: null });
  assert.equal(s.freezeTicks, 3);
  assert.equal(s.cooldownFrame, 12);
  assert.equal(s.dashEndFrame, 11);
});

test('grounded hyper: boosted jump on frames 2 to 11, dash refilled from frame 7', () => {
  for (let j = 2; j <= 11; j += 1) {
    const o = sim({ jumpFrame: j }).outcome;
    assert.equal(o.type, 'super_ducked', 'frame ' + j);
    assert.equal(o.vx, 325);
    assert.equal(o.vy, -52.5);
    assert.equal(o.dashRefilled, j >= 7, 'refill on frame ' + j);
  }
  assert.equal(sim({ jumpFrame: null }).refillFrame, 7);
  assert.equal(sim({ jumpFrame: 4 }).refillFrame, null, 'no refill once airborne');
});

test('grounded hyper edges: frame 0 ignored, frame 1 has no crouch boost, frame 12 is a normal jump', () => {
  assert.equal(sim({ jumpFrame: 0 }).outcome.type, 'ignored_dash_frame');
  const f1 = sim({ jumpFrame: 1 }).outcome;
  assert.equal(f1.type, 'super_unducked');
  assert.equal(f1.vx, 260);
  assert.equal(f1.vy, -105);
  const pre = sim({ jumpFrame: 1, preDuck: true }).outcome;
  assert.equal(pre.type, 'super_ducked');
  const late = sim({ jumpFrame: 12 }).outcome;
  assert.equal(late.type, 'late_normal');
  // 160 end speed, one frame of crouch friction (500 * 0.0166667), plus the 40 jump boost
  assert.ok(Math.abs(late.vx - (160 - 500 * 0.0166667 + 40)) < 1e-3);
  assert.equal(late.vy, -105);
});

test('slide speed is 240 * 0.7071 * 1.2 and mirrored directions mirror the speed', () => {
  const s = sim({ jumpFrame: null });
  assert.ok(Math.abs(s.slideSpeed - 240 * Math.SQRT1_2 * 1.2) < 1e-3);
  assert.equal(sim({ direction: 'down-left', jumpFrame: 7 }).outcome.vx, -325);
});

test('horizontal ground dash (contrast): 260 and -105 on frames 1 to 11', () => {
  for (let j = 1; j <= 11; j += 1) {
    const o = sim({ direction: 'right', jumpFrame: j }).outcome;
    assert.equal(o.type, 'super_unducked');
    assert.equal(o.vx, 260);
    assert.equal(o.vy, -105);
  }
  const late = sim({ direction: 'left', jumpFrame: 12 }).outcome;
  assert.ok(Math.abs(late.vx - -(160 - 400 * 0.0166667 + 40)) < 1e-3);
});

test('wavedash from 8 px: falls 2.83 px per frame (3, 6, 8 px), lands on frame 4, window 5 to 11', () => {
  // By hand: 169.7 px/s * 0.0166667 = 2.828 px per frame. Remainder 2.83 -> move 3; 5.66 -> 6 total; 8.49 -> 8 total
  // (touching the ground on frame 3 without a collision); frame 4 tries to move further and collides.
  const base = sim({ height: 8, jumpFrame: null });
  assert.equal(base.touchFrame, 3);
  assert.equal(base.landFrame, 4);
  assert.equal(base.refillFrame, 7);
  for (let j = 1; j <= 4; j += 1) assert.equal(sim({ height: 8, jumpFrame: j }).outcome.type, 'too_early', 'frame ' + j);
  for (let j = 5; j <= 11; j += 1) {
    const o = sim({ height: 8, jumpFrame: j }).outcome;
    assert.equal(o.type, 'super_ducked', 'frame ' + j);
    assert.equal(o.vx, 325);
    assert.equal(o.vy, -52.5);
    assert.equal(o.dashRefilled, j >= 7);
  }
  assert.equal(sim({ height: 8, jumpFrame: 12 }).outcome.type, 'late_normal');
});

test('wavedash from too high: the dash ends in the air and nothing is boosted', () => {
  const s = sim({ height: 60, jumpFrame: 11 });
  assert.equal(s.landFrame, null);
  assert.equal(s.endedAirborne, true);
  assert.equal(s.outcome.type, 'too_early');
  assert.equal(sim({ height: 60, jumpFrame: 14 }).outcome.type, 'out_of_scope');
});

test('real-frame numbering: frames 1 to 3 are frozen, frame 5 is game frame 2', () => {
  assert.equal(sim({ numbering: 'real', jumpFrame: 2 }).outcome.type, 'frozen');
  assert.equal(sim({ numbering: 'real', jumpFrame: 4 }).outcome.type, 'super_unducked');
  assert.equal(sim({ numbering: 'real', jumpFrame: 5 }).outcome.type, 'super_ducked');
  assert.equal(sim({ numbering: 'real', jumpFrame: 14 }).outcome.dashRefilled, true);
  assert.equal(sim({ numbering: 'real', jumpFrame: 15 }).outcome.type, 'late_normal');
});

test('alternative frame time float(1/60): refill moves to frame 8, cooldown to frame 13', () => {
  const s = sim({ frameTime: 'sixtieth', jumpFrame: null });
  assert.equal(s.refillFrame, 8);
  assert.equal(s.cooldownFrame, 13);
  assert.equal(s.freezeTicks, 3);
});

test('air friction after the jump: holding forward loses 400 * 0.65 / 60 px/s per frame', () => {
  const o = sim({ jumpFrame: 7, followFrames: 10 }).outcome;
  assert.ok(Math.abs(o.follow.vx - (325 - 10 * 400 * 0.65 * 0.0166667)) < 1e-2);
  const n = sim({ jumpFrame: 7, followFrames: 10, hold: 'neutral' }).outcome;
  assert.ok(Math.abs(n.follow.vx - (325 - 10 * 1000 * 0.65 * 0.0166667)) < 1e-2);
});

test('float(1/60): dash ends on frame 12 and a jump there is still a boosted jump', () => {
  assert.equal(sim({ frameTime: 'sixtieth', jumpFrame: 12 }).outcome.type, 'super_ducked');
  assert.equal(sim({ frameTime: 'sixtieth', jumpFrame: null }).dashEndFrame, 12);
});

test('dash floor snap: 1 or 2 px above the ground is pulled down on frame 0, frame 1 is an unducked dash jump', () => {
  for (const height of [1, 2]) for (const subpixel of [0, -0.5, 0.5]) {
    const s = sim({ height, subpixel, jumpFrame: 1 });
    assert.equal(s.outcome.type, 'super_unducked');
    assert.equal(s.outcome.vx, 260);
    assert.equal(s.outcome.vy, -105);
    assert.equal(s.touchFrame, 0);
    assert.equal(s.landFrame, null);
    assert.equal(sim({ height, subpixel, jumpFrame: 2 }).outcome.type, 'super_ducked');
    assert.equal(sim({ height, subpixel, jumpFrame: null }).refillFrame, 7);
  }
  assert.equal(sim({ height: 3, jumpFrame: 1 }).outcome.type, 'too_early', '3 px is out of snap range');
});
