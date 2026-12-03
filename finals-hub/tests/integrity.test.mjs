// H23 bank integrity across all three bank files (source, rights note, structure check, labels, no model answers).
// Content rules for the passages themselves are checked in bank-*.test.mjs; this file checks what the app relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src', 'bank', f), 'utf8'));
const poems = read('english-poems.json'), prose = read('english-prose.json'), cases = read('ds-cases.json');
const MODEL = /model answer|sample answer|sample response|example answer|ideal answer|answer key|suggested answer|possible answer|good answer|top[- ]band answer|full[- ]mark answer|\bmark ?scheme\b|\banswer:|a strong response/i;
const NOTICE = 'Claude-written fictional scenario, not real data';

test('H23 every bank item has a source, a rights note, a structure check, Claude labels, and no model answers', () => {
  assert.ok(poems.length >= 15 && prose.length >= 15 && cases.length >= 20);
  const all = [].concat(poems, prose, cases), ids = new Set(all.map((i) => i.id));
  assert.equal(ids.size, all.length, 'ids are unique');
  for (const it of all) {
    assert.ok(typeof it.sourceUrl === 'string' && it.sourceUrl.trim().length > 5, it.id + ' source');
    assert.ok(typeof it.rights === 'string' && it.rights.trim().length > 20, it.id + ' rights note');
    assert.ok(it.structureCheck && ['confirmed', 'unverified'].includes(it.structureCheck.status) && it.structureCheck.note.length > 20, it.id + ' structure check');
    assert.equal(it.questionsWrittenBy, 'Claude', it.id + ' questions are labeled as Claude-written');
    const claudeText = [it.structureCheck.note, it.rights, it.title];
    if (it.kind === 'case') {
      assert.ok(it.questions.length >= 3 && it.questions.every((q) => q.marks > 0 && q.commandTerm && q.text.length > 10), it.id + ' questions with marks');
      assert.equal(it.questions.reduce((a, q) => a + q.marks, 0), it.totalMarks, it.id + ' marks add up');
      assert.equal(it.totalMarks, it.paper === 'p2' ? 24 : 20);
      for (const s of it.sources) {
        if (s.origin === 'fictional') assert.equal(s.notice, NOTICE, it.id + ' ' + s.label + ' fictional notice');
        else { assert.ok(['us-gov', 'open-license'].includes(s.origin), it.id); assert.ok(s.attribution && /^https?:\/\//.test(s.url), it.id + ' attribution and url'); }
        if (s.origin === 'fictional') claudeText.push(s.text);
      }
      it.questions.forEach((q) => claudeText.push(q.text));
    } else {
      assert.match(it.sourceUrl, /^https?:\/\//, it.id + ' public domain source link');
      assert.ok(it.guidingQuestions.length >= 1 && it.guidingQuestions.length <= 2, it.id + ' 1 or 2 guiding questions');
      it.guidingQuestions.forEach((q) => claudeText.push(q));
    }
    for (const t of claudeText) assert.ok(!MODEL.test(t), it.id + ' looks like it holds a model answer: ' + t.slice(0, 60));
    assert.ok(!Object.keys(it).some((k) => /answer|markscheme|exemplar/i.test(k) && k !== 'questionsWrittenBy'), it.id + ' has no answer field');
  }
});
