// H01, H02: the build makes one self-contained file that runs offline with zero network requests,
// and all tabs share one localStorage store with a visible storage warning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root, openApp, readStore, KEY } from './helpers.mjs';
import { build } from '../build.mjs';

test('H01 build inlines everything into one file with no external references', () => {
  const r = build();
  const html = fs.readFileSync(r.out, 'utf8');
  assert.equal(path.relative(root, r.out), path.join('dist', 'finals-hub.html'));
  assert.ok(!/<script[^>]+src=/i.test(html), 'no script src');
  assert.ok(!/<link[^>]+href=/i.test(html), 'no link href');
  assert.ok(!/@import|url\(/i.test(html.slice(0, html.indexOf('</style>'))), 'no CSS imports or url()');
  assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|<img|<iframe/i.test(html.replace(/<script type="application\/json"[\s\S]*?<\/script>/, '')), 'no network APIs or embedded resources');
  assert.ok(html.includes('Examiner-style marker'), 'marking procedure inlined');
  assert.ok(html.includes('"topics"') && html.includes('"bank"'), 'data and bank inlined');
  assert.ok(!html.includes('/*FH:'), 'all markers replaced');
});

test('H01 opens offline from file:// with zero http(s) requests and no script errors', async () => {
  const app = await openApp();
  try {
    for (const id of ['log', 'cards', 'weak', 'practice']) await app.page.click('#tab-' + id);
    await app.page.click('#open-settings');
    await app.page.waitForTimeout(300);
    assert.deepEqual(app.requests, []);
    assert.deepEqual(app.errors, []);
    const data = await app.page.evaluate(() => ({ topics: Object.keys(FH.data.topics).length, bank: Object.keys(FH.data.bank), skill: FH.data.markerSkill.length > 1000 }));
    assert.equal(data.topics, 5);
    assert.deepEqual(data.bank, ['poems', 'prose', 'cases']);
    assert.ok(data.skill);
  } finally { await app.browser.close(); }
});

test('H02 one shared localStorage key; Log and Cards read the same store; storage warning is visible', async () => {
  const app = await openApp();
  const { page } = app;
  try {
    const warning = await page.innerText('#storage-warning');
    assert.match(warning, /browser storage can be cleared/);
    assert.match(warning, /never exported/);
    // Log an error with card text, turn it into a card, and see it on the Cards tab.
    await page.selectOption('#error-form [name=topic]', 'T1');
    await page.fill('#error-form [name=questionRef]', 'Q1');
    await page.fill('#error-form [name=cardQ]', 'Shared question?');
    await page.fill('#error-form [name=cardA]', 'Shared answer');
    await page.click('#error-form button[type=submit]');
    await page.click('[data-act=make-card]');
    await page.click('#tab-cards');
    assert.equal(await page.innerText('[data-class=math-aa-hl] [data-due]'), '1');
    const keys = await page.evaluate(() => Object.keys(localStorage));
    assert.deepEqual(keys, [KEY]);
    const store = await readStore(page);
    assert.equal(store.errors.length, 1);
    assert.equal(store.cards.length, 1);
    assert.equal(store.errors[0].cardId, store.cards[0].id);
    // Survives a reload.
    await page.reload();
    await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.equal(await page.getAttribute('#tab-cards', 'aria-selected'), 'true');
    assert.equal(await page.innerText('[data-class=math-aa-hl] [data-due]'), '1');
    // The warning is repeated in the settings dialog with days since the last export.
    await page.evaluate(() => { FH.state.meta.lastExportAt = FH.clock.now() - 3 * 86400000; FH.app.refresh(); });
    assert.match(await page.innerText('#storage-warning'), /Last JSON export: 3 days ago/);
    await page.click('#open-settings');
    assert.match(await page.innerText('#settings-dialog .warning'), /browser storage can be cleared/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
