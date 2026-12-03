// Cards tab: deck list, daily session with timer, card form, bulk add, Anki import and export.
// Logic lives in scheduler.js and cards-logic.js; this file is only the screen.
(function (FH) {
  'use strict';
  var esc = FH.util.esc, ui = FH.ui, U = FH.util, Sch = FH.scheduler, K = FH.cards;
  var panel = null;
  // view: 'home' | 'session' | 'done' | 'deck' | 'form'
  var v = { view: 'home', open: {}, deck: null, draft: null, back: 'home', splitNext: false,
    session: null, doneReason: '', bulkResult: '', showAllDeck: false };
  var ticker = null;

  function now() { return FH.clock.now(); }
  function go(view) { v.view = view; render(panel); }

  // ---------- home ----------
  function homeHtml() {
    var st = FH.state, sum = K.summary(st.cards, now()), totalDue = Sch.dueCount(st.cards, now());
    var mins = st.settings.cardMinutes, c0 = FH.config.classes[0].id;
    var html = '<h2>Daily session</h2>' +
      (st.meta.cardsDoneOn === U.dayStr(now()) ? '<p><span class="badge ok">Done for today</span> You finished a card session today.</p>' : '') +
      '<p id="due-total">Due now: <strong>' + totalDue + '</strong> of ' + U.plural(st.cards.length, 'card') + '.</p>' +
      '<div class="actions"><label style="margin:0">Timer<select id="card-minutes" style="width:auto;margin-left:8px">' +
      ui.options(FH.config.cardMinuteChoices.map(function (m) { return { value: String(m), label: m + ' minutes' }; }), String(mins)) +
      '</select></label><button type="button" class="primary" data-act="study">Start daily session</button></div>' +
      '<h2>Decks</h2>';
    FH.config.classes.forEach(function (c) {
      var s = sum[c.id], topics = Object.keys(s.topics).sort();
      html += '<div class="item" data-class="' + c.id + '"><div class="row"><span><strong>' + esc(c.label) + '</strong><br>' +
        '<span data-due>' + s.due + '</span> due of ' + s.total +
        (s.leeches ? ' <span class="badge flag">' + U.plural(s.leeches, 'leech').replace('leechs', 'leeches') + '</span>' : '') + '</span>' +
        '<button type="button" data-act="study" data-class="' + c.id + '">Study</button></div>';
      if (topics.length) {
        html += '<details data-open="decks-' + c.id + '"' + (v.open['decks-' + c.id] ? ' open' : '') + '><summary>Decks by topic (' + topics.length + ')</summary>';
        topics.forEach(function (t) {
          var d = s.topics[t];
          html += '<div class="row"><span>' + esc(U.topicLabel(c.id, t)) + '<br><span class="muted">' + d.due + ' due of ' + d.total +
            (d.leeches ? ', ' + d.leeches + ' flagged as leech' : '') + '</span></span><span class="actions" style="margin:0">' +
            '<button type="button" data-act="study" data-class="' + c.id + '" data-topic="' + esc(t) + '">Study</button>' +
            '<button type="button" data-act="open-deck" data-class="' + c.id + '" data-topic="' + esc(t) + '">Open</button></span></div>';
        });
        html += '</details>';
      }
      html += '</div>';
    });
    html += '<div class="actions"><button type="button" data-act="add-card">Add a card</button></div>' +
      '<details data-open="bulk"' + (v.open.bulk ? ' open' : '') + '><summary>Bulk add</summary>' +
      '<form id="bulk-form"><p class="muted">One card per line, in the session plan format: Q: question | A: answer</p>' +
      '<label>Class<select name="classId" data-reclass="bulk">' + ui.classOptions(v.bulkClass || c0) + '</select></label>' +
      ui.topicPicker(v.bulkClass || c0, '') +
      '<label>Cards<textarea name="text" placeholder="Q: Sign of the enthalpy change for an exothermic reaction? | A: Negative">' + esc(v.bulkText || '') + '</textarea></label>' +
      '<div class="actions"><button type="submit" class="primary">Add cards</button></div>' +
      '<div id="bulk-result">' + v.bulkResult + '</div></form>' + ui.topicNotice(v.bulkClass || c0) + '</details>' +
      '<details data-open="anki"' + (v.open.anki ? ' open' : '') + '><summary>Anki import and export</summary>' +
      '<p class="muted">Text file, one card per line: front, back, tags. Class and topic travel as tags. Cloze cards use {{c1::answer}}. ' +
      'In Anki, use File, Import to read the export, and Notes in Plain Text to make a file for import here.</p>' +
      '<div class="actions"><button type="button" data-act="anki-export">Export all cards for Anki</button></div>' +
      '<form id="anki-form"><p class="muted">Lines without class or topic tags go to the class and topic chosen here.</p>' +
      '<label>Class<select name="classId" data-reclass="anki">' + ui.classOptions(v.ankiClass || c0) + '</select></label>' +
      ui.topicPicker(v.ankiClass || c0, '') +
      '<label>Anki text file<input type="file" name="file" accept=".txt,.csv,.tsv,text/plain,text/csv"></label>' +
      '<div class="actions"><button type="submit" class="primary">Import cards</button></div>' +
      '<div id="anki-result">' + (v.ankiResult || '') + '</div></form></details>' +
      ladderHtml();
    return html;
  }

  function ladderHtml() {
    var c = FH.config;
    return '<h2>How the schedule works</h2><div id="ladder" class="muted">' +
      '<p>Interval ladder in days: ' + c.ladder.join(', ') + '. Every card sits on one step. A new card has no step yet.</p>' +
      '<ul><li>Again: back to the start, like a new card, and the card comes back after ' + c.againMinutes + ' minutes. ' +
      'It counts as a lapse if the card was in review state, meaning you had answered it Good or Easy since its last lapse; more Again presses while it relearns add no lapse. On that repeat, Hard or Good gives 1 day and Easy gives 3 days.</li>' +
      '<li>Hard: repeat the current interval. A new card gets 1 day.</li>' +
      '<li>Good: move up one step.</li><li>Easy: move up two steps.</li></ul>' +
      '<p>Steps stop at ' + c.ladder[c.ladder.length - 1] + ' days. A card with ' + c.leechLapses + ' or more lapses is a leech: rewrite it or split it. ' +
      'The daily session stops when the timer ends or when no cards are due. If only Again cards are left, the screen counts down to the next one and you can press Finish for today.</p></div>';
  }

  // ---------- session ----------
  function startSession(scope) {
    var minutes = FH.state.settings.cardMinutes;
    v.session = { scope: scope, endsAt: now() + minutes * 60000, reviewed: 0, cardId: null, revealed: false };
    nextCard();
  }
  function finish(reason) {
    clearInterval(ticker); ticker = null;
    v.doneReason = reason;
    FH.state.meta.cardsDoneOn = U.dayStr(now());
    ui.save(); go('done');
  }
  function nextCard() {
    var s = v.session, card = Sch.pickNext(K.inScope(FH.state.cards, s.scope), now());
    if (now() >= s.endsAt) return finish('Time is up.');
    if (!card && Sch.nextWaitMs(K.inScope(FH.state.cards, s.scope), now()) === null) return finish('No cards are due.');
    s.cardId = card ? card.id : null; s.revealed = false;   // no card yet: waiting for an Again card
    if (!ticker) ticker = setInterval(tick, 500);
    go('session');
  }
  function timeLeft() {
    var left = Math.max(0, Math.ceil((v.session.endsAt - now()) / 1000));
    return Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60);
  }
  function clock(ms) {
    var left = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60);
  }
  function tick() {
    if (v.view !== 'session') return;
    if (now() >= v.session.endsAt) return finish('Time is up.');
    if (!v.session.cardId) {   // waiting for an Again card: show the countdown, move on when one is due
      var scoped = K.inScope(FH.state.cards, v.session.scope), w = Sch.nextWaitMs(scoped, now());
      if (w === null || Sch.pickNext(scoped, now())) return nextCard();
      var nx = document.getElementById('next-in'); if (nx) nx.textContent = clock(w);
    }
    var t = document.getElementById('time-left');
    if (t) t.textContent = timeLeft();
  }
  function current() {
    return FH.state.cards.find(function (c) { return c.id === v.session.cardId; });
  }
  function leechHtml(card) {
    if (!Sch.isLeech(card)) return '';
    return '<div class="error" data-leech><p><strong>Leech:</strong> you have missed this card ' + card.lapses +
      ' times. Rewrite it so it asks one small thing, or split it into two cards.</p><div class="actions">' +
      '<button type="button" data-act="rewrite" data-id="' + esc(card.id) + '">Rewrite</button>' +
      '<button type="button" data-act="split" data-id="' + esc(card.id) + '">Split</button></div></div>';
  }
  function sessionHtml() {
    var s = v.session;
    if (!s.cardId) {
      var w = Sch.nextWaitMs(K.inScope(FH.state.cards, s.scope), now());
      return '<div class="row"><span>Time left: <span class="timer" id="time-left">' + timeLeft() + '</span></span></div>' +
        '<div id="waiting"><h2>Next card in <span class="timer" id="next-in">' + clock(w === null ? 0 : w) + '</span></h2>' +
        '<p class="muted">Cards you answered Again come back after ' + FH.config.againMinutes + ' minutes. You can wait here or stop now.</p>' +
        '<div class="actions"><button type="button" class="primary" data-act="end-session">Finish for today</button></div></div>';
    }
    var card = current(), f = K.faces(card);
    var left = Sch.dueCount(K.inScope(FH.state.cards, s.scope), now());
    var html = '<div class="row"><span>Time left: <span class="timer" id="time-left">' + timeLeft() + '</span>, ' + left + ' due</span>' +
      '<button type="button" data-act="end-session">End session</button></div>' +
      '<p class="muted">' + esc(FH.classById(card.classId).label) + ', ' + esc(U.topicLabel(card.classId, card.topic)) + '</p>' +
      leechHtml(card) +
      '<div id="card" tabindex="-1"><div class="face" id="card-front">' + esc(f.front) + '</div>';
    if (!s.revealed) {
      html += '<div class="actions"><button type="button" class="primary" id="show-answer" data-act="reveal">Show answer (Space)</button></div>';
    } else {
      html += '<div class="face" id="card-back">' + esc(f.back) + '</div><div class="grades">';
      Sch.GRADES.forEach(function (g, i) {
        html += '<button type="button" data-act="grade" data-grade="' + g + '">' + (i + 1) + ' ' + g.charAt(0).toUpperCase() + g.slice(1) +
          '<small>' + Sch.preview(card, g) + '</small></button>';
      });
      html += '</div><p class="muted">Keys 1 to 4 pick a grade.</p>';
    }
    return html + '</div>';
  }
  function reveal() { v.session.revealed = true; go('session'); document.getElementById('card').focus(); }
  function grade(g) {
    var next = Sch.grade(current(), g, now());
    FH.state.cards = FH.state.cards.map(function (c) { return c.id === next.id ? next : c; });
    v.session.reviewed += 1;
    ui.save(); nextCard();
    var btn = document.getElementById('show-answer'); if (btn) btn.focus();
  }
  function doneHtml() {
    return '<div class="done" id="done"><h2>Done for today</h2><p>' + esc(v.doneReason) + ' You answered ' +
      U.plural(v.session ? v.session.reviewed : 0, 'card') + ' in this session.</p>' +
      '<p class="muted">Close the cards now. The schedule brings each card back on the right day.</p>' +
      '<div class="actions" style="justify-content:center"><button type="button" class="primary" data-act="home">Back to decks</button></div></div>';
  }

  // ---------- deck and card form ----------
  function deckHtml() {
    var d = v.deck, list = K.inScope(FH.state.cards, d), t = now();
    var html = '<div class="actions"><button type="button" data-act="home">Back to decks</button>' +
      '<button type="button" data-act="add-card" data-class="' + d.classId + '" data-topic="' + esc(d.topic) + '">Add a card here</button></div>' +
      '<h2>' + esc(FH.classById(d.classId).label) + ': ' + esc(U.topicLabel(d.classId, d.topic)) + ' (' + list.length + ')</h2>';
    (v.showAllDeck ? list : list.slice(0, 50)).forEach(function (c) {
      var f = K.faces(c), days = U.daysBetween(t, c.due);
      html += '<div class="item" data-card="' + esc(c.id) + '"><p style="white-space:pre-wrap">' + esc(f.front) + '</p><p class="muted">' +
        esc(FH.config.cardTypes.find(function (x) { return x.id === c.type; }).label) + ', ' +
        (c.step === null && !c.relearn ? 'new' : Sch.isDue(c, t) ? 'due now' : c.relearn ? 'waiting after Again' : 'due in ' + U.plural(days, 'day')) + ', lapses: ' + c.lapses +
        (Sch.isLeech(c) ? ' <span class="badge flag">Leech: rewrite or split</span>' : '') + '</p><div class="actions">' +
        '<button type="button" data-act="edit" data-id="' + esc(c.id) + '">Edit</button>' +
        '<button type="button" data-act="delete-card" data-id="' + esc(c.id) + '">Delete</button></div></div>';
    });
    if (!v.showAllDeck && list.length > 50) html += '<div class="actions"><button type="button" data-act="show-all-deck">Show all ' + list.length + ' cards</button></div>';
    return html;
  }

  function formHtml() {
    var d = v.draft, types = K.typesFor(d.classId);
    if (!types.some(function (t) { return t.id === d.type; })) d.type = 'basic';
    var html = '<h2>' + (d.id ? 'Edit card' : 'Add a card') + '</h2>' +
      (d.leech ? '<p class="muted">Saving this card resets its lapse count, so the leech flag clears.</p>' : '') +
      '<form id="card-form" autocomplete="off"><div class="grid">' +
      '<label>Class<select name="classId" data-redraw>' + ui.classOptions(d.classId) + '</select></label>' +
      '<label>Card type<select name="type" data-redraw>' + ui.options(types.map(function (t) { return { value: t.id, label: t.label }; }), d.type) + '</select></label></div>' +
      ui.topicPicker(d.classId, d.topic);
    K.FIELDS[d.type].forEach(function (fd) {
      var val = esc(d.fields[fd.key] || '');
      html += '<label>' + esc(fd.label) + (fd.key === 'url' ? '<input type="url" name="f:url" value="' + val + '">'
        : fd.key === 'accessed' ? '<input type="date" name="f:accessed" value="' + val + '">'
        : '<textarea name="f:' + fd.key + '" style="min-height:66px">' + val + '</textarea>') + '</label>';
    });
    return html + '<p class="error" id="card-form-error" hidden></p><div class="actions">' +
      '<button type="submit" class="primary">Save card</button><button type="button" data-act="cancel-form">Cancel</button></div></form>' +
      ui.topicNotice(d.classId);
  }
  function readDraft(form) {
    var d = v.draft, topic = ui.readTopic(form);
    d.classId = form.elements.classId.value; d.type = form.elements.type.value;
    if (topic) d.topic = topic;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name && el.name.indexOf('f:') === 0) d.fields[el.name.slice(2)] = el.value;
    });
  }
  function openForm(draft, back) { v.draft = draft; v.back = back; go('form'); panel.querySelector('#card-form select').focus(); }
  function editCard(id, back, split) {
    var c = FH.state.cards.find(function (x) { return x.id === id; });
    v.splitNext = !!split;
    openForm({ id: c.id, classId: c.classId, topic: c.topic, type: c.type, fields: Object.assign({}, c.fields), leech: Sch.isLeech(c) }, back);
  }

  function render(el) {
    // Remember which fold-out sections are open, so a re-draw does not close them.
    Array.prototype.forEach.call(el.querySelectorAll('details[data-open]'), function (d) {
      v.open[d.getAttribute('data-open')] = d.open;
    });
    var bulk = el.querySelector('#bulk-form [name=text]');   // typed text survives any re-draw (class change, other tab)
    if (bulk) v.bulkText = bulk.value;
    el.innerHTML = v.view === 'session' ? sessionHtml() : v.view === 'done' ? doneHtml()
      : v.view === 'deck' ? deckHtml() : v.view === 'form' ? formHtml() : homeHtml();
  }
  var NOT_SAVED = '<p class="error">These cards were not saved. See the message at the top of the page.</p>';
  function resultHtml(added, skipped, duplicates) {
    return '<p><span class="badge ok">' + U.plural(added, 'card') + ' added</span></p>' +
      (duplicates ? '<p class="muted">Skipped ' + U.plural(duplicates, 'exact duplicate') + ' (same class, front, and back).</p>' : '') +
      (skipped.length ? '<div class="error"><p>Skipped ' + U.plural(skipped.length, 'line') + ':</p><ul>' + skipped.map(function (s) {
        var t = String(s.text || ''); if (t.length > 60) t = t.slice(0, 60) + '...';
        return '<li>line ' + s.line + ': ' + esc(s.reason || 'could not be read') + (t ? ' (' + esc(t) + ')' : '') + '</li>';
      }).join('') + '</ul></div>' : '');
  }

  function init(el) {
    panel = el;
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'card-minutes') { FH.state.settings.cardMinutes = Number(t.value); ui.save(); }
      if (t.hasAttribute('data-redraw')) { readDraft(t.form); if (t.name === 'classId') v.draft.topic = ''; go('form'); panel.querySelector('[name=' + t.name + ']').focus(); }
      if (t.hasAttribute('data-reclass')) {
        var which = t.getAttribute('data-reclass');
        v[which + 'Class'] = t.value; go('home');
        panel.querySelector('#' + which + '-form [name=classId]').focus();
      }
    });

    el.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, t = now();
      if (f.id === 'card-form') {
        readDraft(f);
        var d = v.draft, input = { classId: d.classId, topic: ui.readTopic(f), type: d.type, fields: d.fields };
        try {
          if (d.id) {
            FH.state.cards = FH.state.cards.map(function (c) {
              if (c.id !== d.id) return c;
              var next = K.applyEdit(c, input);
              if (d.leech) next.lapses = 0;
              return next;
            });
          } else FH.state.cards.push(K.make(input, t));
        } catch (err) { var box = document.getElementById('card-form-error'); box.textContent = err.message; box.hidden = false; return; }
        ui.saved('Card saved.');
        if (v.splitNext) {   // second half of a split: a new card in the same deck
          v.splitNext = false;
          return openForm({ classId: input.classId, topic: input.topic, type: input.type, fields: {} }, v.back);
        }
        if (v.back === 'session') return nextCard();
        go(v.back);
      }
      if (f.id === 'bulk-form') {
        var topic = ui.readTopic(f), parsed = K.parseBulk(f.elements.text.value);
        if (!topic) { ui.toast('Choose or type a topic.'); return; }
        parsed.cards.forEach(function (c) {
          FH.state.cards.push(K.make({ classId: f.elements.classId.value, topic: topic, type: 'basic', fields: c }, t));
        });
        var saved = ui.save();
        v.bulkResult = saved ? resultHtml(parsed.cards.length, parsed.skipped) : NOT_SAVED;
        if (saved) f.elements.text.value = parsed.skipped.map(function (x) { return x.text; }).join('\n');   // only the lines that were not cards stay
        go('home');
      }
      if (f.id === 'anki-form') {
        var file = f.elements.file.files[0], fb = { classId: f.elements.classId.value, topic: ui.readTopic(f) };
        if (!file) { ui.toast('Choose a file first.'); return; }
        if (!fb.topic) { ui.toast('Choose or type a topic.'); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var res = K.fromAnki(String(reader.result), fb, now(), FH.state.cards);
          FH.state.cards = FH.state.cards.concat(res.cards);
          v.ankiResult = ui.save() ? resultHtml(res.cards.length, res.skipped, res.duplicates) : NOT_SAVED; go('home');
        };
        reader.readAsText(file);
      }
    });

    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act'), id = b.getAttribute('data-id');
      var cls = b.getAttribute('data-class'), topic = b.getAttribute('data-topic');
      if (act === 'study') startSession({ classId: cls || null, topic: topic });
      if (act === 'reveal') reveal();
      if (act === 'grade') grade(b.getAttribute('data-grade'));
      if (act === 'end-session') finish('You ended the session.');
      if (act === 'home') { v.bulkResult = ''; v.ankiResult = ''; go('home'); }
      if (act === 'open-deck') { v.deck = { classId: cls, topic: topic }; v.showAllDeck = false; go('deck'); }
      if (act === 'show-all-deck') { v.showAllDeck = true; go('deck'); }
      if (act === 'add-card') {
        v.splitNext = false;
        openForm({ classId: cls || FH.config.classes[0].id, topic: topic || '', type: 'basic', fields: {} }, v.view);
      }
      if (act === 'edit') editCard(id, 'deck', false);
      if (act === 'rewrite') editCard(id, 'session', false);
      if (act === 'split') editCard(id, 'session', true);
      if (act === 'cancel-form') { v.splitNext = false; if (v.back === 'session') nextCard(); else go(v.back); }
      if (act === 'delete-card' && confirm('Delete this card?')) {
        FH.state.cards = FH.state.cards.filter(function (c) { return c.id !== id; });
        ui.save(); go('deck');
      }
      if (act === 'anki-export') ui.download('finals-hub-anki-' + U.dayStr(now()) + '.txt', K.toAnki(FH.state.cards), 'text/plain');
    });
  }

  // Session keys: Space shows the answer, 1 to 4 grade. Ignored while typing or on a focused button
  // (a focused button already answers to Space and Enter by itself).
  function keydown(e) {
    if (v.view !== 'session' || !v.session.cardId || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!v.session.revealed && (e.key === ' ' || e.code === 'Space') && tag !== 'BUTTON') { e.preventDefault(); reveal(); return; }
    var i = ['1', '2', '3', '4'].indexOf(e.key);
    if (v.session.revealed && i >= 0) { e.preventDefault(); grade(Sch.GRADES[i]); }
  }

  FH.tabs = FH.tabs || {};
  FH.tabs.cards = {
    label: 'Cards', init: init, keydown: keydown,
    // Shown again after a visit to another tab: keep a running session, otherwise show fresh counts.
    render: function (el) { if (v.view === 'done' && !v.session) v.view = 'home'; render(el); }
  };
})(globalThis.FH = globalThis.FH || {});
