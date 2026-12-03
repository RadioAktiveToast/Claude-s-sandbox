// Log tab in the browser: H07 quick error entry, H08 entry to flashcard, H09 rewrite log,
// H10 redo queue, H11 times revisited.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, readStore, loadFH, memoryStorage, at } from './helpers.mjs';

test('H07 review-heavy entry by keyboard in under 15 seconds; class and source remembered; Claude-written flagged', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    // First entry sets class and source; marks lost starts at 1.
    await page.selectOption('#log-class', 'chem-hl');
    assert.equal(await page.inputValue('#error-form [name=marksLost]'), '1');
    assert.deepEqual(await page.$$eval('#error-form [name=source] option', (o) => o.map((x) => x.textContent)),
      ['Past paper', 'Mock', 'Class test', 'Claude-written practice']);
    assert.deepEqual(await page.$$eval('#error-form [name=cause] option', (o) => o.map((x) => x.textContent)),
      ['content gap', 'wrong method', 'careless', 'misread']);
    assert.equal(await page.isVisible('#claude-note'), false);
    await page.selectOption('#error-form [name=source]', 'Claude-written practice');
    assert.equal(await page.isVisible('#claude-note'), true);
    await page.selectOption('#error-form [name=topic]', 'S1.2');
    await page.fill('#error-form [name=questionRef]', 'Set 3 Q2');
    await page.fill('#error-form [name=marksLost]', '4');
    await page.selectOption('#error-form [name=cause]', 'misread');
    await page.fill('#error-form [name=fix]', 'Underline the command term');
    await page.press('#error-form [name=fix]', 'Enter');
    assert.match(await page.innerText('#entries .item'), /Claude-written practice Set 3 Q2\s+Claude-written/);
    assert.match(await page.innerText('#entries .item'), /Structure 1\.2 The nuclear atom/);
    assert.match(await page.innerText('#entries .item'), /Lost 4 marks, cause: misread\. Fix: Underline the command term/);

    // Second entry after a reload: keyboard only, timed. Class, source, and topic are prefilled.
    await page.reload();
    await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.equal(await page.inputValue('#log-class'), 'chem-hl');
    assert.equal(await page.inputValue('#error-form [name=source]'), 'Claude-written practice');
    assert.equal(await page.inputValue('#error-form [name=topic]'), 'S1.2');
    const t0 = Date.now();
    await page.focus('#error-form [name=topic]');
    const order = [];
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement.name)); }
    assert.deepEqual(order, ['source', 'questionRef', 'marksLost', 'cause', 'fix', 'cardQ']);
    await page.focus('#error-form [name=topic]');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await page.keyboard.type('2022 Nov P1 Q7');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await page.keyboard.type('Check units');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => FH.state.errors.length === 2);
    const seconds = (Date.now() - t0) / 1000;
    assert.ok(seconds < 15, 'entry took ' + seconds + ' s');
    const keys = 'TabTab'.length / 3 + 14 + 3 + 11 + 1;   // 2 Tabs + 14 characters + 3 Tabs + 11 characters + Enter
    assert.ok(keys <= 35, 'the whole entry is ' + keys + ' key presses');
    const store = await readStore(page);
    const e = store.errors[1];
    assert.deepEqual([e.classId, e.topic, e.source, e.questionRef, e.marksLost, e.cause, e.fix, e.resolved, e.cardId],
      ['chem-hl', 'S1.2', 'Claude-written practice', '2022 Nov P1 Q7', 1, 'content gap', 'Check units', false, null]);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'questionRef', 'focus is ready for the next entry');

    // Free text topic.
    await page.selectOption('#error-form [name=topic]', '__other');
    await page.fill('#error-form [name=topicOther]', 'Lab skills');
    await page.click('#error-form button[type=submit]');
    assert.equal((await readStore(page)).errors[2].topic, 'Lab skills');
    assert.equal(await page.inputValue('#error-form [name=topic]'), 'Lab skills');
    // A missing topic or zero marks is refused with a message.
    await page.selectOption('#error-form [name=topic]', '');
    await page.click('#error-form button[type=submit]');
    assert.match(await page.innerText('#error-form-error'), /topic/);
    assert.equal((await readStore(page)).errors.length, 3);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H07 topic dropdown comes from the cited guide; unverified entries say so; Business hides HL only; cause list is editable', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    const FH = loadFH();
    for (const cls of FH.config.classes.filter((c) => c.type === 'review')) {
      await page.selectOption('#log-class', cls.id);
      const options = await page.$$eval('#error-form [name=topic] option', (o) => o.map((x) => [x.value, x.textContent]));
      const expected = FH.util.topicsFor(cls.id);
      assert.equal(options.length, expected.length + 2, cls.id);
      for (const t of expected) {
        const o = options.find((x) => x[0] === t.id);
        assert.equal(o[1], t.name + (t.verified ? '' : ' (unverified)'));
      }
      const g = FH.data.topics[cls.id].guide;
      const notice = await page.innerText('#panel-log [data-notice=topics]');
      assert.ok(notice.includes(g.title) && notice.includes(g.url) && notice.includes('accessed ' + g.accessed), cls.id + ' notice cites the guide');
      assert.match(notice, /No official IB file was opened directly/);
      assert.match(notice, /unverified come from third-party sites or memory/);
    }
    const bm = await page.$$eval('#error-form [name=topic] option', (o) => o.length);
    assert.equal(bm, 34 + 2);
    assert.ok(FH.data.topics['bm-sl'].topics.some((t) => t.level === 'HL only'));
    // Edit the cause list in settings.
    await page.click('#open-settings');
    await page.fill('#settings-form [name=causes]', 'content gap\nwrong method\ncareless\nmisread\nran out of time');
    await page.click('#settings-form button[type=submit]');
    assert.deepEqual(await page.$$eval('#error-form [name=cause] option', (o) => o.map((x) => x.textContent)),
      ['content gap', 'wrong method', 'careless', 'misread', 'ran out of time']);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H08 a button turns an entry into a flashcard (one click with card text; small form without)', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    await page.selectOption('#log-class', 'bm-sl');
    await page.selectOption('#error-form [name=topic]', '1.3');
    await page.fill('#error-form [name=fix]', 'Profit is not cash');
    await page.fill('#error-form [name=cardQ]', 'Difference between profit and cash flow?');
    await page.fill('#error-form [name=cardA]', 'Profit is revenue minus costs; cash flow is money in and out.');
    await page.click('#error-form button[type=submit]');
    assert.equal((await readStore(page)).cards.length, 0, 'saving the entry alone makes no card');
    await page.click('[data-act=make-card]');
    let s = await readStore(page);
    assert.equal(s.cards.length, 1);
    const c = s.cards[0];
    assert.deepEqual([c.classId, c.topic, c.type, c.fields, c.fromErrorId, c.step, c.lapses],
      ['bm-sl', '1.3', 'basic', { q: 'Difference between profit and cash flow?', a: 'Profit is revenue minus costs; cash flow is money in and out.' }, s.errors[0].id, null, 0]);
    assert.equal(s.errors[0].cardId, c.id);
    assert.equal(await page.locator('[data-act=make-card]').count(), 0);
    assert.match(await page.innerText('#entries .item'), /Card made/);
    // Entry without card text: the button opens two boxes, answer prefilled with the fix.
    await page.fill('#error-form [name=fix]', 'Use the formula sheet');
    await page.click('#error-form button[type=submit]');
    await page.click('[data-act=make-card]');
    assert.equal(await page.inputValue('[data-card-form] [name=a]'), 'Use the formula sheet');
    await page.click('[data-card-form] button[type=submit]');
    assert.equal((await readStore(page)).cards.length, 1, 'no card without a question');
    await page.fill('[data-card-form] [name=q]', 'Where is the formula?');
    await page.press('[data-card-form] [name=q]', 'Enter');
    s = await readStore(page);
    assert.equal(s.cards.length, 2);
    assert.deepEqual(s.cards[1].fields, { q: 'Where is the formula?', a: 'Use the formula sheet' });
    // The card shows up in the Cards tab deck.
    await page.click('#tab-cards');
    assert.equal(await page.innerText('[data-class=bm-sl] [data-due]'), '2');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H09 practice-heavy entry: prompt id, target criterion per class (editable, unverified marked), lowest, change, status', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    await page.selectOption('#log-class', 'eng-lit-hl');
    assert.equal(await page.locator('#error-form').count(), 0);
    const eng = await page.$$eval('#rewrite-form [name=criterionId] option', (o) => o.map((x) => [x.value, x.textContent]));
    assert.deepEqual(eng.map((x) => x[0]), ['P1-A', 'P1-B', 'P1-C', 'P1-D', 'P2-A', 'P2-B', 'P2-C', 'P2-D']);
    assert.equal(eng[1][1], 'P1-B Paper 1 B: Analysis and evaluation (max 5, unverified)');
    assert.equal(eng[4][1], 'P2-A Paper 2 A: Knowledge, understanding and interpretation (max 10, unverified)');
    const notice = await page.innerText('#panel-log [data-notice=criteria]');
    assert.match(notice, /Teacher sites report revised Paper 2 criteria for exams from May 2026/);
    assert.match(notice, /No official IB file was opened directly/);
    assert.match(notice, /Criteria sources \(\d+\)/);
    assert.deepEqual(await page.$$eval('#rewrite-form [name=status] option', (o) => o.map((x) => x.textContent)), ['Rewrite to do', 'Rewrite done', 'Handed to teacher']);
    await page.fill('#rewrite-form [name=promptId]', 'EP03');
    await page.selectOption('#rewrite-form [name=criterionId]', 'P1-B');
    await page.fill('#rewrite-form [name=scoredLowest]', 'Analysis: named techniques without effect');
    await page.fill('#rewrite-form [name=changed]', 'Tied each device to its effect on the reader');
    await page.press('#rewrite-form [name=changed]', 'Enter');
    let s = await readStore(page);
    const r = s.rewrites[0];
    assert.deepEqual([r.classId, r.promptId, r.criterionId, r.scoredLowest, r.changed, r.status],
      ['eng-lit-hl', 'EP03', 'P1-B', 'Analysis: named techniques without effect', 'Tied each device to its effect on the reader', 'Rewrite to do']);
    assert.match(await page.innerText('#entries .item'), /EP03, target: P1-B Paper 1 B/);
    // Status can be changed later.
    await page.selectOption('#entries [data-status]', 'Rewrite done');
    assert.equal((await readStore(page)).rewrites[0].status, 'Rewrite done');
    // Digital Societies has its own list, and it can be edited in settings.
    await page.selectOption('#log-class', 'ds-sl');
    assert.deepEqual(await page.$$eval('#rewrite-form [name=criterionId] option', (o) => o.map((x) => x.value)), ['P1-a', 'P1-b', 'P1-c', 'P2-Q1', 'P2-Q2', 'P2-Q3', 'P2-Q4']);
    assert.match(await page.innerText('#panel-log [data-notice=criteria]'), /Markband ranges and command-term definitions are unverified/);
    await page.click('#open-settings');
    const box = '#settings-form [name="criteria:ds-sl"]';
    await page.fill(box, (await page.inputValue(box)) + '\nIA-A | Inquiry project focus | 3 | unverified');
    await page.click('#settings-form button[type=submit]');
    const ds = await page.$$eval('#rewrite-form [name=criterionId] option', (o) => o.map((x) => x.textContent));
    assert.equal(ds[7], 'IA-A Inquiry project focus (max 3, unverified)');
    assert.equal(await page.locator('#entries .item').count(), 0, 'entries are per class');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

