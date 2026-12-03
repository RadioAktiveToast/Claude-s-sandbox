// H31 conformance with the study rulebook (inputs/study-session-builder.md) and the marking procedure.
// The rulebook is parsed here, not copied, so a change to either side shows up as a failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadFH, root } from './helpers.mjs';
import { build } from '../build.mjs';

const FH = loadFH();
const rulebook = fs.readFileSync(path.join(root, '..', 'inputs', 'study-session-builder.md'), 'utf8');
const skill = fs.readFileSync(path.join(root, '..', 'inputs', 'examiner-marker-skill.md'), 'utf8');
const lines = rulebook.split('\n');
const rows = (re) => lines.filter((l) => l.includes('\t') && re.test(l)).map((l) => l.split('\t'));
// The tab-separated rows that follow a header line, up to the first line without a tab.
function table(headerStart) {
  const i = lines.findIndex((l) => l.startsWith(headerStart));
  assert.ok(i >= 0, headerStart);
  const out = [];
  for (let k = i + 1; k < lines.length && lines[k].includes('\t'); k++) out.push(lines[k].split('\t'));
  return out;
}
const cls = (label) => FH.config.classes.find((c) => c.label === label);

test('H31 Section 2: five classes with their types; the sixth class is not studied and appears nowhere', () => {
  const classTable = table('Class\tType');
  assert.equal(classTable.length, 6);
  const studied = classTable.filter((r) => r[1] !== 'Not studied');
  assert.equal(studied.length, 5);
  assert.equal(FH.config.classes.length, 5);
  const ruleToId = { 'Mathematics: Analysis and Approaches HL': 'math-aa-hl', 'Chemistry HL': 'chem-hl', 'Business Management SL': 'bm-sl', 'English A: Literature HL': 'eng-lit-hl', 'Digital Societies SL': 'ds-sl' };
  for (const [name, type] of studied.map((r) => [r[0], r[1]])) {
    const c = FH.classById(ruleToId[name]);
    assert.ok(c, name + ' is a class');
    assert.equal(FH.config.typeLabels[c.type], type, name + ' type');
    assert.equal(c.type === 'review' ? 'Section 5' : 'Section 6', classTable.find((r) => r[0] === name)[2]);
  }
  assert.deepEqual(FH.config.classes.map((c) => c.id).sort(), Object.values(ruleToId).sort());
  const notStudied = classTable.find((r) => r[1] === 'Not studied')[0];
  assert.match(notStudied, /^Spanish B/);
  // Nowhere in the app: not in the source, the data, the bank, the README, or the built page.
  build();
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
  walk(path.join(root, 'src')); files.push(path.join(root, 'README.md'), path.join(root, 'dist', 'finals-hub.html'));
  for (const f of files) assert.ok(!/spanish\s*b\b/i.test(fs.readFileSync(f, 'utf8')), f + ' mentions the class that is not studied');
});

test('H31 Section 3: every exam row of the five classes (date, time, paper, minutes) is in the config, and nothing else', () => {
  const exam = table('Date\tDay\tTime');
  assert.equal(exam.length, 14);
  const studied = exam.filter((r) => !/not studied/.test(r[4]));
  assert.equal(studied.length, 11);
  for (const [date, , time, paper, label, minutes] of studied) {
    const c = cls(label);
    assert.ok(c, label + ' is a class here');
    const hit = FH.config.exams.filter((e) => e.date === date && e.time === time && e.paper === paper && e.classId === c.id && e.minutes === Number(minutes));
    assert.equal(hit.length, 1, [date, time, paper, label, minutes].join(' '));
  }
  assert.equal(FH.config.exams.length, studied.length, 'no extra exam rows');
  // Full paper lengths used by the Practice tab come from those rows.
  assert.deepEqual([FH.practice.fullMinutes('p1set'), FH.practice.fullMinutes('ds-p2'), FH.practice.fullMinutes('ds-p1full')], [135, 75, 90]);
  assert.deepEqual([FH.examsFor('eng-lit-hl')[1].minutes, FH.examsFor('ds-sl')[0].minutes], [105, 90]);
});

test('H31 Section 3: Phase 3 start dates, the exam period, and the phase lines for practice-heavy classes', () => {
  const m = /Phase 3 start date per class: ([^\n]+)\./.exec(rulebook);
  assert.ok(m);
  const months = { March: '03', April: '04' };
  const ruleDates = {};
  m[1].split(';').forEach((p) => { const x = /^\s*([A-Za-z]+)(?: [A-Za-z]+)? (\d+) ([A-Za-z]+)\s*$/.exec(p); ruleDates[x[1]] = '2027-' + months[x[3]] + '-' + String(x[2]).padStart(2, '0'); });
  const names = { Business: 'bm-sl', Chemistry: 'chem-hl', English: 'eng-lit-hl', Math: 'math-aa-hl', Digital: 'ds-sl' };
  assert.equal(Object.keys(ruleDates).length, 5);
  for (const k of Object.keys(ruleDates)) assert.equal(FH.config.phase3Start[names[k]], ruleDates[k], k);
  assert.match(rulebook, /27 April to 18 May/);
  assert.deepEqual(FH.config.examPeriod, { start: '2027-04-27', end: '2027-05-18' });
  // Phase boundaries follow them.
  assert.equal(FH.phaseFor('bm-sl', '2027-03-29', '2027-01-31'), 2); assert.equal(FH.phaseFor('bm-sl', '2027-03-30', '2027-01-31'), 3);
  assert.equal(FH.phaseFor('ds-sl', '2027-04-26', '2027-01-31'), 3); assert.equal(FH.phaseFor('ds-sl', '2027-04-27', '2027-01-31'), 4);
  // Practice-heavy column of the phase table.
  const phases = table('Phase\tDates');
  assert.equal(phases.length, 4);
  assert.equal(phases[0][3].toLowerCase().replace(' per class', ''), 'timed chunks on one criterion; one full timed paper every 2 weeks');
  assert.equal(FH.config.phaseLines[1], 'Phase 1: ' + phases[0][3].toLowerCase().replace(' per class', ''));
  assert.match(phases[1][3], /One full timed paper per class per week; chunks on weakest criteria between/);
  assert.match(FH.config.phaseLines[2], /one full timed paper per week; chunks on the weakest criteria between/);
  assert.match(phases[2][3], /full timed papers at exam length/); assert.match(FH.config.phaseLines[3], /full timed papers at exam length/);
});

