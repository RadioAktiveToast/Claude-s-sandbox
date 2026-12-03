import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = new URL('../src/bank/english-poems.json', import.meta.url);
const bank = JSON.parse(fs.readFileSync(file, 'utf8'));

const FIELDS = ['id', 'kind', 'form', 'title', 'author', 'authorBorn', 'authorDied', 'firstPublished',
  'workTitle', 'excerptNote', 'text', 'sourceUrl', 'rights', 'guidingQuestions', 'questionsWrittenBy', 'structureCheck'];
const BANNED = ['model answer', 'sample answer', 'suggested answer'];
const hasDash = s => s.includes('—') || s.includes('--');

test('bank is an array of at least 15 poems', () => {
  assert.ok(Array.isArray(bank));
  assert.ok(bank.length >= 15, `only ${bank.length} items`);
});

test('ids are EP01.. and unique', () => {
  const ids = bank.map(x => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^EP\d{2}$/);
});

for (const it of bank) {
  test(`${it.id} ${it.title}`, () => {
    for (const f of FIELDS) {
      const v = it[f];
      assert.ok(v !== undefined && v !== null, `${f} missing`);
      if (typeof v === 'string') assert.ok(v.trim().length > 0, `${f} empty`);
    }
    assert.equal(it.kind, 'poem');
    assert.equal(it.form, 'Poetry');
    assert.ok(Number.isInteger(it.authorBorn) && Number.isInteger(it.authorDied) && Number.isInteger(it.firstPublished));
    assert.ok(it.authorDied <= 1945, 'author died after 1945');
    assert.ok(it.firstPublished < 1930, 'published 1930 or later');
    assert.ok(it.authorBorn < it.authorDied);

    const lines = it.text.split('\n').filter(l => l.trim() !== '');
    assert.ok(lines.length >= 14 && lines.length <= 45, `${lines.length} lines`);
    assert.ok(!it.text.includes('\r') && !it.text.includes('_'), 'source artifacts in text');

    assert.ok(Array.isArray(it.guidingQuestions));
    assert.ok(it.guidingQuestions.length >= 1 && it.guidingQuestions.length <= 2);
    for (const q of it.guidingQuestions) {
      assert.equal(typeof q, 'string');
      assert.ok(q.trim().endsWith('?'), 'question must end with a question mark');
      assert.ok(!hasDash(q), 'dash in guiding question');
    }

    assert.ok(it.sourceUrl.startsWith('https://www.gutenberg.org/'));
    assert.match(it.rights, /\bUS\b/);
    assert.match(it.rights, /\bSpain\b/);
    assert.equal(it.questionsWrittenBy, 'Claude');

    assert.equal(typeof it.structureCheck, 'object');
    assert.ok(['unverified', 'confirmed'].includes(it.structureCheck.status));
    assert.ok(it.structureCheck.note && it.structureCheck.note.trim().length > 0);

    for (const s of [it.rights, it.excerptNote, it.structureCheck.note, it.structureCheck.status]) {
      assert.ok(!hasDash(s), `dash in: ${s}`);
    }
    const all = JSON.stringify(it).toLowerCase();
    for (const b of BANNED) assert.ok(!all.includes(b), `banned string: ${b}`);
  });
}
