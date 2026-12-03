// Unit tests for the pure logic: scheduler (H13, H17), redo queue and revisits (H10, H11), bulk and
// Anki parsers (H15, H16), CSV (H04), store round trip (H03), and the phase calculation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFH, memoryStorage, at } from './helpers.mjs';

const FH = loadFH();
const { scheduler: S, cards: K, log: L, csv: C, store: St, util: U } = FH;
const DAY = 86400000;

function seedEverything(now) {
  FH.store.load(memoryStorage(), now);
  const awkward = 'He said "no", then:\nline two; café ñ 日本 ΔH, tab\there';
  const s = FH.state;
  s.settings.theme = 'dark';
  s.settings.causes.push('ran out of time, "again"');
  s.settings.criteria['ds-sl'].push({ id: 'X-1', name: awkward, max: 7, unverified: true });
  s.settings.rubrics['eng-lit-hl'] = awkward;
  s.settings.mockEndDate = '2027-01-22';
  s.settings.cardMinutes = 15;
  s.meta.lastTopic = { 'chem-hl': 'S1.1' };
  s.meta.cardsDoneOn = '2026-11-16';
  let e = L.makeError({ classId: 'chem-hl', topic: awkward, source: 'Claude-written practice', questionRef: 'Q "4", b', marksLost: 3, cause: 'misread', fix: awkward, cardQ: awkward, cardA: 'a,b' }, now);
  e = L.recordRedo(L.recordRedo(e, 'still wrong', now + 1), 'fixed', now + 2);
  s.errors.push(e, L.makeError({ classId: 'bm-sl', topic: '1.1', marksLost: 1, cause: 'careless' }, now));
  s.rewrites.push(L.makeRewrite({ classId: 'eng-lit-hl', promptId: 'EP01', criterionId: 'P1-B', scoredLowest: awkward, changed: 'x, "y"', status: 'Rewrite done' }, now));
  s.cards.push(
    S.grade(K.make({ classId: 'chem-hl', topic: awkward, type: 'basic', fields: { q: awkward, a: 'A' } }, now), 'good', now),
    K.make({ classId: 'math-aa-hl', topic: 'T1', type: 'cloze', fields: { text: 'The derivative of sin x is {{c1::cos x}}', extra: awkward } }, now),
    K.make({ classId: 'ds-sl', topic: '3.1', type: 'example', fields: { claim: awkward, evidence: 'E', url: 'https://example.org/a?b=1,2', accessed: '2026-11-16' } }, now),
    K.make({ classId: 'eng-lit-hl', topic: 'F2', type: 'quote', fields: { work: 'W', moment: 'M', quote: awkward, note: '' } }, now));
  s.practiceSessions.push({ id: 'p1', answer: awkward, scores: { 'P1-A': { self: 3, examiner: 2 } } });
  s.bankUsed.push('EP01', 'DS02');
  s.handIns.push(now);
  s.futureKey = { kept: [1, awkward] };
  return s;
}

