// H03 JSON export and import round trip in the browser, H04 CSV backup downloads, H28 performance.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openApp, readStore, loadFH, memoryStorage, at, KEY } from './helpers.mjs';

const ready = (page) => page.waitForFunction(() => globalThis.FH && FH.readyAt);
// meta.rev counts saves (two-tab check), so it differs after an import.
const norm = (s) => ({ ...s, meta: { ...s.meta, rev: 0 } });
const AWKWARD = 'He said "no", then:\nline two; café ñ 日本 ΔH, tab\there <b>&amp;</b> \'single\' \\ back';

// A store with every entity type and awkward text everywhere text can go.
function fullStore() {
  const FH = loadFH();
  const now = at('2026-11-10');
  FH.store.load(memoryStorage(), now);
  const s = FH.state, L = FH.log, K = FH.cards, S = FH.scheduler;
  s.settings.theme = 'dark';
  s.settings.causes.push('ran out of time, "again"');
  s.settings.criteria['ds-sl'].push({ id: 'X-1', name: 'Extra: ' + AWKWARD.replace(/[\n|]/g, ' '), max: 7, unverified: true });
  s.settings.rubrics['eng-lit-hl'] = AWKWARD;
  s.settings.rubrics['ds-sl'] = 'Markband 7-8: ' + AWKWARD;
  s.settings.mockEndDate = '2027-01-22';
  s.settings.cardMinutes = 15;
  s.meta.lastTopic = { 'chem-hl': AWKWARD };
  s.meta.lastSource = 'Mock';
  s.meta.logClassId = 'chem-hl';
  s.meta.cardsDoneOn = '2026-11-09';
  let e = L.makeError({ classId: 'chem-hl', topic: 'Own: ' + AWKWARD, source: 'Claude-written practice', questionRef: 'Q "4", b', marksLost: 3, cause: 'ran out of time, "again"', fix: AWKWARD, cardQ: AWKWARD, cardA: 'a,b' }, now);
  e = L.recordRedo(L.recordRedo(e, 'still wrong', now + 1000), 'fixed', now + 2000);
  s.errors.push(e, L.makeError({ classId: 'bm-sl', topic: '1.1', marksLost: 1, cause: 'careless' }, now + 5));
  s.rewrites.push(L.makeRewrite({ classId: 'eng-lit-hl', promptId: 'EP01', criterionId: 'P1-B', scoredLowest: AWKWARD, changed: 'x, "y"', status: 'Rewrite done', sessionId: 'p1' }, now));
  let graded = K.make({ classId: 'chem-hl', topic: 'Own: ' + AWKWARD, type: 'basic', fields: { q: AWKWARD, a: 'A' } }, now);
  for (const g of ['good', 'again', 'hard', 'easy']) graded = S.grade(graded, g, now + 86400000);
  graded.fromErrorId = e.id;
  s.cards.push(graded,
    K.make({ classId: 'math-aa-hl', topic: 'T1', type: 'cloze', fields: { text: 'The derivative of sin x is {{c1::cos x}}', extra: AWKWARD } }, now),
    K.make({ classId: 'ds-sl', topic: '3.1', type: 'example', fields: { claim: AWKWARD, evidence: 'E', url: 'https://example.org/a?b=1,2&c="d"', accessed: '2026-11-16' } }, now),
    K.make({ classId: 'eng-lit-hl', topic: 'F2', type: 'quote', fields: { work: 'W', moment: 'M', quote: AWKWARD, note: '' } }, now));
  s.practiceSessions.push({ id: 'p1', classId: 'eng-lit-hl', answer: AWKWARD, scores: { 'P1-A': { self: 3, examiner: 2 } }, nested: [[1, null, true], { deep: AWKWARD }] });
  s.bankUsed.push('EP01', 'DS02');
  s.handIns.push(now);
  return JSON.parse(JSON.stringify(s));
}

