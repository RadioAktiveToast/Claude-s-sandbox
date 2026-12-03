// Flashcard scheduler. Pure functions; the caller passes the current time (ms), so tests control the clock.
//
// The rule (also shown on the Cards tab):
//   Interval ladder in days: 1, 3, 7, 14, 30, 60, 120. A card has a step on the ladder; a new card has none.
//   Again: back to the start (same as a new card) and shown again after 10 minutes in the same session.
//          It counts as a lapse if the card had been answered Good or Easy at least once before.
//          On that repeat, Hard or Good gives 1 day and Easy gives 3 days (a new card's results).
//   Hard:  repeat the current interval (a new card gets 1 day).
//   Good:  move up one step (a new card goes to 1 day).
//   Easy:  move up two steps (a new card goes to 3 days).
//   Steps stop at 120 days. A card with 4 or more lapses is a leech.
// Day intervals come due at the start of the local day, so a card answered late at night is still due
// on the right morning.
(function (FH) {
  'use strict';
  var S = FH.scheduler = {};
  var cfg = FH.config;
  S.LADDER = cfg.ladder;
  S.AGAIN_MS = cfg.againMinutes * 60000;
  S.LEECH_LAPSES = cfg.leechLapses;
  S.GRADES = ['again', 'hard', 'good', 'easy'];
  var TOP = S.LADDER.length - 1;

  // Scheduling fields of a brand new card (see the card shape in store.js).
  S.fresh = function (now) {
    return { step: null, due: now, lapses: 0, reviews: 0, agains: 0, passed: false, relearn: false,
      lastReviewed: null, reviewDays: [] };
  };

  // The step a card lands on after a grade. step is null for a new card.
  S.nextStep = function (step, grade) {
    var isNew = step === null || step === undefined;
    if (grade === 'hard') return isNew ? 0 : step;
    if (grade === 'good') return isNew ? 0 : Math.min(TOP, step + 1);
    if (grade === 'easy') return isNew ? 1 : Math.min(TOP, step + 2);
    throw new Error('Unknown grade: ' + grade);
  };

  // Returns a new card object with the grade applied. Does not change the card passed in.
  S.grade = function (card, grade, now) {
    var next = Object.assign({}, card);
    var today = FH.util.dayStr(now);
    // Again sends the card back to the start (step null, like a new card).
    next.step = grade === 'again' ? null : S.nextStep(card.step, grade);
    next.reviews = (card.reviews || 0) + 1;
    next.lastReviewed = now;
    next.reviewDays = (card.reviewDays || []).slice();
    if (next.reviewDays.indexOf(today) < 0) next.reviewDays.push(today);
    if (grade === 'again') {
      next.agains = (card.agains || 0) + 1;
      if (card.passed) next.lapses = (card.lapses || 0) + 1;
      next.relearn = true;
      next.due = now + S.AGAIN_MS;
    } else {
      if (grade !== 'hard') next.passed = true;
      next.relearn = false;
      next.due = FH.util.dayStartPlus(now, S.LADDER[next.step]);
    }
    return next;
  };

  // Text for a grade button: when the card would come back.
  S.preview = function (card, grade) {
    if (grade === 'again') return cfg.againMinutes + ' min';
    var days = S.LADDER[S.nextStep(card.step, grade)];
    return days + (days === 1 ? ' day' : ' days');
  };

  S.isLeech = function (card) { return (card.lapses || 0) >= S.LEECH_LAPSES; };

  // Due means due now, or waiting out the 10 minutes after Again (still part of today's work).
  S.isDue = function (card, now) { return card.due <= now || !!card.relearn; };

  S.dueCount = function (cards, now) {
    var n = 0;
    for (var i = 0; i < cards.length; i++) if (S.isDue(cards[i], now)) n += 1;
    return n;
  };

  // The next card to show: the one that has been due longest. If nothing is due right now, a card
  // waiting after Again is shown early instead of making the student wait. Null means none left.
  S.pickNext = function (cards, now) {
    var best = null, wait = null;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (c.due <= now) { if (!best || c.due < best.due) best = c; }
      else if (c.relearn) { if (!wait || c.due < wait.due) wait = c; }
    }
    return best || wait;
  };
})(globalThis.FH = globalThis.FH || {});