test('H13 scheduler: ladder, four grades, steps stop at 120 days', () => {
  assert.deepEqual(S.LADDER, [1, 3, 7, 14, 30, 60, 120]);
  const now = at('2026-11-16', 22, 30);
  const fresh = K.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Q', a: 'A' } }, now);
  assert.equal(fresh.step, null);
  const days = (card) => U.daysBetween(now, card.due);
  // New card: Hard 1 day, Good 1 day, Easy 3 days.
  assert.equal(days(S.grade(fresh, 'hard', now)), 1);
  assert.equal(days(S.grade(fresh, 'good', now)), 1);
  assert.equal(days(S.grade(fresh, 'easy', now)), 3);
  // Day intervals come due at the start of the local day.
  assert.equal(S.grade(fresh, 'good', now).due, at('2026-11-17', 0));
  // Good climbs every step of the ladder and stops at the top.
  let c = fresh; const seen = [];
  for (let i = 0; i < 9; i++) { c = S.grade(c, 'good', now); seen.push(days(c)); }
  assert.deepEqual(seen, [1, 3, 7, 14, 30, 60, 120, 120, 120]);
  // Easy moves two steps; Hard repeats the current interval.
  let e = S.grade(fresh, 'good', now);            // step 0, 1 day
  e = S.grade(e, 'easy', now); assert.equal(days(e), 7);
  e = S.grade(e, 'hard', now); assert.equal(days(e), 7);
  e = S.grade(e, 'easy', now); assert.equal(days(e), 30);
  e = S.grade(e, 'easy', now); assert.equal(days(e), 120);
  e = S.grade(e, 'easy', now); assert.equal(days(e), 120);
  // Again: back to the start (same as a new card), due in 10 minutes. On the repeat, Hard or Good
  // gives 1 day and Easy gives 3 days.
  const a = S.grade(e, 'again', now);
  assert.equal(a.step, null); assert.equal(a.due, now + 10 * 60000); assert.equal(a.relearn, true);
  assert.equal(days(S.grade(a, 'good', now + 11 * 60000)), 1);
  assert.equal(days(S.grade(a, 'hard', now + 11 * 60000)), 1);
  assert.equal(days(S.grade(a, 'easy', now + 11 * 60000)), 3);
  assert.equal(S.grade(a, 'good', now).relearn, false);
  assert.equal(S.preview(a, 'good'), '1 day'); assert.equal(S.preview(a, 'easy'), '3 days');
  // The input card is never changed.
  assert.equal(fresh.reviews, 0);
  assert.equal(S.preview(fresh, 'again'), '10 min'); assert.equal(S.preview(fresh, 'easy'), '3 days'); assert.equal(S.preview(fresh, 'good'), '1 day');
});

