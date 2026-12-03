// H21 H23 H27 in the browser: the bank browser, the kinds of draw, and next unseen over the whole bank.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openApp, loadFH, readStore, setClock, at, root } from './helpers.mjs';

const FH = loadFH();
const readBank = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src', 'bank', f), 'utf8'));
const bank = { poems: readBank('english-poems.json'), prose: readBank('english-prose.json'), cases: readBank('ds-cases.json') };
const D1 = at('2026-12-01', 10, 0), D2 = at('2027-02-10', 10, 0);
const store = () => ({ ...FH.store.defaults(D1), meta: { ...FH.store.defaults(D1).meta, tab: 'practice' } });

async function open(clock = D1, cls) {
  const app = await openApp({ store: store() });
  await setClock(app.page, clock);
  await app.page.reload(); await app.page.waitForFunction(() => globalThis.FH && FH.readyAt);
  await app.page.click('#tab-practice');
  if (cls) await app.page.selectOption('#practice-class', cls);
  return app;
}

test('H21 H23 bank browser: every English item shows title, author and dates, source URL, rights, structure check, and Claude-written beside each question', async () => {
  const app = await open();
  const { page } = app;
  try {
    await page.click('details[data-open=bank] summary');
    const cards = await page.$$eval('[data-bank]', (n) => n.map((x) => ({ id: x.dataset.bank, text: x.innerText, links: [...x.querySelectorAll('a')].map((a) => a.href),
      badges: [...x.querySelectorAll('li .badge.flag')].map((b) => b.textContent), qs: x.querySelectorAll('ul.plain li').length })));
    const items = bank.poems.concat(bank.prose);
    assert.equal(cards.length, 30);
    for (const it of items) {
      const c = cards.find((x) => x.id === it.id);
      assert.ok(c, it.id);
      for (const part of [it.title, it.author, '(' + it.authorBorn + ' to ' + it.authorDied + ')', 'first published ' + it.firstPublished, it.rights, 'Structure check: ' + it.structureCheck.status]) {
        assert.ok(c.text.replace(/\s+/g, ' ').includes(part.replace(/\s+/g, ' ')), it.id + ' shows ' + part);
      }
      assert.ok(c.links.includes(it.sourceUrl), it.id + ' links its source');
      assert.equal(c.qs, it.guidingQuestions.length); assert.deepEqual(c.badges, it.guidingQuestions.map(() => 'Claude-written'));
      assert.ok(!c.text.includes(it.text.slice(0, 60)), it.id + ' passage text is not shown in the browser');
      assert.match(c.text, /Unused/);
    }
    assert.match(await page.innerText('#panel-practice'), /Every question was written by Claude and is not an official IB question/);
    // Digital Societies.
    await page.selectOption('#practice-class', 'ds-sl');   // the browser stays open when the class changes
    assert.equal(await page.$eval('details[data-open=bank]', (d) => d.open), true);
    const ds = await page.$$eval('[data-bank]', (n) => n.map((x) => ({ id: x.dataset.bank, text: x.innerText.replace(/\s+/g, ' '), badges: [...x.querySelectorAll('.badge.flag')].map((b) => b.textContent), links: [...x.querySelectorAll('a')].map((a) => a.href) })));
    assert.equal(ds.length, 20);
    for (const it of bank.cases) {
      const c = ds.find((x) => x.id === it.id);
      assert.ok(c.text.includes(it.title) && c.text.includes(it.rights) && c.text.includes('Structure check: ' + it.structureCheck.status), it.id);
      assert.ok(c.text.includes(it.sourceUrl), it.id + ' source line');
      const fict = it.sources.filter((s) => s.origin === 'fictional').length;
      assert.equal(c.badges.filter((b) => b === 'Claude-written fictional scenario, not real data').length, fict, it.id + ' fictional notice');
      assert.equal(c.badges.filter((b) => b === 'Claude-written').length, it.questions.length, it.id + ' label beside every question');
      for (const q of it.questions) assert.ok(c.text.includes('(' + q.marks + ' marks)'), it.id + ' marks shown');
      for (const s of it.sources.filter((x) => x.origin !== 'fictional')) assert.ok(c.text.includes(s.attribution) && c.links.includes(s.url), it.id + ' attribution');
    }
    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.requests, []);
  } finally { await app.browser.close(); }
});

