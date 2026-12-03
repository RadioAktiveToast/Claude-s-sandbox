// Practice tab logic: kinds of draw, "next unseen" with used tracking, topic tags, criteria per kind,
// wall-clock timers, session shape, check questions, calibration. Pure; no DOM, no storage.
//
// A practice session (FH.state.practiceSessions[i]):
// {
//   id, classId, kind,                 // kind is one of P.KINDS ids
//   itemIds: [bank ids], resets: [pool names the draw restarted], topics: [topic ids],
//   mode: 'chunk' | 'full',            // timed chunk or full timed paper
//   step: 'target' | 'plan' | 'write' | 'selfmark' | 'prompt' | 'paste' | 'rewrite' | 'next' | 'done',
//   targetId,                          // target criterion id
//   planMinutes, writeMinutes,         // chosen lengths
//   timer: { minutes, endAt, leftMs }  // wall-clock end time; leftMs is set only while paused
//   timeUp: bool,                      // the write timer ran out
//   answers: { itemId: text },
//   writeStartedAt, writeEndedAt, usedMs,   // usedMs: how long the writing really took
//   results: [{ criterionId, itemId, topics, self, exam, max }],
//   markedAt,                          // set when every self-score is in
//   examNext, examLogLine, replyText,  // from the pasted reply
//   rewriteId, nextTarget, finishedAt,
//   startedAt, shownAt
// }
(function (FH) {
  'use strict';
  var P = FH.practice = {};
  var U = FH.util;

  // Pools of bank items. "dsP1" and "dsP2" are the two shapes of Digital Societies set.
  P.POOLS = ['poems', 'prose', 'dsP1', 'dsP2'];
  P.pool = function (bank, name) {
    if (name === 'poems') return bank.poems || [];
    if (name === 'prose') return bank.prose || [];
    var cases = bank.cases || [];
    if (name === 'dsP1') return cases.filter(function (c) { return c.paper === 'p1'; });
    if (name === 'dsP2') return cases.filter(function (c) { return c.paper === 'p2'; });
    return [];
  };

  // Kinds of draw. paper is the exam paper whose length is the "full timed paper" length (from the
  // exam calendar in config, which copies rulebook Section 3). No paper means chunk only.
  P.KINDS = [
    { id: 'poem', classId: 'eng-lit-hl', label: 'Poem', pools: ['poems'], paper: null },
    { id: 'prose', classId: 'eng-lit-hl', label: 'Prose passage', pools: ['prose'], paper: null },
    { id: 'p1set', classId: 'eng-lit-hl', label: 'Paper 1 set (one poem and one prose passage)', pools: ['poems', 'prose'], paper: 'P1' },
    { id: 'ds-p1', classId: 'ds-sl', label: 'Paper 1 set (one question, 20 marks)', pools: ['dsP1'], paper: null },
    { id: 'ds-p2', classId: 'ds-sl', label: 'Paper 2 set (four sources, 24 marks)', pools: ['dsP2'], paper: 'P2' },
    { id: 'ds-p1full', classId: 'ds-sl', label: 'Full Paper 1 (two Paper 1 sets, 40 marks)', pools: ['dsP1', 'dsP1'], paper: 'P1' }
  ];
  P.kind = function (id) { return P.KINDS.filter(function (k) { return k.id === id; })[0] || null; };
  P.kindsFor = function (classId) { return P.KINDS.filter(function (k) { return k.classId === classId; }); };

  // Length in minutes of the full timed paper for a kind, from the exam calendar. Null: chunk only.
  P.fullMinutes = function (kindId) {
    var k = P.kind(kindId);
    if (!k || !k.paper) return null;
    var e = FH.examsFor(k.classId).filter(function (x) { return x.paper === k.paper; })[0];
    return e ? e.minutes : null;
  };

  // ----- tags -----
  // English items map to the literary form topics in topics.json (eng-lit-hl); Digital Societies items
  // carry their own topic ids.
  var FORM_TOPIC = { 'Poetry': 'F2', 'Prose fiction': 'F3', 'Prose non-fiction': 'F4' };
  P.topicsOf = function (item) {
    if (!item) return [];
    if (item.kind === 'case') return (item.topics || []).slice();
    var t = FORM_TOPIC[item.form];
    return t ? [t] : [];
  };

  P.allItems = function (bank) {
    return (bank.poems || []).concat(bank.prose || [], bank.cases || []);
  };
  P.itemById = function (bank, id) {
    var all = P.allItems(bank);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  };

  // ----- next unseen -----
  // Draws the items for a kind. usedIds is the list of used bank ids. An item is unused until its text
  // has been shown. If a pool has no unused item left, the pool is "exhausted": it restarts as a new
  // cycle (every item of that pool counts as unused again) and the name goes in resets. rnd is a
  // function returning a number from 0 up to but not including 1 (Math.random in the app).
  // Returns { itemIds, resets }. Pure: the caller records use with P.markShown.
  P.draw = function (kindId, usedIds, bank, rnd) {
    var kind = P.kind(kindId);
    if (!kind) throw new Error('Unknown kind: ' + kindId);
    var used = {}, picked = [], resets = [];
    usedIds.forEach(function (id) { used[id] = true; });
    kind.pools.forEach(function (poolName) {
      var pool = P.pool(bank, poolName);
      if (!pool.length) throw new Error('The bank has no items for ' + kind.label + '.');
      var free = pool.filter(function (it) { return !used[it.id] && picked.indexOf(it.id) < 0; });
      if (!free.length) {
        // Exhausted: start a new cycle for this pool. Items picked in this draw stay excluded.
        if (resets.indexOf(poolName) < 0) resets.push(poolName);
        free = pool.filter(function (it) { return picked.indexOf(it.id) < 0; });
      }
      var item = free[Math.min(free.length - 1, Math.floor(rnd() * free.length))];
      picked.push(item.id);
    });
    return { itemIds: picked, resets: resets };
  };

  // Used ids after a session's text is shown: pools that restarted are cleared first, then the
  // session's items are added. Returns a new array.
  P.markShown = function (usedIds, session, bank) {
    var clear = {};
    (session.resets || []).forEach(function (poolName) {
      P.pool(bank, poolName).forEach(function (it) { clear[it.id] = true; });
    });
    var out = usedIds.filter(function (id) { return !clear[id]; });
    session.itemIds.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    return out;
  };

  // How many items of a kind's pools are unused: { unused, total } for the first pool shown to the user.
  P.counts = function (kindId, usedIds, bank) {
    var kind = P.kind(kindId), seen = {}, unused = 0, total = 0, used = {};
    usedIds.forEach(function (id) { used[id] = true; });
    kind.pools.forEach(function (poolName) {
      P.pool(bank, poolName).forEach(function (it) {
        if (seen[it.id]) return; seen[it.id] = true; total += 1; if (!used[it.id]) unused += 1;
      });
    });
    return { unused: unused, total: total };
  };

  // ----- criteria for a session -----
  // English: the Paper 1 criteria. Digital Societies: P1-* criteria for Paper 1 kinds, P2-* for Paper 2.
  P.criteriaFor = function (state, classId, kindId) {
    var list = FH.weak.practiceCriteria(state, classId);
    if (classId === 'ds-sl') {
      var prefix = kindId === 'ds-p2' ? /^P2-/ : /^P1-/;
      var f = list.filter(function (c) { return prefix.test(c.id); });
      return f.length ? f : list;
    }
    return list;
  };

  // Suggested target among the criteria for this kind (weak-logic rule), and the saved next target.
  P.suggestTarget = function (state, classId, kindId) {
    return FH.weak.suggestTarget(state, classId, P.criteriaFor(state, classId, kindId));
  };
  P.savedTarget = function (state, classId, kindId) {
    var id = state.meta.nextTarget && state.meta.nextTarget[classId];
    var list = P.criteriaFor(state, classId, kindId);
    return list.filter(function (c) { return c.id === id; })[0] || null;
  };

  // ----- timers (wall clock) -----
  // A timer stores its end time. Time left is always endAt minus the current time, so a sleeping phone
  // or a background tab cannot make it wrong. While paused, leftMs holds the time left instead.
  P.timerStart = function (minutes, now) { return { minutes: minutes, endAt: now + minutes * 60000, leftMs: null }; };
  P.timeLeft = function (t, now) {
    if (!t) return 0;
    return t.leftMs !== null && t.leftMs !== undefined ? t.leftMs : Math.max(0, t.endAt - now);
  };
  P.pause = function (t, now) { return { minutes: t.minutes, endAt: t.endAt, leftMs: P.timeLeft(t, now) }; };
  P.resume = function (t, now) { return { minutes: t.minutes, endAt: now + t.leftMs, leftMs: null }; };
  P.isPaused = function (t) { return !!t && t.leftMs !== null && t.leftMs !== undefined; };
  P.fmt = function (ms) {
    var s = Math.ceil(Math.max(0, ms) / 1000), m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };

  // ----- sessions -----
  P.newSession = function (state, kindId, itemIds, resets, now, bank) {
    var kind = P.kind(kindId), phase = FH.phaseFor(kind.classId, U.dayStr(now), state.settings.mockEndDate);
    var full = P.fullMinutes(kindId);
    var topics = [];
    itemIds.forEach(function (id) {
      P.topicsOf(P.itemById(bank, id)).forEach(function (t) { if (topics.indexOf(t) < 0) topics.push(t); });
    });
    return {
      id: U.newId('p', now), classId: kind.classId, kind: kindId, itemIds: itemIds.slice(), resets: (resets || []).slice(), topics: topics,
      mode: full && phase >= 2 ? 'full' : 'chunk', step: 'target', targetId: null,
      planMinutes: FH.config.planMinutes.default, writeMinutes: FH.config.chunkMinutes,
      timer: null, timeUp: false, answers: {}, writeStartedAt: null, writeEndedAt: null, usedMs: null,
      results: [], markedAt: null, examNext: null, examLogLine: '', replyText: '', rewriteId: null, nextTarget: null,
      finishedAt: null, startedAt: now, shownAt: null
    };
  };

  // Length of the write timer in minutes for a session.
  P.writeMinutes = function (session) {
    return session.mode === 'full' ? P.fullMinutes(session.kind) : session.writeMinutes;
  };

  // One empty result per item and criterion. Keeps scores already entered.
  P.buildResults = function (session, criteria, bank) {
    var old = {};
    (session.results || []).forEach(function (r) { old[r.itemId + '|' + r.criterionId] = r; });
    var out = [];
    session.itemIds.forEach(function (itemId) {
      var topics = P.topicsOf(P.itemById(bank, itemId));
      criteria.forEach(function (c) {
        var prev = old[itemId + '|' + c.id];
        out.push({ criterionId: c.id, itemId: itemId, topics: topics, self: prev ? prev.self : null,
          exam: prev ? prev.exam : null, max: c.max });
      });
    });
    return out;
  };

  // True when every self-score is a whole number from 0 to the criterion maximum.
  P.selfComplete = function (session) {
    return session.results.length > 0 && session.results.every(function (r) {
      return typeof r.self === 'number' && r.self >= 0 && r.self <= r.max && r.self % 1 === 0;
    });
  };

  // Reads a score field's text: a whole number from 0 to max, otherwise null.
  P.readScore = function (text, max) {
    var t = String(text == null ? '' : text).trim();
    if (!/^\d+$/.test(t)) return null;
    var n = Number(t);
    return n <= max ? n : null;
  };

  // ----- check questions (Claude-written, no model answers) -----
  P.CHECKS = {
    'P1-A': ['Did my opening say what the text means or implies, not only what happens in it?',
      'Is every claim about meaning backed by a short quote or a precise reference to the text?',
      'Did I stay with what the text supports, without bringing in ideas it does not support?'],
    'P1-B': ['For each technique I named, did I explain its effect on the reader, not only name it?',
      'Did I judge why a choice works (why this word or shape and not another), not only describe it?',
      'Is every quote followed by comment on specific words or features?'],
    'P1-C': ['Does my first sentence answer the guiding question, and does every paragraph return to it?',
      'Does each paragraph make one clear point, and do the paragraphs follow a logical order?',
      'Does my ending follow from my argument instead of repeating it?'],
    'P1-D': ['Is each sentence precise and clear on a first read, without vague words doing the work?',
      'Did I keep a formal register and use literary terms accurately?',
      'Did I check spelling, punctuation, and grammar in the last minutes?'],
    'P2-A': ['Did I show knowledge of both works with specific references?',
      'Does my interpretation answer the question I was asked?'],
    'P2-B': ['Did I analyze how each author\'s choices create meaning, not only list features?',
      'Did I judge how well those choices work in both works?'],
    'P2-C': ['Did I follow one line of argument across both works?',
      'Is each paragraph built around one point of comparison?'],
    'P2-D': ['Is my language precise and clear, in a formal register?',
      'Did I check spelling, punctuation, and grammar in the last minutes?'],
    'P1-a': ['Did I do exactly what the command term asks, for example describe and not explain?',
      'Did I make as many separate points as the marks suggest?',
      'Is each point tied to the stimulus or to a real example?'],
    'P1-b': ['Did I explain each point by saying how or why, not only what?',
      'Did I link each explanation to the people or groups named in the question?',
      'Did I support each explanation with a precise example?'],
    'P1-c': ['Did I weigh more than one perspective before reaching a judgment?',
      'Did I use specific real-world examples as evidence for the judgment?',
      'Does my conclusion answer the exact question and give a reason?'],
    'P2-Q1': ['Did I answer in one short, precise statement that matches the command term?',
      'Did I use the source and not outside ideas?'],
    'P2-Q2': ['Did I use specific details from the source?',
      'Did I cover every part the question asks for?'],
    'P2-Q3': ['Did I use evidence from more than one source and link the sources?',
      'Did I explain what the sources show, not only repeat what they say?'],
    'P2-Q4': ['Did I reach a clear, justified judgment on the exact question?',
      'Did I use evidence from the sources and from real-world examples I know?',
      'Did I consider more than one perspective before concluding?']
  };
  P.GENERIC_CHECKS = ['Did I do exactly what the question or criterion asks?',
    'Is every point backed by evidence from the text or sources?'];
  P.checksFor = function (criterionId) { return P.CHECKS[criterionId] || P.GENERIC_CHECKS; };

  // ----- calibration tracker -----
  // Per criterion of a class: every result that has both a self-score and an examiner-style score,
  // oldest first. A full Paper 1 set gives two points per criterion (one per text). gap = self minus
  // examiner score, so a positive gap means the self-score was too high.
  P.calibration = function (state, classId) {
    var byCrit = {}, order = [];
    var sessions = state.practiceSessions.filter(function (s) { return s.classId === classId; })
      .sort(function (a, b) { return (a.markedAt || a.startedAt || 0) - (b.markedAt || b.startedAt || 0); });
    sessions.forEach(function (s) {
      (s.results || []).forEach(function (r) {
        if (typeof r.self !== 'number' || typeof r.exam !== 'number') return;
        if (!byCrit[r.criterionId]) { byCrit[r.criterionId] = []; order.push(r.criterionId); }
        byCrit[r.criterionId].push({ sessionId: s.id, itemId: r.itemId, at: s.markedAt || s.startedAt, self: r.self, exam: r.exam,
          gap: r.self - r.exam, max: r.max });
      });
    });
    var names = {};
    FH.weak.practiceCriteria(state, classId).forEach(function (c) { names[c.id] = c.name; });
    return order.map(function (id) {
      var pts = byCrit[id], sum = pts.reduce(function (a, p) { return a + p.gap; }, 0);
      return { criterionId: id, name: names[id] || id, points: pts, avgGap: sum / pts.length };
    });
  };

  // One line about the pattern, from the average gaps. A gap of half a mark or more counts.
  P.pattern = function (rows) {
    if (!rows.length) return 'No examiner-style marks pasted yet, so there is nothing to compare.';
    var worst = rows.slice().sort(function (a, b) { return Math.abs(b.avgGap) - Math.abs(a.avgGap); })[0];
    if (Math.abs(worst.avgGap) < 0.5) return 'Your self-scores are within half a mark of the examiner-style scores.';
    var over = rows.filter(function (r) { return r.avgGap >= 0.5; }).length, under = rows.filter(function (r) { return r.avgGap <= -0.5; }).length;
    return (worst.avgGap > 0 ? 'You overestimate ' : 'You underestimate ') + worst.criterionId + ' most (average gap ' +
      (worst.avgGap > 0 ? '+' : '') + (Math.round(worst.avgGap * 10) / 10) + '). High on ' + over + ', low on ' + under + ' of ' + rows.length + ' criteria.';
  };
})(globalThis.FH = globalThis.FH || {});