test('H13/H17 lapses count only after a Good or Easy; 4 lapses make a leech; counters add up', () => {
  const now = at('2026-11-16');
  let c = K.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Q', a: 'A' } }, now);
  c = S.grade(c, 'again', now); assert.equal(c.lapses, 0);         // never passed: not a lapse
  c = S.grade(c, 'hard', now); c = S.grade(c, 'again', now); assert.equal(c.lapses, 0);   // Hard is not a pass
  c = S.grade(c, 'good', now);
  for (let i = 1; i <= 4; i++) {
    assert.equal(S.isLeech(c), false);
    c = S.grade(c, 'again', now + i * DAY); assert.equal(c.lapses, i);
    c = S.grade(c, 'good', now + i * DAY + 60000);          // a lapse needs a Good or Easy after the last lapse
  }
  assert.equal(c.lapses, 4); c = S.grade(c, 'again', now + 5 * DAY);
  assert.equal(c.lapses, 5);
  assert.equal(S.isLeech(c), true);
  assert.equal(c.reviews, 13); assert.equal(c.agains, 7);
  assert.deepEqual(c.reviewDays, ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21']);
});

test('H13 due counts and next-card choice with an injected clock', () => {
  const now = at('2026-11-16');
  const mk = (cls, id) => Object.assign(K.make({ classId: cls, topic: 't', type: 'basic', fields: { q: 'Q', a: 'A' } }, now), { id });
  const a = mk('chem-hl', 'a'), b = S.grade(mk('chem-hl', 'b'), 'good', now), c = S.grade(mk('bm-sl', 'c'), 'again', now);
  const cards = [a, b, c];
  assert.equal(S.dueCount(cards, now), 1);                 // the new card; the Again card waits 10 minutes
  assert.equal(S.pickNext(cards, now).id, 'a');
  assert.equal(S.pickNext([b, c], now), null);             // nothing due: the Again card is not shown early
  assert.equal(S.nextWaitMs([b, c], now), 10 * 60000);
  assert.equal(S.pickNext([b, c], now + 10 * 60000).id, 'c');
  assert.equal(S.nextWaitMs([a, b], now), null);
  assert.equal(S.pickNext([b], now), null);
  assert.equal(S.dueCount(cards, now + DAY), 3);
  assert.equal(S.pickNext(cards, now + DAY).id, 'a');      // longest due first
  const sum = K.summary(cards, now);
  assert.deepEqual([sum['chem-hl'].due, sum['chem-hl'].total, sum['bm-sl'].due, sum['math-aa-hl'].total], [1, 2, 0, 0]);
  assert.deepEqual(sum['chem-hl'].topics.t, { total: 2, due: 1, leeches: 0 });
});

test('H10 redo queue: most marks lost first, then oldest; still wrong keeps it and raises the redo count', () => {
  const t = at('2026-11-10');
  const mk = (id, marks, when, cls = 'chem-hl') => Object.assign(L.makeError({ classId: cls, topic: 'S1.1', marksLost: marks, cause: 'careless' }, when), { id });
  let errors = [mk('a', 2, t), mk('b', 5, t + DAY), mk('c', 5, t), mk('d', 9, t, 'bm-sl'), mk('e', 1, t - DAY)];
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2).map((e) => e.id), ['c', 'b']);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl').map((e) => e.id), ['c', 'b', 'a', 'e']);
  const wrong = L.recordRedo(errors[2], 'still wrong', t + 2 * DAY);
  assert.equal(wrong.resolved, false); assert.equal(wrong.redos.length, 1); assert.equal(errors[2].redos.length, 0);
  errors[2] = L.recordRedo(wrong, 'still wrong', t + 3 * DAY);
  assert.equal(errors[2].redos.length, 2);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2).map((e) => e.id), ['c', 'b']);
  errors[2] = L.recordRedo(errors[2], 'fixed', t + 4 * DAY);
  assert.equal(errors[2].resolved, true); assert.equal(errors[2].resolvedAt, t + 4 * DAY); assert.equal(errors[2].redos.length, 3);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2).map((e) => e.id), ['b', 'a']);
  assert.deepEqual(L.redoQueue(errors, 'math-aa-hl', 2), []);
  assert.throws(() => L.makeError({ classId: 'chem-hl', topic: 'S1.1', marksLost: 0 }, t), /1 or more/);
  assert.throws(() => L.makeError({ classId: 'chem-hl', topic: ' ', marksLost: 1 }, t), /topic/);
});

test('H11 times revisited: redo days + later card review days, each day once per topic; under 2 is flagged', () => {
  const d1 = at('2026-11-10');
  const err = (topic, when, redos = []) => Object.assign(L.makeError({ classId: 'chem-hl', topic, marksLost: 1, cause: 'careless' }, when), { redos });
  const card = (topic, when, reviewDays) => Object.assign(K.make({ classId: 'chem-hl', topic, type: 'basic', fields: { q: 'Q', a: 'A' } }, when), { reviewDays });
  const state = {
    errors: [
      // A: first day Nov 10. Redos on Nov 11 (twice, one day) and Nov 12. New errors on Nov 12 and 14 do not count.
      err('A', d1, [{ at: d1 + DAY, result: 'still wrong' }, { at: d1 + DAY + 5000, result: 'still wrong' }, { at: d1 + 2 * DAY, result: 'fixed' }]),
      err('A', d1 + 2 * DAY), err('A', d1 + 4 * DAY),
      err('B', d1),                       // B: one entry only -> 0
      err('D', d1), err('D', d1 + DAY), err('D', d1 + 2 * DAY), err('D', d1 + 3 * DAY),   // D: new errors never count -> 0
      err('Z', d1, [{ at: d1, result: 'fixed' }]),   // other class data must not leak
      Object.assign(err('A', d1), { classId: 'bm-sl' })
    ],
    cards: [
      // A cards: reviewed Nov 10 (first day, not counted), Nov 11 (same day as a redo: one day), Nov 13 and again Nov 13 on a second card.
      card('A', d1, ['2026-11-10', '2026-11-11', '2026-11-13']), card('A', d1 + DAY, ['2026-11-13']),
      card('C', d1, ['2026-11-10', '2026-11-20'])    // C: cards only -> 1
    ]
  };
  const rows = Object.fromEntries(L.revisits(state, 'chem-hl').map((r) => [r.topic, r]));
  assert.deepEqual(rows.A, { topic: 'A', count: 3, flagged: false });     // Nov 11, Nov 12, Nov 13
  assert.deepEqual([rows.B.count, rows.B.flagged], [0, true]);
  assert.deepEqual([rows.D.count, rows.D.flagged], [0, true]);
  assert.deepEqual([rows.C.count, rows.C.flagged], [1, true]);
  assert.deepEqual([rows.Z.count, rows.Z.flagged], [1, true]);
  assert.deepEqual(L.revisits(state, 'chem-hl').map((r) => r.topic), ['B', 'D', 'C', 'Z', 'A']);
  assert.equal(L.revisits(state, 'bm-sl')[0].count, 0);
  // Two "still wrong" clicks on the same day are one revisit.
  const two = { errors: [err('T', d1, [{ at: d1 + DAY, result: 'still wrong' }, { at: d1 + DAY + 1000, result: 'still wrong' }])], cards: [] };
  assert.equal(L.revisits(two, 'chem-hl')[0].count, 1);
});

