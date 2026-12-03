// H25 the marking prompt and H26 the paste-back parser (pure functions).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadFH, root, at } from './helpers.mjs';

const FH = loadFH();
const PR = FH.prompt, P = FH.practice;
const readBank = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src', 'bank', f), 'utf8'));
const bank = { poems: readBank('english-poems.json'), prose: readBank('english-prose.json'), cases: readBank('ds-cases.json') };
const skill = fs.readFileSync(path.join(root, '..', 'inputs', 'examiner-marker-skill.md'), 'utf8');
FH.data.markerSkill = skill; FH.data.rubrics = {};
const NOW = at('2026-11-20');

function marked(kind, ids, self) {
  const s = FH.store.defaults(NOW);
  const sess = P.newSession(s, kind, ids, [], NOW, bank);
  sess.targetId = P.criteriaFor(s, sess.classId, kind)[1].id;
  sess.results = P.buildResults(sess, P.criteriaFor(s, sess.classId, kind), bank);
  sess.results.forEach((r, i) => { r.self = self(r, i); });
  ids.forEach((id, i) => { sess.answers[id] = 'MY ANSWER TEXT ' + i + ' with "quotes" and <tags> & more.'; });
  sess.usedMs = 18 * 60000 + 20000;
  s.practiceSessions.push(sess);
  return { s, sess };
}

test('H25 prompt has every part in the spec order and nothing is fetched while building it', () => {
  globalThis.fetch = () => { throw new Error('network call'); };
  const { s, sess } = marked('poem', [bank.poems[2].id], (r, i) => i + 1);
  const text = PR.build({ state: s, session: sess, bank, markerSkill: skill });
  const poem = bank.poems[2];
  const order = ['MARKING REQUEST', 'MARKING PROCEDURE (follow it exactly)', skill, 'CRITERIA (built-in summary for English A: Literature HL', 'CLASS AND PAPER',
    'Class: English A: Literature HL', 'Prompt id: ' + poem.id, 'PASSAGE', poem.text, 'QUESTIONS (Claude-written, not official IB questions)',
    poem.guidingQuestions[0], 'TIME TAKEN\n18 minutes', 'MY ANSWER\nMY ANSWER TEXT 0 with "quotes" and <tags> & more.',
    'MY SELF-SCORES', 'P1-A Paper 1 A: Understanding and interpretation: 1/5', 'P1-D Paper 1 D: Language: 4/5', 'TARGET CRITERION\nTarget criterion: P1-B', 'REPLY FORMAT'];
  let at0 = -1;
  for (const part of order) { const i = text.indexOf(part, at0 + 1); assert.ok(i > at0, 'part missing or out of order: ' + part.slice(0, 50)); at0 = i; }
  // The procedure is inlined unchanged, the criteria carry source and the word unverified, no em dash or double hyphen was added.
  assert.ok(text.includes(skill));
  assert.match(text, /Source: Language A: literature guide.*ibo\.org/s);
  assert.match(text, /\(max 5\) \[unverified\]/);
  assert.ok(!/—|--/.test(text.replace(skill, '').replace(poem.text, '')));
  assert.match(text, /use these criterion labels exactly/i);
  delete globalThis.fetch;
});

test('H25 Digital Societies prompt: stimulus with its notice, questions with marks, unverified criteria flagged, no school rubric', () => {
  const { s, sess } = marked('ds-p1', ['DS11'], () => 3);
  const text = PR.build({ state: s, session: sess, bank, markerSkill: skill });
  const c = bank.cases.find((x) => x.id === 'DS11');
  assert.ok(text.includes(c.sources[0].text)); assert.ok(text.includes('Claude-written fictional scenario, not real data'));
  assert.match(text, /Question \(a\) \[Describe\] \(6 marks\)/); assert.match(text, /Question \(c\) \[Evaluate\] \(8 marks\)/);
  assert.match(text, /STIMULUS\nDS11 - /);
  assert.match(text, /Markband ranges and command-term definitions are unverified/);
  assert.match(text, /P1-c Paper 1 part \(c\), markbands \(max 8\)/);
  s.settings.criteria['ds-sl'][0].unverified = true;
  assert.match(PR.build({ state: s, session: sess, bank, markerSkill: skill }), /P1-a Paper 1 part \(a\) \(max 6\) \[unverified\]/);
});

test('H25 a school rubric replaces the built-in summary and is announced as the first source', () => {
  const { s, sess } = marked('poem', [bank.poems[0].id], () => 2);
  s.settings.rubrics['eng-lit-hl'] = 'SCHOOL RUBRIC TEXT: A is worth 5 marks for insight.';
  const text = PR.build({ state: s, session: sess, bank, markerSkill: skill });
  assert.match(text, /CRITERIA SOURCE 1 \(school rubric, pasted by me; it comes first and replaces the built-in summary\)\nSCHOOL RUBRIC TEXT/);
  assert.ok(!text.includes('built-in summary for'));
  assert.ok(text.indexOf('SCHOOL RUBRIC TEXT') < text.indexOf('CLASS AND PAPER'));
  assert.ok(text.indexOf('SCHOOL RUBRIC TEXT') > text.indexOf(skill));
  // A rubric inlined at build time is used when none is pasted in settings.
  s.settings.rubrics['eng-lit-hl'] = '';
  FH.data.rubrics = { 'eng-lit-hl': 'BUILD TIME RUBRIC' };
  assert.match(PR.build({ state: s, session: sess, bank, markerSkill: skill }), /CRITERIA SOURCE 1[^\n]*\nBUILD TIME RUBRIC/);
  FH.data.rubrics = {};
});