test('H27 next unseen through the screen: 15 different poems, then the bank says it is exhausted and starts a new cycle; the browser shows Used', async () => {
  const app = await open();
  const { page } = app;
  try {
    await page.evaluate(() => { let x = 12345; FH.random = () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; });
    await page.selectOption('#kind-select', 'poem');
    const seen = [];
    for (let i = 0; i < 16; i++) {
      await page.click('#next-unseen');
      if (i < 15) assert.equal(await page.locator('#exhausted').count(), 0, 'draw ' + i + ' is not exhausted');
      else assert.match(await page.innerText('#exhausted'), /bank is exhausted\. Starting a new cycle\./);
      await page.click('[data-flow=to-plan]'); await page.click('[data-flow=start-plan]');
      const s = await readStore(page);
      seen.push(s.practiceSessions[s.practiceSessions.length - 1].itemIds[0]);
      if (i < 15) assert.equal(s.bankUsed.length, i + 1);
      else assert.deepEqual(s.bankUsed, [seen[15]], 'a new cycle starts with the item just shown');
      await page.click('[data-flow=cancel]'); await page.click('[data-flow=cancel-yes]');
    }
    assert.equal(new Set(seen.slice(0, 15)).size, 15, 'no repeat inside the first cycle');
    assert.equal((await readStore(page)).practiceSessions.length, 0);
    await page.click('details[data-open=bank] summary');
    assert.equal(await page.locator('[data-bank] [data-used]:text-is("Used")').count(), 1);
    assert.match(await page.innerText('#kind-select option[value=poem]'), /Poem \(14 of 15 items unseen\)/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H21 H27 Digital Societies kinds: Paper 2 set 75 minutes, full Paper 1 is two sets for 90 minutes; choosing an item counts it as used', async () => {
  const app = await open(D2, 'ds-sl');
  const { page } = app;
  try {
    assert.deepEqual(await page.$$eval('#kind-select option', (o) => o.map((x) => x.textContent)),
      ['Paper 1 set (one question, 20 marks) (10 of 10 items unseen)', 'Paper 2 set (four sources, 24 marks), 75 minutes (10 of 10 items unseen)', 'Full Paper 1 (two Paper 1 sets, 40 marks), 90 minutes (10 of 10 items unseen)']);
    await page.selectOption('#kind-select', 'ds-p2'); await page.click('#next-unseen');
    assert.equal(await page.isChecked('input[name=mode][value=full]'), true);
    await page.click('[data-flow=to-plan]'); await page.click('[data-flow=start-plan]');
    assert.equal(await page.locator('.passage').count(), 4, 'four sources');
    assert.match(await page.innerText('#panel-practice'), /\(2 marks\)[\s\S]*\(4 marks\)[\s\S]*\(6 marks\)[\s\S]*\(12 marks\)/);
    assert.equal(await page.locator('.badge.flag:text-is("Claude-written fictional scenario, not real data")').count() > 0, true);
    await page.click('[data-flow=to-write]');
    assert.match(await page.innerText('#timer'), /^(75:00|74:5\d)$/);
    assert.equal(await page.locator('#pause-btn').count(), 0);
    await page.click('[data-flow=cancel]'); await page.click('[data-flow=cancel-yes]');
    await page.selectOption('#kind-select', 'ds-p1full'); await page.click('#next-unseen');
    await page.click('[data-flow=to-plan]'); await page.click('[data-flow=start-plan]');
    assert.equal(await page.locator('[data-item]').count(), 2, 'two Paper 1 sets');
    await page.click('[data-flow=to-write]');
    assert.match(await page.innerText('#timer'), /^(90:00|89:5\d)$/);
    assert.equal(await page.locator('[data-answer]').count(), 2);
    await page.click('[data-flow=cancel]'); await page.click('[data-flow=cancel-yes]');
    // Choosing an item from the browser (a Paper 1 set) uses it up the moment its text is shown.
    await page.click('details[data-open=bank] summary');
    const usedNow = (await readStore(page)).bankUsed;
    const pick = bank.cases.filter((c) => c.paper === 'p1' && !usedNow.includes(c.id))[0].id;
    await page.click('[data-bank=' + pick + '] [data-act=use-item]');
    assert.equal((await readStore(page)).bankUsed.includes(pick), false, 'not used before the text is shown');
    await page.click('[data-flow=to-plan]'); await page.click('[data-flow=start-plan]');
    assert.ok((await readStore(page)).bankUsed.includes(pick));
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