test('F14 after "still wrong" an error goes behind the other unresolved errors until the next day', () => {
  const t = at('2026-11-10');
  const mk = (id, marks, when) => Object.assign(L.makeError({ classId: 'chem-hl', topic: 'S1.1', marksLost: marks, cause: 'careless' }, when), { id });
  let errors = [mk('a', 9, t), mk('b', 8, t), mk('c', 2, t), mk('d', 1, t)];
  const today = t + 5 * DAY + 3600000;
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2, today).map((e) => e.id), ['a', 'b']);
  errors[0] = L.recordRedo(errors[0], 'still wrong', today); errors[1] = L.recordRedo(errors[1], 'still wrong', today);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2, today).map((e) => e.id), ['c', 'd'], 'the rest of the queue is not hidden');
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 0, today).map((e) => e.id), ['c', 'd', 'a', 'b']);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2, today + DAY).map((e) => e.id), ['a', 'b'], 'next day they are back in marks order');
  errors[2] = L.recordRedo(errors[2], 'fixed', today);
  assert.deepEqual(L.redoQueue(errors, 'chem-hl', 2, today).map((e) => e.id), ['d', 'a']);
});

test('H15 bulk add parser reads the rulebook format and reports lines it cannot read', () => {
  const text = [
    'Q: Sign of ΔH for an exothermic reaction? | A: Negative',
    '[Q: State Hess\'s law. | A: The enthalpy change is independent of the route.]',
    '- Q: a | b? | A: c | d',
    '3. q: lower case   |  a:  spaced  ',
    '',
    'not a card',
    'Q: no answer | A:   ',
    '* Q: starred|A: tight'
  ].join('\n');
  const r = K.parseBulk(text);
  assert.deepEqual(r.cards, [
    { q: 'Sign of ΔH for an exothermic reaction?', a: 'Negative' },
    { q: 'State Hess\'s law.', a: 'The enthalpy change is independent of the route.' },
    { q: 'a | b?', a: 'c | d' },
    { q: 'lower case', a: 'spaced' },
    { q: 'starred', a: 'tight' }
  ]);
  assert.deepEqual(r.skipped.map((s) => s.line), [6, 7]);
  assert.deepEqual(K.parseBulk('').cards, []);
  assert.deepEqual(K.parseBulk('Q: x | A: y\r\nQ: z | A: w\r\n').cards.length, 2);
});

