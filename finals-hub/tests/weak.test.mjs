// H18 to H20: weakness formula (hand-computed), rows, heatmap cells, next actions, session builder block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFH, at } from './helpers.mjs';

const FH = loadFH();
const W = FH.weak;
const DAY = 86400000;
const NOW = at('2026-11-20', 12);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, (msg || '') + ' expected ' + b + ' got ' + a);

function store() { return FH.store.defaults(NOW); }
let n = 0;
function err(o) {
  return Object.assign({ id: 'e' + (++n), classId: 'chem-hl', topic: 'S1.1', source: 'Past paper', questionRef: 'Q1', marksLost: 1,
    cause: 'careless', fix: 'f', cardQ: '', cardA: '', cardId: null, createdAt: NOW, resolved: false, resolvedAt: null, redos: [] }, o);
}
function card(o) {
  return Object.assign({ id: 'c' + (++n), classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'q', a: 'a' }, createdAt: NOW,
    step: 0, due: NOW, lapses: 0, reviews: 0, agains: 0, passed: false, relearn: false, lastReviewed: null, reviewDays: [] }, o);
}
function session(o) {
  return Object.assign({ id: 's' + (++n), classId: 'eng-lit-hl', startedAt: NOW, markedAt: NOW, results: [] }, o);
}
const res = (criterionId, topics, max, o) => Object.assign({ criterionId, itemId: 'EP01', topics, self: null, exam: null, max }, o);

test('H18 errors only, two ages: 4 marks at 30 days and 6 marks at 60 days', () => {
  const s = store();
  // 4 x 0.5^(30/30) = 4 x 0.5  = 2
  // 6 x 0.5^(60/30) = 6 x 0.25 = 1.5      sum = 3.5, E = min(1, 3.5 / 10) = 0.35
  // Score = 100 x (0.5 x 0.35) / 0.5 = 35 (only E has data, so its weight cancels)
  s.errors.push(err({ marksLost: 4, createdAt: NOW - 30 * DAY }), err({ marksLost: 6, createdAt: NOW - 60 * DAY }));
  const t = W.topicScore(s, 'chem-hl', 'S1.1', NOW);
  near(t.parts.E.sum, 3.5); near(t.parts.E.value, 0.35); near(t.score, 35);
  assert.equal(t.parts.C, null); assert.equal(t.parts.P, null);
  // Error weight is capped: 30 marks today give sum 30, E = min(1, 3) = 1, score 100.
  s.errors.push(err({ marksLost: 30 }));
  near(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, 100);
});

test('H18 errors fixed count at half weight', () => {
  const s = store();
  // fixed, 8 marks today: 8 x 1 x 0.5 = 4, E = 0.4, score 40
  s.errors.push(err({ marksLost: 8, resolved: true }));
  near(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, 40);
  // add open 2 marks today (2) and fixed 4 marks at 30 days (4 x 0.5 x 0.5 = 1): the first one stays 4.
  // sum = 4 + 2 + 1 = 7, E = 0.7, score 70
  s.errors.push(err({ marksLost: 2 }), err({ marksLost: 4, resolved: true, createdAt: NOW - 30 * DAY }));
  near(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, 70);
});

test('H18 cards only: nothing below 5 reviews, then (againRate + lapseRate) / 2', () => {
  const s = store();
  s.cards.push(card({ reviews: 2, agains: 2 }), card({ reviews: 2, agains: 1, lapses: 1 }));
  // 4 reviews: below the threshold, so no card part and no score at all.
  let t = W.topicScore(s, 'chem-hl', 'S1.1', NOW);
  assert.equal(t.parts.C, null); assert.equal(t.score, null); assert.equal(t.cardCount, 2);
  // 5 reviews, 2 Again, 1 lapse: againRate 2/5 = 0.4, lapseRate 1/5 = 0.2, C = 0.3, score = 30
  s.cards[1].reviews = 3; s.cards[0].agains = 1;
  t = W.topicScore(s, 'chem-hl', 'S1.1', NOW);
  near(t.parts.C.value, 0.3); near(t.score, 30);
  // 10 reviews, 3 Again, 1 lapse: 0.3 and 0.1, C = 0.2, score 20
  s.cards[0].reviews = 7; s.cards[0].agains = 2; s.cards[1].agains = 1;
  near(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, 20);
});

