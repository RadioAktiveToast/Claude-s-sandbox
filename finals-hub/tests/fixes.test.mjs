// Verifier fixes 5 to 17: honesty about English facts, CSV safety, scheduler, parsers, revisits, session block.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadFH, root, at, memoryStorage, openApp, readStore } from './helpers.mjs';

const FH = loadFH();
const NOW = at('2026-11-20');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('F5 English facts: 2026 edition, Paper 2 and Paper 1 criteria marked unverified, no "2021" edition claim', () => {
  const a = FH.data.assessment['eng-lit-hl'];
  assert.match(a.guide.title, /first assessment 2026/);
  assert.equal(a.guide.firstAssessment, 2026);
  assert.equal(a.guide.verified, false);
  assert.doesNotMatch(JSON.stringify(a.guide), /first assessment 2021\)/);
  const p1 = a.papers.find((p) => p.id === 'p1'), p2 = a.papers.find((p) => p.id === 'p2');
  assert.ok(p1.criteria.every((c) => c.verified === false), 'Paper 1 criterion names unverified');
  assert.ok(p2.criteria.every((c) => c.verified === false) && p2.verified === false, 'Paper 2 unverified');
  assert.match(p2.verificationDetail, /revised Paper 2 criteria \(A, B1, B2, C, D\)/);
  assert.ok(a.unverified.some((u) => /2026 edition/.test(u)));
  assert.ok(!a.unverified.some((u) => /still examined under the first-assessment-2021/.test(u)));
  const list = FH.config.defaultCriteria['eng-lit-hl'];
  assert.ok(list.every((c) => c.unverified === true), 'every English criterion is unverified');
  assert.match(FH.config.criteriaNotes['eng-lit-hl'], /revised Paper 2 criteria for exams from May 2026 \(A, B1, B2, C, D\)/);
  assert.match(read('README.md'), /first\s+assessment 2026/);
});

test('F5 the marking prompt says unverified for every English criterion and cites the 2026 edition', () => {
  const s = FH.store.defaults(NOW);
  const text = FH.prompt.criteriaBlock('eng-lit-hl', FH.practice.criteriaFor(s, 'eng-lit-hl', 'poem'), '');
  assert.match(text, /first assessment 2026/);
  assert.doesNotMatch(text, /first assessment 2021/);
  assert.doesNotMatch(text, /\[source above\]/);
  assert.match(text, /P1-A Paper 1 A: Understanding and interpretation \(max 5\) \[unverified\]/);
});

const P = FH.practice, PR = FH.prompt;
const enC = () => P.criteriaFor(FH.store.defaults(NOW), 'eng-lit-hl', 'poem');
const dsC = (kind) => P.criteriaFor(FH.store.defaults(NOW), 'ds-sl', kind);
const parse = (text, c) => PR.parseReply(text, c, ['X']);
const scores = (o) => o.entries.map((e) => e.criterionId + '=' + e.exam).join(' ');

test('F10 the target criterion comes after the self-scores and before the reply format', () => {
  const s = FH.store.defaults(NOW);
  const bank = { poems: JSON.parse(read('src/bank/english-poems.json')), prose: [], cases: [] };
  const sess = P.newSession(s, 'poem', [bank.poems[0].id], [], NOW, bank);
  sess.targetId = 'P1-C';
  sess.results = P.buildResults(sess, P.criteriaFor(s, sess.classId, 'poem'), bank);
  sess.results.forEach((r) => { r.self = 3; });
  const text = PR.build({ state: s, session: sess, bank, markerSkill: 'PROCEDURE' });
  const a = text.indexOf('MY SELF-SCORES'), b = text.indexOf('Target criterion: P1-C'), c = text.indexOf('REPLY FORMAT');
  assert.ok(a > 0 && b > a && c > b);
  assert.ok(text.indexOf('PASSAGE') < a);
});