test('H31 Sections 5 to 7: the four causes, 15 to 20 minute cards, 5 to 10 minute plan, 20 minute chunk, 10 minute steps, hand-in reminder', () => {
  const causes = /cause \(([^)]+)\), and fix/.exec(rulebook);
  assert.deepEqual(causes[1].split(',').map((s) => s.trim()), FH.config.defaultCauses);
  assert.equal(FH.config.defaultCauses.length, 4);
  const card = /Daily flashcard review, (\d+) to (\d+) min/.exec(rulebook);
  assert.deepEqual(FH.config.cardMinuteChoices, [Number(card[1]), Number(card[2])]);
  assert.equal(FH.store.defaults(0).settings.cardMinutes, 20);
  const plan = /Plan cold \((\d+) to (\d+) min\)/.exec(rulebook);
  assert.deepEqual([FH.config.planMinutes.min, FH.config.planMinutes.max], [Number(plan[1]), Number(plan[2])]);
  assert.match(rulebook, /intro plus one body paragraph in 20 min/); assert.equal(FH.config.chunkMinutes, 20);
  assert.match(rulebook, /Self-mark \(10 min\)/); assert.equal(FH.config.selfMarkMinutes, 10);
  assert.match(rulebook, /Rewrite the weakest part \(10 min\)/); assert.equal(FH.config.rewriteMinutes, 10);
  assert.match(rulebook, /Every 1 to 2 weeks, remind him to hand one full piece to his teacher/);
  assert.equal(FH.config.handInReminder, 'Every 1 to 2 weeks, hand one full piece to your teacher.');
  assert.match(rulebook, /Begin the next session for this class by redoing 1 or 2 logged errors/);
  assert.match(rulebook, /Every reviewed topic should come back at least twice before the January mocks/);
});

test('H31 the built page carries the marking procedure byte for byte, and the prompt builder inlines it', () => {
  const r = build();
  const html = fs.readFileSync(r.out, 'utf8');
  const m = /<script type="application\/json" id="fh-data">([\s\S]*?)<\/script>/.exec(html);
  const data = JSON.parse(m[1]);
  assert.equal(data.markerSkill, skill);
  const bank = { poems: data.bank.poems, prose: data.bank.prose, cases: data.bank.cases };
  FH.data.markerSkill = data.markerSkill; FH.data.rubrics = data.rubrics;
  const s = FH.store.defaults(1);
  const sess = FH.practice.newSession(s, 'poem', [bank.poems[0].id], [], 1, bank);
  sess.targetId = 'P1-A'; sess.results = FH.practice.buildResults(sess, FH.practice.criteriaFor(s, sess.classId, 'poem'), bank);
  sess.results.forEach((x) => { x.self = 2; });
  const prompt = FH.prompt.build({ state: s, session: sess, bank, markerSkill: data.markerSkill });
  assert.ok(prompt.includes(skill), 'the marking procedure appears in the prompt byte for byte');
  assert.equal(prompt.indexOf(skill), prompt.indexOf('MARKING PROCEDURE (follow it exactly)\n') + 'MARKING PROCEDURE (follow it exactly)\n'.length);
});

test('H25 the build stops with a clear message when the marking procedure file is missing, and picks up school rubrics', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-build-'));
  try {
    const app = path.join(tmp, 'finals-hub');
    fs.cpSync(path.join(root, 'src'), path.join(app, 'src'), { recursive: true });
    fs.copyFileSync(path.join(root, 'build.mjs'), path.join(app, 'build.mjs'));
    fs.mkdirSync(path.join(tmp, 'inputs', 'rubrics'), { recursive: true });
    let err = null;
    try { execFileSync(process.execPath, [path.join(app, 'build.mjs')], { stdio: 'pipe' }); } catch (e) { err = e; }
    assert.ok(err, 'the build must fail');
    assert.notEqual(err.status, 0);
    assert.match(String(err.stderr), /cannot read the marking procedure/); assert.match(String(err.stderr), /examiner-marker-skill\.md/);
    assert.equal(fs.existsSync(path.join(app, 'dist', 'finals-hub.html')), false);
    // With the file and a rubric for English (md) and Digital Societies (txt), both are inlined.
    fs.writeFileSync(path.join(tmp, 'inputs', 'examiner-marker-skill.md'), 'PROCEDURE TEXT </script> & more\n');
    fs.writeFileSync(path.join(tmp, 'inputs', 'rubrics', 'eng-lit-hl-school.md'), 'English school rubric');
    fs.writeFileSync(path.join(tmp, 'inputs', 'rubrics', 'ds-sl.txt'), 'DS school rubric');
    execFileSync(process.execPath, [path.join(app, 'build.mjs')], { stdio: 'pipe' });
    const html = fs.readFileSync(path.join(app, 'dist', 'finals-hub.html'), 'utf8');
    const data = JSON.parse(/<script type="application\/json" id="fh-data">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(data.markerSkill, 'PROCEDURE TEXT </script> & more\n');
    assert.deepEqual(data.rubrics, { 'eng-lit-hl': 'English school rubric', 'ds-sl': 'DS school rubric' });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