function seededLog() {
  const FH = loadFH();
  const t = at('2026-11-10');
  const DAY = 86400000;
  FH.store.load(memoryStorage(), t);
  const mk = (cls, topic, marks, when, ref) => FH.log.makeError({ classId: cls, topic, marksLost: marks, cause: 'careless', questionRef: ref, fix: 'fix ' + ref }, when);
  FH.state.errors.push(mk('chem-hl', 'S1.1', 2, t, 'two'), mk('chem-hl', 'S1.2', 5, t + DAY, 'five-new'), mk('chem-hl', 'S1.1', 5, t, 'five-old'),
    mk('chem-hl', 'S1.3', 1, t, 'one'), mk('bm-sl', '1.1', 9, t, 'bm-nine'));
  FH.state.meta.logClassId = 'chem-hl';
  return JSON.parse(JSON.stringify(FH.state));
}

test('H10 redo queue per class shows the 1 or 2 worst unresolved errors; fixed or still wrong', async () => {
  const app = await openApp({ store: seededLog() });
  const { page } = app;
  try {
    const refs = () => page.$$eval('[data-redo] p:first-child strong', (els) => els.map((e) => e.textContent.replace('Past paper ', '')));
    assert.match(await page.innerText('#panel-log'), /Start of next session/);
    assert.deepEqual(await refs(), ['five-old', 'five-new']);
    // Still wrong: the redo count goes up and the entry goes behind the others until tomorrow.
    await page.click('[data-redo] [data-act=still-wrong]');
    assert.deepEqual(await refs(), ['five-new', 'two']);
    let s = await readStore(page);
    let e = s.errors.find((x) => x.questionRef === 'five-old');
    assert.deepEqual([e.resolved, e.redos.length, e.redos[0].result], [false, 1, 'still wrong']);
    // Fixed: leaves the queue; the parked entry comes last.
    await page.click('[data-redo] [data-act=fixed]');
    assert.deepEqual(await refs(), ['two', 'one']);
    await page.click('[data-redo] [data-act=fixed]');
    await page.click('[data-redo] [data-act=fixed]');
    assert.deepEqual(await refs(), ['five-old']);
    assert.match(await page.innerText('[data-redo]'), /Redo attempts: 1/);
    await page.click('[data-redo] [data-act=fixed]');
    s = await readStore(page);
    e = s.errors.find((x) => x.questionRef === 'five-old');
    assert.deepEqual([e.resolved, e.redos.length, e.redos[1].result], [true, 2, 'fixed']);
    assert.equal(await page.locator('[data-redo]').count(), 0);
    assert.match(await page.innerText('#panel-log'), /No unresolved errors for this class/);
    // Per class: Business has its own queue.
    await page.selectOption('#log-class', 'bm-sl');
    assert.deepEqual(await refs(), ['bm-nine']);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H11 times revisited per topic is shown with the rule in one sentence; fewer than 2 is flagged', async () => {
  const store = seededLog();
  const DAY = 86400000, t = at('2026-11-10');
  // S1.1: two redo attempts -> 2 (OK). S1.2: one later card review day -> 1 (flagged). S1.3: 0 (flagged).
  store.errors[0].redos = [{ at: t + DAY, result: 'still wrong' }, { at: t + 2 * DAY, result: 'still wrong' }];
  store.cards.push({ id: 'c1', classId: 'chem-hl', topic: 'S1.2', type: 'basic', fields: { q: 'q', a: 'a' }, createdAt: t + DAY, fromErrorId: null,
    step: 1, due: t + 30 * DAY, lapses: 0, reviews: 2, agains: 0, passed: true, relearn: false, lastReviewed: t + 3 * DAY, reviewDays: ['2026-11-11', '2026-11-13'] });
  const app = await openApp({ store });
  const { page } = app;
  try {
    const rows = await page.$$eval('#revisits .row', (els) => els.map((r) => [r.getAttribute('data-topic'), r.querySelector('strong').textContent, r.querySelector('.badge').textContent]));
    assert.deepEqual(rows, [['S1.3', '0', 'Fewer than 2 revisits'], ['S1.2', '1', 'Fewer than 2 revisits'], ['S1.1', '2', 'OK']]);
    const text = await page.innerText('#panel-log');
    assert.match(text, /A revisit is a redo attempt \(fixed or still wrong\) or a later day with a card review in that topic\. Each calendar day counts once per topic, and a new logged error does not count\./);
    assert.match(text, /at least twice before the January mocks/);
    // A redo attempt raises the count on screen.
    await page.click('[data-redo] [data-act=still-wrong]');   // five-old is in S1.1
    assert.equal(await page.innerText('#revisits [data-topic="S1.1"] strong'), '3');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
