// H21 H24 H25 H26 H27 in the browser: the Practice tab, the timed flow, autosave, marking prompt, paste-back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openApp, loadFH, readStore, setClock, advanceClock, at, root } from './helpers.mjs';

const FH = loadFH();
const skill = fs.readFileSync(path.join(root, '..', 'inputs', 'examiner-marker-skill.md'), 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (page, sel) => page.innerText(sel);
const D1 = at('2026-12-01', 10, 0);    // Phase 1 for every class
const D2 = at('2027-02-10', 10, 0);    // Phase 2

async function open(opts = {}) {
  const app = await openApp(opts);
  await setClock(app.page, opts.clock || D1);
  await app.page.reload();
  await app.page.waitForFunction(() => globalThis.FH && FH.readyAt);
  await app.page.click('#tab-practice');
  return app;
}
const store = () => ({ ...FH.store.defaults(D1), meta: { ...FH.store.defaults(D1).meta, tab: 'practice' } });

const REPLY = `English A: Literature HL - EP01 | Time taken: 22
Scores: P1-A: 3/5 P1-B: 2/5 P1-C: 3/5 P1-D: 4/5 Total: 12 / 20
| Criterion | You | Me | Gap |
|---|---|---|---|
| P1-A | 4 | 3 | +1 |
| P1-B | 3 | 2 | +1 |
| P1-C | 3 | 3 | 0 |
| P1-D | 4 | 4 | 0 |
Weakest paragraph (target criterion P1-C): the second paragraph.
Next target: P1-C
Log line: English A: Literature HL | EP01 | P1-C | 3 | 3 | tighten the focus`;

test('H24 H25 H26 whole flow for a timed chunk: target, plan, write (pause), reload, time up, self-mark, prompt, paste back, rewrite log, next target', async () => {
  const app = await open({ store: store() });
  const { page } = app;
  try {
    // Start: phase line, kinds with counts, default chunk mode in Phase 1.
    assert.match(await text(page, '#phase-line'), /Phase 1: timed chunks on one criterion; one full timed paper every 2 weeks/);
    assert.deepEqual(await page.$$eval('#kind-select option', (o) => o.map((x) => x.textContent)),
      ['Poem (15 of 15 items unseen)', 'Prose passage (15 of 15 items unseen)', 'Paper 1 set (one poem and one prose passage), 135 minutes (30 of 30 items unseen)']);
    // Repeat visits to the same class remember the choice; draw a poem with a fixed random source.
    await page.evaluate(() => { FH.random = () => 0; });
    await page.selectOption('#kind-select', 'poem');
    await page.click('#next-unseen');
    assert.match(await text(page, '#phase-line'), /Phase 1/);
    assert.equal(await page.isChecked('input[name=mode][value=chunk]'), true);
    assert.equal(await page.locator('input[name=mode][value=full]').count(), 0, 'a single poem has no full paper');
    assert.equal(await page.inputValue('#chunk-minutes'), '20');
    assert.equal(await page.inputValue('#target-select'), 'P1-A', 'first criterion when nothing is marked yet');
    assert.equal(await page.locator('.passage').count(), 0, 'the text is not shown before planning');
    assert.deepEqual((await readStore(page)).bankUsed, [], 'nothing counts as used before the text is shown');
    await page.selectOption('#target-select', 'P1-C');
    await page.click('[data-flow=to-plan]');
    // Plan: selectable 5 to 10 minutes.
    assert.deepEqual(await page.$$eval('#plan-minutes option', (o) => o.map((x) => x.value)), ['5', '6', '7', '8', '9', '10']);
    await page.selectOption('#plan-minutes', '7');
    await page.click('[data-flow=start-plan]');
    assert.match(await text(page, '#timer'), /^(7:00|6:5\d)$/);
    assert.ok(await page.locator('.passage').count() > 0);
    const poemId = (await readStore(page)).practiceSessions[0].itemIds[0];
    assert.deepEqual((await readStore(page)).bankUsed, [poemId], 'used the moment the text is shown');
    await advanceClock(page, 8 * 60000);
    await wait(700);
    assert.equal(await text(page, '#timer-note'), 'Time is up', 'plan time up is announced, writing is not forced');
    await page.click('[data-flow=to-write]');
    assert.match(await text(page, '#timer'), /^(20:00|19:5\d)$/);
    assert.equal(await page.locator('#pause-btn').count(), 1, 'a timed chunk may be paused');
    // Write, pause 10 minutes, resume.
    await page.fill('[data-answer]', 'The poem opens with a command.\nSecond line of my answer.');
    await advanceClock(page, 5 * 60000); await wait(700);
    await page.click('#pause-btn');
    const pausedAt = await text(page, '#timer');
    assert.match(pausedAt, /^(14:5\d|15:00) \(paused\)$/);
    await advanceClock(page, 10 * 60000); await wait(700);
    assert.equal(await text(page, '#timer'), pausedAt, 'paused time does not move');
    await page.click('#pause-btn');
    // Reload in the middle of the write: step, timer, and answer come back exactly.
    await wait(500);   // the debounced save
    const before = (await readStore(page)).practiceSessions[0];
    assert.equal(before.step, 'write'); assert.equal(before.answers[poemId], 'The poem opens with a command.\nSecond line of my answer.');
    await page.reload(); await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.equal(await page.inputValue('[data-answer]'), 'The poem opens with a command.\nSecond line of my answer.');
    assert.match(await text(page, '#timer'), /^(14:5\d|15:00)$/);
    assert.equal((await readStore(page)).practiceSessions[0].timer.endAt, before.timer.endAt);
    // The phone sleeps past the end: the next tick shows Time is up and moves to self-mark; the answer stays editable.
    await advanceClock(page, 16 * 60000); await wait(800);
    assert.equal(await text(page, '#time-up'), 'Time is up');
    assert.match(await text(page, '#answer-hint'), /^If you wrote on paper, type or paste your answer here\.$/);
    assert.equal(await page.isEditable('[data-answer]'), true);
    await page.fill('[data-answer]', 'The poem opens with a command.\nSecond line of my answer.\nTyped after time.');
    assert.match(await text(page, '#timer'), /^(10:00|9:5\d)$/);
    // Self-mark: 3 check questions, each labeled Claude-written; the prompt stays locked until every score is in.
    assert.equal(await page.locator('#checks li').count(), 3);
    assert.equal(await page.locator('#checks li .badge.flag').count(), 3);
    assert.equal(await page.isDisabled('#to-prompt'), true);
    const fields = page.locator('[data-score=self]');
    assert.equal(await fields.count(), 4);
    for (let i = 0; i < 3; i++) await fields.nth(i).fill('3');
    assert.equal(await page.isDisabled('#to-prompt'), true);
    await fields.nth(3).fill('9');
    assert.equal(await page.isDisabled('#to-prompt'), true, 'out of range does not unlock');
    await fields.nth(3).fill('4');
    assert.equal(await page.isDisabled('#to-prompt'), false);
    await page.click('#to-prompt');
    // Marking prompt: always in a selectable read-only box, the full procedure inside, zero network.
    const prompt = await page.inputValue('#prompt-text');
    assert.equal(await page.locator('#prompt-text[readonly]').count(), 1);
    assert.ok(prompt.includes(skill), 'the marking procedure is inlined unchanged');
    assert.ok(prompt.includes('Typed after time.')); assert.match(prompt, /Target criterion: P1-C Paper 1 C: Focus and organization/);
    assert.match(prompt, /P1-D Paper 1 D: Language: 4\/5/); assert.match(prompt, /\[unverified\]|\[source above\]/);
    assert.match(prompt, /TIME TAKEN\n(1[5-9]|2[0-9]) minutes/);
    await app.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.click('#copy-prompt');
    await page.waitForFunction(() => document.getElementById('toast').textContent.length > 0);
    assert.match(await text(page, '#toast'), /Copied|copy it by hand/);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
    if (clip !== null) assert.equal(clip, prompt);
    assert.deepEqual(app.requests, [], 'building and copying the prompt makes no network request');
    // Paste the reply back: scores land in editable fields; manual entry works.
    await page.click('[data-flow=to-paste]');
    assert.equal(await page.locator('[data-score=exam]').count(), 4);
    await page.fill('#reply', REPLY);
    await page.click('[data-flow=parse]');
    assert.deepEqual(await page.$$eval('[data-score=exam]', (i) => i.map((x) => x.value)), ['3', '2', '3', '4']);
    assert.match(await text(page, '#parse-warnings'), /Read 4 scores; next target P1-C/);
    await page.fill('[data-score=exam][data-i="3"]', '5');   // edit by hand
    await page.fill('[data-score=exam][data-i="0"]', '7');   // invalid
    await page.click('[data-flow=save-marks]');
    assert.match(await text(page, '#exam-error'), /whole number/);
    await page.fill('[data-score=exam][data-i="0"]', '3');
    await page.click('[data-flow=save-marks]');
    // Rewrite step: 10 minute timer, log entry needs what changed.
    assert.match(await text(page, '#timer'), /^(10:00|9:5\d)$/);
    await page.click('#flow-rewrite-form button[type=submit]');
    assert.match(await text(page, '#rewrite-error'), /one line/);
    await page.fill('#flow-rewrite-form [name=scoredLowest]', 'Paragraph 2 focus');
    await page.fill('#flow-rewrite-form [name=changed]', 'Opened with the claim, cut the side detail');
    await page.click('#flow-rewrite-form button[type=submit]');
    let s = await readStore(page);
    assert.equal(s.rewrites.length, 1);
    assert.deepEqual([s.rewrites[0].classId, s.rewrites[0].promptId, s.rewrites[0].criterionId, s.rewrites[0].changed, s.rewrites[0].sessionId],
      ['eng-lit-hl', poemId, 'P1-C', 'Opened with the claim, cut the side detail', s.practiceSessions[0].id]);
    // Next target: defaults to the reply's suggestion; saved for the class.
    assert.equal(await page.inputValue('#next-select'), 'P1-C');
    await page.selectOption('#next-select', 'P1-B');
    await page.click('[data-flow=save-next]');
    assert.match(await text(page, '#session-done'), /Next target for English A: Literature HL: P1-B/);
    s = await readStore(page);
    assert.deepEqual(s.meta.nextTarget, { 'eng-lit-hl': 'P1-B' });
    assert.deepEqual(s.practiceSessions[0].results.map((r) => [r.criterionId, r.self, r.exam, r.max, r.topics.join()]),
      [['P1-A', 3, 3, 5, 'F2'], ['P1-B', 3, 2, 5, 'F2'], ['P1-C', 3, 3, 5, 'F2'], ['P1-D', 4, 5, 5, 'F2']]);
    assert.equal(s.practiceSessions[0].step, 'done');
    await page.click('[data-flow=leave]');
    assert.equal((await readStore(page)).meta.activePracticeId, null);
    // Calibration tracker: table, chart, average gap, pattern line.
    const row = page.locator('[data-calib=P1-A]');
    assert.match(await row.innerText(), /Average gap: 0 over 1 point/);
    assert.match(await page.innerText('[data-calib=P1-D]'), /Average gap: -1 over 1 point/);
    assert.equal(await page.locator('[data-calib] svg').count(), 4);
    assert.deepEqual(await page.$$eval('[data-calib=P1-D] tbody td', (t) => t.map((x) => x.textContent)), [FH.util.dayStr(D1), poemId, '4', '5', '-1']);
    assert.match(await text(page, '#pattern'), /You overestimate P1-B most \(average gap \+1\)\. High on 1, low on 1 of 4 criteria\./);
    // The marked session feeds Weak spots: criterion rows and the poetry topic.
    await page.click('#tab-weak'); await page.selectOption('#weak-class', 'eng-lit-hl');
    assert.match(await text(page, '#criteria-rows li[data-crit=P1-B]'), /60 \/ 100/);   // examiner 2 of 5
    assert.match(await text(page, '#heatmap li[data-topic=F2]'), /\d+ \/ 100/);
    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.requests, []);
  } finally { await app.browser.close(); }
});

