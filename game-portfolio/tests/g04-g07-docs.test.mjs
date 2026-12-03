// G04: DESIGN_NOTES.md names every technique with file and function, and those functions exist.
// G07: README has run steps and exactly three numbered itch.io upload lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';

const notes = fs.readFileSync(path.join(ROOT, 'DESIGN_NOTES.md'), 'utf8');
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

test('G04: every technique row has a file, a function that exists there, and a feeling', () => {
  const start = notes.indexOf('## Techniques');
  const rows = notes.slice(start, notes.indexOf('\n## ', start + 5)).split('\n').filter((l) => l.startsWith('|') && !/^\|\s*(Technique|---)/.test(l));
  assert.ok(rows.length >= 20, 'at least 20 techniques, found ' + rows.length);
  const seen = new Set();
  for (const row of rows) {
    const cells = row.split('|').slice(1, -1).map((c) => c.trim());
    assert.equal(cells.length, 3, row);
    const m = cells[1].match(/^`(js\/[\w.]+)` `(\w+)`$/);
    assert.ok(m, 'code cell must be `file` `function`: ' + cells[1]);
    const src = fs.readFileSync(path.join(ROOT, m[1]), 'utf8');
    assert.ok(new RegExp('(function\\s+' + m[2] + '\\s*\\(|\\b' + m[2] + '\\s*=\\s*function)').test(src), `${m[2]} not defined in ${m[1]}`);
    assert.ok(cells[0].length > 15 && cells[2].length > 15 && /\.$/.test(cells[2]), 'technique and feeling text: ' + row);
    seen.add(m[1]);
  }
  for (const k of ['palette', 'shake', 'Parallax', 'Darkness', 'sound', 'Camera', 'tension']) assert.ok(new RegExp(k, 'i').test(rows.join('\n')), 'covers ' + k);
  console.log(`design notes: ${rows.length} techniques, all functions found, across ${seen.size} files`);
});

test('G04: no personal statement text', () => {
  assert.ok(!/personal statement|admission|\bI am\b|\bmy application\b|\bmy passion\b/i.test(notes));
});

test('G07: README has build-free run steps, controls, test command', () => {
  assert.match(readme, /## Run/); assert.match(readme, /Open `index\.html`/); assert.match(readme, /static server/);
  assert.match(readme, /## Controls/); assert.match(readme, /Restart the run \| R/); assert.match(readme, /node tests\/run\.mjs/);
});

test('G07: exactly three numbered itch.io upload lines', () => {
  const start = readme.indexOf('## Upload to itch.io');
  assert.ok(start > 0);
  const section = readme.slice(start, readme.indexOf('\n## ', start + 5));
  const lines = section.split('\n').slice(1).filter((l) => l.trim());
  assert.equal(lines.length, 3, 'three lines only');
  lines.forEach((l, i) => assert.ok(l.startsWith(`${i + 1}. `), l));
  assert.match(lines[0], /[Zz]ip.*without `tests\/`/); assert.match(lines[1], /HTML/); assert.match(lines[2], /viewport size/);
  console.log('readme: 3 numbered itch.io lines (zip without tests, upload as HTML, viewport 960 x 540)');
});

test('all shipped text: American English spelling, no em dashes, no double hyphens', () => {
  const files = ['README.md', 'DESIGN_NOTES.md', 'index.html', ...fs.readdirSync(path.join(ROOT, 'js')).map((f) => 'js/' + f)];
  for (const f of files) {
    let t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/[–—]/.test(t), f + ' has a dash character');
    if (f.endsWith('.md')) t = t.split('\n').filter((l) => !/^\|\s*-{3}/.test(l)).join('\n');
    else t = t.replace(/\b\w+--|--\w+|[-]{4,}/g, ''); // decrement operators and comment rules are code, not prose
    assert.ok(!/--/.test(t), f + ' has a double hyphen');
    assert.ok(!/\b(colour|grey|centre|behaviour|favour|neighbour|metre|realise|organis|analyse|travelled|defence|licence)\w*/i.test(t), f + ' has non-American spelling');
  }
});
