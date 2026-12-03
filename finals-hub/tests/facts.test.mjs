// H29 exam facts shown in the app name their source; anything unconfirmed says "unverified".
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, loadFH, at } from './helpers.mjs';

const FH = loadFH();
const store = () => ({ ...FH.store.defaults(at('2026-12-01')), meta: { ...FH.store.defaults(at('2026-12-01')).meta, tab: 'practice' } });

test('H29 exam facts per class: durations from the rulebook table, marks and structure with sources, unverified flagged, Paper 2 note shown', async () => {
  const app = await openApp({ store: store() });
  const { page } = app;
  try {
    await page.click('#tab-practice');
    for (const id of ['eng-lit-hl', 'ds-sl']) {
      await page.selectOption('#practice-class', id);
      const facts = (await page.innerText('#exam-facts')).replace(/\s+/g, ' ');
      const a = FH.data.assessment[id];
      assert.match(facts, /Durations come from your study rulebook, Section 3 exam table/);
      assert.match(facts, /No official IB file was opened directly/);
      for (const p of a.papers) {
        const ex = FH.examsFor(id).find((e) => e.paper.toLowerCase() === p.id);
        assert.ok(facts.includes(p.name), p.name);
        assert.ok(facts.includes('Duration: ' + ex.minutes + ' minutes (source: your study rulebook, Section 3 exam table)'), id + ' ' + p.id + ' duration');
        assert.ok(facts.includes('Marks: ' + p.totalMarks), id + ' ' + p.id + ' marks');
        for (const s of p.sources) assert.ok(facts.includes(s.url), id + ' names its source ' + s.url);
      }
      // Every criterion in the list is shown, with "unverified" wherever the list says so.
      for (const c of FH.config.defaultCriteria[id]) {
        if (id === 'eng-lit-hl' && /^P2-/.test(c.id)) continue;   // English Paper 2 criteria are not part of the Practice tab's list
        assert.ok(facts.includes(c.id + ' ' + c.name + ' (max ' + c.max + (c.unverified ? ', unverified' : '') + ')'), c.id);
      }
      assert.match(facts, /What is unverified \(\d+\)/);
    }
    // English Paper 2 note: shown with the criteria list.
    await page.selectOption('#practice-class', 'eng-lit-hl');
    assert.ok((await page.innerText('#exam-facts')).replace(/\s+/g, ' ').includes(FH.config.criteriaNotes['eng-lit-hl']));
    assert.match(FH.config.criteriaNotes['eng-lit-hl'], /^Unverified\. Teacher sites report revised Paper 2 criteria for exams from May 2026 \(A, B1, B2, C, D\)\. Your marking procedure says 30 marks and four criteria\. Check your school's rubric and edit this list\.$/);
    // Digital Societies: markbands unverified.
    await page.selectOption('#practice-class', 'ds-sl');
    assert.match(await page.innerText('#exam-facts'), /Markband ranges and command-term definitions are unverified/);
    // The same facts and notice appear on the first screen of a session (target criterion).
    await page.evaluate(() => { FH.random = () => 0; });
    await page.click('#next-unseen');
    assert.match(await page.innerText('[data-notice=criteria]'), /Markband ranges and command-term definitions are unverified/);
    assert.match(await page.innerText('#flow-body'), /P1-c Paper 1 part \(c\), markbands \(max 8\)/);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
