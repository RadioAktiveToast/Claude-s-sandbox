// C01: every constant used by the model is documented in constants.md with a source URL and an access date,
// unconfirmed parameters are listed under "Unverified", and the model code has no stray physics numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { M, modelSource, root, html } from './load-model.mjs';

const md = fs.readFileSync(path.join(root, 'constants.md'), 'utf8');
const section = (title) => {
  const start = md.indexOf('## ' + title);
  assert.ok(start >= 0, 'section ' + title);
  const next = md.indexOf('\n## ', start + 3);
  return md.slice(start, next < 0 ? md.length : next);
};
const rows = (text) => text.split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('every model constant has a row with the same value, a source URL with a line reference, and the access date', () => {
  const table = rows(section('Constants used in the calculation'));
  const names = Object.keys(M.CONSTANTS);
  assert.ok(names.length >= 15);
  for (const name of names) {
    const row = table.find((r) => r[0] === name);
    assert.ok(row, 'row for ' + name);
    assert.equal(Number(row[1]), M.CONSTANTS[name], 'value of ' + name);
    assert.match(row.join(' '), /https:\/\/\S+/, 'URL for ' + name);
    assert.match(row.join(' '), /\(lines? \d+/, 'line reference for ' + name);
    assert.ok(row.includes('2026-11-16'), 'date for ' + name);
  }
  // no documented constant that the code does not have
  for (const r of table.slice(2)) assert.ok(names.includes(r[0]), 'documented but unused: ' + r[0]);
});

test('every model constant is actually used by the code', () => {
  for (const name of Object.keys(M.CONSTANTS)) {
    const uses = modelSource.split('C.' + name).length - 1;
    assert.ok(uses >= 1, name + ' is used');
  }
});

test('unconfirmed parameters are listed under Unverified with a date', () => {
  const unv = section('Unverified');
  for (const word of ['Frame time', '0.0166667', '1/60', 'Diagonal aim', 'Freeze implementation', 'Jump buffer', 'Subpixel', 'extended', 'Tile size'])
    assert.ok(unv.includes(word), 'Unverified mentions ' + word);
  for (const r of rows(unv).slice(2)) assert.ok(r.includes('2026-11-16'), 'date on ' + r[0]);
  assert.equal(M.FRAME_TIMES.fna, 0.0166667);
  assert.equal(M.FRAME_TIMES.sixtieth, 1 / 60);
  const assume = section('Assumptions made by the model');
  for (const name of Object.keys(M.ASSUMED)) assert.ok(assume.includes(name), 'assumption ' + name);
});

test('no physics numbers outside the constants block', () => {
  const end = modelSource.indexOf('MODEL-CONSTANTS-END');
  assert.ok(end > 0);
  const code = modelSource.slice(end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^'\n]*'/g, "''");
  const literals = [...code.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?:e-?\d+)?(?![\w.])/g)].map((m) => m[0]);
  const allowed = new Set(['0', '1', '2', '0.5', '1e-3', '1e-2', '1e-5']); // counters, rounding half, comparison tolerances
  assert.deepEqual([...new Set(literals)].filter((x) => !allowed.has(x)), []);
});

test('files are plain American English text without em dashes or double hyphens', () => {
  for (const [name, text] of [['index.html', html], ['constants.md', md], ['README.md', fs.readFileSync(path.join(root, 'README.md'), 'utf8')]]) {
    assert.ok(!text.includes('—'), name + ' has an em dash');
    assert.ok(!text.includes('--'), name + ' has a double hyphen');
  }
});