test('H25 a Paper 1 set names both texts, both answers, and asks for one reply block per text', () => {
  const { s, sess } = marked('p1set', [bank.poems[0].id, bank.prose[0].id], (r) => (r.itemId === bank.poems[0].id ? 2 : 3));
  const text = PR.build({ state: s, session: sess, bank, markerSkill: skill });
  assert.ok(text.includes(bank.poems[0].text) && text.includes(bank.prose[0].text));
  assert.match(text, /Answer for text 1 \(EP01\):\nMY ANSWER TEXT 0/); assert.match(text, /Answer for text 2 \(ER01\):\nMY ANSWER TEXT 1/);
  assert.match(text, /Text 2 \(ER01\) P1-D Paper 1 D: Language: 3\/5/);
  assert.match(text, /separate Scores line and table for each text/);
  assert.match(text, /full timed paper of 135 minutes|timed chunk of 20 minutes/);
});

// ---------- parser ----------
const ENG = FH.practice.criteriaFor(FH.store.defaults(NOW), 'eng-lit-hl', 'poem');
const DS2 = FH.practice.criteriaFor(FH.store.defaults(NOW), 'ds-sl', 'ds-p2');
const DS1 = FH.practice.criteriaFor(FH.store.defaults(NOW), 'ds-sl', 'ds-p1');
const flat = (r) => r.entries.map((e) => e.itemId + ' ' + e.criterionId + '=' + e.exam + '/' + e.max);

test('H26 parser: a clean reply in the procedure format (Scores line, table, Next target, Log line)', () => {
  const reply = `English A: Literature HL - EP01 | Time taken: 38
Scores: P1-A: 3/5 P1-B: 2/5 P1-C: 3/5 P1-D: 4/5 Total: 12 / 20
| Criterion | You | Me | Gap |
|---|---|---|---|
| P1-A | 4 | 3 | +1 |
| P1-B | 3 | 2 | +1 |
| P1-C | 3 | 3 | 0 |
| P1-D | 4 | 4 | 0 |
Evidence and why not higher: A: "the poem opens with a command" and you do not yet explain what it implies (4/5 needs more).
Weakest paragraph (target criterion P1-B): The second paragraph names enjambment but not its effect.
Check your rewrite against: 1. Which word carries the effect? 2. What does the reader feel?
Next target: P1-B
Log line: English A: Literature HL | EP01 | P1-B | 3 | 2 | explain the effect of enjambment`;
  const r = PR.parseReply(reply, ENG, ['EP01']);
  assert.deepEqual(flat(r), ['EP01 P1-A=3/5', 'EP01 P1-B=2/5', 'EP01 P1-C=3/5', 'EP01 P1-D=4/5']);
  assert.equal(r.nextTarget, 'P1-B'); assert.match(r.logLine, /^English A: Literature HL \| EP01 \| P1-B \| 3 \| 2 \|/); assert.deepEqual(r.warnings, []);
});

test('H26 parser: a table only, with criterion names instead of ids', () => {
  const reply = `Here is the table.

| Criterion | You | Me | Gap |
|:--|:-:|:-:|:-:|
| A Understanding and interpretation | 4 | 3 | +1 |
| B Analysis and evaluation | 2 | 3 | -1 |
| C Focus and organization | 3 | 2 | +1 |
| D Language | 3 | 3 | 0 |

Next target: Criterion C`;
  const r = PR.parseReply(reply, ENG, ['ER04']);
  assert.deepEqual(flat(r), ['ER04 P1-A=3/5', 'ER04 P1-B=3/5', 'ER04 P1-C=2/5', 'ER04 P1-D=3/5']);
  assert.equal(r.nextTarget, 'P1-C');
});

test('H26 parser: a Scores line only, with labels like "A Understanding and interpretation: 3/5"', () => {
  const reply = 'Scores: A Understanding and interpretation: 3/5, B Analysis and evaluation: 2/5, C Focus and organization: 3/5, D Language: 4/5. Total: 12/20';
  assert.deepEqual(flat(PR.parseReply(reply, ENG, ['EP02'])), ['EP02 P1-A=3/5', 'EP02 P1-B=2/5', 'EP02 P1-C=3/5', 'EP02 P1-D=4/5']);
  // Digital Societies labels: "Part (a): 4/6".
  const ds = 'Digital Societies SL - DS11 | Time taken: 25\nScores: Part (a): 4/6, Part (b): 3/6, Part (c), markbands: 5/8. Total: 12/20\nNext target: Part (b)';
  const r = PR.parseReply(ds, DS1, ['DS11']);
  assert.deepEqual(flat(r), ['DS11 P1-a=4/6', 'DS11 P1-b=3/6', 'DS11 P1-c=5/8']); assert.equal(r.nextTarget, 'P1-b');
});

