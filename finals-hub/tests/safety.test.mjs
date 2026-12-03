// Data safety: a failed save is never shown as success, two tabs cannot overwrite each other, imports are
// validated and undoable, and blocked storage still gives a working (memory only) app with a warning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, loadFH, memoryStorage, readStore, distUrl, KEY, at } from './helpers.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NOW = at('2026-11-20');

async function logEntry(page, fix) {
  await page.click('#tab-log');
  await page.selectOption('#log-class', 'chem-hl');
  await page.selectOption('#error-form [name=topic]', 'S1.1');
  await page.fill('#error-form [name=fix]', fix);
  await page.click('#error-form button[type=submit]');
}

test('Save failure shows a lasting banner with Export JSON, never "Entry saved."; the next good save clears it', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    await page.evaluate(() => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
    await logEntry(page, 'will not be stored');
    assert.equal(await page.isVisible('#save-banner'), true);
    assert.match(await page.innerText('#save-banner'), /Not saved: browser storage is full or blocked\. Export a backup now\./);
    assert.equal(await page.locator('#save-banner #banner-export').count(), 1);
    assert.doesNotMatch(await page.innerText('#toast'), /Entry saved/);
    // Other toasts do not remove it, and a card save fails the same way.
    await page.click('#tab-cards');
    await page.click('[data-act=add-card]:not([data-class])');
    await page.selectOption('#card-form [name=classId]', 'chem-hl');
    await page.selectOption('#card-form [name=topic]', 'S1.1');
    await page.fill('#card-form [name="f:q"]', 'Q'); await page.fill('#card-form [name="f:a"]', 'A');
    await page.click('#card-form button[type=submit]');
    assert.doesNotMatch(await page.innerText('#toast'), /Card saved/);
    assert.equal(await page.isVisible('#save-banner'), true);
    // The banner's button downloads the backup.
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#banner-export')]);
    assert.match(dl.suggestedFilename(), /^finals-hub-backup-/);
    // Writes work again: the next save succeeds and the banner goes away.
    await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
    await page.click('#tab-log');
    await logEntry(page, 'stored');
    assert.equal(await page.isVisible('#save-banner'), false);
    assert.match(await page.innerText('#toast'), /Entry saved\./);
    assert.ok((await readStore(page)).errors.some((e) => e.fix === 'stored'));
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('Two tabs: the stale tab reloads instead of overwriting, in both the storage event and the before-save check', async () => {
  const app = await openApp();
  const a = app.page;
  const b = await app.context.newPage();
  try {
    await b.goto(distUrl); await b.waitForFunction(() => globalThis.FH && FH.readyAt);
    // 1. The storage event: A logs an error, B shows it at once with the notice.
    await logEntry(a, 'from tab A');
    await b.waitForFunction(() => FH.state.errors.length === 1);
    assert.match(await b.innerText('#save-banner'), /Another tab changed your data\. It was reloaded; please repeat your last change if it is missing\./);
    // 2. The check before saving: B is made stale on purpose (its storage listener does nothing).
    await b.evaluate(() => { window.__reload = FH.store.reload; FH.store.reload = () => false; });
    await logEntry(a, 'second from A');
    await wait(200);
    assert.equal((await readStore(b)).errors.length, 2);
    assert.equal(await b.evaluate(() => FH.state.errors.length), 1, 'B is stale');
    await b.evaluate(() => { FH.store.reload = window.__reload; });
    await logEntry(b, 'stale entry');
    const s = await readStore(b);
    assert.ok(['from tab A', 'second from A'].every((f) => s.errors.some((e) => e.fix === f)), 'A\'s entries are still stored');
    assert.ok(await b.evaluate(() => FH.state.errors.length) >= 2, 'B reloaded the stored data');
    assert.match(await b.innerText('#save-banner'), /Another tab changed your data/);
        // B repeats the change on fresh data (when the first try was dropped) and it is stored.
    if (!s.errors.some((e) => e.fix === 'stale entry')) await logEntry(b, 'stale entry');
    const s2 = await readStore(b);
    assert.deepEqual(s2.errors.map((e) => e.fix).sort(), ['from tab A', 'second from A', 'stale entry']);
    assert.ok(s2.meta.rev >= 3);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

const good = () => {
  const FH = loadFH(); FH.store.load(memoryStorage(), NOW);
  FH.state.errors.push(FH.log.makeError({ classId: 'chem-hl', topic: 'S1.1', marksLost: 2, cause: 'careless', fix: 'f' }, NOW));
  FH.state.cards.push(FH.cards.make({ classId: 'chem-hl', topic: 'S1.1', type: 'basic', fields: { q: 'q', a: 'a' } }, NOW));
  return JSON.parse(JSON.stringify(FH.state));
};

test('Import validation: damaged files are refused before anything is written; undo restores the earlier store', () => {
  const FH = loadFH();
  const storage = memoryStorage();
  FH.store.load(storage, NOW);
  FH.state.errors.push(FH.log.makeError({ classId: 'bm-sl', topic: '1.1', marksLost: 3, cause: 'misread', fix: 'old data' }, NOW));
  FH.store.save();
  const before = storage.getItem(KEY);
  const mut = (f) => { const d = good(); f(d); return JSON.stringify(d); };
  const cases = {
    'errors with null': mut((d) => { d.errors = [null]; }),
    'error without redos': mut((d) => { delete d.errors[0].redos; }),
    'causes as a string': mut((d) => { d.settings.causes = 'careless'; }),
    'unknown class in meta': mut((d) => { d.meta.logClassId = 'nope'; }),
    'unknown class on an error': mut((d) => { d.errors[0].classId = 'nope'; }),
    'card with bad type': mut((d) => { d.cards[0].type = 'weird'; }),
    'card due as text': mut((d) => { d.cards[0].due = 'soon'; }),
    'version 99': mut((d) => { d.version = 99; }),
    'missing version': mut((d) => { delete d.version; }),
    'version as text': mut((d) => { d.version = '1'; }),
    'theme unknown': mut((d) => { d.settings.theme = 'pink'; }),
    'criteria broken': mut((d) => { d.settings.criteria['ds-sl'] = [{ id: 1 }]; }),
    'bankUsed numbers': mut((d) => { d.bankUsed = [1, 2]; }),
    'too large': JSON.stringify(good()) + ' '.repeat(FH.store.MAX_IMPORT_BYTES),
    'array': '[]', 'not json': 'nope', 'wrong app': '{"app":"other"}'
  };
  for (const [name, text] of Object.entries(cases)) {
    assert.throws(() => FH.store.importJson(text, NOW), Error, name);
    assert.equal(storage.getItem(KEY), before, name + ': nothing was written');
    assert.equal(storage.getItem(FH.store.BEFORE_IMPORT), null, name + ': no backup made for a refused file');
  }
  assert.throws(() => FH.store.importJson(mut((d) => { delete d.version; }), NOW), /no version number/);
  assert.throws(() => FH.store.importJson(mut((d) => { d.version = 99; }), NOW), /newer version/);
  assert.throws(() => FH.store.importJson(cases['too large'], NOW), /too large/);
  // A good file imports, keeps the old store for undo, and undo restores it exactly.
  FH.store.importJson(JSON.stringify(good()), NOW);
  assert.equal(FH.state.errors[0].fix, 'f');
  assert.equal(storage.getItem(FH.store.BEFORE_IMPORT), before);
  assert.equal(FH.store.hasUndoImport(), true);
  FH.store.undoImport(NOW);
  assert.equal(FH.state.errors[0].fix, 'old data');
  assert.equal(JSON.parse(storage.getItem(KEY)).errors[0].fix, 'old data');
  assert.equal(FH.store.hasUndoImport(), false);
  // A write that fails during import leaves the old data in place.
  const failing = { getItem: storage.getItem, removeItem: storage.removeItem, setItem: (k) => { if (k === KEY) throw new Error('full'); } };
  FH.store.storage = failing;
  assert.throws(() => FH.store.importJson(JSON.stringify(good()), NOW), /storage is full or blocked/);
  assert.equal(JSON.parse(storage.getItem(KEY)).errors[0].fix, 'old data');
});

test('Import in the browser: a damaged file leaves the data alone with a message; a good file can be undone', async () => {
  const FH = loadFH(); FH.store.load(memoryStorage(), NOW);
  FH.state.errors.push(FH.log.makeError({ classId: 'bm-sl', topic: '1.1', marksLost: 3, cause: 'misread', fix: 'old data' }, NOW));
  const app = await openApp({ store: JSON.parse(JSON.stringify(FH.state)) });
  const { page } = app;
  try {
    page.on('dialog', (d) => d.accept());
    await page.click('#open-settings');
    const bad = JSON.stringify({ ...good(), errors: [null] });
    await page.setInputFiles('#import-json', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(bad) });
    await page.waitForFunction(() => /damaged/.test(document.getElementById('toast').textContent));
    assert.equal((await readStore(page)).errors[0].fix, 'old data');
    assert.equal(await page.locator('[data-act=undo-import]').count(), 0);
    await page.setInputFiles('#import-json', { name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(good())) });
    await page.waitForSelector('[data-act=undo-import]');
    assert.equal((await readStore(page)).errors[0].fix, 'f');
    await page.click('[data-act=undo-import]');
    await page.waitForFunction(() => /Import undone/.test(document.getElementById('toast').textContent));
    assert.equal((await readStore(page)).errors[0].fix, 'old data');
    assert.equal(await page.locator('[data-act=undo-import]').count(), 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('Blocked storage: the app still opens, runs in memory, and warns that data will be lost', async () => {
  const app = await openApp({ initScript: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); } });
  const { page } = app;
  try {
    assert.equal(await page.isVisible('#tab-log'), true);
    assert.match(await page.innerText('#save-banner'), /Your data will be lost when you close this tab/);
    assert.equal(await page.locator('#save-banner #banner-export').count(), 1);
    await logEntry(page, 'memory only');
    assert.match(await page.innerText('#save-banner'), /Not saved: browser storage is full or blocked\. Export a backup now\./);
    assert.match(await page.innerText('#save-banner'), /Your data will be lost when you close this tab/);
    assert.doesNotMatch(await page.innerText('#toast'), /Entry saved/);
    assert.match(await page.innerText('#entries'), /memory only/, 'the entry is visible in memory');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#banner-export')]);
    assert.match(dl.suggestedFilename(), /^finals-hub-backup-/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
