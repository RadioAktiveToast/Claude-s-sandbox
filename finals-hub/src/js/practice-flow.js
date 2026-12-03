// The Practice flow screen (rulebook Section 6): target, plan cold, write, self-mark, marking prompt,
// paste marks back, rewrite, next target. Timers read the wall clock (FH.clock.now) and store their end
// time in the session, so a sleeping phone, a background tab, or a reload cannot make them wrong.
// Every keystroke in an answer box is saved (debounced) so a reload restores the session exactly.
// Pure logic is in practice-logic.js and prompt.js; this file is only the screen.
(function (FH) {
  'use strict';
  var F = FH.flow = {};
  var esc = FH.util.esc, ui = FH.ui, U = FH.util, P = FH.practice, cfg = FH.config;
  var root = null, ticker = null, saveTimer = null;

  var STEPS = [
    ['target', 'Target criterion'], ['plan', 'Plan cold'], ['write', 'Write under time'], ['selfmark', 'Self-mark'],
    ['prompt', 'Copy marking prompt'], ['paste', 'Paste marks back'], ['rewrite', 'Rewrite the weakest part'], ['next', 'Next target']
  ];

  function now() { return FH.clock.now(); }
  function bank() { return FH.data.bank; }
  F.session = function () {
    var id = FH.state.meta.activePracticeId;
    for (var i = 0; i < FH.state.practiceSessions.length; i++) if (FH.state.practiceSessions[i].id === id) return FH.state.practiceSessions[i];
    return null;
  };
  function items(s) { return s.itemIds.map(function (id) { return P.itemById(bank(), id); }); }
  function criteria(s) { return P.criteriaFor(FH.state, s.classId, s.kind); }
  function rerender() { F.render(root); }
  function saveNow() { clearTimeout(saveTimer); saveTimer = null; ui.save(); }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); }

  // Starts a session: stores it and makes it the active one.
  F.start = function (session) {
    FH.state.practiceSessions.push(session);
    FH.state.meta.activePracticeId = session.id;
    saveNow();
  };

  // ----- pieces of the screen -----
  function stepList(s) {
    var at = STEPS.map(function (x) { return x[0]; }).indexOf(s.step);
    return '<ol class="steps" aria-label="Steps">' + STEPS.map(function (x, i) {
      return '<li' + (i === at ? ' aria-current="step" class="now"' : i < at ? ' class="past"' : '') + '>' + esc(x[1]) + '</li>';
    }).join('') + '</ol>';
  }

  function timerHtml(s, label) {
    var t = s.timer;
    return '<p class="timer-line">' + esc(label) + ': <span class="timer" id="timer" data-timer>' + (t ? P.fmt(P.timeLeft(t, now())) : '') + '</span> ' +
      '<span id="timer-note" class="muted"></span></p>';
  }

  function passageHtml(it) {
    if (it.kind === 'case') {
      return '<div class="item" data-item="' + esc(it.id) + '"><h3>' + esc(it.id) + ': ' + esc(it.title) + ' <span class="badge flag">Claude-written</span></h3>' +
        it.sources.map(function (src) {
          return '<h4>' + esc(src.label) + '</h4>' +
            (src.notice ? '<p class="badge flag">' + esc(src.notice) + '</p>' : '<p class="muted">' + esc(src.attribution) + ' ' + esc(src.url) + '</p>') +
            '<div class="passage">' + esc(src.text) + '</div>';
        }).join('') + questionsHtml(it) + '</div>';
    }
    return '<div class="item" data-item="' + esc(it.id) + '"><h3>' + esc(it.id) + ': ' + esc(it.title) + '</h3>' +
      '<p class="muted">' + esc(it.author) + ', ' + esc(it.workTitle) + '. ' + esc(it.excerptNote) + '</p>' +
      '<div class="passage">' + esc(it.text) + '</div>' + questionsHtml(it) + '</div>';
  }
  F.questionsHtml = questionsHtml;
  function questionsHtml(it) {
    if (it.kind === 'case') {
      return '<h4>Questions</h4><ul class="plain">' + it.questions.map(function (q) {
        return '<li>' + esc(q.label) + ' [' + esc(q.commandTerm) + '] ' + esc(q.text) + ' <strong>(' + q.marks + ' marks)</strong> <span class="badge flag">Claude-written</span></li>';
      }).join('') + '</ul>';
    }
    return '<h4>Guiding question' + (it.guidingQuestions.length > 1 ? 's' : '') + '</h4><ul class="plain">' + it.guidingQuestions.map(function (q) {
      return '<li>' + esc(q) + ' <span class="badge flag">Claude-written</span></li>';
    }).join('') + '</ul>';
  }

  function answersHtml(s, hint) {
    var list = items(s);
    return list.map(function (it) {
      return '<label>Your answer' + (list.length > 1 ? ' for ' + esc(it.id) : '') + '<textarea data-answer="' + esc(it.id) + '" rows="12" spellcheck="true">' +
        esc((s.answers && s.answers[it.id]) || '') + '</textarea></label>';
    }).join('') + (hint ? '<p class="muted" id="answer-hint">' + esc(hint) + '</p>' : '');
  }

  function scoreFields(s, field) {
    var cr = criteria(s), multi = s.itemIds.length > 1;
    return '<div class="score-grid">' + s.results.map(function (r, i) {
      var c = cr.filter(function (x) { return x.id === r.criterionId; })[0];
      var label = (multi ? 'Text ' + (s.itemIds.indexOf(r.itemId) + 1) + ' (' + r.itemId + '), ' : '') + r.criterionId + ' ' + (c ? c.name : '');
      var v = r[field];
      return '<label' + (r.criterionId === s.targetId ? ' class="target"' : '') + '>' + esc(label) + ' (0 to ' + r.max + ')' + (r.criterionId === s.targetId ? ' <span class="badge">target</span>' : '') +
        '<input type="text" inputmode="numeric" autocomplete="off" data-score="' + field + '" data-i="' + i + '" value="' + (typeof v === 'number' ? v : '') + '" aria-label="' +
        esc(field === 'self' ? 'Self-score' : 'Examiner-style score') + ' for ' + esc(label) + ', 0 to ' + r.max + '"></label>';
    }).join('') + '</div>';
  }

  // ----- step screens -----
  function targetStep(s) {
    var kind = P.kind(s.kind), cr = criteria(s), phase = FH.phaseFor(s.classId, U.dayStr(now()), FH.state.settings.mockEndDate);
    var sug = P.suggestTarget(FH.state, s.classId, s.kind), saved = P.savedTarget(FH.state, s.classId, s.kind);
    var full = P.fullMinutes(s.kind), pick = s.targetId || (saved || sug || cr[0] || {}).id;
    var html = '<h2>1. Pick the target criterion</h2><p class="phase-line" id="phase-line"><strong>' + esc(cfg.phaseLines[phase]) + '</strong> <span class="muted">(source: your study rulebook, Section 3 phase table)</span></p>';
    if (s.resets && s.resets.length) html += '<p class="warning" id="exhausted">You have used every item in this kind of draw, so the bank is exhausted. Starting a new cycle.</p>';
    html += '<p>Drawn: <strong>' + esc(kind.label) + '</strong> (' + esc(s.itemIds.join(', ')) + '). The text appears when you start planning.</p>';
    html += '<p class="muted">Suggested by the weak-spots rule (highest weakness; rotates when nothing is marked yet): <strong>' + esc(sug ? sug.id + ' ' + sug.name : 'none') + '</strong>.' +
      (saved ? ' Saved from your last session: <strong>' + esc(saved.id) + '</strong>.' : '') + '</p>' +
      '<label>Target criterion<select id="target-select">' + ui.options(cr.map(function (c) { return { value: c.id, label: ui.criterionLabel(c) }; }), pick) + '</select></label>' +
      ui.criteriaNotice(s.classId);
    html += '<fieldset><legend>How will you write?</legend>' +
      '<label class="inline"><input type="radio" name="mode" value="chunk"' + (s.mode === 'chunk' ? ' checked' : '') + '> Timed chunk (a part of the answer aimed at the target criterion; default in Phase 1)</label>' +
      '<label>Chunk length in minutes<input type="number" id="chunk-minutes" min="5" max="180" step="1" value="' + s.writeMinutes + '"></label>' +
      (full ? '<label class="inline"><input type="radio" name="mode" value="full"' + (s.mode === 'full' ? ' checked' : '') + '> Full timed paper: ' + full + ' minutes, no pause, no break (length from the rulebook exam table)</label>' : '<p class="muted">A single text is written as a timed chunk. Draw a full paper kind for an exam-length timer.</p>') +
      '</fieldset>';
    html += '<div class="actions"><button type="button" class="primary" data-flow="to-plan">Next: plan cold</button></div>';
    return html;
  }

  function planStep(s) {
    var started = !!s.timer;
    var html = '<h2>2. Plan cold</h2><p>Read the text and plan before you open notes, model answers, or past work.</p>';
    if (!started) {
      var opts = [];
      for (var m = cfg.planMinutes.min; m <= cfg.planMinutes.max; m++) opts.push({ value: String(m), label: m + ' minutes' });
      return html + '<label>Plan timer<select id="plan-minutes">' + ui.options(opts, String(s.planMinutes)) + '</select></label>' +
        '<div class="actions"><button type="button" class="primary" data-flow="start-plan">Show the text and start the plan timer</button></div>';
    }
    return html + timerHtml(s, 'Plan time left') + '<div class="actions"><button type="button" class="primary" data-flow="to-write">Done planning: start writing (' + P.writeMinutes(s) + ' minutes)</button></div>' +
      items(s).map(passageHtml).join('');
  }

  function writeStep(s) {
    var paused = P.isPaused(s.timer);
    var html = '<h2>3. Write under time</h2>' + timerHtml(s, (s.mode === 'full' ? 'Full paper time left' : 'Chunk time left')) +
      '<p class="muted">Target criterion: ' + esc(s.targetId || 'none') + '. ' + (s.mode === 'full' ? 'Full timed paper: there is no pause.' : 'Timed chunk: you may pause.') +
      ' Your answer is saved as you type.</p><div class="actions">' +
      (s.mode === 'chunk' ? '<button type="button" data-flow="pause" id="pause-btn">' + (paused ? 'Resume' : 'Pause') + '</button>' : '') +
      '<button type="button" data-flow="finish-write">Finish now and self-mark</button></div>' + answersHtml(s) +
      items(s).map(passageHtml).join('');
    return html;
  }

  function selfmarkStep(s) {
    var tc = P.checksFor(s.targetId), complete = P.selfComplete(s);
    return '<h2>4. Self-mark</h2>' + (s.timeUp ? '<p class="warning" id="time-up">Time is up</p>' : '') +
      timerHtml(s, 'Self-mark time left') +
      '<h3>Check questions for ' + esc(s.targetId) + ' <span class="badge flag">Claude-written</span></h3><ul class="plain" id="checks">' +
      tc.map(function (q) { return '<li>' + esc(q) + ' <span class="badge flag">Claude-written</span></li>'; }).join('') + '</ul>' +
      '<h3>Your scores, before you see anyone else\'s</h3><p class="muted">Mark against the criteria. Enter a whole number for every field.</p>' + scoreFields(s, 'self') +
      '<p class="muted" id="self-need">' + (complete ? 'All self-scores entered.' : 'Enter every self-score to unlock the marking prompt.') + '</p>' +
      '<div class="actions"><button type="button" class="primary" id="to-prompt" data-flow="to-prompt"' + (complete ? '' : ' disabled') + '>Get the marking prompt</button></div>' +
      '<h3>Your answer</h3>' + answersHtml(s, 'If you wrote on paper, type or paste your answer here.');
  }

  function promptStep(s) {
    var text = FH.prompt.build({ state: FH.state, session: s, bank: bank(), markerSkill: FH.data.markerSkill });
    return '<h2>5. Copy the marking prompt</h2><p>Paste it into Claude. It makes no network calls here. About ' + text.split(/\s+/).length + ' words.</p>' +
      '<div class="actions"><button type="button" class="primary" id="copy-prompt" data-flow="copy-prompt">Copy marking prompt</button>' +
      '<button type="button" data-flow="to-selfmark">Back to self-marking</button></div>' +
      '<textarea id="prompt-text" readonly rows="14" aria-label="Marking prompt text">' + esc(text) + '</textarea>' +
      '<div class="actions"><button type="button" class="primary" data-flow="to-paste">Next: paste Claude\'s marks back</button></div>';
  }

  function pasteStep(s) {
    return '<h2>6. Paste the marks back</h2><p>Paste Claude\'s whole reply, then read the marks. You can also type the examiner-style scores by hand.</p>' +
      '<label>Claude\'s reply<textarea id="reply" rows="10">' + esc(s.replyText || '') + '</textarea></label>' +
      '<div class="actions"><button type="button" class="primary" data-flow="parse">Read the marks</button></div>' +
      '<div id="parse-warnings" class="muted" aria-live="polite"></div>' +
      '<h3>Examiner-style scores (editable)</h3>' + scoreFields(s, 'exam') +
      '<p class="error" id="exam-error" hidden></p>' +
      '<div class="actions"><button type="button" class="primary" data-flow="save-marks">Save marks and continue</button>' +
      '<button type="button" data-flow="skip-marks">Skip: no examiner-style scores</button></div>';
  }

  function rewriteStep(s) {
    return '<h2>7. Rewrite the weakest part</h2><p>Redo the one paragraph that scored worst on ' + esc(s.targetId) + '. Do not look at a model answer.</p>' +
      timerHtml(s, 'Rewrite time left') +
      '<form id="flow-rewrite-form" autocomplete="off"><label>What scored lowest<input name="scoredLowest" type="text"></label>' +
      '<label>What I changed in the rewrite<input name="changed" type="text"></label>' +
      '<label>Status<select name="status">' + ui.options(cfg.rewriteStatuses, cfg.rewriteStatuses[1]) + '</select></label>' +
      '<p class="error" id="rewrite-error" hidden></p>' +
      '<div class="actions"><button type="submit" class="primary">Save rewrite log entry</button><button type="button" data-flow="skip-rewrite">Skip the rewrite log for now</button></div></form>';
  }

  function nextStep(s) {
    var cr = criteria(s), pick = s.examNext || (P.suggestTarget(FH.state, s.classId, s.kind) || {}).id;
    return '<h2>8. Next target</h2><p>Your next target criterion is saved for this class.' + (s.examNext ? ' The reply suggested ' + esc(s.examNext) + '.' : '') + '</p>' +
      '<label>Next target criterion<select id="next-select">' + ui.options(cr.map(function (c) { return { value: c.id, label: ui.criterionLabel(c) }; }), pick) + '</select></label>' +
      '<div class="actions"><button type="button" class="primary" data-flow="save-next">Save next target and finish</button></div>';
  }

  function doneStep(s) {
    return '<div class="done" id="session-done"><h2>' + (FH.store.lastOk === false ? 'Session not saved' : 'Session saved') + '</h2><p>Next target for ' + esc(FH.classById(s.classId).label) + ': <strong>' + esc(s.nextTarget || 'none') + '</strong>.</p>' +
      '<p>' + esc(cfg.handInReminder) + '</p><div class="actions"><button type="button" class="primary" data-flow="leave">Back to Practice</button></div></div>';
  }

  // ----- render -----
  F.render = function (el) {
    root = el;
    var s = F.session();
    if (!s) return false;
    var cls = FH.classById(s.classId);
    var body = { target: targetStep, plan: planStep, write: writeStep, selfmark: selfmarkStep, prompt: promptStep, paste: pasteStep, rewrite: rewriteStep, next: nextStep, done: doneStep }[s.step](s);
    el.innerHTML = '<h2>Practice: ' + esc(cls.label) + '</h2>' + (s.step === 'done' ? '' : stepList(s)) + '<div id="flow-body">' + body + '</div>' +
      (s.step !== 'done' ? '<div class="actions" id="cancel-area"><button type="button" data-flow="cancel">Discard this session</button></div>' : '');
    if (!ticker) ticker = setInterval(F.tick, 500);
    F.tick();
    return true;
  };

  F.stopTicker = function () { if (ticker) { clearInterval(ticker); ticker = null; } };

  // ----- timers -----
  function finishWrite(s, timeUp) {
    var t = now(), total = P.writeMinutes(s) * 60000;
    s.writeEndedAt = t;
    s.usedMs = Math.max(0, total - P.timeLeft(s.timer, t));
    s.timeUp = !!timeUp;
    s.step = 'selfmark';
    s.timer = P.timerStart(cfg.selfMarkMinutes, t);
    s.results = P.buildResults(s, criteria(s), bank());
    saveNow(); rerender();
  }

  // Runs twice a second and when the page becomes visible again. It only reads the clock; it re-draws
  // only when the write timer ran out.
  F.tick = function () {
    var s = F.session();
    if (!s || !s.timer) return;
    var left = P.timeLeft(s.timer, now()), el = document.getElementById('timer');
    if (el) el.textContent = P.fmt(left) + (P.isPaused(s.timer) ? ' (paused)' : '');
    if (left > 0 || P.isPaused(s.timer)) return;
    if (s.step === 'write') finishWrite(s, true);
    else { var note = document.getElementById('timer-note'); if (note) note.textContent = 'Time is up'; }
  };

  // ----- events -----
  function readAnswers(s) {
    root.querySelectorAll('[data-answer]').forEach(function (a) { s.answers[a.getAttribute('data-answer')] = a.value; });
  }

  F.bind = function (el) {
    root = el;
    el.addEventListener('input', function (e) {
      var s = F.session(); if (!s) return;
      var t = e.target;
      if (t.hasAttribute('data-answer')) { s.answers[t.getAttribute('data-answer')] = t.value; saveSoon(); }
      else if (t.id === 'reply') { s.replyText = t.value; saveSoon(); }
      else if (t.hasAttribute('data-score')) {
        var r = s.results[Number(t.getAttribute('data-i'))], field = t.getAttribute('data-score');
        r[field] = P.readScore(t.value, r.max);
        t.setAttribute('aria-invalid', t.value.trim() !== '' && r[field] === null ? 'true' : 'false');
        if (field === 'self') {
          var ok = P.selfComplete(s), btn = document.getElementById('to-prompt');
          if (btn) btn.disabled = !ok;
          document.getElementById('self-need').textContent = ok ? 'All self-scores entered.' : 'Enter every self-score to unlock the marking prompt.';
        }
        saveSoon();
      }
    });
    el.addEventListener('change', function (e) {
      var s = F.session(); if (!s) return;
      if (e.target.id === 'plan-minutes') { s.planMinutes = Number(e.target.value); saveNow(); }
    });
    el.addEventListener('submit', function (e) {
      if (e.target.id !== 'flow-rewrite-form') return;
      e.preventDefault();
      var s = F.session(), f = e.target, err = document.getElementById('rewrite-error');
      if (!f.elements.changed.value.trim()) { err.textContent = 'Write one line about what you changed.'; err.hidden = false; return; }
      try {
        var entry = FH.log.makeRewrite({ classId: s.classId, promptId: s.itemIds.join(' + '), criterionId: s.targetId,
          scoredLowest: f.elements.scoredLowest.value, changed: f.elements.changed.value, status: f.elements.status.value, sessionId: s.id }, now());
        FH.state.rewrites.push(entry); s.rewriteId = entry.id;
      } catch (ex) { err.textContent = ex.message; err.hidden = false; return; }
      s.step = 'next'; s.timer = null; saveNow(); rerender();
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-flow]') : null;
      var s = F.session();
      if (!b || !s) return;
      var act = b.getAttribute('data-flow'), t = now();
      if (act === 'to-plan') {
        s.targetId = document.getElementById('target-select').value;
        var mode = root.querySelector('input[name=mode]:checked');
        s.mode = mode ? mode.value : 'chunk';
        var mins = Number(document.getElementById('chunk-minutes').value);
        s.writeMinutes = mins >= 1 && mins <= 300 ? Math.round(mins) : cfg.chunkMinutes;
        s.step = 'plan'; s.timer = null; saveNow(); rerender();
      } else if (act === 'start-plan') {
        s.planMinutes = Number(document.getElementById('plan-minutes').value);
        s.timer = P.timerStart(s.planMinutes, t);
        if (s.shownAt === null) {   // the text is shown from now on, so the items count as used
          s.shownAt = t;
          FH.state.bankUsed = P.markShown(FH.state.bankUsed, s, bank());
        }
        saveNow(); rerender();
      } else if (act === 'to-write') {
        s.step = 'write'; s.writeStartedAt = t; s.timer = P.timerStart(P.writeMinutes(s), t); saveNow(); rerender();
      } else if (act === 'pause') {
        s.timer = P.isPaused(s.timer) ? P.resume(s.timer, t) : P.pause(s.timer, t);
        saveNow(); document.getElementById('pause-btn').textContent = P.isPaused(s.timer) ? 'Resume' : 'Pause'; F.tick();
      } else if (act === 'finish-write') { readAnswers(s); finishWrite(s, false); }
      else if (act === 'to-prompt') {
        if (!P.selfComplete(s)) return;
        readAnswers(s); s.markedAt = t; s.step = 'prompt'; s.timer = null; saveNow(); rerender();
      } else if (act === 'copy-prompt') { ui.copyText(document.getElementById('prompt-text').value, document.getElementById('prompt-text')); }
      else if (act === 'to-selfmark') { s.step = 'selfmark'; saveNow(); rerender(); }
      else if (act === 'to-paste') { s.step = 'paste'; saveNow(); rerender(); }
      else if (act === 'parse') {
        var r = FH.prompt.parseReply(document.getElementById('reply').value, criteria(s), s.itemIds);
        s.replyText = document.getElementById('reply').value;
        r.entries.forEach(function (en) {
          s.results.forEach(function (res, i) {
            if (res.itemId === en.itemId && res.criterionId === en.criterionId) {
              res.exam = en.exam; root.querySelector('[data-score=exam][data-i="' + i + '"]').value = en.exam;
            }
          });
        });
        s.examNext = r.nextTarget; s.examLogLine = r.logLine;
        var msg = r.entries.length ? 'Read ' + r.entries.length + ' scores' + (r.nextTarget ? '; next target ' + r.nextTarget : '') + '. Check them against the reply.' : 'No scores found in the reply. Type them in by hand.';
        document.getElementById('parse-warnings').innerHTML = '<p>' + esc(msg) + '</p>' + r.warnings.map(function (w) { return '<p>' + esc(w) + '</p>'; }).join('');
        saveNow();
      } else if (act === 'save-marks' || act === 'skip-marks') {
        var err = document.getElementById('exam-error'), bad = false;
        if (act === 'save-marks') {
          root.querySelectorAll('[data-score=exam]').forEach(function (inp) {
            var res = s.results[Number(inp.getAttribute('data-i'))];
            if (inp.value.trim() !== '' && P.readScore(inp.value, res.max) === null) bad = true;
            res.exam = P.readScore(inp.value, res.max);
          });
        } else s.results.forEach(function (res) { res.exam = null; });
        if (bad) { err.textContent = 'Each score must be a whole number from 0 up to the maximum.'; err.hidden = false; return; }
        s.step = 'rewrite'; s.timer = P.timerStart(cfg.rewriteMinutes, t); saveNow(); rerender();
      } else if (act === 'skip-rewrite') { s.step = 'next'; s.timer = null; saveNow(); rerender(); }
      else if (act === 'save-next') {
        s.nextTarget = document.getElementById('next-select').value;
        FH.state.meta.nextTarget = Object.assign({}, FH.state.meta.nextTarget); FH.state.meta.nextTarget[s.classId] = s.nextTarget;
        s.step = 'done'; s.finishedAt = t; saveNow(); rerender();
      } else if (act === 'leave') { FH.state.meta.activePracticeId = null; saveNow(); FH.app.refresh(); }
      else if (act === 'cancel') {
        document.getElementById('cancel-area').innerHTML = '<p>Discard this session and everything you wrote in it?</p><button type="button" class="primary" data-flow="cancel-yes">Yes, discard it</button> <button type="button" data-flow="cancel-no">No, keep it</button>';
      } else if (act === 'cancel-no') { rerender(); }
      else if (act === 'cancel-yes') {
        FH.state.practiceSessions = FH.state.practiceSessions.filter(function (x) { return x.id !== s.id; });
        FH.state.meta.activePracticeId = null; saveNow(); FH.app.refresh();
      }
    });
    // Save at once when the page is hidden or closed; check the timer when it comes back.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { if (F.session() && root) { readAnswersSafe(); saveNow(); } }
      else F.tick();
    });
    window.addEventListener('pagehide', function () { if (F.session() && root) { readAnswersSafe(); saveNow(); } });
  };
  function readAnswersSafe() { var s = F.session(); if (s && root.querySelector('[data-answer]')) readAnswers(s); }
})(globalThis.FH = globalThis.FH || {});