test('H03 JSON export, wipe, import: the store is deep-equal with every entity type and awkward text', async () => {
  const seeded = fullStore();
  const app = await openApp({ store: seeded });
  const { page } = app;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-json-'));
  try {
    for (const k of ['errors', 'rewrites', 'cards', 'practiceSessions', 'bankUsed', 'handIns']) assert.ok(seeded[k].length > 0, k + ' is seeded');
    await page.click('#open-settings');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=export-json]')]);
    assert.match(download.suggestedFilename(), /^finals-hub-backup-\d{4}-\d\d-\d\d\.json$/);
    const file = path.join(dir, 'backup.json');
    await download.saveAs(file);
    const before = await readStore(page);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), before, 'the file is the store');
    assert.ok(before.meta.lastExportAt > 0);
    assert.deepEqual({ ...before, meta: { ...before.meta, lastExportAt: null, rev: 0 } }, { ...seeded, meta: { ...seeded.meta, tab: before.meta.tab, rev: 0 } }, 'loading and exporting changed nothing else');
    assert.match(await page.innerText('#storage-warning'), /Last JSON export: today/);
    // Wipe everything, as a cleared browser would.
    await page.evaluate(() => { localStorage.clear(); });
    await page.reload(); await ready(page);
    const wiped = await readStore(page);
    assert.equal(wiped, null);
    assert.equal(await page.evaluate(() => FH.state.errors.length + FH.state.cards.length + FH.state.rewrites.length), 0);
    assert.match(await page.innerText('#storage-warning'), /never exported/);
    // Import.
    await page.click('#open-settings');
    page.once('dialog', (d) => d.accept());
    await page.setInputFiles('#import-json', file);
    await page.waitForFunction(() => FH.state.cards.length === 4);
    assert.deepEqual(norm(await readStore(page)), norm(before));
    assert.deepEqual(norm(await page.evaluate(() => JSON.parse(JSON.stringify(FH.state)))), norm(before));
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'imported theme applies');
    // And it survives a reload and shows on screen.
    await page.reload(); await ready(page);
    assert.deepEqual(norm(await readStore(page)), norm(before));
    await page.click('#tab-log');
    await page.selectOption('#log-class', 'chem-hl');
    assert.ok((await page.innerText('#entries')).includes('café ñ 日本 ΔH'));
    // A wrong file is refused and changes nothing.
    fs.writeFileSync(path.join(dir, 'bad.json'), '{"app":"something else"}');
    await page.click('#open-settings');
    page.once('dialog', (d) => d.accept());
    await page.setInputFiles('#import-json', path.join(dir, 'bad.json'));
    await page.waitForFunction(() => document.getElementById('toast').textContent.includes('not a finals-hub export'));
    assert.deepEqual(norm(await readStore(page)), norm(before));
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('H04 CSV backup buttons download errors, rewrite log, and cards as CSV', async () => {
  const seeded = fullStore();
  const app = await openApp({ store: seeded });
  const { page } = app;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-csv-'));
  try {
    const FH = loadFH();
    await page.click('#open-settings');
    const get = async (act, name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=' + act + ']')]);
      assert.match(download.suggestedFilename(), new RegExp('^finals-hub-' + name + '-\\d{4}-\\d\\d-\\d\\d\\.csv$'));
      const file = path.join(dir, name + '.csv');
      await download.saveAs(file);
      const text = fs.readFileSync(file, 'utf8');
      assert.equal(text.charCodeAt(0), 0xFEFF, 'starts with a byte order mark for spreadsheets');
      return FH.csv.parse(text);
    };
    const errors = await get('csv-errors', 'errors');
    assert.equal(errors.length, 1 + seeded.errors.length);
    assert.deepEqual(errors[0].slice(0, 8), ['id', 'class', 'topic', 'source', 'question', 'marks_lost', 'cause', 'fix']);
    assert.deepEqual(errors[1].slice(1, 10), ['Chemistry HL', 'Own: ' + AWKWARD, 'Claude-written practice', 'Q "4", b', '3', 'ran out of time, "again"', AWKWARD, AWKWARD, 'a,b']);
    assert.deepEqual(errors[1].slice(11), ['yes', new Date(seeded.errors[0].resolvedAt).toISOString(), '2']);
    const rewrites = await get('csv-rewrites', 'rewrites');
    assert.deepEqual(rewrites[1].slice(1, 7), ['English A: Literature HL', 'EP01', 'P1-B', AWKWARD, 'x, "y"', 'Rewrite done']);
    const cards = await get('csv-cards', 'cards');
    assert.equal(cards.length, 1 + seeded.cards.length);
    assert.deepEqual(cards[1].slice(1, 6), ['Chemistry HL', 'Own: ' + AWKWARD, 'basic', AWKWARD, 'A']);
    assert.deepEqual(cards[1].slice(8, 11), ['4', '1', '1']);
    assert.deepEqual(cards[4].slice(1, 6), ['English A: Literature HL', 'Form: Poetry (unverified)', 'quote', 'W\nM\nWhich quote?', AWKWARD]);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('H28 300 log entries and 500 cards: interactive in under 500 ms, each tab switch under 200 ms', async () => {
  const FH = loadFH();
  const now = Date.now() - 40 * 86400000;
  FH.store.load(memoryStorage(), now);
  const classes = FH.config.classes;
  for (let i = 0; i < 300; i++) {
    const cls = classes[i % 3], topics = FH.util.topicsFor(cls.id);
    let e = FH.log.makeError({ classId: cls.id, topic: topics[i % topics.length].id, source: FH.config.sources[i % 4], questionRef: 'Paper ' + i + ' Q' + (i % 12),
      marksLost: 1 + (i % 6), cause: FH.config.defaultCauses[i % 4], fix: 'Fake fix number ' + i + ' with some words to make it a realistic length', cardQ: i % 3 ? '' : 'Card question ' + i, cardA: i % 3 ? '' : 'Card answer ' + i }, now + i * 3600000);
    if (i % 5 === 0) e = FH.log.recordRedo(e, i % 10 ? 'still wrong' : 'fixed', now + (i + 30) * 3600000);
    FH.state.errors.push(e);
    if (i < 60) FH.state.rewrites.push(FH.log.makeRewrite({ classId: classes[3 + (i % 2)].id, promptId: 'EP' + i, criterionId: i % 2 ? 'P1-a' : 'P1-B', scoredLowest: 'Fake lowest ' + i, changed: 'Fake change ' + i }, now + i * 3600000));
  }
  for (let i = 0; i < 500; i++) {
    const cls = classes[i % 5], topics = FH.util.topicsFor(cls.id);
    let c = FH.cards.make({ classId: cls.id, topic: topics[i % topics.length].id, type: 'basic', fields: { q: 'Fake question number ' + i + ' about the topic, with enough words?', a: 'Fake answer number ' + i + ', also a sentence long.' } }, now + i * 60000);
    for (let k = 0; k < i % 7; k++) c = FH.scheduler.grade(c, ['good', 'again', 'good', 'hard', 'easy'][(i + k) % 5], now + (k + 1) * 3 * 86400000);
    FH.state.cards.push(c);
  }
  // Marked practice sessions too, so the Weak spots tab has all three sources to read.
  for (let i = 0; i < 60; i++) {
    const cls = classes[3 + (i % 2)].id, ids = cls === 'eng-lit-hl' ? ['P1-A', 'P1-B', 'P1-C', 'P1-D'] : ['P1-a', 'P1-b', 'P1-c'];
    FH.state.practiceSessions.push({ id: 'ps' + i, classId: cls, startedAt: now + i * 3600000, markedAt: now + i * 3600000, targetId: ids[0],
      results: ids.map((c, k) => ({ criterionId: c, itemId: 'X' + i, topics: cls === 'eng-lit-hl' ? ['F2'] : ['3.1', '4.4'], self: 3, exam: (i + k) % 5, max: 5 })) });
  }
  const store = JSON.parse(JSON.stringify(FH.state));
  assert.equal(store.errors.length, 300); assert.equal(store.cards.length, 500);
  const app = await openApp({ store });
  const { page } = app;
  try {
    const loads = [];
    for (let run = 0; run < 3; run++) {
      await page.reload(); await ready(page);
      // FH.readyAt is performance.now() when start-up finished: data parsed, store loaded, first tab drawn.
      const m = await page.evaluate(() => ({ ready: FH.readyAt, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd, errors: FH.state.errors.length, cards: FH.state.cards.length, drawn: document.querySelectorAll('#panel-log .item').length }));
      assert.equal(m.errors, 300); assert.equal(m.cards, 500); assert.ok(m.drawn > 0);
      // Interactive: a click on a real control is handled.
      const t0 = Date.now();
      await page.selectOption('#log-class', 'chem-hl');
      loads.push({ ready: Math.round(m.ready), interact: Date.now() - t0 });
      assert.ok(m.ready < 500, 'start-up took ' + m.ready + ' ms');
    }
    // Tab switches: time from the click until the panel is drawn and painted.
    const switches = {};
    for (let round = 0; round < 2; round++) {
      for (const id of ['cards', 'weak', 'practice', 'log']) {
        const ms = await page.evaluate((tab) => new Promise((resolve) => {
          const t0 = performance.now();
          document.getElementById('tab-' + tab).click();
          const drawn = performance.now() - t0;
          requestAnimationFrame(() => setTimeout(() => resolve({ drawn, painted: performance.now() - t0 }), 0));
        }), id);
        switches[id] = Math.max(switches[id] || 0, Math.round(ms.painted));
        assert.ok(ms.painted < 200, id + ' tab switch took ' + ms.painted + ' ms');
      }
    }
    // Weak spots: every class renders in under 200 ms with all 300 entries, 500 cards, and 60 sessions.
    await page.click('#tab-weak');
    const weakMs = {};
    for (const c of classes) {
      const ms = await page.evaluate((id) => new Promise((resolve) => {
        const sel = document.getElementById('weak-class'), t0 = performance.now();
        sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true }));
        requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - t0), 0));
      }), c.id);
      weakMs[c.id] = Math.round(ms);
      assert.ok(ms < 200, c.id + ' Weak spots took ' + ms + ' ms');
      assert.ok(await page.locator('#heatmap li').count() > 0);
    }
    console.log('H28 Weak spots render to paint per class: ' + JSON.stringify(weakMs) + ' ms (limit 200)');
    await page.click('#tab-log');
    assert.match(await page.innerText('#panel-log h2:last-of-type'), /Entries \(100\)/);
    await page.click('#tab-cards');
    assert.match(await page.innerText('#due-total'), /of 500 cards/);
    console.log('H28 measured: start-up ready at ' + loads.map((l) => l.ready).join(', ') + ' ms (limit 500); slowest tab switch to paint: ' + JSON.stringify(switches) + ' ms (limit 200)');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