test('H18 all three sources combined with weights 0.5, 0.3, 0.2', () => {
  const s = store();
  s.errors.push(err({ marksLost: 5 }));                       // today: sum 5, E = 0.5
  s.cards.push(card({ reviews: 10, agains: 5, lapses: 3 }));  // againRate 0.5, lapseRate 0.3, C = 0.4
  s.practiceSessions.push(session({ classId: 'chem-hl', results: [   // exam 3/5 and 2/5: 5 of 10, P = 1 - 0.5 = 0.5
    res('P1-A', ['S1.1'], 5, { exam: 3 }), res('P1-B', ['S1.1'], 5, { exam: 2 })] }));
  // Score = 100 x (0.5 x 0.5 + 0.3 x 0.4 + 0.2 x 0.5) / (0.5 + 0.3 + 0.2) = 100 x (0.25 + 0.12 + 0.10) = 47
  const t = W.topicScore(s, 'chem-hl', 'S1.1', NOW);
  near(t.score, 47);
  // Only E and C: 100 x (0.25 + 0.12) / 0.8 = 46.25
  s.practiceSessions = [];
  near(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, 46.25);
});

test('H18 practice part: last 5 marked sessions, examiner score first, self-score otherwise', () => {
  const s = store();
  // Newest first: fractions 2/10, 4/10, 6/10, 8/10, 10/10 and an older session 0/10 that must be ignored.
  [[6, 2, 'exam'], [5, 4, 'exam'], [4, 6, 'exam'], [3, 8, 'self'], [2, 10, 'exam'], [1, 0, 'exam']].forEach(([t, got, kind]) => {
    const r = res('P1-A', ['F2'], 10, kind === 'exam' ? { exam: got } : { self: got });
    s.practiceSessions.push(session({ startedAt: t, markedAt: t, results: [r] }));
  });
  // average = (0.2 + 0.4 + 0.6 + 0.8 + 1.0) / 5 = 0.6, P = 0.4, score = 100 x (0.2 x 0.4) / 0.2 = 40
  const p = W.practicePart(s, 'eng-lit-hl', 'F2');
  near(p.value, 0.4); assert.equal(p.sessions, 5); assert.equal(p.usedSelf, true);
  near(W.topicScore(s, 'eng-lit-hl', 'F2', NOW).score, 40);
  // A self-score and an examiner score on the same result: the examiner score wins (1 of 10, not 9).
  assert.deepEqual(W.resultScore({ self: 9, exam: 1 }), { value: 1, self: false });
  // A session that has no scores is not marked and does not count.
  s.practiceSessions.push(session({ startedAt: 7, markedAt: 7, results: [res('P1-A', ['F2'], 10)] }));
  assert.equal(W.practicePart(s, 'eng-lit-hl', 'F2').sessions, 5);
});

test('H18 criterion row: P_criterion over marked sessions, a Paper 1 set counts as two texts', () => {
  const s = store();
  // Session X (a Paper 1 set): P1-B scored 4/5 and 2/5, averaged inside the session = 0.6.
  s.practiceSessions.push(session({ startedAt: 2, markedAt: 2, results: [
    res('P1-B', ['F2'], 5, { exam: 4 }), res('P1-B', ['F3'], 5, { exam: 2 }), res('P1-A', ['F2'], 5, { exam: 5 })] }));
  // Session Y: P1-B self-score 1/5 = 0.2 (no examiner score).
  s.practiceSessions.push(session({ startedAt: 1, markedAt: 1, results: [res('P1-B', ['F2'], 5, { self: 1 })] }));
  // average = (0.6 + 0.2) / 2 = 0.4, P_criterion = 0.6, row score 60. P1-A: 5/5, so 0.
  near(W.criterionPart(s, 'eng-lit-hl', 'P1-B').value, 0.6);
  const rows = W.criterionRows(s, 'eng-lit-hl', NOW);
  near(rows.find((r) => r.key === 'P1-B').score, 60); near(rows.find((r) => r.key === 'P1-A').score, 0);
  assert.equal(rows.find((r) => r.key === 'P1-C').score, null);
  assert.equal(rows.find((r) => r.key === 'P1-B').action, 'Timed chunk on criterion P1-B');
  assert.equal(rows.length, 4, 'English uses the four Paper 1 criteria');
  // Suggested target: the highest P_criterion.
  assert.equal(W.suggestTarget(s, 'eng-lit-hl').id, 'P1-B');
});

test('H18 no data gives no score; with no marked sessions the target rotates from the last target', () => {
  const s = store();
  assert.equal(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, null);
  s.cards.push(card({ reviews: 0 }));
  assert.equal(W.topicScore(s, 'chem-hl', 'S1.1', NOW).score, null);
  assert.deepEqual(W.ranked(s, 'chem-hl', NOW), []);
  assert.equal(W.suggestTarget(s, 'eng-lit-hl').id, 'P1-A');             // nothing yet: first criterion
  s.rewrites.push({ id: 'r1', classId: 'eng-lit-hl', criterionId: 'P1-B', createdAt: 100 });
  assert.equal(W.suggestTarget(s, 'eng-lit-hl').id, 'P1-C');
  s.rewrites.push({ id: 'r2', classId: 'eng-lit-hl', criterionId: 'P1-D', createdAt: 200 });
  assert.equal(W.suggestTarget(s, 'eng-lit-hl').id, 'P1-A');             // wraps around
  assert.equal(W.suggestTarget(s, 'ds-sl').id, 'P1-a');
});

