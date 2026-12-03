#!/usr/bin/env node
// Builds dist/finals-hub.html: one file with the CSS, JS, researched data, prompt bank, marking
// procedure, and any school rubrics inlined. Node built-ins only. Usage: node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'src');
const inputs = path.join(here, '..', 'inputs');
const read = (p) => fs.readFileSync(p, 'utf8');

// Script order matters: config first, pure logic, then the screens, main.js last.
export const JS_FILES = [
  'config.js', 'util.js', 'phase.js', 'csv.js', 'scheduler.js', 'cards-logic.js', 'log-logic.js', 'store.js', 'weak-logic.js', 'practice-logic.js', 'prompt.js',
  'ui.js', 'settings.js', 'tab-log.js', 'tab-cards.js', 'tab-weak.js', 'practice-flow.js', 'tab-practice.js', 'main.js'
];

// A missing or broken JSON file becomes the fallback, so the build works before the bank is complete.
function readJson(p, fallback) {
  try { return JSON.parse(read(p)); } catch (e) {
    console.warn('build: using empty fallback for ' + path.relative(here, p) + ' (' + e.message.slice(0, 60) + ')');
    return fallback;
  }
}
// The marking procedure must exist: without it the marking prompt would be wrong, so the build stops.
function readRequired(p) {
  try { return read(p); } catch {
    throw new Error('build: cannot read the marking procedure at ' + p + '. Put examiner-marker-skill.md in the inputs folder and run the build again.');
  }
}

// School rubrics: inputs/rubrics/<classId>*.md or .txt, joined per class.
function readRubrics() {
  const out = {};
  const dir = path.join(inputs, 'rubrics');
  let names = [];
  try { names = fs.readdirSync(dir).sort(); } catch { return out; }
  for (const id of ['eng-lit-hl', 'ds-sl']) {
    const parts = names.filter((n) => n.startsWith(id) && /\.(md|txt)$/.test(n)).map((n) => read(path.join(dir, n)).trim());
    if (parts.length) out[id] = parts.join('\n\n');
  }
  return out;
}

export function build() {
  const data = {
    topics: readJson(path.join(src, 'data', 'topics.json'), {}),
    assessment: readJson(path.join(src, 'data', 'assessment.json'), {}),
    bank: {
      poems: readJson(path.join(src, 'bank', 'english-poems.json'), []),
      prose: readJson(path.join(src, 'bank', 'english-prose.json'), []),
      cases: readJson(path.join(src, 'bank', 'ds-cases.json'), [])
    },
    markerSkill: readRequired(path.join(inputs, 'examiner-marker-skill.md')),
    rubrics: readRubrics()
  };
  // Safe inside a <script> block: no "<" can end the block early.
  const dataText = JSON.stringify(data).replace(/</g, '\\u003c');
  const js = JS_FILES.map((f) => '// ---- ' + f + '\n' + read(path.join(src, 'js', f))).join('\n').replace(/<\/script/gi, '<\\/script');
  const css = read(path.join(src, 'style.css'));
  let html = read(path.join(src, 'index.html'));
  const put = (mark, text) => {
    if (!html.includes(mark)) throw new Error('build: marker ' + mark + ' not found in src/index.html');
    html = html.replace(mark, () => text);
  };
  put('/*FH:CSS*/', css);
  put('/*FH:DATA*/', dataText);
  put('/*FH:JS*/', js);
  fs.mkdirSync(path.join(here, 'dist'), { recursive: true });
  const out = path.join(here, 'dist', 'finals-hub.html');
  fs.writeFileSync(out, html);
  return { out, bytes: Buffer.byteLength(html) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  console.log('built ' + path.relative(process.cwd(), r.out) + ' (' + Math.round(r.bytes / 1024) + ' KB)');
}
