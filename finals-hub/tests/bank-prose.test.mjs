import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../src/bank/english-prose.json', import.meta.url));
const items = JSON.parse(readFileSync(file, 'utf8'));

const FORMS = ['Prose fiction', 'Prose non-fiction'];
const STRING_FIELDS = ['id', 'kind', 'form', 'title', 'author', 'workTitle', 'excerptNote', 'text', 'sourceUrl', 'rights', 'questionsWrittenBy'];
const NUMBER_FIELDS = ['authorBorn', 'authorDied', 'firstPublished'];
const BANNED = ['model answer', 'sample answer', 'suggested answer'];
const DASHES = /—|--/;
const words = (s) => s.trim().split(/\s+/).length;

test('bank is an array of at least 15 items', () => {
  assert.ok(Array.isArray(items));
  assert.ok(items.length >= 15, `only ${items.length} items`);
});

test('ids are ER01.. and unique', () => {
  const ids = items.map((it) => it.id);
  for (const id of ids) assert.match(id, /^ER\d{2,}$/);
  assert.equal(new Set(ids).size, ids.length);
});

test('kind and form are valid, with at least 4 non-fiction items', () => {
  for (const it of items) {
    assert.equal(it.kind, 'prose', it.id);
    assert.ok(FORMS.includes(it.form), `${it.id}: form ${it.form}`);
  }
  assert.ok(items.filter((it) => it.form === 'Prose non-fiction').length >= 4);
});

test('every schema field is present and non-empty', () => {
  for (const it of items) {
    for (const f of STRING_FIELDS) {
      assert.equal(typeof it[f], 'string', `${it.id}: ${f}`);
      assert.ok(it[f].trim().length > 0, `${it.id}: ${f} is empty`);
    }
    for (const f of NUMBER_FIELDS) assert.ok(Number.isInteger(it[f]), `${it.id}: ${f}`);
    assert.ok(Array.isArray(it.guidingQuestions), `${it.id}: guidingQuestions`);
    assert.ok(it.structureCheck && typeof it.structureCheck === 'object', `${it.id}: structureCheck`);
    assert.ok(['unverified', 'confirmed'].includes(it.structureCheck.status), `${it.id}: structureCheck.status`);
    assert.ok(typeof it.structureCheck.note === 'string' && it.structureCheck.note.trim().length > 0, `${it.id}: structureCheck.note`);
  }
});

test('rights limits: author died 1945 or earlier, first published before 1930', () => {
  for (const it of items) {
    assert.ok(it.authorDied <= 1945, `${it.id}: authorDied ${it.authorDied}`);
    assert.ok(it.firstPublished < 1930, `${it.id}: firstPublished ${it.firstPublished}`);
    assert.ok(it.authorBorn < it.authorDied, `${it.id}: dates`);
    assert.ok(it.firstPublished > it.authorBorn, `${it.id}: published before birth`);
  }
});

test('passages are 450 to 700 words, in unwrapped paragraphs', () => {
  for (const it of items) {
    const n = words(it.text);
    assert.ok(n >= 450 && n <= 700, `${it.id}: ${n} words`);
    assert.ok(!/_/.test(it.text), `${it.id}: italic underscores left in text`);
    assert.ok(!/\r|\n\n\n/.test(it.text), `${it.id}: stray line breaks`);
    assert.ok(!/[^\n]\n[^\n]/.test(it.text), `${it.id}: line break inside a paragraph`);
    assert.ok(!/Project Gutenberg/i.test(it.text), `${it.id}: Gutenberg boilerplate in text`);
  }
});

test('1 or 2 guiding questions, each ending with a question mark', () => {
  for (const it of items) {
    const qs = it.guidingQuestions;
    assert.ok(qs.length >= 1 && qs.length <= 2, `${it.id}: ${qs.length} questions`);
    for (const q of qs) {
      assert.equal(typeof q, 'string');
      assert.ok(q.trim().endsWith('?'), `${it.id}: ${q}`);
    }
  }
});

test('source, rights, and authorship labels', () => {
  for (const it of items) {
    assert.ok(it.sourceUrl.startsWith('https://www.gutenberg.org/'), `${it.id}: sourceUrl`);
    assert.match(it.rights, /\bUS\b|United States/, `${it.id}: rights must mention the US`);
    assert.match(it.rights, /Spain/, `${it.id}: rights must mention Spain`);
    assert.equal(it.questionsWrittenBy, 'Claude', it.id);
  }
});

test('no banned strings anywhere', () => {
  const all = JSON.stringify(items).toLowerCase();
  for (const b of BANNED) assert.ok(!all.includes(b), `found "${b}"`);
});

test('no em dash or double hyphen in Claude-written fields', () => {
  for (const it of items) {
    const written = [...it.guidingQuestions, it.rights, it.excerptNote, it.title, it.structureCheck.note, it.structureCheck.status];
    for (const s of written) assert.ok(!DASHES.test(s), `${it.id}: dash in "${s}"`);
  }
});
