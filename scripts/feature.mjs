#!/usr/bin/env node
// Update one feature in features.json safely when several agents work in parallel.
// Usage: node scripts/feature.mjs <id> <todo|building|passing|failing> "<evidence>"
//        node scripts/feature.mjs list [project]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'features.json');
const lock = file + '.lock';
const [id, status, evidence = ''] = process.argv.slice(2);

if (id === 'list') {
  for (const f of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    if (!status || f.project === status) console.log(`${f.id}\t${f.status}\t${f.description.slice(0, 70)}`);
  }
  process.exit(0);
}
if (!id || !['todo', 'building', 'passing', 'failing'].includes(status)) {
  console.error('usage: feature.mjs <id> <todo|building|passing|failing> "<evidence>"');
  process.exit(2);
}
if (status === 'passing' && !evidence.trim()) {
  console.error('refusing: "passing" needs evidence (the test command and its result)');
  process.exit(2);
}
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
for (let i = 0; ; i++) {
  try { fs.mkdirSync(lock); break; } catch { if (i > 200) throw new Error('lock timeout'); sleep(50); }
}
try {
  const all = JSON.parse(fs.readFileSync(file, 'utf8'));
  const f = all.find((x) => x.id === id);
  if (!f) { console.error('unknown feature id ' + id); process.exitCode = 2; }
  else {
    f.status = status;
    if (evidence) f.evidence = evidence;
    fs.writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
    console.log(`${id} -> ${status}`);
  }
} finally { fs.rmdirSync(lock); }
