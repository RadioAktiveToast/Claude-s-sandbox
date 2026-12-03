// G02: all art is drawn by code and all audio is synthesized. No asset files, no loaders.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, ROOT, openGame } from './helpers.mjs';

const code = ['index.html', ...fs.readdirSync(path.join(ROOT, 'js')).map((f) => 'js/' + f)];

test('no asset files are shipped', () => {
  const bad = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === 'tests' || e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(png|jpe?g|gif|webp|svg|bmp|ico|mp3|ogg|wav|m4a|flac|woff2?|ttf|otf|json)$/i.test(e.name)) bad.push(p); } })(ROOT);
  assert.deepEqual(bad, []);
});

test('code has no image, audio, or network loaders', () => {
  const banned = [/<img\b/i, /<audio\b/i, /<video\b/i, /<link\b/i, /\bfetch\s*\(/, /XMLHttpRequest/, /new\s+Image\b/, /new\s+Audio\b/, /\.src\s*=/,
    /data:(image|audio)/, /decodeAudioData/, /@import/, /url\(/, /https?:\/\//, /WebSocket/, /sendBeacon/, /importScripts/];
  for (const f of code) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const re of banned) assert.ok(!re.test(text), `${f} matches ${re}`);
  }
});

test('drawing and sound use only canvas primitives and WebAudio synthesis', () => {
  const render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  assert.ok((render.match(/fillRect\(/g) || []).length > 80, 'art is built from rectangles');
  assert.ok(/createImageData/.test(render), 'light sprites are generated in code');
  assert.ok(/createOscillator/.test(audio) && /createBuffer\(/.test(audio) && /createBiquadFilter/.test(audio));
  // every drawImage source is a canvas the game made itself
  const sources = [...render.matchAll(/drawImage\((\w+)/g)].map((m) => m[1]);
  for (const s of sources) assert.ok(['mask', 'vignette', 'fogSprite', 'warmSprite', 'sprite'].includes(s), 'drawImage source ' + s);
});

test('at runtime the page holds one canvas and no media elements; audio starts only after input', async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await openGame(browser);
    const before = await page.evaluate(() => ({ media: document.querySelectorAll('img,audio,video,picture,svg,iframe,link').length,
      canvases: document.querySelectorAll('canvas').length, audio: __game.audioStarted }));
    assert.equal(before.media, 0); assert.equal(before.canvases, 1); assert.equal(before.audio, false, 'no audio before input');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ audio: __game.audioStarted, ctx: LTL.audio.contextState() }));
    console.log(`audio before input: ${before.audio}; after first key: ${after.audio} (context ${after.ctx})`);
    assert.equal(after.audio, true);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => __game.muted), true, 'M mutes');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