test('H16 Anki export: tab-separated front, back, tags; cloze syntax kept; class and topic as tags', () => {
  const now = at('2026-11-16');
  const cards = [
    K.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Line one\nline "two"\tend', a: 'A; b, c' } }, now),
    K.make({ classId: 'math-aa-hl', topic: 'My own topic', type: 'cloze', fields: { text: '{{c1::cos x}} is the derivative of {{c2::sin x::function}}', extra: 'note' } }, now),
    K.make({ classId: 'ds-sl', topic: '3.1', type: 'example', fields: { claim: 'Claim', evidence: 'Evidence', url: 'https://example.org', accessed: '2026-11-16' } }, now),
    K.make({ classId: 'eng-lit-hl', topic: 'F2', type: 'quote', fields: { work: 'Work', moment: 'Moment', quote: 'Quote', note: '' } }, now)
  ];
  const text = K.toAnki(cards);
  const lines = text.split('\n');
  assert.deepEqual(lines.slice(0, 3), ['#separator:tab', '#html:false', '#tags column:3']);
  const rows = C.parse(lines.slice(3).join('\n'), '\t');
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], ['Line one\nline "two"\tend', 'A; b, c', 'class::chem-hl topic::S1.1']);
  assert.deepEqual(rows[1], ['{{c1::cos x}} is the derivative of {{c2::sin x::function}}', 'note', 'class::math-aa-hl topic::My_own_topic']);
  assert.deepEqual(rows[2], ['Claim', 'Evidence\nSource: https://example.org\nAccessed: 2026-11-16', 'class::ds-sl topic::3.1']);
  assert.deepEqual(rows[3], ['Work\nMoment\nWhich quote?', 'Quote', 'class::eng-lit-hl topic::F2']);
  // Cloze faces.
  assert.deepEqual(K.faces(cards[1]), { front: '[...] is the derivative of [function]', back: 'cos x is the derivative of sin x\n\nnote' });
  // Round trip: export then import gives the same class, topic, type, and text for basic and cloze cards.
  const back = K.fromAnki(text, { classId: 'bm-sl', topic: 'fallback' }, now);
  assert.equal(back.cards.length, 4); assert.deepEqual(back.skipped, []);
  for (const i of [0, 1]) {
    for (const k of ['classId', 'topic', 'type', 'fields']) assert.deepEqual(back.cards[i][k], cards[i][k]);
    assert.equal(back.cards[i].step, null);
  }
  assert.notEqual(back.cards[0].id, cards[0].id);
});

test('H16 Anki import accepts tab, semicolon, or comma with quoted fields; fallback class and topic', () => {
  const now = at('2026-11-16');
  const fb = { classId: 'bm-sl', topic: '1.1' };
  const pick = (r) => r.cards.map((c) => [c.classId, c.topic, c.type, c.fields.q || c.fields.text, c.fields.a ?? c.fields.extra]);
  assert.deepEqual(pick(K.fromAnki('front one\tback one\tclass::chem-hl topic::S1.2 other\nfront two\tback two\n', fb, now)),
    [['chem-hl', 'S1.2', 'basic', 'front one', 'back one'], ['bm-sl', '1.1', 'basic', 'front two', 'back two']]);
  assert.deepEqual(pick(K.fromAnki('"What; is it?";"It is ""this""";topic::Cash_flow\r\nplain;answer, with comma\r\n', fb, now)),
    [['bm-sl', 'Cash flow', 'basic', 'What; is it?', 'It is "this"'], ['bm-sl', '1.1', 'basic', 'plain', 'answer, with comma']]);
  assert.deepEqual(pick(K.fromAnki('"Hello, world","multi\nline",class::nope\n{{c1::Paris}} is the capital,extra\n', fb, now)),
    [['bm-sl', '1.1', 'basic', 'Hello, world', 'multi\nline'], ['bm-sl', '1.1', 'cloze', '{{c1::Paris}} is the capital', 'extra']]);
  // Header lines are honored or ignored; <br> becomes a line break; lines with no back are skipped and reported.
  const r = K.fromAnki('#separator:Semicolon\n#html:true\n#notetype:Basic\na, b<br>c;d\nonly front\n', fb, now);
  assert.deepEqual(pick(r), [['bm-sl', '1.1', 'basic', 'a, b\nc', 'd']]);
  assert.deepEqual(r.skipped.map((s) => s.line), [5]);   // the real line in the file, headers included
  assert.match(r.skipped[0].reason, /only one column/);
  assert.equal(C.detectDelimiter('a,b;"c;d;e"'), ',');
});

