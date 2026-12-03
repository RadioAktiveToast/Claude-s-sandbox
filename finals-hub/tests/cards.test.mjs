// Cards tab in the browser: H12 decks and card types, H13 grading and due counts, H14 timed daily
// session, H15 bulk add, H16 Anki export and import, H17 leech prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openApp, readStore, loadFH, memoryStorage, at } from './helpers.mjs';

const ready = (page) => page.waitForFunction(() => globalThis.FH && FH.readyAt);
// Moves the app clock forward without waiting.
const advance = (page, ms) => page.evaluate((d) => { const base = FH.clock.now(); const t0 = Date.now(); FH.clock.now = () => base + d + (Date.now() - t0); }, ms);

function seedCards(n, extra) {
  const FH = loadFH();
  const now = Date.now() - 1000;
  FH.store.load(memoryStorage(), now);
  for (let i = 0; i < n; i++) {
    FH.state.cards.push(Object.assign(FH.cards.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'Question ' + i, a: 'Answer ' + i } }, now + i), { id: 'c' + i }));
  }
  FH.state.meta.tab = 'cards';
  if (extra) extra(FH, now);
  return JSON.parse(JSON.stringify(FH.state));
}

test('H12 decks per class and topic; basic, cloze, example (Digital Societies), and quote (English) cards', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    await page.click('#tab-cards');
    const types = async () => page.$$eval('#card-form [name=type] option', (o) => o.map((x) => x.textContent));
    const add = async (cls, topic, type, fields) => {
      await page.click('[data-act=add-card]:not([data-class])');
      await page.selectOption('#card-form [name=classId]', cls);
      await page.selectOption('#card-form [name=type]', type);
      await page.selectOption('#card-form [name=topic]', topic);
      for (const [k, v] of Object.entries(fields)) await page.fill('#card-form [name="f:' + k + '"]', v);
      await page.click('#card-form button[type=submit]');
    };
    await page.click('[data-act=add-card]');
    assert.deepEqual(await types(), ['Question and answer', 'Cloze']);
    await page.selectOption('#card-form [name=classId]', 'ds-sl');
    assert.deepEqual(await types(), ['Question and answer', 'Cloze', 'Real-world example']);
    await page.selectOption('#card-form [name=classId]', 'eng-lit-hl');
    assert.deepEqual(await types(), ['Question and answer', 'Cloze', 'Quote and moment']);
    assert.match(await page.innerText('#panel-cards [data-notice=topics]'), /app categories, not an official topic list/);
    // A card with a missing field is refused.
    await page.click('#card-form button[type=submit]');
    assert.equal(await page.isVisible('#card-form-error'), true);
    await page.click('[data-act=cancel-form]');

    await add('chem-hl', 'S1.1', 'basic', { q: 'Define isotope', a: 'Same protons, different neutrons' });
    await add('chem-hl', 'S1.2', 'cloze', { text: 'The nucleus holds {{c1::protons}} and {{c2::neutrons::particle}}', extra: 'Not electrons' });
    await add('ds-sl', '3.1', 'example', { claim: 'Data brokers trade personal data', evidence: 'A regulator report on data brokers', url: 'https://example.org/report', accessed: '2026-11-16' });
    await add('eng-lit-hl', 'F1', 'quote', { work: 'My Paper 2 play', moment: 'Final scene', quote: 'A short line', note: 'Shows regret' });
    const s = await readStore(page);
    assert.deepEqual(s.cards.map((c) => [c.classId, c.topic, c.type]), [['chem-hl', 'S1.1', 'basic'], ['chem-hl', 'S1.2', 'cloze'], ['ds-sl', '3.1', 'example'], ['eng-lit-hl', 'F1', 'quote']]);
    assert.deepEqual(s.cards[2].fields, { claim: 'Data brokers trade personal data', evidence: 'A regulator report on data brokers', url: 'https://example.org/report', accessed: '2026-11-16' });
    assert.deepEqual(s.cards[3].fields, { work: 'My Paper 2 play', moment: 'Final scene', quote: 'A short line', note: 'Shows regret' });
    // Deck list: per class totals, per topic decks.
    assert.match(await page.innerText('[data-class=chem-hl]'), /2 due of 2/);
    await page.click('[data-class=chem-hl] summary');
    const decks = await page.$$eval('[data-class=chem-hl] details .row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')));
    assert.equal(decks.length, 2);
    assert.match(decks[0], /Structure 1\.1 Introduction to the particulate nature of matter 1 due of 1/);
    // Open a deck, see the card, edit it, delete it.
    await page.click('[data-act=open-deck][data-topic="S1.2"]');
    assert.match(await page.innerText('[data-card]'), /The nucleus holds \[\.\.\.\] and \[particle\]/);
    assert.match(await page.innerText('[data-card]'), /Cloze, new, lapses: 0/);
    await page.click('[data-act=edit]');
    await page.fill('#card-form [name="f:extra"]', 'Electrons are outside');
    await page.click('#card-form button[type=submit]');
    assert.equal((await readStore(page)).cards[1].fields.extra, 'Electrons are outside');
    page.once('dialog', (d) => d.accept());
    await page.click('[data-act=delete-card]');
    assert.equal((await readStore(page)).cards.length, 3);
    // Example and quote cards show the right sides in a session.
    await page.click('[data-act=home]');
    await page.click('[data-act=study][data-class=ds-sl]');
    assert.match(await page.innerText('#card-front'), /Give a real-world example for this claim:\nData brokers trade personal data/);
    await page.keyboard.press('Space');
    assert.equal(await page.innerText('#card-back'), 'A regulator report on data brokers\nSource: https://example.org/report\nAccessed: 2026-11-16');
    await page.click('[data-act=end-session]'); await page.click('[data-act=home]');
    await page.click('[data-act=study][data-class=eng-lit-hl]');
    assert.equal(await page.innerText('#card-front'), 'My Paper 2 play\nFinal scene\nWhich quote?');
    await page.keyboard.press('Space');
    assert.equal(await page.innerText('#card-back'), 'A short line\n\nShows regret');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H13 Again, Hard, Good, Easy with keys 1 to 4 and Space; ladder shown on screen; due count per class', async () => {
  const app = await openApp({ store: seedCards(5, (FH, now) => {
    FH.state.cards.push(FH.cards.make({ classId: 'bm-sl', topic: '1.1', type: 'basic', fields: { q: 'B', a: 'b' } }, now));
  }) });
  const { page } = app;
  try {
    const ladder = await page.innerText('#ladder');
    assert.match(ladder, /Interval ladder in days: 1, 3, 7, 14, 30, 60, 120\./);
    for (const re of [/Again: back to the start, like a new card, and the card comes back after 10 minutes/, /counts as a lapse if the card was in review state, meaning you had answered it Good or Easy since its last lapse; more Again presses while it relearns add no lapse/, /Hard: repeat the current interval\. A new card gets 1 day\./, /Good: move up one step\./, /Easy: move up two steps\./, /Steps stop at 120 days/, /4 or more lapses is a leech/]) assert.match(ladder, re);
    const due = async () => Object.fromEntries(await page.$$eval('[data-class]:has([data-due])', (els) => els.map((e) => [e.getAttribute('data-class'), Number(e.querySelector('[data-due]').textContent)])));
    assert.deepEqual(await due(), { 'math-aa-hl': 0, 'chem-hl': 5, 'bm-sl': 1, 'eng-lit-hl': 0, 'ds-sl': 0 });
    assert.match(await page.innerText('#due-total'), /Due now: 6 of 6 cards/);

    await page.click('[data-act=study][data-class=chem-hl]:not([data-topic])');
    assert.equal(await page.innerText('#card-front'), 'Question 0');
    assert.equal(await page.locator('#card-back').count(), 0);
    assert.equal(await page.locator('.grades button').count(), 0, 'no grading before the answer is shown');
    await page.keyboard.press('3');
    assert.equal(await page.innerText('#card-front'), 'Question 0', 'grade keys do nothing before the answer');
    await page.keyboard.press('Space');
    assert.equal(await page.innerText('#card-back'), 'Answer 0');
    assert.deepEqual(await page.$$eval('.grades button', (b) => b.map((x) => x.innerText.replace(/\s+/g, ' '))), ['1 Again 10 min', '2 Hard 1 day', '3 Good 1 day', '4 Easy 3 days']);
    await page.keyboard.press('3');                       // card 0: Good
    await page.keyboard.press('Space'); await page.keyboard.press('4');   // card 1: Easy
    await page.keyboard.press('Space'); await page.keyboard.press('2');   // card 2: Hard
    await page.keyboard.press('Space'); await page.keyboard.press('1');   // card 3: Again
    await page.click('#show-answer'); await page.click('[data-grade=good]');   // card 4 by mouse
    // Only the Again card is left and it is not due for 10 minutes: a countdown and a Finish button, no card.
    assert.match(await page.innerText('#waiting'), /Next card in 9:5\d|Next card in 10:00/);
    assert.equal(await page.locator('#card-front').count(), 0);
    assert.equal(await page.locator('[data-act=end-session]').first().isVisible(), true);
    let s = await readStore(page);
    const day = 86400000, d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const inDays = (c) => Math.round((c.due - d0.getTime()) / day);
    assert.deepEqual(s.cards.slice(0, 5).map((c) => [c.step, c.reviews, c.agains, c.passed, c.relearn]),
      [[0, 1, 0, true, false], [1, 1, 0, true, false], [0, 1, 0, false, false], [null, 1, 1, false, true], [0, 1, 0, true, false]]);
    assert.deepEqual([0, 1, 2, 4].map((i) => inDays(s.cards[i])), [1, 3, 1, 1]);
    await advance(page, 10 * 60000 + 1000);
    await page.waitForSelector('#card-front');
    assert.equal(await page.innerText('#card-front'), 'Question 3');
    await page.keyboard.press('Space'); await page.keyboard.press('3');
    assert.match(await page.innerText('#done'), /Done for today/);
    s = await readStore(page);
    assert.deepEqual([s.cards[3].step, inDays(s.cards[3]), s.cards[3].relearn], [0, 1, false]);
    await page.click('[data-act=home]');
    assert.deepEqual(await due(), { 'math-aa-hl': 0, 'chem-hl': 0, 'bm-sl': 1, 'eng-lit-hl': 0, 'ds-sl': 0 });
    // Tomorrow the 1 day cards are due again (the Again card got 1 day on its repeat, so 4 cards).
    await advance(page, day);
    await page.click('#tab-log'); await page.click('#tab-cards');
    assert.deepEqual(await due(), { 'math-aa-hl': 0, 'chem-hl': 4, 'bm-sl': 1, 'eng-lit-hl': 0, 'ds-sl': 0 });
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H14 daily session is capped by a 15 or 20 minute timer and ends on a Done for today screen', async () => {
  const app = await openApp({ store: seedCards(30) });
  const { page } = app;
  try {
    assert.deepEqual(await page.$$eval('#card-minutes option', (o) => o.map((x) => x.textContent)), ['15 minutes', '20 minutes']);
    assert.equal(await page.inputValue('#card-minutes'), '20');
    await page.click('[data-act=study]:not([data-class])');
    assert.match(await page.innerText('#time-left'), /^(20:00|19:5\d)$/);
    await page.keyboard.press('Space'); await page.keyboard.press('3');
    await advance(page, 19 * 60000);
    await page.waitForFunction(() => /^0:5\d$/.test(document.getElementById('time-left').textContent));
    assert.equal(await page.locator('#done').count(), 0, 'still running at 19 minutes');
    await advance(page, 61000);
    await page.waitForSelector('#done');
    const done = await page.innerText('#done');
    assert.match(done, /Done for today/); assert.match(done, /Time is up\. You answered 1 card in this session\./);
    assert.equal(await page.locator('.grades, #card-front').count(), 0);
    await page.click('[data-act=home]');
    assert.match(await page.innerText('#panel-cards'), /Done for today You finished a card session today/);
    // 15 minute choice is remembered and used.
    await page.selectOption('#card-minutes', '15');
    assert.equal((await readStore(page)).settings.cardMinutes, 15);
    await page.click('[data-act=study]:not([data-class])');
    assert.match(await page.innerText('#time-left'), /^(15:00|14:5\d)$/);
    // The timer also ends the session at the moment of the next answer.
    await advance(page, 15 * 60000 + 1000);
    await page.waitForSelector('#done');
    // No cards due: the session ends at once with the same screen.
    await page.click('[data-act=home]');
    await page.evaluate(() => { FH.state.cards = FH.state.cards.slice(5, 6); FH.app.refresh(); });
    await page.click('[data-act=study]:not([data-class])');
    await page.keyboard.press('Space'); await page.keyboard.press('4');
    assert.match(await page.innerText('#done'), /Done for today\s+No cards are due\. You answered 1 card/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H15 bulk add: paste "Q: ... | A: ..." lines into a chosen class and topic', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    await page.click('#tab-cards');
    await page.click('details[data-open=bulk] summary');
    await page.selectOption('#bulk-form [name=classId]', 'chem-hl');
    await page.selectOption('#bulk-form [name=topic]', 'R1.1');
    await page.fill('#bulk-form [name=text]', 'Q: Sign of ΔH for an exothermic reaction? | A: Negative\n[Q: State Hess\'s law. | A: Route does not matter.]\nthis line is not a card\n- Q: Unit of enthalpy change? | A: kJ per mol\n');
    await page.click('#bulk-form button[type=submit]');
    const result = await page.innerText('#bulk-result');
    assert.match(result, /3 cards added/); assert.match(result, /Skipped 1 line:/); assert.match(result, /line 3: it is not in the form Q: question \| A: answer/);
    const s = await readStore(page);
    assert.deepEqual(s.cards.map((c) => [c.classId, c.topic, c.type, c.fields.q, c.fields.a]), [
      ['chem-hl', 'R1.1', 'basic', 'Sign of ΔH for an exothermic reaction?', 'Negative'],
      ['chem-hl', 'R1.1', 'basic', 'State Hess\'s law.', 'Route does not matter.'],
      ['chem-hl', 'R1.1', 'basic', 'Unit of enthalpy change?', 'kJ per mol']]);
    assert.match(await page.innerText('[data-class=chem-hl]'), /3 due of 3/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H16 Anki export downloads a tab-separated text file; import reads tab, semicolon, and comma files', async () => {
  const app = await openApp({ store: seedCards(2, (FH, now) => {
    FH.state.cards.push(FH.cards.make({ classId: 'math-aa-hl', topic: 'Own topic', type: 'cloze', fields: { text: 'd/dx sin x = {{c1::cos x}}', extra: '' } }, now));
  }) });
  const { page } = app;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-anki-'));
  try {
    await page.click('details[data-open=anki] summary');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=anki-export]')]);
    assert.match(download.suggestedFilename(), /^finals-hub-anki-\d{4}-\d\d-\d\d\.txt$/);
    const file = path.join(dir, 'export.txt');
    await download.saveAs(file);
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text, '#separator:tab\n#html:false\n#tags column:3\nQuestion 0\tAnswer 0\tclass::chem-hl topic::S1.1\nQuestion 1\tAnswer 1\tclass::chem-hl topic::S1.1\nd/dx sin x = {{c1::cos x}}\t\tclass::math-aa-hl topic::Own_topic\n');
    // Importing the same cards again would only add exact duplicates, which are skipped now, so clear them first.
    await page.evaluate(() => { FH.state.cards = []; FH.store.save(); FH.app.refresh(); });
    // Import the app's own export (tags decide class and topic), then a semicolon file and a comma file.
    const importFile = async (name, content) => {
      fs.writeFileSync(path.join(dir, name), content);
      await page.selectOption('#anki-form [name=classId]', 'bm-sl');
      await page.selectOption('#anki-form [name=topic]', '1.2');
      await page.setInputFiles('#anki-form [name=file]', path.join(dir, name));
      const before = (await readStore(page)).cards.length;
      await page.click('#anki-form button[type=submit]');
      await page.waitForFunction((n) => FH.state.cards.length > n, before);
      return (await readStore(page)).cards.slice(before).map((c) => [c.classId, c.topic, c.type, c.fields.q || c.fields.text, c.fields.a ?? c.fields.extra]);
    };
    assert.deepEqual(await importFile('own.txt', text), [['chem-hl', 'S1.1', 'basic', 'Question 0', 'Answer 0'], ['chem-hl', 'S1.1', 'basic', 'Question 1', 'Answer 1'], ['math-aa-hl', 'Own topic', 'cloze', 'd/dx sin x = {{c1::cos x}}', '']]);
    assert.match(await page.innerText('#anki-result'), /3 cards added/);
    assert.deepEqual(await importFile('semi.txt', '"What; why?";"Because ""yes""";class::ds-sl topic::3.2\n'), [['ds-sl', '3.2', 'basic', 'What; why?', 'Because "yes"']]);
    assert.deepEqual(await importFile('comma.csv', '"Front, with comma","Back\nsecond line"\n{{c1::Paris}} is in France,note\n'), [['bm-sl', '1.2', 'basic', 'Front, with comma', 'Back\nsecond line'], ['bm-sl', '1.2', 'cloze', '{{c1::Paris}} is in France', 'note']]);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('H17 a card with 4 or more lapses is flagged as a leech with a rewrite or split prompt', async () => {
  const app = await openApp({ store: seedCards(2, (FH) => {
    Object.assign(FH.state.cards[0], { lapses: 3, passed: true, step: 2, reviews: 9, agains: 3 });
  }) });
  const { page } = app;
  try {
    assert.equal(await page.locator('[data-class=chem-hl] .badge.flag').count(), 0, '3 lapses is not a leech');
    await page.click('[data-act=study][data-class=chem-hl]:not([data-topic])');
    assert.equal(await page.locator('[data-leech]').count(), 0);
    await page.keyboard.press('Space'); await page.keyboard.press('1');     // fourth lapse
    assert.equal((await readStore(page)).cards[0].lapses, 4);
    await page.keyboard.press('Space'); await page.keyboard.press('3');     // card 1 Good; the leech comes back after 10 minutes
    await advance(page, 10 * 60000 + 1000); await page.waitForSelector('#card-front');
    assert.equal(await page.innerText('#card-front'), 'Question 0');
    const prompt = await page.innerText('[data-leech]');
    assert.match(prompt, /Leech: you have missed this card 4 times\. Rewrite it so it asks one small thing, or split it into two cards\./);
    // Split: edit this card, then a new card form opens for the same deck.
    await page.click('[data-leech] [data-act=split]');
    await page.fill('#card-form [name="f:q"]', 'First half?');
    await page.click('#card-form button[type=submit]');
    assert.match(await page.innerText('#panel-cards h2'), /Add a card/);
    assert.equal(await page.inputValue('#card-form [name=classId]'), 'chem-hl');
    assert.equal(await page.inputValue('#card-form [name=topic]'), 'S1.1');
    await page.fill('#card-form [name="f:q"]', 'Second half?');
    await page.fill('#card-form [name="f:a"]', 'Second answer');
    await page.click('#card-form button[type=submit]');
    const s = await readStore(page);
    assert.equal(s.cards.length, 3);
    assert.deepEqual([s.cards[0].fields.q, s.cards[0].lapses, s.cards[2].fields.q, s.cards[2].lapses], ['First half?', 0, 'Second half?', 0]);
    assert.equal(await page.locator('[data-leech]').count(), 0, 'rewritten card is no longer a leech');
    // Deck list and deck view show the flag for a leech.
    await page.evaluate(() => { FH.state.cards[1].lapses = 6; FH.store.save(); });
    await page.click('[data-act=end-session]'); await page.click('[data-act=home]');
    assert.match(await page.innerText('[data-class=chem-hl] .badge.flag'), /1 leech/);
    await page.click('[data-class=chem-hl] summary');
    await page.click('[data-act=open-deck]');
    assert.match(await page.innerText('[data-card=c1]'), /lapses: 6 Leech: rewrite or split/);
    // Rewrite from the deck clears the flag.
    await page.click('[data-card=c1] [data-act=edit]');
    assert.match(await page.innerText('#panel-cards'), /Saving this card resets its lapse count/);
    await page.click('#card-form button[type=submit]');
    assert.equal((await readStore(page)).cards[1].lapses, 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