test('F11 paste-back reads bare names, letters, Q1, (a), bold totals and "Next target: language (D)"', () => {
  let o = parse('Scores: Language 3/5, Understanding and interpretation 4/5, Analysis and evaluation 2/5, Focus and organization 5/5\n**Total: 14/20**\nNext target: language (D)', enC());
  assert.equal(scores(o), 'P1-D=3 P1-A=4 P1-B=2 P1-C=5'); assert.equal(o.nextTarget, 'P1-D'); assert.deepEqual(o.warnings, []);
  o = parse('**Scores:** A 3/5, B 4/5, C 2/5, D 1/5\n**Total: 12/20**', enC());
  assert.equal(scores(o), 'P1-A=3 P1-B=4 P1-C=2 P1-D=1'); assert.deepEqual(o.warnings, []);
  o = parse('Scores: A 3/5, B 4/5, C 2/5, D 1/5 (**Total: 10/20**)', enC());
  assert.deepEqual(o.warnings, []);
  o = parse('| Criterion | You | Me | Gap |\n|---|---|---|---|\n| Understanding and interpretation | 3 | 4 | +1 |\n| Language | 2 | 3 | +1 |', enC());
  assert.equal(scores(o), 'P1-A=4 P1-D=3');
  o = parse('Scores: (a) 3/6, (b) 4/6, (c) 5/8\nNext target: (c)', dsC('ds-p1'));
  assert.equal(scores(o), 'P1-a=3 P1-b=4 P1-c=5'); assert.equal(o.nextTarget, 'P1-c');
  o = parse('Scores: Q1 1/2, Q2 3/4, Q3 4/6, Q4 9/12', dsC('ds-p2'));
  assert.equal(scores(o), 'P2-Q1=1 P2-Q2=3 P2-Q3=4 P2-Q4=9'); assert.deepEqual(o.warnings, []);
});