test('H04 CSV writer and parser handle quotes, commas, line breaks, and non-ASCII', () => {
  const rows = [['a', 'b,c', 'd "e"', 'line\nbreak', ' lead', 'café 日本', ''], ['1', '', '', '', '', '', 'x']];
  const text = C.write(rows);
  assert.equal(text.split('\n')[0], 'a,"b,c","d ""e""","line');
  assert.deepEqual(C.parse(text), rows);
  assert.deepEqual(C.parse('﻿a,b\r\n"",c\r\n\r\n'), [['a', 'b'], ['', 'c']]);
});

test('H04 CSV backups list every error, rewrite, and card with readable columns', () => {
  const now = at('2026-11-16');
  const s = seedEverything(now);
  const errors = C.parse(St.errorsCsv(s)), rewrites = C.parse(St.rewritesCsv(s)), cards = C.parse(St.cardsCsv(s));
  assert.deepEqual(errors[0], ['id', 'class', 'topic', 'source', 'question', 'marks_lost', 'cause', 'fix', 'card_question', 'card_answer', 'created', 'resolved', 'resolved_at', 'redo_count']);
  assert.equal(errors.length, 3);
  const e = s.errors[0];
  assert.deepEqual(errors[1], [e.id, 'Chemistry HL', e.topic, 'Claude-written practice', 'Q "4", b', '3', 'misread', e.fix, e.cardQ, 'a,b', new Date(now).toISOString(), 'yes', new Date(now + 2).toISOString(), '2']);
  assert.deepEqual(errors[2].slice(1, 3), ['Business Management SL', '1.1 What is a business?']);
  assert.equal(rewrites.length, 2);
  assert.deepEqual(rewrites[1].slice(1, 7), ['English A: Literature HL', 'EP01', 'P1-B', s.rewrites[0].scoredLowest, 'x, "y"', 'Rewrite done']);
  assert.equal(cards.length, 5);
  assert.deepEqual(cards[0].slice(0, 7), ['id', 'class', 'topic', 'type', 'front', 'back', 'interval_days']);
  assert.deepEqual(cards[1].slice(3, 7), ['basic', s.cards[0].fields.q, 'A', '1']);
  assert.deepEqual(cards[3].slice(2, 6), ['3.1 Data', 'example', 'Give a real-world example for this claim:\n' + s.cards[2].fields.claim, 'E\nSource: https://example.org/a?b=1,2\nAccessed: 2026-11-16']);
});

test('H03 JSON export and import round-trips every entity with awkward text (logic level)', () => {
  const now = at('2026-11-16');
  const seeded = seedEverything(now);
  const text = St.exportJson(now + 5000);
  const before = JSON.parse(JSON.stringify(FH.state));
  assert.equal(before.meta.lastExportAt, now + 5000);
  FH.store.load(memoryStorage(), now);                      // wipe: a fresh empty store
  assert.equal(FH.state.errors.length, 0);
  St.importJson(text, now + 9000);
  assert.deepEqual(JSON.parse(JSON.stringify(FH.state)), before);
  assert.deepEqual(JSON.parse(FH.store.storage.getItem('finalsHub.v1')), before);
  assert.equal(seeded.futureKey.kept[1], FH.state.futureKey.kept[1]);
  assert.throws(() => St.importJson('{nope', now), /not valid JSON/);
  assert.throws(() => St.importJson('{"app":"other"}', now), /not a finals-hub export/);
  assert.throws(() => St.importJson('{"app":"finals-hub","version":1,"errors":[]}', now), /missing/);
  assert.deepEqual(JSON.parse(JSON.stringify(FH.state)), before, 'a failed import changes nothing');
});

