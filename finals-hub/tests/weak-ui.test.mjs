// H18 to H20 on screen: formula in plain words, heatmap, top 5, next actions, session builder block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, loadFH, memoryStorage, at } from './helpers.mjs';

const FH = loadFH();
const NOW = at('2026-11-20', 12);
const DAY = 86400000;

function seeded() {
  FH.store.load(memoryStorage(), NOW);
  const s = FH.state;
  const mk = (cls, topic, marks, ageDays, extra) => Object.assign(FH.log.makeError({ classId: cls, topic, source: 'Past paper', questionRef: 'Q' + marks, marksLost: marks, cause: 'content gap', fix: 'Fix ' + topic }, NOW - ageDays * DAY), extra || {});
  s.errors.push(mk('chem-hl', 'S1.1', 4, 30), mk('chem-hl', 'S1.2', 2, 0), mk('chem-hl', 'S1.3', 6, 0), mk('chem-hl', 'S1.4', 3, 0), mk('chem-hl', 'S2.1', 5, 0), mk('chem-hl', 'S2.2', 1, 0), mk('chem-hl', 'S2.3', 7, 0));
  s.errors.push(mk('math-aa-hl', 'T1', 3, 0));
  for (let i = 0; i < 2; i++) s.cards.push(Object.assign(FH.cards.make({ classId: 'chem-hl', topic: 'S1.5', type: 'basic', fields: { q: 'q' + i, a: 'a' } }, NOW), { reviews: 5, agains: 2, lapses: 1 }));
  s.practiceSessions.push({ id: 'ps1', classId: 'eng-lit-hl', startedAt: NOW, markedAt: NOW, targetId: 'P1-A', results: [
    { criterionId: 'P1-A', itemId: 'EP01', topics: ['F2'], self: 4, exam: 2, max: 5 }, { criterionId: 'P1-B', itemId: 'EP01', topics: ['F2'], self: 3, exam: null, max: 5 }] });
  return JSON.parse(JSON.stringify(s));
}

test('H18 H19 H20 Weak spots screen: formula, top 5, heatmap with numbers and no-data cells, actions, block per class', async () => {
  const app = await openApp({ store: seeded(), viewport: { width: 1000, height: 900 } });
  const { page } = app;
  try {
    await page.evaluate((t) => { FH.clock.now = () => t; }, NOW);
    await page.click('#tab-weak');
    await page.selectOption('#weak-class', 'chem-hl');
    const formula = await page.innerText('#formula');
    for (const re of [/loses half its weight every 30 days/, /counts at half weight/, /divided by 10, never more than 1/, /Again rate/, /lapse rate/, /5 or more reviews/,
      /last 5 marked practice sessions/, /self-score is used/, /weights E 0\.5, C 0\.3, P 0\.2/, /no data/, /Redo N logged errors/, /Make K cards/, /Timed chunk on criterion X/, /Review due cards/]) assert.match(formula, re);
    // Chemistry: S1.1 4 marks at 30 days = 2 -> 20; S2.3 7 marks = 70; S1.3 6 -> 60; S2.1 5 -> 50; S1.4 3 -> 30; S1.5: cards only, 10 reviews, againRate 0.4, lapseRate 0.2 -> 30.
    const ranked = await page.$$eval('#ranked li', (l) => l.map((x) => [x.dataset.row, x.innerText.replace(/\s+/g, ' ')]));
    assert.equal(ranked.length, 5);
    assert.deepEqual(ranked.map((r) => r[0]), ['S2.3', 'S1.3', 'S2.1', 'S1.4', 'S1.5']);   // S1.4 and S1.5 tie at 30, label order
    assert.match(ranked[0][1], /70\/100/); assert.match(ranked[0][1], /Redo 1 logged error/);
    assert.match(ranked[1][1], /60\/100/);
    const cell = (k) => page.innerText('#heatmap li[data-topic="' + k + '"]');
    assert.match(await cell('S2.3'), /70 \/ 100/);
    assert.match(await cell('S1.1'), /20 \/ 100/);
    assert.match(await cell('S1.5'), /30 \/ 100/);
    assert.match(await cell('R1.1'), /no data/);
    assert.ok((await page.locator('#heatmap li.nodata').count()) >= 10);
    // Single hue: every colored cell uses the same hue (set in CSS) and the lightness drops as the score rises.
    const light = await page.$$eval('#heatmap li[data-l]', (l) => l.map((x) => [x.innerText, Number(x.dataset.l)]));
    const l70 = light.find((x) => /70 \//.test(x[0]))[1], l20 = light.find((x) => /20 \//.test(x[0]))[1];
    assert.ok(l70 < l20, 'weaker is darker');
    // The session builder block shows the same text the pure function builds, for all five classes.
    const FH2 = loadFH(); FH2.store.load(memoryStorage(), NOW); FH2.state = JSON.parse(JSON.stringify(seeded()));
    for (const c of FH.config.classes) {
      await page.selectOption('#weak-class', c.id);
      const shown = await page.inputValue('#block-text');
      assert.equal(shown, FH2.weak.sessionBlock(FH2.state, c.id, NOW), c.id);
      assert.ok(shown.startsWith('SESSION BUILDER BLOCK\nClass: ' + c.label + ' ('), c.id);
      assert.ok(FH2.weak.wordCount(shown) < 250);
      assert.equal(await page.locator('#block-text[readonly]').count(), 1);
    }
    // English: criterion rows and the suggested target (P1-A: exam 2 of 5 -> 60; P1-B: self 3 of 5 -> 40).
    await page.selectOption('#weak-class', 'eng-lit-hl');
    assert.match(await page.innerText('#criteria-rows li[data-crit=P1-A]'), /60 \/ 100/);
    assert.match(await page.innerText('#criteria-rows li[data-crit=P1-B]'), /40 \/ 100/);
    assert.match(await page.innerText('#criteria-rows li[data-crit=P1-C]'), /no data/);
    assert.match(await page.innerText('#suggested-target'), /^P1-A /);
    assert.match(await page.innerText('#ranked'), /Timed chunk on criterion P1-A/);
    assert.match(await page.innerText('#heatmap li[data-topic=F2]'), /\d+ \/ 100/);
    // Copy button: the clipboard (or the fallback message) is reported, and the box keeps the text.
    await app.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.click('#copy-block');
    await page.waitForFunction(() => document.getElementById('toast').textContent.length > 0);
    assert.match(await page.innerText('#toast'), /Copied|copy it by hand/);
    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.requests, []);
  } finally { await app.browser.close(); }
});
