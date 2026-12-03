// H21 H27 H24 logic: kinds, next unseen, topic tags, wall-clock timers, session results, calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadFH, root, at } from './helpers.mjs';

const FH = loadFH();
const P = FH.practice;
const readBank = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src', 'bank', f), 'utf8'));
const bank = { poems: readBank('english-poems.json'), prose: readBank('english-prose.json'), cases: readBank('ds-cases.json') };
// A repeatable random source (linear congruential), standing in for Math.random.
function rng(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

function drawAll(kindId, n, rnd) {
  let used = [], out = [];
  for (let i = 0; i < n; i++) {
    const d = P.draw(kindId, used, bank, rnd);
    const s = { itemIds: d.itemIds, resets: d.resets };
    used = P.markShown(used, s, bank);
    out.push({ ids: d.itemIds, resets: d.resets, used: used.slice() });
  }
  return out;
}

test('H27 next unseen: poems never repeat until all 15 are used, then the bank says so and a new cycle starts', () => {
  assert.equal(bank.poems.length, 15);
  const runs = drawAll('poem', 31, rng(7));
  const first = runs.slice(0, 15).map((r) => r.ids[0]);
  assert.equal(new Set(first).size, 15, 'all 15 distinct in the first cycle');
  assert.ok(runs.slice(0, 15).every((r) => r.resets.length === 0));
  assert.deepEqual(runs[14].used.sort(), bank.poems.map((p) => p.id).sort());
  assert.deepEqual(runs[15].resets, ['poems'], 'the 16th draw reports the exhausted bank');
  assert.deepEqual(runs[15].used, [runs[15].ids[0]], 'the new cycle starts with one used item');
  const second = runs.slice(15, 30).map((r) => r.ids[0]);
  assert.equal(new Set(second).size, 15, 'all 15 distinct in the second cycle');
  assert.deepEqual(runs[30].resets, ['poems']);
});

test('H27 every kind draws the whole bank without a repeat; extremes of the random source are safe', () => {
  const cases = [['prose', 15, 1, 15], ['p1set', 15, 2, 15], ['ds-p1', 10, 1, 10], ['ds-p2', 10, 1, 10], ['ds-p1full', 5, 2, 10]];
  for (const [kind, draws, per, unique] of cases) {
    for (const rnd of [rng(1), rng(99), () => 0, () => 0.999999999]) {
      const runs = drawAll(kind, draws + 1, rnd);
      const ids = runs.slice(0, draws).flatMap((r) => r.ids);
      assert.equal(ids.length, draws * per, kind);
      if (kind === 'p1set') {
        assert.equal(new Set(ids.filter((i) => i.startsWith('EP'))).size, 15, 'poems distinct');
        assert.equal(new Set(ids.filter((i) => i.startsWith('ER'))).size, 15, 'prose distinct');
        runs.forEach((r) => { assert.match(r.ids[0], /^EP/); assert.match(r.ids[1], /^ER/); });
      } else assert.equal(new Set(ids).size, unique, kind + ' covers every item exactly once');
      assert.ok(runs.slice(0, draws).every((r) => r.resets.length === 0), kind + ' no early reset');
      assert.ok(runs[draws].resets.length > 0, kind + ' says exhausted on the next draw');
    }
  }
  // Digital Societies kinds only ever draw the right shape of set.
  assert.ok(drawAll('ds-p2', 10, rng(3)).every((r) => bank.cases.find((c) => c.id === r.ids[0]).paper === 'p2'));
  assert.ok(drawAll('ds-p1full', 5, rng(3)).every((r) => r.ids.every((id) => bank.cases.find((c) => c.id === id).paper === 'p1') && r.ids[0] !== r.ids[1]));
});

test('H27 used is shared: a poem used on its own is not drawn again inside a Paper 1 set; one unused item left is still used first', () => {
  let used = bank.poems.slice(0, 14).map((p) => p.id);
  const d = P.draw('p1set', used, bank, rng(5));
  assert.equal(d.itemIds[0], bank.poems[14].id);
  assert.deepEqual(d.resets, []);
  // Full Paper 1 with only one unused Paper 1 set left: it is used, the second comes from a new cycle.
  const p1 = bank.cases.filter((c) => c.paper === 'p1').map((c) => c.id);
  const d2 = P.draw('ds-p1full', p1.slice(0, 9), bank, rng(5));
  assert.equal(d2.itemIds[0], p1[9]); assert.notEqual(d2.itemIds[1], p1[9]); assert.deepEqual(d2.resets, ['dsP1']);
  used = P.markShown(p1.slice(0, 9), { itemIds: d2.itemIds, resets: d2.resets }, bank);
  assert.deepEqual(used.sort(), d2.itemIds.slice().sort());
  assert.deepEqual(P.counts('ds-p1full', used, bank), { unused: 8, total: 10 });
});

test('H21 kinds and lengths: full paper minutes come from the exam calendar', () => {
  assert.deepEqual(P.kindsFor('eng-lit-hl').map((k) => k.id), ['poem', 'prose', 'p1set']);
  assert.deepEqual(P.kindsFor('ds-sl').map((k) => k.id), ['ds-p1', 'ds-p2', 'ds-p1full']);
  assert.equal(P.fullMinutes('p1set'), 135);
  assert.equal(P.fullMinutes('ds-p2'), 75);
  assert.equal(P.fullMinutes('ds-p1full'), 90);
  assert.equal(P.fullMinutes('poem'), null);
  assert.equal(P.fullMinutes('ds-p1'), null);
});

test('H21 topic tags: English forms map to topics.json ids; Digital Societies uses its own topic ids', () => {
  const ids = new Set(FH.data.topics['eng-lit-hl'].topics.map((t) => t.id));
  for (const it of bank.poems.concat(bank.prose)) {
    const t = P.topicsOf(it);
    assert.equal(t.length, 1, it.id);
    assert.ok(ids.has(t[0]), it.id + ' maps into topics.json');
    assert.equal(FH.data.topics['eng-lit-hl'].topics.find((x) => x.id === t[0]).name.includes(it.form === 'Poetry' ? 'Poetry' : it.form === 'Prose fiction' ? 'fiction' : 'non-fiction'), true);
  }
  assert.deepEqual(P.topicsOf(bank.poems[0]), ['F2']);
  const dsIds = new Set(FH.data.topics['ds-sl'].topics.map((t) => t.id));
  for (const c of bank.cases) { assert.ok(P.topicsOf(c).length > 0); P.topicsOf(c).forEach((t) => assert.ok(dsIds.has(t), c.id + ' ' + t)); }
  // A Paper 1 set carries both forms.
  const s = FH.store.defaults(at('2026-11-20'));
  const sess = P.newSession(s, 'p1set', [bank.poems[0].id, bank.prose[0].id], [], at('2026-11-20'), bank);
  assert.deepEqual(sess.topics, ['F2', FH.practice.topicsOf(bank.prose[0])[0]]);
});

test('H24 session defaults: timed chunk in Phase 1, full paper from Phase 2; criteria per kind', () => {
  const s = FH.store.defaults(at('2026-11-20'));
  const a = P.newSession(s, 'p1set', [bank.poems[0].id, bank.prose[0].id], [], at('2026-11-20'), bank);
  assert.equal(a.mode, 'chunk'); assert.equal(a.step, 'target'); assert.equal(a.writeMinutes, 20); assert.equal(a.planMinutes, 5);
  const b = P.newSession(s, 'p1set', [bank.poems[0].id, bank.prose[0].id], [], at('2027-02-10'), bank);
  assert.equal(b.mode, 'full'); assert.equal(P.writeMinutes(b), 135);
  assert.equal(P.newSession(s, 'poem', [bank.poems[0].id], [], at('2027-02-10'), bank).mode, 'chunk', 'no full paper for a single poem');
  assert.deepEqual(P.criteriaFor(s, 'eng-lit-hl', 'poem').map((c) => c.id), ['P1-A', 'P1-B', 'P1-C', 'P1-D']);
  assert.deepEqual(P.criteriaFor(s, 'ds-sl', 'ds-p1').map((c) => c.id), ['P1-a', 'P1-b', 'P1-c']);
  assert.deepEqual(P.criteriaFor(s, 'ds-sl', 'ds-p2').map((c) => c.id), ['P2-Q1', 'P2-Q2', 'P2-Q3', 'P2-Q4']);
  // 8 results for a Paper 1 set (two texts), 6 for a full Digital Societies Paper 1.
  assert.equal(P.buildResults(a, P.criteriaFor(s, 'eng-lit-hl', 'p1set'), bank).length, 8);
  const full = P.newSession(s, 'ds-p1full', ['DS11', 'DS12'], [], at('2026-11-20'), bank);
  assert.equal(P.buildResults(full, P.criteriaFor(s, 'ds-sl', 'ds-p1full'), bank).length, 6);
});

test('H24 timers use end times: sleeping or background time cannot change them; pause and resume', () => {
  const t0 = at('2026-11-20', 10, 0);
  let t = P.timerStart(20, t0);
  assert.equal(t.endAt, t0 + 20 * 60000);
  assert.equal(P.timeLeft(t, t0 + 7 * 60000 + 500), 12 * 60000 + 59500);
  // The phone sleeps for 45 minutes: no tick ever ran, yet the time is simply over.
  assert.equal(P.timeLeft(t, t0 + 45 * 60000), 0);
  assert.equal(P.fmt(P.timeLeft(t, t0 + 7 * 60000 + 500)), '13:00');
  assert.equal(P.fmt(19 * 60000 + 1), '19:01'); assert.equal(P.fmt(0), '0:00'); assert.equal(P.fmt(-5), '0:00');
  // Pause at 5 minutes in, wait 10 minutes, resume: 15 minutes are still left.
  const p = P.pause(t, t0 + 5 * 60000);
  assert.equal(P.isPaused(p), true); assert.equal(P.timeLeft(p, t0 + 15 * 60000), 15 * 60000);
  const r = P.resume(p, t0 + 15 * 60000);
  assert.equal(P.isPaused(r), false); assert.equal(r.endAt, t0 + 30 * 60000); assert.equal(P.timeLeft(r, t0 + 16 * 60000), 14 * 60000);
});

test('H24 self-scores: complete only when every field is a whole number in range', () => {
  const s = { results: [{ self: 3, max: 5 }, { self: null, max: 5 }] };
  assert.equal(P.selfComplete(s), false);
  s.results[1].self = 5; assert.equal(P.selfComplete(s), true);
  s.results[1].self = 6; assert.equal(P.selfComplete(s), false);
  s.results[1].self = 2.5; assert.equal(P.selfComplete(s), false);
  assert.equal(P.selfComplete({ results: [] }), false);
  assert.equal(P.readScore('3', 5), 3); assert.equal(P.readScore('0', 5), 0); assert.equal(P.readScore('', 5), null);
  assert.equal(P.readScore('6', 5), null); assert.equal(P.readScore('-1', 5), null); assert.equal(P.readScore('2.5', 5), null);
});

test('H24 check questions exist for every default criterion id (2 or 3 each) and have no model answers', () => {
  const all = [].concat(FH.config.defaultCriteria['eng-lit-hl'], FH.config.defaultCriteria['ds-sl']);
  for (const c of all) {
    const q = P.checksFor(c.id);
    assert.ok(q.length >= 2 && q.length <= 3, c.id);
    q.forEach((x) => { assert.ok(x.endsWith('?'), x); assert.ok(!/—|--/.test(x)); });
  }
  assert.equal(P.checksFor('custom-id').length, 2);
});

test('H26 calibration: self, examiner and gap per criterion over time; a Paper 1 set gives two points per criterion', () => {
  const s = FH.store.defaults(at('2026-11-20'));
  const r = (c, item, self, exam) => ({ criterionId: c, itemId: item, topics: ['F2'], self, exam, max: 5 });
  // Session 1 (older): P1-A self 4 exam 3 (gap +1); P1-B self 2 exam 2 (gap 0).
  s.practiceSessions.push({ id: 'a', classId: 'eng-lit-hl', startedAt: 1, markedAt: 1, results: [r('P1-A', 'EP01', 4, 3), r('P1-B', 'EP01', 2, 2)] });
  // Session 2 (a Paper 1 set, two texts): P1-A self 5 exam 3 (+2) and self 3 exam 4 (-1).
  s.practiceSessions.push({ id: 'b', classId: 'eng-lit-hl', startedAt: 2, markedAt: 2, results: [r('P1-A', 'EP02', 5, 3), r('P1-A', 'ER02', 3, 4)] });
  // A session with no examiner score yet is not in the tracker.
  s.practiceSessions.push({ id: 'c', classId: 'eng-lit-hl', startedAt: 3, markedAt: 3, results: [r('P1-C', 'EP03', 4, null)] });
  const rows = P.calibration(s, 'eng-lit-hl');
  assert.deepEqual(rows.map((x) => x.criterionId), ['P1-A', 'P1-B']);
  const a = rows[0];
  assert.equal(a.points.length, 3);
  assert.deepEqual(a.points.map((p) => [p.self, p.exam, p.gap]), [[4, 3, 1], [5, 3, 2], [3, 4, -1]]);
  assert.ok(Math.abs(a.avgGap - 2 / 3) < 1e-9);       // (1 + 2 - 1) / 3
  assert.equal(rows[1].avgGap, 0);
  assert.match(P.pattern(rows), /^You overestimate P1-A most \(average gap \+0\.7\)/);
  assert.match(P.pattern([rows[1]]), /within half a mark/);
  assert.match(P.pattern([]), /nothing to compare/);
});
