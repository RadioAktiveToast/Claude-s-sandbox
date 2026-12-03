// Log tab logic: making entries, the redo queue, and times revisited. Pure; no DOM, no storage.
(function (FH) {
  'use strict';
  var L = FH.log = {};
  var U = FH.util;

  // Builds a review-heavy entry from form input. Throws an Error with a plain message if a field is missing.
  L.makeError = function (input, now) {
    var marks = Math.round(Number(input.marksLost));
    var topic = String(input.topic || '').trim();
    if (!FH.classById(input.classId)) throw new Error('Choose a class.');
    if (!topic) throw new Error('Choose or type a topic.');
    if (!(marks >= 1)) throw new Error('Marks lost must be 1 or more.');
    return {
      id: U.newId('e', now), classId: input.classId, topic: topic,
      source: input.source || FH.config.sources[0],
      questionRef: String(input.questionRef || '').trim(),
      marksLost: marks,
      cause: input.cause || '',
      fix: String(input.fix || '').trim(),
      cardQ: String(input.cardQ || '').trim(), cardA: String(input.cardA || '').trim(),
      cardId: null, createdAt: now, resolved: false, resolvedAt: null, redos: []
    };
  };

  // Builds a practice-heavy (rewrite log) entry from form input.
  L.makeRewrite = function (input, now) {
    if (!FH.classById(input.classId)) throw new Error('Choose a class.');
    if (!input.criterionId) throw new Error('Choose a target criterion.');
    return {
      id: U.newId('r', now), classId: input.classId,
      promptId: String(input.promptId || '').trim(),
      criterionId: input.criterionId,
      scoredLowest: String(input.scoredLowest || '').trim(),
      changed: String(input.changed || '').trim(),
      status: input.status || FH.config.rewriteStatuses[0],
      createdAt: now, sessionId: input.sessionId || null
    };
  };

  L.isClaudeWritten = function (entry) { return entry.source === FH.config.CLAUDE_SOURCE; };

  // Redo queue for one class: unresolved errors, most marks lost first, then oldest. The Log tab
  // shows the first 1 or 2 ("Start of next session", rulebook Section 5). An error marked "still wrong"
  // on the same calendar day as `now` goes behind all the other unresolved errors until the next day, so
  // two stubborn errors cannot hide the rest of the queue. (`now` left out: no such demotion.)
  L.redoQueue = function (errors, classId, limit, now) {
    var today = now === undefined ? null : U.dayStr(now);
    function parked(e) {
      var last = e.redos[e.redos.length - 1];
      return today !== null && !!last && last.result === 'still wrong' && U.dayStr(last.at) === today;
    }
    var list = errors.filter(function (e) { return e.classId === classId && !e.resolved; });
    list.sort(function (a, b) { return (parked(a) - parked(b)) || (b.marksLost - a.marksLost) || (a.createdAt - b.createdAt); });
    return limit ? list.slice(0, limit) : list;
  };

  // Records one redo attempt and returns the changed copy. 'fixed' resolves the entry; 'still wrong'
  // keeps it unresolved. Either way the redo count (redos.length) goes up by one.
  L.recordRedo = function (entry, result, now) {
    if (result !== 'fixed' && result !== 'still wrong') throw new Error('Unknown redo result: ' + result);
    var next = Object.assign({}, entry);
    next.redos = entry.redos.concat([{ at: now, result: result }]);
    if (result === 'fixed') { next.resolved = true; next.resolvedAt = now; }
    return next;
  };

  // Times revisited per topic for one class. THE RULE:
  //   A revisit is a redo attempt on one of the topic's errors (fixed or still wrong), or a day on which one
  //   of its cards was reviewed (not counting the topic's first day, the day of its earliest error or card,
  //   which is the first study). Each calendar day counts at most once per topic, however many redos or card
  //   reviews it holds. Logging a new error is not a revisit. A topic with fewer than 2 revisits is flagged,
  //   because the rulebook (Section 7) wants every reviewed topic to come back at least twice before the mocks.
  // Returns [{ topic, count, flagged }], lowest count first.
  L.revisits = function (state, classId) {
    var topics = {};
    function get(topic) {
      return topics[topic] || (topics[topic] = { topic: topic, first: null, redoDays: {}, cardDays: {} });
    }
    function seen(t, day) { if (t.first === null || day < t.first) t.first = day; }
    state.errors.forEach(function (e) {
      if (e.classId !== classId) return;
      var t = get(e.topic);
      seen(t, U.dayStr(e.createdAt));
      e.redos.forEach(function (r) { t.redoDays[U.dayStr(r.at)] = true; });
    });
    state.cards.forEach(function (c) {
      if (c.classId !== classId) return;
      var t = get(c.topic);
      seen(t, U.dayStr(c.createdAt));
      (c.reviewDays || []).forEach(function (d) { t.cardDays[d] = true; });
    });
    return Object.keys(topics).map(function (k) {
      var t = topics[k], days = Object.assign({}, t.redoDays);
      Object.keys(t.cardDays).forEach(function (d) { if (d > t.first) days[d] = true; });
      var count = Object.keys(days).length;
      return { topic: t.topic, count: count, flagged: count < 2 };
    }).sort(function (a, b) { return (a.count - b.count) || (a.topic < b.topic ? -1 : 1); });
  };

  // The card an error entry turns into, or null if question or answer text is missing.
  L.cardFromError = function (entry, q, a, now) {
    q = String(q || '').trim(); a = String(a || '').trim();
    if (!q || !a) return null;
    var card = FH.cards.make({ classId: entry.classId, topic: entry.topic, type: 'basic', fields: { q: q, a: a } }, now);
    card.fromErrorId = entry.id;
    return card;
  };
})(globalThis.FH = globalThis.FH || {});