test('store: missing keys are filled, unreadable data is kept aside, criteria text round-trips', () => {
  const now = at('2026-11-16');
  const storage = memoryStorage();
  storage.setItem('finalsHub.v1', JSON.stringify({ app: 'finals-hub', version: 1, errors: [{ id: 'x' }], settings: { theme: 'dark' } }));
  const s = FH.store.load(storage, now);
  assert.equal(s.errors.length, 1); assert.equal(s.settings.theme, 'dark');
  assert.deepEqual(s.settings.causes, ['content gap', 'wrong method', 'careless', 'misread']);
  assert.deepEqual(s.cards, []); assert.equal(s.settings.criteria['eng-lit-hl'].length, 8);
  storage.setItem('finalsHub.v1', '{broken');
  FH.store.load(storage, now);
  assert.match(FH.store.loadError, /could not be read/);
  assert.equal(storage.getItem('finalsHub.v1.corrupt'), '{broken');
  const list = FH.config.defaultCriteria['eng-lit-hl'];
  assert.deepEqual(St.parseCriteria(St.formatCriteria(list)), list);
  assert.throws(() => St.parseCriteria('P1-A | name'), /line 1/);
  assert.throws(() => St.parseCriteria('A | n | 5\nA | m | 5'), /repeats/);
  assert.equal(St.daysSinceExport({ meta: { lastExportAt: null } }, now), null);
  assert.equal(St.daysSinceExport({ meta: { lastExportAt: now - 3 * DAY } }, now), 3);
});

test('phase calculation follows rulebook Section 3 for each class', () => {
  const p = (cls, day, mock) => FH.phaseFor(cls, day, mock);
  assert.equal(p('chem-hl', '2026-11-16'), 1);
  assert.equal(p('chem-hl', '2027-01-31'), 1);
  assert.equal(p('chem-hl', '2027-02-01'), 2);
  assert.equal(p('chem-hl', '2027-01-25', '2027-01-22'), 2);
  const starts = { 'bm-sl': '2027-03-30', 'chem-hl': '2027-04-07', 'eng-lit-hl': '2027-04-08', 'math-aa-hl': '2027-04-15', 'ds-sl': '2027-04-16' };
  for (const [cls, day] of Object.entries(starts)) {
    const before = U.dayStr(at(day) - DAY);
    assert.equal(p(cls, before), 2, cls + ' day before');
    assert.equal(p(cls, day), 3, cls + ' start');
    assert.equal(p(cls, '2027-04-26'), 3);
    assert.equal(p(cls, '2027-04-27'), 4);
    assert.equal(p(cls, '2027-05-18'), 4);
  }
  assert.deepEqual(FH.config.classes.map((c) => c.id), ['math-aa-hl', 'chem-hl', 'bm-sl', 'eng-lit-hl', 'ds-sl']);
  assert.ok(!JSON.stringify(FH.config).includes('Spanish'));
  assert.deepEqual(FH.examsFor('eng-lit-hl').map((e) => [e.paper, e.minutes]), [['P1', 135], ['P2', 105]]);
  assert.deepEqual(FH.examsFor('ds-sl').map((e) => [e.paper, e.minutes]), [['P1', 90], ['P2', 75]]);
  assert.equal(FH.config.exams.length, 11);
  // SL classes hide HL-only topics; every topic id resolves to a label; free text passes through.
  assert.ok(U.topicsFor('bm-sl').length === 34 && U.topicsFor('bm-sl').every((t) => t.level !== 'HL only'));
  assert.equal(U.topicsFor('math-aa-hl').length, 50);
  assert.equal(U.topicLabel('chem-hl', 'S1.2'), 'Structure 1.2 The nuclear atom');
  assert.match(U.topicLabel('ds-sl', '1.1'), /\(unverified\)$/);
  assert.equal(U.topicLabel('chem-hl', 'my topic'), 'my topic');
});
