// Shared test helpers. Not a test file itself (the runner only picks up *.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const distUrl = 'file://' + path.join(root, 'dist', 'finals-hub.html');
export const KEY = 'finalsHub.v1';

// Loads the pure source files into this process and returns the FH namespace, with the
// researched data attached the way the built page does it.
export function loadFH() {
  globalThis.FH = {};
  for (const f of ['config.js', 'util.js', 'phase.js', 'csv.js', 'scheduler.js', 'cards-logic.js', 'log-logic.js', 'store.js', 'weak-logic.js', 'practice-logic.js', 'prompt.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(root, 'src', 'js', f), 'utf8'), { filename: f });
  }
  globalThis.FH.data = {
    topics: JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'topics.json'), 'utf8')),
    assessment: JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'assessment.json'), 'utf8'))
  };
  return globalThis.FH;
}

// A Storage stand-in for Node tests.
export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}

// Local noon on a given day, as ms. Tests use fixed dates so results do not depend on today.
export function at(day, hour = 12, minute = 0) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute).getTime();
}

// Opens the built page in Chromium with the network off. Any http or https request fails the test.
// options.store: object saved to localStorage before the page loads. Returns { browser, context, page, requests }.
export async function openApp(options = {}) {
  // require (not import) so a globally installed Playwright on NODE_PATH is found too.
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const context = await browser.newContext({ offline: true, acceptDownloads: true, viewport: options.viewport || { width: 1000, height: 800 }, colorScheme: options.colorScheme || 'light' });
  const requests = [];
  await context.route(/^https?:/, (route) => { requests.push(route.request().url()); route.abort(); });
  // Tests move time by setting window.__off (ms added to Date.now); it survives reloads through window.name.
  await context.addInitScript(() => {
    const real = Date.now.bind(Date);
    const m = /__off:(-?\d+)/.exec(window.name || ''); const off = m ? Number(m[1]) : 0;
    window.__off = off;
    Date.now = () => real() + (window.__off || 0);
  });
  if (options.initScript) await context.addInitScript(options.initScript);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(distUrl);
  await page.waitForFunction(() => globalThis.FH && FH.readyAt);
  if (options.store) {   // seed once, then load the page again so it starts from the seeded store
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify(options.store)]);
    await page.reload();
    await page.waitForFunction(() => globalThis.FH && FH.readyAt);
  }
  return { browser, context, page, requests, errors };
}

export const readStore = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

// Sets the app clock to a moment (ms). Takes effect at once and after reloads.
export const setClock = (page, ms) => page.evaluate((target) => {
  const off = target - (Date.now() - (window.__off || 0));
  window.__off = off; window.name = '__off:' + off;
}, ms);
// Moves the app clock forward by ms from where it is now.
export const advanceClock = (page, ms) => page.evaluate((d) => {
  window.__off = (window.__off || 0) + d; window.name = '__off:' + window.__off;
}, ms);