test('F6 CSV and Anki export prefix formula-looking cells with a quote, and import gives the exact text back', () => {
  const C = FH.csv;
  const nasty = ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx', "'=already", "''+x", "'plain", 'a=b', ' =x', '-', ''];
  const out = C.write([nasty]);
  const line = out.split('\n')[0];
  assert.ok(line.startsWith("'=1+1,'+SUM(A1),'-2+3,'@cmd,"), line);
  assert.deepEqual(C.parse(out)[0], nasty);
  assert.deepEqual(C.parse(C.write([nasty], '\t'), '\t')[0], nasty);
  // Every export path: errors, cards, and Anki.
  const s = FH.store.defaults(NOW);
  s.errors.push(FH.log.makeError({ classId: 'chem-hl', topic: '=bad', marksLost: 1, cause: 'careless', fix: '=HYPERLINK("x")', questionRef: '@q' }, NOW));
  s.cards.push(FH.cards.make({ classId: 'chem-hl', topic: 'T', type: 'basic', fields: { q: '=1+1', a: '-2+3' } }, NOW));
  const errRows = C.parse(FH.store.errorsCsv(s));
  assert.equal(errRows[1][2], '=bad'); assert.equal(errRows[1][7], '=HYPERLINK("x")');
  assert.match(FH.store.errorsCsv(s), /'=HYPERLINK\(""x""\)|'=HYPERLINK/);
  for (const text of [FH.store.errorsCsv(s), FH.store.cardsCsv(s), FH.cards.toAnki(s.cards)]) {
    for (const row of text.split('\n')) for (const cell of row.split(/[,\t]/)) assert.ok(!/^"?[=+\-@]/.test(cell), 'unprotected cell: ' + cell);
  }
  const back = FH.cards.fromAnki(FH.cards.toAnki(s.cards), { classId: 'chem-hl', topic: 'T' }, NOW);
  assert.equal(back.cards[0].fields.q, '=1+1'); assert.equal(back.cards[0].fields.a, '-2+3');
});

test('F8 lapse: Again on a review card counts once; repeated Again while relearning adds none; passed returns only after Good or Easy', () => {
  const S = FH.scheduler, K = FH.cards;
  let c = K.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Q', a: 'A' } }, NOW);
  c = S.grade(c, 'good', NOW);
  assert.equal(c.passed, true);
  for (let i = 0; i < 4; i++) c = S.grade(c, 'again', NOW + i * 1000);   // four Again presses in one session
  assert.equal(c.lapses, 1); assert.equal(c.agains, 4); assert.equal(c.passed, false);
  assert.equal(S.isLeech(c), false);
  c = S.grade(c, 'hard', NOW + 5000); assert.equal(c.passed, false);
  c = S.grade(c, 'again', NOW + 6000); assert.equal(c.lapses, 1);
  c = S.grade(c, 'easy', NOW + 7000); assert.equal(c.passed, true);
  c = S.grade(c, 'again', NOW + 8000); assert.equal(c.lapses, 2);
  assert.match(read('README.md'), /in review state/);
});

test('F7 Again is due exactly 10 minutes later with an injected clock; not shown before', () => {
  const S = FH.scheduler, K = FH.cards;
  const a = S.grade(K.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Q', a: 'A' } }, NOW), 'again', NOW);
  assert.equal(a.due, NOW + 600000);
  assert.equal(S.isDue(a, NOW + 599999), false); assert.equal(S.isDue(a, NOW + 600000), true);
  assert.equal(S.pickNext([a], NOW + 599999), null); assert.equal(S.nextWaitMs([a], NOW + 1000), 599000);
});

test('F7 session: only an Again card left shows "Next card in", Finish for today ends it, and the timer cap still ends it', async () => {
  const mk = () => { const F = loadFH(); F.store.load(memoryStorage(), Date.now());
    F.state.cards.push(F.cards.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Only', a: 'a' } }, Date.now()));
    return JSON.parse(JSON.stringify(F.state)); };
  const advance = (page, ms) => page.evaluate((d) => { const base = FH.clock.now(); const t0 = Date.now(); FH.clock.now = () => base + d + (Date.now() - t0); }, ms);
  for (const how of ['finish', 'cap']) {
    const app = await openApp({ store: mk() });
    const { page } = app;
    try {
      await page.click('#tab-cards'); await page.click('[data-act=study]:not([data-class])');
      await page.keyboard.press('Space'); await page.keyboard.press('1');
      assert.match(await page.innerText('#waiting'), /Next card in (9:5\d|10:00)/);
      assert.equal(await page.locator('#card-front').count(), 0);
      if (how === 'finish') await page.click('#waiting [data-act=end-session]');
      else await advance(page, 21 * 60000);
      await page.waitForSelector('#done');
      assert.match(await page.innerText('#done'), /Done for today/);
      assert.deepEqual(app.errors, []);
    } finally { await app.browser.close(); }
  }
});

test('F12 Anki import: lossless topics, listed skips with reasons, # cards, HTML cleaned, duplicates skipped and counted', () => {
  const K = FH.cards, fb = { classId: 'bm-sl', topic: 'fb' };
  // Topics with underscores, spaces, and backslashes round-trip exactly.
  const topics = ['snake_case_topic', 'two words', 'a_b c\\d', '_lead_', '3.1 Data'];
  const cards = topics.map((t, i) => K.make({ classId: 'chem-hl', topic: t, type: 'basic', fields: { q: 'Q' + i, a: 'A' } }, NOW + i));
  const back = K.fromAnki(K.toAnki(cards), fb, NOW);
  assert.deepEqual(back.cards.map((c) => c.topic), topics);
  assert.deepEqual(back.skipped, []);
  // Older exports and other Anki files: a plain underscore in a tag is a space.
  assert.equal(K.fromAnki('f\tb\ttopic::Cash_flow\n', fb, NOW).cards[0].topic, 'Cash flow');
  // # lines: only "#key:value" is a header. Fronts that start with # are cards.
  let r = K.fromAnki('#separator:tab\n#html:true\n#1 priority\tanswer one\n# heading\tanswer two\n#tags column:3\nplain\tplain back\n', fb, NOW);
  assert.deepEqual(r.cards.map((c) => c.fields.q), ['#1 priority', '# heading', 'plain']);
  // Skipped lines are all listed, with the real line number and a reason.
  r = K.fromAnki('one column only\n\tno front\nfront only\t\nok\tfine\n', fb, NOW);
  assert.deepEqual(r.skipped.map((s) => s.line), [1, 2, 3]);
  assert.ok(r.skipped.every((s) => s.reason && s.reason.length > 5), JSON.stringify(r.skipped));
  assert.equal(r.cards.length, 1);
  // Real Anki HTML: tags stripped, <br> to newline, entities read. #html:false keeps text as written.
  r = K.fromAnki('<div>Say <b>hello</b><br>and &amp; wave</div>\t<i>back</i>&nbsp;&lt;x&gt;<br />end\n', fb, NOW);
  assert.deepEqual([r.cards[0].fields.q, r.cards[0].fields.a], ['Say hello\nand & wave', 'back <x>\nend']);
  r = K.fromAnki('#html:false\n<b>literal</b>\t<br>\n', fb, NOW);
  assert.deepEqual([r.cards[0].fields.q, r.cards[0].fields.a], ['<b>literal</b>', '<br>']);
  // Duplicates: same class, front, back as a stored card or as an earlier line.
  const stored = [K.make({ classId: 'bm-sl', topic: 'x', type: 'basic', fields: { q: 'Dup', a: 'Same' } }, NOW)];
  r = K.fromAnki('Dup\tSame\nDup\tDifferent\nNew\tn\nNew\tn\n', fb, NOW, stored);
  assert.deepEqual(r.cards.map((c) => c.fields.q + '/' + c.fields.a), ['Dup/Different', 'New/n']);
  assert.equal(r.duplicates, 2);
  const again = K.fromAnki(K.toAnki(stored), fb, NOW, stored);
  assert.equal(again.cards.length, 0); assert.equal(again.duplicates, 1);
});

test('F12/F13 browser: Anki import twice shows the skipped count; bulk text survives a class change', async () => {
  const app = await openApp();
  const { page } = app;
  const fs2 = await import('node:fs'), os = await import('node:os');
  const file = path.join(os.tmpdir(), 'fh-anki-' + process.pid + '.txt');
  fs2.writeFileSync(file, '<b>Q1</b>\tA1\n#odd front\tA2\none column\n');
  try {
    await page.click('#tab-cards');
    await page.click('details[data-open=anki] summary');
    for (let n = 0; n < 2; n++) {
      await page.selectOption('#anki-form [name=classId]', 'chem-hl');
      await page.selectOption('#anki-form [name=topic]', 'S1.1');
      await page.setInputFiles('#anki-form [name=file]', file);
      await page.click('#anki-form button[type=submit]');
      await page.waitForSelector('#anki-result .badge');
      if (n === 0) {
        assert.match(await page.innerText('#anki-result'), /2 cards added/);
        assert.match(await page.innerText('#anki-result'), /line 3: only one column/);
      } else {
        assert.match(await page.innerText('#anki-result'), /0 cards added/);
        assert.match(await page.innerText('#anki-result'), /Skipped 2 exact duplicates/);
      }
    }
    assert.equal((await readStore(page)).cards.length, 2);
    // Bulk text is kept when the class dropdown changes.
    await page.click('details[data-open=bulk] summary');
    await page.fill('#bulk-form [name=text]', 'Q: keep me | A: yes');
    await page.selectOption('#bulk-form [name=classId]', 'ds-sl');
    assert.equal(await page.inputValue('#bulk-form [name=text]'), 'Q: keep me | A: yes');
    await page.selectOption('#bulk-form [name=classId]', 'bm-sl');
    assert.equal(await page.inputValue('#bulk-form [name=text]'), 'Q: keep me | A: yes');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); fs2.rmSync(file, { force: true }); }
});

test('F16 Business SL: HL-only flags match the research JSON (18 named; the research note says 19) and the README says so', () => {
  const bm = FH.data.topics['bm-sl'].topics;
  const research = JSON.parse(fs.readFileSync(path.join(root, '..', 'research', 'ib-topics.json'), 'utf8'))['bm-sl'].topics;
  const flags = (list) => list.filter((t) => t.level === 'HL only').map((t) => t.id);
  assert.deepEqual(flags(bm), flags(research));
  assert.equal(flags(bm).length, 18);
  assert.match(read('README.md'), /counts 19 "HL only" entries but names 18/);
});
