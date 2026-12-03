// Fixed facts: classes, exam calendar, phase dates, default lists, scheduler numbers.
// Source for everything here: the study rulebook (inputs/study-session-builder.md, Sections 2, 3, 5, 7)
// and the lead decisions in specs/finals-hub.md. Loaded in the browser and by Node tests.
(function (FH) {
  'use strict';

  FH.config = {
    STORAGE_KEY: 'finalsHub.v1',

    // Rulebook Section 2. The sixth class in the rulebook is not studied, so it is left out everywhere.
    classes: [
      { id: 'math-aa-hl', label: 'Math AA HL', type: 'review' },
      { id: 'chem-hl', label: 'Chemistry HL', type: 'review' },
      { id: 'bm-sl', label: 'Business Management SL', type: 'review' },
      { id: 'eng-lit-hl', label: 'English A: Literature HL', type: 'practice' },
      { id: 'ds-sl', label: 'Digital Societies SL', type: 'practice' }
    ],
    typeLabels: { review: 'Review-heavy', practice: 'Practice-heavy' },

    // Rulebook Section 3, final exams (May 2027 session), the five studied classes only.
    exams: [
      { date: '2027-04-27', time: 'PM', paper: 'P1', classId: 'bm-sl', minutes: 90 },
      { date: '2027-04-28', time: 'AM', paper: 'P2', classId: 'bm-sl', minutes: 90 },
      { date: '2027-05-05', time: 'PM', paper: 'P1', classId: 'chem-hl', minutes: 120 },
      { date: '2027-05-06', time: 'AM', paper: 'P2', classId: 'chem-hl', minutes: 150 },
      { date: '2027-05-06', time: 'PM', paper: 'P1', classId: 'eng-lit-hl', minutes: 135 },
      { date: '2027-05-07', time: 'AM', paper: 'P2', classId: 'eng-lit-hl', minutes: 105 },
      { date: '2027-05-13', time: 'PM', paper: 'P1', classId: 'math-aa-hl', minutes: 120 },
      { date: '2027-05-14', time: 'AM', paper: 'P2', classId: 'math-aa-hl', minutes: 120 },
      { date: '2027-05-14', time: 'PM', paper: 'P1', classId: 'ds-sl', minutes: 90 },
      { date: '2027-05-17', time: 'AM', paper: 'P2', classId: 'ds-sl', minutes: 75 },
      { date: '2027-05-18', time: 'PM', paper: 'P3', classId: 'math-aa-hl', minutes: 75 }
    ],
    // Exact mock dates are unknown, so the end of the mocks is a setting with this default.
    defaultMockEnd: '2027-01-31',
    phase3Start: {
      'bm-sl': '2027-03-30', 'chem-hl': '2027-04-07', 'eng-lit-hl': '2027-04-08',
      'math-aa-hl': '2027-04-15', 'ds-sl': '2027-04-16'
    },
    examPeriod: { start: '2027-04-27', end: '2027-05-18' },
    phaseNames: { 1: 'Build', 2: 'Strengthen', 3: 'Final', 4: 'Exam period' },

    // Practice-heavy phase lines (rulebook Section 3 phase table, practice-heavy column).
    phaseLines: {
      1: 'Phase 1: timed chunks on one criterion; one full timed paper every 2 weeks',
      2: 'Phase 2: one full timed paper per week; chunks on the weakest criteria between',
      3: 'Phase 3: mostly full timed papers at exam length',
      4: 'Phase 4: exam period, mostly full timed papers at exam length for the next exam; nothing new'
    },
    // Practice flow numbers (rulebook Section 6).
    planMinutes: { min: 5, max: 10, default: 5 },
    chunkMinutes: 20,
    selfMarkMinutes: 10,
    rewriteMinutes: 10,
    handInReminder: 'Every 1 to 2 weeks, hand one full piece to your teacher.',

    // Log tab lists.
    sources: ['Past paper', 'Mock', 'Class test', 'Claude-written practice'],
    CLAUDE_SOURCE: 'Claude-written practice',
    defaultCauses: ['content gap', 'wrong method', 'careless', 'misread'],
    rewriteStatuses: ['Rewrite to do', 'Rewrite done', 'Handed to teacher'],

    // Default criteria lists for the practice-heavy classes (editable in settings; ids are stable keys).
    defaultCriteria: {
      'eng-lit-hl': [
        { id: 'P1-A', name: 'Paper 1 A: Understanding and interpretation', max: 5, unverified: false },
        { id: 'P1-B', name: 'Paper 1 B: Analysis and evaluation', max: 5, unverified: false },
        { id: 'P1-C', name: 'Paper 1 C: Focus and organization', max: 5, unverified: false },
        { id: 'P1-D', name: 'Paper 1 D: Language', max: 5, unverified: false },
        { id: 'P2-A', name: 'Paper 2 A: Knowledge, understanding and interpretation', max: 10, unverified: true },
        { id: 'P2-B', name: 'Paper 2 B: Analysis and evaluation', max: 10, unverified: true },
        { id: 'P2-C', name: 'Paper 2 C: Focus and organization', max: 5, unverified: true },
        { id: 'P2-D', name: 'Paper 2 D: Language', max: 5, unverified: true }
      ],
      'ds-sl': [
        { id: 'P1-a', name: 'Paper 1 part (a)', max: 6, unverified: false },
        { id: 'P1-b', name: 'Paper 1 part (b)', max: 6, unverified: false },
        { id: 'P1-c', name: 'Paper 1 part (c), markbands', max: 8, unverified: false },
        { id: 'P2-Q1', name: 'Paper 2 Question 1', max: 2, unverified: false },
        { id: 'P2-Q2', name: 'Paper 2 Question 2', max: 4, unverified: false },
        { id: 'P2-Q3', name: 'Paper 2 Question 3, markbands', max: 6, unverified: false },
        { id: 'P2-Q4', name: 'Paper 2 Question 4, markbands', max: 12, unverified: false }
      ]
    },
    criteriaNotes: {
      'eng-lit-hl': 'Unverified. Teacher sites report revised Paper 2 criteria for exams from May 2026 (A, B1, B2, C, D). Your marking procedure says 30 marks and four criteria. Check your school\'s rubric and edit this list.',
      'ds-sl': 'Marked per question, with markbands on the longer parts. Markband ranges and command-term definitions are unverified.'
    },
    topicNotes: {
      'eng-lit-hl': 'English has no content syllabus. These are app categories, not an official topic list.'
    },

    // Cards. Scheduler numbers live here so the screen text and the logic cannot drift apart.
    ladder: [1, 3, 7, 14, 30, 60, 120],
    againMinutes: 10,
    leechLapses: 4,
    cardMinuteChoices: [15, 20],
    // Card types and the classes that may use them (null means every class).
    cardTypes: [
      { id: 'basic', label: 'Question and answer', onlyClass: null },
      { id: 'cloze', label: 'Cloze', onlyClass: null },
      { id: 'example', label: 'Real-world example', onlyClass: 'ds-sl' },
      { id: 'quote', label: 'Quote and moment', onlyClass: 'eng-lit-hl' }
    ],

    tabOrder: ['log', 'cards', 'weak', 'practice']
  };

  FH.classById = function (id) {
    return FH.config.classes.find(function (c) { return c.id === id; }) || null;
  };
})(globalThis.FH = globalThis.FH || {});
