// Log tab: error entries for review-heavy classes (with the redo queue and times revisited) and the
// rewrite log for practice-heavy classes. Logic lives in log-logic.js; this file is only the screen.
(function (FH) {
  'use strict';
  var esc = FH.util.esc, ui = FH.ui, U = FH.util;
  var showAll = false;      // entries list: first 30 or all
  var cardFormFor = null;   // id of the entry whose "make card" boxes are open

  function now() { return FH.clock.now(); }
  function classId() { return FH.state.meta.logClassId; }

  function errorMeta(e) {
    return '<p><strong>' + esc(e.source) + (e.questionRef ? ' ' + esc(e.questionRef) : '') + '</strong> ' +
      (FH.log.isClaudeWritten(e) ? '<span class="badge flag">Claude-written</span> ' : '') +
      (e.resolved ? '<span class="badge ok">Fixed</span>' : '') + '</p>' +
      '<p>' + esc(U.topicLabel(e.classId, e.topic)) + '</p>' +
      '<p>Lost ' + esc(U.plural(e.marksLost, 'mark')) + ', cause: ' + esc(e.cause) + '. Fix: ' + esc(e.fix || 'none written') + '</p>';
  }

  function redoHtml(id) {
    var queue = FH.log.redoQueue(FH.state.errors, id, 2, FH.clock.now());
    var html = '<h2>Start of next session</h2>';
    if (!queue.length) return html + '<p class="muted">No unresolved errors for this class. Nothing to redo.</p>';
    html += '<p class="muted">Redo these first: most marks lost, then oldest.</p>';
    queue.forEach(function (e) {
      html += '<div class="item" data-redo="' + esc(e.id) + '">' + errorMeta(e) +
        '<p class="muted">Logged ' + esc(ui.fmtDay(e.createdAt)) + '. Redo attempts: ' + e.redos.length + '</p>' +
        '<div class="actions"><button type="button" class="primary" data-act="fixed" data-id="' + esc(e.id) + '">Fixed</button>' +
        '<button type="button" data-act="still-wrong" data-id="' + esc(e.id) + '">Still wrong</button></div></div>';
    });
    return html;
  }

  function errorFormHtml(id) {
    var m = FH.state.meta, st = FH.state.settings;
    return '<h2>Log an error</h2><form id="error-form" autocomplete="off">' +
      ui.topicPicker(id, m.lastTopic[id] || '') + '<div class="grid">' +
      '<label>Source<select name="source">' + ui.options(FH.config.sources, m.lastSource) + '</select></label>' +
      '<label>Question reference<input name="questionRef" type="text" placeholder="For example: 2023 May P2 Q4b"></label>' +
      '<label>Marks lost<input name="marksLost" type="number" min="1" step="1" value="1" inputmode="numeric"></label>' +
      '<label>Cause<select name="cause">' + ui.options(st.causes, st.causes[0]) + '</select></label></div>' +
      '<p class="muted" id="claude-note"' + (m.lastSource === FH.config.CLAUDE_SOURCE ? '' : ' hidden') +
      '>Claude-written practice is flagged on the entry. Prefer official past papers when you have them.</p>' +
      '<label>Fix (one line)<input name="fix" type="text"></label>' +
      '<div class="grid"><label>Card question (optional)<input name="cardQ" type="text"></label>' +
      '<label>Card answer (optional)<input name="cardA" type="text"></label></div>' +
      '<p class="error" id="error-form-error" hidden></p>' +
      '<div class="actions"><button type="submit" class="primary">Save entry</button></div></form>' +
      ui.topicNotice(id);
  }

  function revisitsHtml(id) {
    var rows = FH.log.revisits(FH.state, id);
    var html = '<h2>Times revisited</h2>' +
      '<p class="muted">A revisit is a redo attempt (fixed or still wrong) or a later day with a card review in that topic. Each calendar day counts once per topic, and a new logged error does not count. ' +
      'Every reviewed topic should come back at least twice before the January mocks, so topics under 2 are flagged.</p>';
    if (!rows.length) return html + '<p class="muted">No topics yet for this class.</p>';
    html += '<div class="item" id="revisits">';
    rows.forEach(function (r) {
      html += '<div class="row" data-topic="' + esc(r.topic) + '"><span>' + esc(U.topicLabel(id, r.topic)) + '</span><span>' +
        '<strong>' + r.count + '</strong> ' + (r.flagged ? '<span class="badge flag">Fewer than 2 revisits</span>' : '<span class="badge ok">OK</span>') +
        '</span></div>';
    });
    return html + '</div>';
  }

  function errorListHtml(id) {
    var list = FH.state.errors.filter(function (e) { return e.classId === id; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
    var html = '<h2>Entries (' + list.length + ')</h2><div id="entries">';
    (showAll ? list : list.slice(0, 30)).forEach(function (e) {
      html += '<div class="item" data-entry="' + esc(e.id) + '">' + errorMeta(e) +
        '<p class="muted">Logged ' + esc(ui.fmtDay(e.createdAt)) + '. Redo attempts: ' + e.redos.length + '</p>';
      if (cardFormFor === e.id) {
        html += '<form data-card-form="' + esc(e.id) + '"><label>Card question<input name="q" type="text" value="' + esc(e.cardQ) + '"></label>' +
          '<label>Card answer<input name="a" type="text" value="' + esc(e.cardA || e.fix) + '"></label>' +
          '<div class="actions"><button type="submit" class="primary">Save card</button></div></form>';
      }
      html += '<div class="actions">' + (e.cardId
        ? '<span class="badge ok">Card made</span>'
        : '<button type="button" data-act="make-card" data-id="' + esc(e.id) + '">Make card</button>') +
        '<button type="button" data-act="delete-error" data-id="' + esc(e.id) + '">Delete</button></div></div>';
    });
    html += '</div>';
    if (!showAll && list.length > 30) html += '<div class="actions"><button type="button" data-act="show-all">Show all ' + list.length + ' entries</button></div>';
    return html;
  }

  function rewriteHtml(id) {
    var crit = FH.state.settings.criteria[id] || [];
    var list = FH.state.rewrites.filter(function (r) { return r.classId === id; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
    var statuses = FH.config.rewriteStatuses;
    var html = '<h2>Rewrite log</h2><form id="rewrite-form" autocomplete="off"><div class="grid">' +
      '<label>Prompt id<input name="promptId" type="text" placeholder="For example: EP03"></label>' +
      '<label>Target criterion<select name="criterionId">' + ui.options(crit.map(function (c) {
        return { value: c.id, label: ui.criterionLabel(c) };
      }), '') + '</select></label></div>' +
      '<label>What scored lowest<input name="scoredLowest" type="text"></label>' +
      '<label>What I changed in the rewrite<input name="changed" type="text"></label>' +
      '<label>Status<select name="status">' + ui.options(statuses, statuses[0]) + '</select></label>' +
      '<p class="error" id="rewrite-form-error" hidden></p>' +
      '<div class="actions"><button type="submit" class="primary">Save entry</button></div></form>' +
      ui.criteriaNotice(id) +
      '<h2>Entries (' + list.length + ')</h2><div id="entries">';
    (showAll ? list : list.slice(0, 30)).forEach(function (r) {
      var c = crit.find(function (x) { return x.id === r.criterionId; });
      html += '<div class="item" data-entry="' + esc(r.id) + '"><p><strong>' + esc(r.promptId || 'No prompt id') + '</strong>, target: ' +
        esc(c ? ui.criterionLabel(c) : r.criterionId) + '</p>' +
        '<p>Scored lowest: ' + esc(r.scoredLowest || 'not written') + '</p><p>Changed: ' + esc(r.changed || 'not written') + '</p>' +
        '<p class="muted">Logged ' + esc(ui.fmtDay(r.createdAt)) + '</p>' +
        '<div class="actions"><select aria-label="Status" data-status="' + esc(r.id) + '" style="width:auto">' + ui.options(statuses, r.status) + '</select>' +
        '<button type="button" data-act="delete-rewrite" data-id="' + esc(r.id) + '">Delete</button></div></div>';
    });
    html += '</div>';
    if (!showAll && list.length > 30) html += '<div class="actions"><button type="button" data-act="show-all">Show all ' + list.length + ' entries</button></div>';
    return html;
  }

  function render(el) {
    var id = classId(), cls = FH.classById(id);
    var html = '<label>Class<select id="log-class">' + ui.classOptions(id) + '</select></label>' +
      '<p class="muted">' + esc(FH.config.typeLabels[cls.type]) + ' class.</p>';
    if (cls.type === 'review') html += redoHtml(id) + errorFormHtml(id) + revisitsHtml(id) + errorListHtml(id);
    else html += rewriteHtml(id);
    el.innerHTML = html;
  }

  function findError(id) { return FH.state.errors.find(function (e) { return e.id === id; }); }
  function replaceError(next) {
    FH.state.errors = FH.state.errors.map(function (e) { return e.id === next.id ? next : e; });
  }
  function showError(boxId, message) {
    var box = document.getElementById(boxId); box.textContent = message; box.hidden = false;
  }

  function init(el) {
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'log-class') {
        FH.state.meta.logClassId = t.value; showAll = false; cardFormFor = null;
        ui.save(); render(el); document.getElementById('log-class').focus();
      }
      if (t.name === 'source' && t.form.id === 'error-form') {
        document.getElementById('claude-note').hidden = t.value !== FH.config.CLAUDE_SOURCE;
      }
      if (t.hasAttribute('data-status')) {
        FH.state.rewrites.forEach(function (r) { if (r.id === t.getAttribute('data-status')) r.status = t.value; });
        ui.save();
      }
    });

    el.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, id = classId();
      if (f.id === 'error-form') {
        try {
          var entry = FH.log.makeError({ classId: id, topic: ui.readTopic(f), source: f.elements.source.value,
            questionRef: f.elements.questionRef.value, marksLost: f.elements.marksLost.value, cause: f.elements.cause.value,
            fix: f.elements.fix.value, cardQ: f.elements.cardQ.value, cardA: f.elements.cardA.value }, now());
        } catch (err) { showError('error-form-error', err.message); return; }
        FH.state.errors.push(entry);
        FH.state.meta.lastSource = entry.source;
        FH.state.meta.lastTopic[id] = entry.topic;
        render(el); ui.saved('Entry saved.');
        el.querySelector('#error-form [name=questionRef]').focus();
      } else if (f.id === 'rewrite-form') {
        try {
          var rw = FH.log.makeRewrite({ classId: id, promptId: f.elements.promptId.value, criterionId: f.elements.criterionId.value,
            scoredLowest: f.elements.scoredLowest.value, changed: f.elements.changed.value, status: f.elements.status.value }, now());
        } catch (err2) { showError('rewrite-form-error', err2.message); return; }
        FH.state.rewrites.push(rw);
        render(el); ui.saved('Entry saved.');
        el.querySelector('#rewrite-form [name=promptId]').focus();
      } else if (f.hasAttribute('data-card-form')) {
        makeCard(el, findError(f.getAttribute('data-card-form')), f.elements.q.value, f.elements.a.value);
      }
    });

    el.addEventListener('click', function (e) {
      var act = e.target.getAttribute('data-act'), id = e.target.getAttribute('data-id');
      if (!act) return;
      if (act === 'fixed' || act === 'still-wrong') {
        replaceError(FH.log.recordRedo(findError(id), act === 'fixed' ? 'fixed' : 'still wrong', now()));
        render(el);
        ui.saved(act === 'fixed' ? 'Marked fixed.' : 'Kept in the redo queue.');
      }
      if (act === 'make-card') {
        var entry = findError(id);
        if (entry.cardQ && entry.cardA) makeCard(el, entry, entry.cardQ, entry.cardA);
        else { cardFormFor = id; render(el); el.querySelector('[data-card-form] [name=q]').focus(); }
      }
      if (act === 'delete-error' && confirm('Delete this entry?')) {
        FH.state.errors = FH.state.errors.filter(function (x) { return x.id !== id; });
        ui.save(); render(el);
      }
      if (act === 'delete-rewrite' && confirm('Delete this entry?')) {
        FH.state.rewrites = FH.state.rewrites.filter(function (x) { return x.id !== id; });
        ui.save(); render(el);
      }
      if (act === 'show-all') { showAll = true; render(el); }
    });
  }

  // Turns an error entry into a basic flashcard in the same class and topic.
  function makeCard(el, entry, q, a) {
    var card = FH.log.cardFromError(entry, q, a, now());
    if (!card) { ui.toast('Write both a card question and a card answer.'); return; }
    FH.state.cards.push(card);
    replaceError(Object.assign({}, entry, { cardQ: card.fields.q, cardA: card.fields.a, cardId: card.id }));
    cardFormFor = null;
    render(el); ui.saved('Card added to ' + U.topicLabel(entry.classId, entry.topic) + '.');
  }

  FH.tabs = FH.tabs || {};
  FH.tabs.log = { label: 'Log', init: init, render: render };
})(globalThis.FH = globalThis.FH || {});
