// Weak spots tab: formula in plain words, ranked top 5, heatmap, next actions, session builder block.
// The numbers come from weak-logic.js; this file is only the screen.
(function (FH) {
  'use strict';
  var esc = FH.util.esc, ui = FH.ui, U = FH.util, W = FH.weak;
  var panel = null;

  function now() { return FH.clock.now(); }
  function classId() {
    var id = FH.state.meta.weakClassId;
    return FH.classById(id) ? id : FH.config.classes[0].id;
  }

  function formulaHtml() {
    var w = W.WEIGHTS;
    return '<div id="formula" class="item"><h3>How the weakness score works</h3>' +
      '<p>Every topic gets up to three parts, each from 0 (fine) to 1 (weak). Topics with no data show "no data", never zero.</p><ul>' +
      '<li><strong>Errors (E):</strong> each logged error adds its marks lost, times 0.5 to the power of (its age in days divided by ' + W.HALF_LIFE_DAYS +
      '). So an error loses half its weight every ' + W.HALF_LIFE_DAYS + ' days, and an error marked fixed counts at half weight. E is the total divided by ' + W.E_CAP + ', never more than 1.</li>' +
      '<li><strong>Cards (C):</strong> the Again rate (Again presses divided by all reviews of the topic\'s cards) plus the lapse rate (lapses divided by all reviews), divided by 2. ' +
      'It only counts once the topic has ' + W.MIN_REVIEWS + ' or more reviews.</li>' +
      '<li><strong>Practice (P):</strong> 1 minus the average of score divided by maximum, over the last ' + W.LAST_N + ' marked practice sessions tagged with the topic. ' +
      'The examiner-style score is used when you pasted one; otherwise your own self-score is used, and the row says so.</li></ul>' +
      '<p>Score = 100 times the weighted average of the parts that have data, with weights E ' + w.E + ', C ' + w.C + ', P ' + w.P + '. ' +
      'Practice-heavy classes also get one row per criterion: 100 times (1 minus the average of score divided by maximum) over the last ' + W.LAST_N + ' marked sessions that scored it.</p>' +
      '<p>Next action, first match wins: unresolved logged errors give "Redo N logged errors" (1 or 2); fewer than ' + W.MIN_CARDS +
      ' cards in the topic gives "Make K cards" (' + W.MIN_CARDS + ' minus the count); a criterion row gives "Timed chunk on criterion X"; otherwise "Review due cards".</p></div>';
  }

  // Single hue (blue). Weak is dark, fine is light. The number is always printed in the cell, so the
  // scale never carries the meaning alone.
  function lightness(score) { return Math.round(94 - 54 * Math.max(0, Math.min(100, score)) / 100); }
  function cellStyle(score) {
    var l = lightness(score);
    return 'background:hsl(210,70%,' + l + '%);color:' + (l < 47 ? '#ffffff' : '#000000');
  }

  function rowText(r) {
    var p = [];
    if (r.parts.E) p.push('errors ' + r.parts.E.value.toFixed(2));
    if (r.parts.C) p.push('cards ' + r.parts.C.value.toFixed(2));
    if (r.parts.P) p.push('practice ' + r.parts.P.value.toFixed(2) + (r.parts.P.usedSelf ? ' (includes self-scores)' : ''));
    return p.join(', ');
  }

  function render() {
    if (!panel) return;
    var id = classId(), cls = FH.classById(id), t = now(), state = FH.state;
    var ranked = W.ranked(state, id, t, 5), topics = W.topicRows(state, id, t), crits = W.criterionRows(state, id, t);
    var html = '<h2>Weak spots</h2><label>Class<select id="weak-class">' + ui.classOptions(id) + '</select></label>' + formulaHtml();

    html += '<h2>Top 5 for ' + esc(cls.label) + '</h2>';
    if (!ranked.length) html += '<p class="muted" id="ranked-empty">No data yet for this class. Log errors, review cards, or mark a practice session.</p>';
    else {
      html += '<ol id="ranked" class="rank">';
      ranked.forEach(function (r) {
        html += '<li class="item" data-row="' + esc(r.key) + '"><p><strong>' + esc(r.label) + '</strong> <span class="badge">' + Math.round(r.score) + '/100</span></p>' +
          '<p class="muted">' + esc(rowText(r)) + '</p><p>Next: <strong>' + esc(r.action) + '</strong></p></li>';
      });
      html += '</ol>';
    }

    html += '<h2>Heatmap</h2><p class="muted">Darker means weaker. Each cell shows its number; "no data" cells have nothing logged yet.</p><ul id="heatmap" class="heat">';
    topics.forEach(function (r) {
      html += '<li data-topic="' + esc(r.key) + '"' + (r.score === null ? ' class="nodata"' : ' style="' + cellStyle(r.score) + '" data-l="' + lightness(r.score) + '"') + '><span class="name">' + esc(r.label) + '</span>' +
        '<span class="num">' + (r.score === null ? 'no data' : Math.round(r.score) + ' / 100') + '</span></li>';
    });
    html += '</ul>';

    if (crits.length) {
      html += '<h2>Criteria</h2><ul id="criteria-rows" class="heat">';
      crits.forEach(function (r) {
        html += '<li data-crit="' + esc(r.key) + '"' + (r.score === null ? ' class="nodata"' : ' style="' + cellStyle(r.score) + '" data-l="' + lightness(r.score) + '"') + '><span class="name">' + esc(r.label) + '</span>' +
          '<span class="num">' + (r.score === null ? 'no data' : Math.round(r.score) + ' / 100') + '</span></li>';
      });
      html += '</ul>';
      var sug = W.suggestTarget(state, id);
      html += '<p>Suggested target criterion: <strong id="suggested-target">' + (sug ? esc(sug.id + ' ' + sug.name) : 'none') + '</strong>. ' +
        'It is the criterion with the highest weakness; with no marked sessions it moves on from the last target.</p>';
    }

    var block = W.sessionBlock(state, id, t);
    html += '<h2>Session builder block</h2><p class="muted">Paste this into the session builder as the content to study.</p>' +
      '<textarea id="block-text" readonly rows="12" aria-label="Session builder block text">' + esc(block) + '</textarea>' +
      '<div class="actions"><button type="button" class="primary" id="copy-block">Copy session builder block</button>' +
      '<span class="muted">' + W.wordCount(block) + ' words</span></div>';
    panel.innerHTML = html;
  }

  FH.tabs = FH.tabs || {};
  FH.tabs.weak = {
    label: 'Weak spots',
    init: function (el) {
      panel = el;
      el.addEventListener('change', function (e) {
        if (e.target.id === 'weak-class') { FH.state.meta.weakClassId = e.target.value; ui.save(); render(); document.getElementById('weak-class').focus(); }
      });
      el.addEventListener('click', function (e) {
        if (e.target.id === 'copy-block') ui.copyText(document.getElementById('block-text').value, document.getElementById('block-text'));
      });
    },
    render: render
  };
})(globalThis.FH = globalThis.FH || {});
