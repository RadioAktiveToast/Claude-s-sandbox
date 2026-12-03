// Reads the model script out of index.html so the tests and the page share one copy of the code.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const htmlPath = path.join(root, 'index.html');
export const html = fs.readFileSync(htmlPath, 'utf8');
export const pageUrl = pathToFileURL(htmlPath).href;

const m = html.match(/<script id="model">([\s\S]*?)<\/script>/);
if (!m) throw new Error('model script not found in index.html');
export const modelSource = m[1];
const sandbox = { Math, Number, String, Object };
sandbox.globalThis = sandbox;
vm.runInNewContext(modelSource, sandbox);
export const M = sandbox.CelesteModel;

// Playwright is installed globally; ESM import does not look at NODE_PATH, require does.
export async function getChromium() {
  try { return (await import('playwright')).chromium; }
  catch { return createRequire(import.meta.url)('playwright').chromium; }
}