test('H19 next action: first match wins; ranking and heatmap cells', () => {
  const s = store();
  s.errors.push(err({ topic: 'S1.1', marksLost: 3 }), err({ topic: 'S1.1', marksLost: 2 }), err({ topic: 'S1.1', marksLost: 1 }));
  s.errors.push(err({ topic: 'S1.2', marksLost: 2, resolved: true }));
  for (let i = 0; i < 6; i++) s.cards.push(card({ topic: 'S1.3', reviews: 10, agains: 6, lapses: 2 }));
  s.cards.push(card({ topic: 'S1.4', reviews: 5, agains: 1 }), card({ topic: 'S1.4', reviews: 5, agains: 0 }));
  const rows = W.topicRows(s, 'chem-hl', NOW);
  const get = (k) => rows.find((r) => r.key === k);
  assert.equal(get('S1.1').action, 'Redo 2 logged errors');       // 3 unresolved: N is capped at 2
  s.errors.splice(1, 2);
  assert.equal(W.topicRows(s, 'chem-hl', NOW).find((r) => r.key === 'S1.1').action, 'Redo 1 logged error');
  assert.equal(get('S1.2').action, 'Make 6 cards');                // fixed error, no cards: 6 - 0
  assert.equal(get('S1.3').action, 'Review due cards');            // 6 cards, no open errors
  assert.equal(get('S1.4').action, 'Make 4 cards');                // 2 cards: 6 - 2
  // S1.3: againRate 360/... = 6 of 10 per card, so 36 / 60 = 0.6; lapseRate 12/60 = 0.2; C = 0.4; score 40
  near(get('S1.3').score, 40);
  assert.equal(get('S1.5').score, null);                           // guide topic with no data: "no data" cell
  const top = W.ranked(s, 'chem-hl', NOW, 5);
  assert.deepEqual(top.map((r) => r.key).sort(), ['S1.1', 'S1.2', 'S1.3', 'S1.4']);
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].score >= top[i].score, 'highest first');
  assert.ok(top.length <= 5);
  // The heatmap lists every guide topic plus the student's own free-text topics.
  s.errors.push(err({ topic: 'My own topic', marksLost: 1 }));
  const keys = W.topicRows(s, 'chem-hl', NOW).map((r) => r.key);
  assert.equal(keys.length, FH.util.topicsFor('chem-hl').length + 1);
  assert.ok(keys.includes('My own topic'));
});

test('H18 ranking: a class with more than 5 scored topics returns exactly five, highest first', () => {
  const s = store();
  ['S1.1', 'S1.2', 'S1.3', 'S1.4', 'S2.1', 'S2.2', 'S2.3'].forEach((t, i) => s.errors.push(err({ topic: t, marksLost: i + 1 })));
  const top = W.ranked(s, 'chem-hl', NOW, 5);
  assert.deepEqual(top.map((r) => r.key), ['S2.3', 'S2.2', 'S2.1', 'S1.4', 'S1.3']);
  near(top[0].score, 70); near(top[4].score, 30);
});

const LINES = [/^SESSION BUILDER BLOCK$/, /^Class: /, /^Content to study, weakest first:$/, /^1\. /, /^2\. /, /^3\. /, /^Errors to redo first \(1 or 2\):$/];

test('H20 block format for a hand-built review-heavy class', () => {
  const s = store();
  s.errors.push(err({ topic: 'S1.1', marksLost: 4, source: 'Past paper', questionRef: '2023 May P2 Q4b', cause: 'content gap', fix: 'Learn the mole ratio first' }),
    err({ topic: 'S1.2', marksLost: 2, cause: 'careless', questionRef: 'Q2', source: 'Mock', fix: 'Check units' }));
  // S1.1: 4 marks today, E = 0.4, score 40. S1.2: 2 marks, E = 0.2, score 20.
  const text = W.sessionBlock(s, 'chem-hl', NOW);
  assert.equal(text, [
    'SESSION BUILDER BLOCK',
    'Class: Chemistry HL (Review-heavy)',
    'Content to study, weakest first:',
    '1. Structure 1.1 Introduction to the particulate nature of matter (weakness 40/100)',
    '2. Structure 1.2 The nuclear atom (weakness 20/100)',
    '3. none logged yet',
    'Errors to redo first (1 or 2):',
    '- Past paper 2023 May P2 Q4b, Structure 1.1 Introduction to the particulate nature of matter: lost 4 marks, cause content gap. Fix: Learn the mole ratio first',
    '- Mock Q2, Structure 1.2 The nuclear atom: lost 2 marks, cause careless. Fix: Check units',
    'Marks lost by cause: content gap 4, wrong method 0, careless 2, misread 0'].join('\n'));
});

