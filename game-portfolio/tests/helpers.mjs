// Shared test helpers. Playwright is resolved with createRequire so the preinstalled global copy is found.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const INDEX_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;

// Opens the game from file:// and collects every console error and page error.
export async function openGame(browser, contextOptions = {}, initScript = null) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, ...contextOptions });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  if (initScript) await page.addInitScript(initScript);
  await page.goto(INDEX_URL);
  await page.waitForFunction(() => window.__game && window.__game.frames > 2);
  return { context, page, errors };
}
