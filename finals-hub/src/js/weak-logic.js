// Weak spots logic: the weakness score, ranked rows, heatmap cells, next actions, suggested target
// criterion, and the session builder block. Pure; the caller passes "now" (ms), so tests control time.
//
// THE FORMULA (also shown on the Weak spots screen, built from the constants below):
//   For each class and topic there are three parts, each from 0 (fine) to 1 (weak).
//   Errors E: every logged error in the topic adds marksLost x 0.5^(ageInDays / 30). An error loses
//     half its weight every 30 days, and an error marked fixed counts at half weight.
//     E = min(1, sum / 10).
//   Cards C: (againRate + lapseRate) / 2. againRate = Again presses / all reviews of the topic's
//     cards, lapseRate = lapses / all reviews. Only counts once the topic has 5 or more reviews.
//   Practice P: 1 - average(score / max) over the last 5 marked practice sessions tagged with the
//     topic. A session's fraction is its summed scores over its summed maximums. The examiner-style
//     score is used when it exists, otherwise the self-score (the screen says so).
//   Score = 100 x weighted average of the parts that have data, weights E 0.5, C 0.3, P 0.2.
//     No data at all means no score (null, shown as "no data", never zero).
//   Practice-heavy classes also get one row per criterion: P_criterion = 1 - average(score / max)
//     over the last 5 marked sessions that scored that criterion; its score is 100 x P_criterion.
//   Next action per row, first match wins: unresolved logged errors -> "Redo N logged errors" (N is
//     1 or 2); fewer than 6 cards in the topic -> "Make K cards" (K = 6 minus the count);
//     criterion row -> "Timed chunk on criterion X"; otherwise "Review due cards".
//
// A practice session result (stored in FH.state.practiceSessions[i].results) is
//   { criterionId, itemId, topics: [topic ids], self: number|null, exam: number|null, max }.
(function (FH) {
  'use strict';
  var W = FH.weak = {};
  var U = FH.util;
  var DAY = 86400000;

  W.WEIGHTS = { E: 0.5, C: 0.3, P: 0.2 };
  W.HALF_LIFE_DAYS = 30;
  W.FIXED_FACTOR = 0.5;
  W.E_CAP = 10;
  W.MIN_REVIEWS = 5;
  W.LAST_N = 5;
  W.MIN_CARDS = 6;

  function sessionTime(s) { return s.markedAt || s.startedAt || 0; }

  // Score used for one result: the examiner-style score, else the self-score, else null.
  W.resultScore = function (r) {
    if (typeof r.exam === 'number') return { value: r.exam, self: false };
    if (typeof r.self === 'number') return { value: r.self, self: true };
    return null;
  };

  // Marked sessions of a class (at least one scored result), newest first.
  W.markedSessions = function (state, classId) {
    return state.practiceSessions.filter(function (s) {
      return s.classId === classId && Array.isArray(s.results) && s.results.some(function (r) { return W.resultScore(r) && r.max > 0; });
    }).sort(function (a, b) { return sessionTime(b) - sessionTime(a); });
  };

  // ----- the three parts -----

  // Errors part for a topic: { sum, value, count } or null when the topic has no logged errors.
  W.errorPart = function (state, classId, topic, now) {
    var sum = 0, count = 0;
    state.errors.forEach(function (e) {
      if (e.classId !== classId || e.topic !== topic) return;
      var age = Math.max(0, (now - e.createdAt) / DAY);
      sum += e.marksLost * Math.pow(0.5, age / W.HALF_LIFE_DAYS) * (e.resolved ? W.FIXED_FACTOR : 1);
      count += 1;
    });
    return count ? { sum: sum, value: Math.min(1, sum / W.E_CAP), count: count } : null;
  };

  // Cards part for a topic: counts and rates always; value is null until the topic has 5 reviews.
  W.cardPart = function (state, classId, topic) {
    var n = 0, reviews = 0, agains = 0, lapses = 0;
    state.cards.forEach(function (c) {
      if (c.classId !== classId || c.topic !== topic) return;
      n += 1; reviews += c.reviews || 0; agains += c.agains || 0; lapses += c.lapses || 0;
    });
    if (!n) return null;
    var againRate = reviews ? agains / reviews : 0, lapseRate = reviews ? lapses / reviews : 0;
    return { cardCount: n, reviews: reviews, againRate: againRate, lapseRate: lapseRate,
      value: reviews >= W.MIN_REVIEWS ? (againRate + lapseRate) / 2 : null };
  };

  // Practice part for a topic: { value, sessions, usedSelf } or null.
  W.practicePart = function (state, classId, topic) {
    var fractions = [], usedSelf = false;
    W.markedSessions(state, classId).forEach(function (s) {
      if (fractions.length >= W.LAST_N) return;
      var got = 0, max = 0, any = false;
      s.results.forEach(function (r) {
        if (!r.topics || r.topics.indexOf(topic) < 0) return;
        var sc = W.resultScore(r);
        if (!sc || !(r.max > 0)) return;
        got += sc.value; max += r.max; any = true;
        if (sc.self) usedSelf = true;
      });
      if (any) fractions.push(got / max);
    });
    if (!fractions.length) return null;
    var avg = fractions.reduce(function (a, b) { return a + b; }, 0) / fractions.length;
    return { value: 1 - avg, sessions: fractions.length, usedSelf: usedSelf };
  };

  // Criterion part: P_criterion over the last 5 marked sessions that scored the criterion. Within one
  // session the results for the criterion are averaged first (a full Paper 1 set has two texts).
  W.criterionPart = function (state, classId, criterionId) {
    var fractions = [], usedSelf = false;
    W.markedSessions(state, classId).forEach(function (s) {
      if (fractions.length >= W.LAST_N) return;
      var parts = [];
      s.results.forEach(function (r) {
        if (r.criterionId !== criterionId) return;
        var sc = W.resultScore(r);
        if (!sc || !(r.max > 0)) return;
        parts.push(sc.value / r.max);
        if (sc.self) usedSelf = true;
      });
      if (parts.length) fractions.push(parts.reduce(function (a, b) { return a + b; }, 0) / parts.length);
    });
    if (!fractions.length) return null;
    var avg = fractions.reduce(function (a, b) { return a + b; }, 0) / fractions.length;
    return { value: 1 - avg, sessions: fractions.length, usedSelf: usedSelf };
  };

  function round9(x) { return Math.round(x * 1e9) / 1e9; }   // removes float noise so equal scores tie

  // Weighted average of the parts that have data, times 100. Null when no part has data.
  W.combine = function (parts) {
    var num = 0, den = 0;
    ['E', 'C', 'P'].forEach(function (k) {
      if (parts[k] && typeof parts[k].value === 'number') { num += W.WEIGHTS[k] * parts[k].value; den += W.WEIGHTS[k]; }
    });
    return den ? round9(100 * num / den) : null;
  };

  // Everything about one topic: { topic, parts: {E, C, P}, score (number or null), cardCount, unresolved }.
  W.topicScore = function (state, classId, topic, now) {
    var cardPart = W.cardPart(state, classId, topic);
    var parts = { E: W.errorPart(state, classId, topic, now), C: cardPart && cardPart.value !== null ? cardPart : null,
      P: W.practicePart(state, classId, topic) };
    var unresolved = state.errors.filter(function (e) { return e.classId === classId && e.topic === topic && !e.resolved; }).length;
    return { topic: topic, parts: parts, score: W.combine(parts), cardCount: cardPart ? cardPart.cardCount : 0, unresolved: unresolved };
  };

  // ----- criteria -----

  // The criteria the Practice tab and the criterion rows use. English uses only Paper 1 criteria
  // (ids starting "P1-") unless the student's edited list has none; Digital Societies uses its list.
  W.practiceCriteria = function (state, classId) {
    var list = (state.settings.criteria && state.settings.criteria[classId]) || [];
    if (classId === 'eng-lit-hl') {
      var p1 = list.filter(function (c) { return /^P1-/.test(c.id); });
      if (p1.length) return p1;
    }
    return list;
  };

  // Suggested target: the criterion with the highest P_criterion; with no marked sessions, rotate on
  // from the last target (the most recent session target or rewrite-log target); first one if none.
  W.suggestTarget = function (state, classId, candidates) {
    var list = candidates || W.practiceCriteria(state, classId);
    if (!list.length) return null;
    var best = null, bestVal = -1;
    list.forEach(function (c) {
      var p = W.criterionPart(state, classId, c.id);
      if (p && p.value > bestVal) { best = c; bestVal = p.value; }
    });
    if (best) return best;
    var last = null, lastAt = -1;
    state.practiceSessions.forEach(function (s) {
      if (s.classId === classId && s.targetId && (s.startedAt || 0) > lastAt) { last = s.targetId; lastAt = s.startedAt || 0; }
    });
    state.rewrites.forEach(function (r) {
      if (r.classId === classId && r.criterionId && r.createdAt > lastAt) { last = r.criterionId; lastAt = r.createdAt; }
    });
    var idx = -1;
    list.forEach(function (c, i) { if (c.id === last) idx = i; });
    return list[(idx + 1) % list.length];
  };

  // ----- rows, ranking, heatmap -----

  W.nextAction = function (row) {
    if (row.kind === 'criterion') return 'Timed chunk on criterion ' + row.key;
    if (row.unresolved > 0) return 'Redo ' + Math.min(2, row.unresolved) + ' logged error' + (Math.min(2, row.unresolved) === 1 ? '' : 's');
    if (row.cardCount < W.MIN_CARDS) { var k = W.MIN_CARDS - row.cardCount; return 'Make ' + k + ' card' + (k === 1 ? '' : 's'); }
    return 'Review due cards';
  };

  // Topics to draw on the heatmap: the guide's topics (SL classes without HL only entries; English
  // only the three literary forms and the other categories that have data) plus the student's own.
  W.heatmapTopics = function (state, classId) {
    var out = [], seen = {};
    U.topicsFor(classId).forEach(function (t) {
      if (classId === 'eng-lit-hl' && t.group !== 'Literary forms') return;
      out.push(t.id); seen[t.id] = true;
    });
    var extra = [];
    function add(topic) { if (topic && !seen[topic]) { seen[topic] = true; extra.push(topic); } }
    state.errors.forEach(function (e) { if (e.classId === classId) add(e.topic); });
    state.cards.forEach(function (c) { if (c.classId === classId) add(c.topic); });
    state.practiceSessions.forEach(function (s) {
      if (s.classId === classId) (s.results || []).forEach(function (r) { (r.topics || []).forEach(add); });
    });
    return out.concat(extra.sort());
  };

  // One entry per heatmap topic: { kind:'topic', key, label, score|null, ... }.
  W.topicRows = function (state, classId, now) {
    return W.heatmapTopics(state, classId).map(function (topic) {
      var t = W.topicScore(state, classId, topic, now);
      return { kind: 'topic', key: topic, label: U.topicLabel(classId, topic), score: t.score, parts: t.parts,
        cardCount: t.cardCount, unresolved: t.unresolved, action: '' };
    }).map(function (r) { r.action = W.nextAction(r); return r; });
  };

  // One entry per practice criterion that has marked data (practice-heavy classes only).
  W.criterionRows = function (state, classId, now) {
    var cls = FH.classById(classId);
    if (!cls || cls.type !== 'practice') return [];
    var rows = [];
    W.practiceCriteria(state, classId).forEach(function (c) {
      var p = W.criterionPart(state, classId, c.id);
      rows.push({ kind: 'criterion', key: c.id, label: c.id + ' ' + c.name, score: p ? round9(100 * p.value) : null,
        parts: { P: p }, cardCount: 0, unresolved: 0, action: 'Timed chunk on criterion ' + c.id, max: c.max });
    });
    return rows;
  };

  // Ranked top rows (default 5): topic rows and criterion rows with a score, highest score first.
  W.ranked = function (state, classId, now, limit) {
    var rows = W.topicRows(state, classId, now).concat(W.criterionRows(state, classId, now))
      .filter(function (r) { return r.score !== null; });
    rows.sort(function (a, b) { return (b.score - a.score) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0); });
    return rows.slice(0, limit || 5);
  };

  // ----- session builder block -----

  var NONE = 'none logged yet';
  var MAX_CAUSES = 6;
  // Cuts text to at most maxChars characters and maxWords words, ending with "..." when cut.
  W.clip = function (text, maxChars, maxWords) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    var words = s.split(' ');
    var cut = false;
    if (words.length > maxWords) { words = words.slice(0, maxWords); s = words.join(' '); cut = true; }
    if (s.length > maxChars) { s = s.slice(0, maxChars); cut = true; }
    return cut ? s.replace(/[\s.,;:]+$/, '') + '...' : s;
  };

  function wordCount(text) { return String(text).split(/\s+/).filter(Boolean).length; }

  function blockText(state, classId, now, lim) {
    var cls = FH.classById(classId);
    var topicRows = W.topicRows(state, classId, now).filter(function (r) { return r.score !== null; })
      .sort(function (a, b) { return (b.score - a.score) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0); }).slice(0, 3);
    var lines = ['SESSION BUILDER BLOCK',
      'Class: ' + cls.label + ' (' + FH.config.typeLabels[cls.type] + ')',
      'Content to study, weakest first:'];
    for (var i = 0; i < 3; i++) {
      lines.push((i + 1) + '. ' + (topicRows[i] ? W.clip(topicRows[i].label, lim.topic, lim.topicWords) +
        ' (weakness ' + Math.round(topicRows[i].score) + '/100)' : NONE));
    }
    lines.push('Errors to redo first (1 or 2):');
    var queue = FH.log.redoQueue(state.errors, classId, 2, now);
    if (!queue.length) lines.push('- ' + NONE);
    queue.forEach(function (e) {
      lines.push('- ' + W.clip(e.source + (e.questionRef ? ' ' + e.questionRef : ''), lim.ref, lim.refWords) + ', ' +
        W.clip(U.topicLabel(classId, e.topic), lim.topic, lim.topicWords) + ': lost ' + e.marksLost + ' marks, cause ' + W.clip(e.cause || 'none', 40, 6) + '. Fix: ' +
        W.clip(e.fix || 'none written', lim.fix, lim.fixWords));
    });
    var causes = state.settings.causes || [], any = state.errors.some(function (e) { return e.classId === classId; });
    if (!any) lines.push('Marks lost by cause: ' + NONE);
    else {
      var totals = {};
      state.errors.forEach(function (e) { if (e.classId === classId) totals[e.cause] = (totals[e.cause] || 0) + e.marksLost; });
      var names = causes.slice();
      Object.keys(totals).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); });
      var other = 0, hasMore = names.length > MAX_CAUSES;
      if (hasMore) {   // the 6 causes with the most marks lost (ties keep list order), then the rest as "other"
        var ranked = names.map(function (n, i) { return { n: n, i: i, m: totals[n] || 0 }; })
          .sort(function (x, y) { return (y.m - x.m) || (x.i - y.i); });
        ranked.slice(MAX_CAUSES).forEach(function (r) { other += r.m; });
        names = ranked.slice(0, MAX_CAUSES).map(function (r) { return r.n; });
      }
      var used = {};
      var parts = names.map(function (n, i) {
        var label = W.clip(n, 40, 6);
        if (used[label]) label = label + ' (' + (i + 1) + ')';   // never two identical stubs
        used[label] = true;
        return label + ' ' + (totals[n] || 0);
      });
      if (hasMore) parts.push('other ' + other);
      lines.push('Marks lost by cause: ' + parts.join(', '));
    }
    if (cls.type === 'practice') {
      var t = W.suggestTarget(state, classId);
      lines.push('Suggested target criterion: ' + (t ? W.clip(t.id + ' ' + t.name, 80, 14) : NONE));
    }
    return lines.join('\n');
  }

  // The block text. Under 250 words always: long lines are cut, and if the text is still too long
  // the limits shrink step by step.
  W.sessionBlock = function (state, classId, now) {
    var lim = { topic: 70, topicWords: 12, ref: 40, refWords: 6, fix: 100, fixWords: 18 };
    var text = blockText(state, classId, now, lim);
    for (var guard = 0; guard < 8 && wordCount(text) >= 250; guard++) {
      lim.topic = Math.floor(lim.topic * 0.7); lim.topicWords = Math.max(2, lim.topicWords - 2);
      lim.ref = Math.floor(lim.ref * 0.7); lim.refWords = Math.max(2, lim.refWords - 1);
      lim.fix = Math.floor(lim.fix * 0.6); lim.fixWords = Math.max(3, lim.fixWords - 4);
      text = blockText(state, classId, now, lim);
    }
    return text;
  };
  W.wordCount = wordCount;
})(globalThis.FH = globalThis.FH || {});