test('H20 empty store: same lines for all five classes, practice-heavy adds the target line', () => {
  const s = store();
  for (const c of FH.config.classes) {
    const text = W.sessionBlock(s, c.id, NOW), lines = text.split('\n');
    LINES.forEach((re, i) => assert.match(lines[i], re, c.id + ' line ' + i));
    assert.equal(lines[1], 'Class: ' + c.label + ' (' + FH.config.typeLabels[c.type] + ')');
    assert.deepEqual(lines.slice(3, 6), ['1. none logged yet', '2. none logged yet', '3. none logged yet']);
    assert.equal(lines[7], '- none logged yet');
    assert.equal(lines[8], 'Marks lost by cause: none logged yet');
    if (c.type === 'practice') assert.match(lines[9], /^Suggested target criterion: P1-[aA] /); else assert.equal(lines.length, 9);
    assert.ok(W.wordCount(text) < 250);
    assert.ok(!/—|--/.test(text));
  }
});

test('H20 worst case: long topics, fixes, causes, many errors stay under 250 words', () => {
  const s = store();
  const long = 'word '.repeat(80).trim();
  s.settings.causes = ['a very long cause name '.repeat(5), 'wrong method', 'x ' .repeat(30).trim(), 'misread'];
  for (const c of FH.config.classes) {
    for (let i = 0; i < 40; i++) {
      s.errors.push(err({ classId: c.id, topic: 'Own topic ' + i + ' ' + long, marksLost: 1 + (i % 9), source: 'Claude-written practice',
        questionRef: long, cause: s.settings.causes[i % 4], fix: long, createdAt: NOW - i * DAY }));
    }
  }
  for (const c of FH.config.classes) {
    const text = W.sessionBlock(s, c.id, NOW);
    assert.ok(W.wordCount(text) < 250, c.id + ' has ' + W.wordCount(text) + ' words');
    assert.equal(text.split('\n').filter((l) => /^- /.test(l)).length, 2);
    assert.match(text, /\.\.\./);
  }
  // Practice-heavy with long criterion names too.
  s.settings.criteria['ds-sl'][0].name = long;
  assert.ok(W.wordCount(W.sessionBlock(s, 'ds-sl', NOW)) < 250);
});

test('H20 practice-heavy block suggests the weakest criterion', () => {
  const s = store();
  s.practiceSessions.push(session({ results: [res('P1-C', ['F2'], 5, { exam: 1 }), res('P1-A', ['F2'], 5, { exam: 4 })] }));
  const lines = W.sessionBlock(s, 'eng-lit-hl', NOW).split('\n');
  assert.equal(lines[9], 'Suggested target criterion: P1-C Paper 1 C: Focus and organization');
});

test('F17 session block: at most 6 causes by marks lost plus "other n", no identical stubs, under 250 words', () => {
  const s = store();
  const long = 'cause number ' + 'x'.repeat(40);
  s.settings.causes = FH.config.defaultCauses.slice();
  for (let i = 0; i < 120; i++) s.settings.causes.push(long + ' ' + i);
  for (let i = 0; i < 120; i++) {
    s.errors.push(err({ classId: 'chem-hl', topic: 'S1.1', marksLost: 1 + (i % 5), cause: long + ' ' + i, fix: 'f', createdAt: NOW - i * DAY }));
  }
  const text = W.sessionBlock(s, 'chem-hl', NOW);
  const line = text.split('\n').find((l) => l.startsWith('Marks lost by cause: '));
  const parts = line.slice('Marks lost by cause: '.length).split(', ');
  assert.equal(parts.length, 7);
  assert.match(parts[6], /^other \d+$/);
  assert.equal(new Set(parts.slice(0, 6)).size, 6, 'no identical stubs: ' + line);
  const total = 120 * 3;   // marks 1..5 repeat evenly: 24 each, sum 24 * 15
  const shown = parts.slice(0, 6).reduce((a, p) => a + Number(p.split(' ').pop()), 0);
  assert.equal(shown + Number(parts[6].split(' ')[1]), 24 * 15);
  assert.ok(total > 0 && W.wordCount(text) < 250, W.wordCount(text) + ' words');
  // Six or fewer causes: all listed, no "other".
  const s2 = store(); s2.errors.push(err({ classId: 'chem-hl', topic: 'S1.1', marksLost: 2, cause: 'careless', createdAt: NOW }));
  assert.doesNotMatch(W.sessionBlock(s2, 'chem-hl', NOW), /other/);
});
