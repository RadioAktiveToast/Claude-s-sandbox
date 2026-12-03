// G01: one folder, no dependencies, under 300 KB, no network requests, runs from file://.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, ROOT, openGame } from './helpers.mjs';

function shippedFiles(dir = ROOT, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'tests' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) shippedFiles(p, out); else out.push(p);
  }
  return out;
}

test('shipped files total under 300 KB and are only html, js, md', () => {
  const files = shippedFiles();
  const total = files.reduce((n, f) => n + fs.statSync(f).size, 0);
  console.log(`shipped: ${files.length} files, ${total} bytes (${(total / 1024).toFixed(1)} KB)`);
  assert.ok(total < 300 * 1024, `total ${total} bytes`);
  for (const f of files) assert.match(f, /\.(html|js|md)$/, 'unexpected file type: ' + f);
  assert.ok(files.some((f) => f.endsWith('index.html')));
});

test('index.html loads only local classic scripts', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length >= 3);
  for (const s of srcs) { assert.ok(!/^(https?:)?\/\//.test(s), s); assert.ok(fs.existsSync(path.join(ROOT, s)), s); }
  assert.ok(!/type="module"/.test(html), 'modules do not load from file://');
  assert.ok(!/https?:\/\//.test(html), 'no external URLs in index.html');
});

test('runs offline from file:// with zero http(s) requests and no errors', async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    const net = [], errors = [];
    page.on('request', (r) => { if (/^https?:/.test(r.url())) net.push(r.url()); });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('file://' + path.join(ROOT, 'index.html'));
    await page.waitForFunction(() => window.__game && window.__game.frames > 5);
    await page.keyboard.press('Enter');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1500);
    await page.keyboard.up('ArrowRight');
    const st = await page.evaluate(() => ({ state: __game.state, x: __game.player.x }));
    console.log(`offline run: http(s) requests ${net.length}, errors ${errors.length}, state ${st.state}, x ${st.x.toFixed(0)}`);
    assert.deepEqual(net, []);
    assert.deepEqual(errors, []);
    assert.equal(st.state, 'play');
    assert.ok(st.x > 40);
  } finally { await browser.close(); }
});