test('H26 parser: a messy reply with chatter, bold, bullets, and numbers in the evidence text', () => {
  const reply = `Sure, here is my marking. These are estimates with about one mark of uncertainty, not official.

**Digital Societies SL - DS03 | Time taken: 62**
**Scores:**
- **P2-Q1** Identify: 2/2
- **P2-Q2**: 3/4
- Question 3, markbands: 4 / 6
- **P2-Q4** - 7/12
**Total: 16/24**

| Criterion | You | Me | Gap |
| --- | --- | --- | --- |
| **P2-Q1** | 2 | 2 | 0 |
| **P2-Q2** | 4 | 3 | +1 |
| Question 3 | 5 | 4 | +1 |
| **P2-Q4** | 9 | 7 | +2 |

**Evidence and why not higher:** Q4 would need about 10/12 to reach the top band, and you scored 5 words on the counterclaim.
**Next target:** **P2-Q4** (the lowest relative to its maximum)
**Log line:** Digital Societies SL | DS03 | P2-Q4 | 9 | 7 | add a counterclaim`;
  const r = PR.parseReply(reply, DS2, ['DS03']);
  assert.deepEqual(flat(r), ['DS03 P2-Q1=2/2', 'DS03 P2-Q2=3/4', 'DS03 P2-Q3=4/6', 'DS03 P2-Q4=7/12']);
  assert.equal(r.nextTarget, 'P2-Q4'); assert.match(r.logLine, /^Digital Societies SL \| DS03/); assert.deepEqual(r.warnings, []);
});

test('H26 parser: a Paper 1 set reply with one block per text (named, then unnamed)', () => {
  const block = (id, a, b, c, d) => `English A: Literature HL - ${id} | Time taken: 60
Scores: P1-A: ${a}/5 P1-B: ${b}/5 P1-C: ${c}/5 P1-D: ${d}/5 Total: ${a + b + c + d} / 20
| Criterion | You | Me | Gap |
|---|---|---|---|
| P1-A | 4 | ${a} | 0 |
| P1-B | 4 | ${b} | 0 |
| P1-C | 4 | ${c} | 0 |
| P1-D | 4 | ${d} | 0 |
Weakest paragraph (target criterion P1-B): the third.
`;
  const named = block('EP05', 3, 2, 3, 4) + '\n' + block('ER07', 4, 3, 2, 3) + '\nNext target: P1-B';
  const r = PR.parseReply(named, ENG, ['EP05', 'ER07']);
  assert.deepEqual(flat(r), ['EP05 P1-A=3/5', 'EP05 P1-B=2/5', 'EP05 P1-C=3/5', 'EP05 P1-D=4/5', 'ER07 P1-A=4/5', 'ER07 P1-B=3/5', 'ER07 P1-C=2/5', 'ER07 P1-D=3/5']);
  assert.deepEqual(r.warnings, []);
  // The reply forgets to name the texts: two Scores lines give text 1 and text 2, with a warning.
  const unnamed = named.replace(/^English A: Literature HL - \w+ \| Time taken: 60\n/gm, '');
  const u = PR.parseReply(unnamed, ENG, ['EP05', 'ER07']);
  assert.deepEqual(flat(u), flat(r));
  assert.match(u.warnings.join(' '), /did not name the texts/);
  // Only one set of scores for two texts: read as text 1 and say so.
  const one = PR.parseReply(block('EP05', 3, 2, 3, 4), ENG, ['EP05', 'ER07']);
  assert.equal(one.entries.length, 4); assert.ok(one.entries.every((e) => e.itemId === 'EP05')); assert.match(one.warnings.join(' '), /Only one set of scores/);
});

test('H26 parser: bad numbers are ignored with a warning, a disagreement is flagged, junk gives nothing', () => {
  const r = PR.parseReply('Scores: P1-A: 7/5 P1-B: 2/5\n| Criterion | You | Me | Gap |\n| P1-B | 3 | 4 | -1 |', ENG, ['EP01']);
  assert.deepEqual(flat(r), ['EP01 P1-B=2/5']);
  assert.match(r.warnings.join(' '), /P1-A score 7 is outside 0 to 5/); assert.match(r.warnings.join(' '), /disagree for P1-B/);
  assert.deepEqual(PR.parseReply('Thanks! I will mark it later.', ENG, ['EP01']), { entries: [], nextTarget: null, logLine: '', warnings: [] });
  assert.deepEqual(PR.parseReply('', ENG, ['EP01']).entries, []);
  assert.equal(PR.matchCriterion('A', ENG).id, 'P1-A'); assert.equal(PR.matchCriterion('Total', ENG), null);
});