test('H24 a full timed paper has no pause control at all, exact length from the exam table, and survives a reload mid-write', async () => {
  const app = await open({ store: store(), clock: D2 });
  const { page } = app;
  try {
    await page.evaluate(() => { FH.random = () => 0; });
    await page.selectOption('#kind-select', 'p1set');
    await page.click('#next-unseen');
    assert.match(await text(page, '#phase-line'), /Phase 2: one full timed paper per week/);
    assert.equal(await page.isChecked('input[name=mode][value=full]'), true, 'full paper is the default from Phase 2');
    await page.click('[data-flow=to-plan]');
    await page.click('[data-flow=start-plan]');
    assert.equal((await readStore(page)).bankUsed.length, 2, 'both texts of the set are used');
    assert.equal(await page.locator('.passage').count(), 2);
    await page.click('[data-flow=to-write]');
    assert.match(await text(page, '#timer'), /^(135:00|134:5\d)$/);
    assert.equal(await page.locator('#pause-btn').count(), 0);
    assert.equal(await page.getByRole('button', { name: /pause|resume/i }).count(), 0);
    assert.equal(await page.locator('[data-answer]').count(), 2, 'one answer box per text');
    const ids = (await readStore(page)).practiceSessions[0].itemIds;
    await page.fill('[data-answer="' + ids[0] + '"]', 'Poem analysis, typed during the paper.');
    await page.fill('[data-answer="' + ids[1] + '"]', 'Prose analysis.');
    await advanceClock(page, 100 * 60000); await wait(700);
    await page.fill('[data-answer="' + ids[1] + '"]', 'Prose analysis, longer now.');
    await wait(500);
    await page.reload(); await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.equal(await page.inputValue('[data-answer="' + ids[0] + '"]'), 'Poem analysis, typed during the paper.');
    assert.equal(await page.inputValue('[data-answer="' + ids[1] + '"]'), 'Prose analysis, longer now.');
    assert.match(await text(page, '#timer'), /^(35:0\d|34:5\d)$/);
    assert.equal(await page.locator('#pause-btn').count(), 0);
    // Close the browser tab's clock past the end while it was away: the app shows Time is up.
    await advanceClock(page, 40 * 60000);
    await page.reload(); await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.equal(await text(page, '#time-up'), 'Time is up');
    assert.equal(await page.locator('[data-score=self]').count(), 8, 'two texts, four criteria each');
    assert.equal(await page.inputValue('[data-answer="' + ids[1] + '"]'), 'Prose analysis, longer now.');
    assert.equal((await readStore(page)).practiceSessions[0].usedMs, 135 * 60000);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
