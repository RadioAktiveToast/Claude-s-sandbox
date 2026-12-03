// H30 the one-page README: required sections, formulas that match the code, no banned dashes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadFH, root } from './helpers.mjs';

const FH = loadFH();
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('H30 README covers backup, the storage warning, the formulas, adding items, tests, unverified facts, and the course name', () => {
  assert.ok(readme.split('\n').length <= 70, 'one page: ' + readme.split('\n').length + ' lines');
  for (const h of ['## Backup and moving between devices', '## The rules in plain words', '## Add a prompt-bank item or a school rubric, then rebuild', '## Run the tests', '## Unverified exam facts']) assert.ok(readme.includes(h), h);
  assert.match(readme, /open `dist\/finals-hub\.html`/i);
  assert.match(readme, /Browser storage can be cleared/);
  assert.match(readme, /Export JSON/); assert.match(readme, /phone and laptop/);
  assert.match(readme, /node build\.mjs/); assert.match(readme, /node --test --test-concurrency=1 tests\/\*\.test\.mjs/);
  assert.match(readme, /src\/bank\/SCHEMA\.md/); assert.match(readme, /inputs\/rubrics\//);
  assert.match(readme, /official name is "Digital society"/);
  assert.ok(!/—|–|--/.test(readme.replace(/--test(-concurrency=1)?/g, '')), 'no em dash, en dash, or double hyphen');
});

test('H30 the formulas in the README use the same numbers as the code', () => {
  assert.ok(readme.includes('Interval ladder in days: ' + FH.config.ladder.join(', ') + '.'));
  assert.match(readme, new RegExp('comes back in ' + FH.config.againMinutes + ' minutes'));
  assert.match(readme, new RegExp(FH.config.leechLapses + ' or more lapses is a leech'));
  assert.match(readme, new RegExp('0\\.5 to the power of \\(age in days / ' + FH.weak.HALF_LIFE_DAYS + '\\)'));
  assert.match(readme, new RegExp('divided by ' + FH.weak.E_CAP + ', at most 1'));
  assert.match(readme, new RegExp('only from ' + FH.weak.MIN_REVIEWS + ' reviews'));
  assert.match(readme, new RegExp('last ' + FH.weak.LAST_N + ' marked sessions'));
  assert.match(readme, new RegExp('errors ' + FH.weak.WEIGHTS.E + ', cards ' + FH.weak.WEIGHTS.C + ', practice ' + FH.weak.WEIGHTS.P));
  assert.match(readme, new RegExp('fewer\\s+than ' + FH.weak.MIN_CARDS + '\\)'));
  assert.match(readme, /1 or 2 unresolved errors with the most marks lost, then the oldest/);
  assert.match(readme, /Fewer than 2 is flagged/);
  assert.match(readme, /plan cold \(5 to 10 minutes\)/);
});
