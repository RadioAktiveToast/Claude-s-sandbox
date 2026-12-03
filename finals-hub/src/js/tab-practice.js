// Practice tab: start a session (next unseen or a chosen item), the bank browser, the calibration
// tracker, and the exam facts with their sources. The timed flow itself is in practice-flow.js.
(function (FH) {
  'use strict';
  var esc = FH.util.esc, ui = FH.ui, U = FH.util, P = FH.practice, cfg = FH.config;
  var panel = null, notice = '';
  var practiceClasses = cfg.classes.filter(function (c) { return c.type === 'practice'; });

  // Replaceable in tests: a function returning a number from 0 up to but not including 1.
  FH.random = function () { return Math.random(); };

  function now() { return FH.clock.now(); }
  function classId() {
    var id = FH.state.meta.practiceClassId;
    return practiceClasses.some(function (c) { return c.id === id; }) ? id : practiceClasses[0].id;
  }
  function bank() { return FH.data.bank; }
  function usedSet() { var o = {}; FH.state.bankUsed.forEach(function (id) { o[id] = true; }); return o; }

  function link(url) {
    return /^https?:\/\//.test(url) ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>' : esc(url);
  }

  // ----- start a session -----
  function startKind(kindId) {
    var d = P.draw(kindId, FH.state.bankUsed, bank(), FH.random);
    FH.flow.start(P.newSession(FH.state, kindId, d.itemIds, d.resets, now(), bank()));
    render();
  }
  function startItem(id) {
    var it = P.itemById(bank(), id), kindId = it.kind === 'poem' ? 'poem' : it.kind === 'prose' ? 'prose' : it.paper === 'p2' ? 'ds-p2' : 'ds-p1';
    FH.flow.start(P.newSession(FH.state, kindId, [id], [], now(), bank()));
    render();
  }

  function startHtml(id, cls) {
    var phase = FH.phaseFor(id, U.dayStr(now()), FH.state.settings.mockEndDate);
    var days = FH.state.handIns.length ? U.daysBetween(FH.state.handIns[FH.state.handIns.length - 1], now()) : null;
    var kinds = P.kindsFor(id);
    var html = '<h2>Practice</h2>' + (notice ? '<p class="warning" role="status">' + esc(notice) + '</p>' : '') +
      '<label>Class<select id="practice-class">' + ui.options(practiceClasses.map(function (c) { return { value: c.id, label: c.label }; }), id) + '</select></label>' +
      '<p class="phase-line" id="phase-line"><strong>' + esc(cfg.phaseLines[phase]) + '</strong> <span class="muted">(source: your study rulebook, Section 3 phase table)</span></p>' +
      '<p id="handin">' + esc(cfg.handInReminder) + ' ' + (days === null ? 'No hand-in recorded yet.' : 'Last hand-in: ' + (days === 0 ? 'today' : U.plural(days, 'day') + ' ago') + '.') +
      ' <button type="button" data-act="record-handin">I handed one in today</button></p>' +
      '<h3>Start a session</h3><label>Kind of draw<select id="kind-select">' + ui.options(kinds.map(function (k) {
        var c = P.counts(k.id, FH.state.bankUsed, bank()), full = P.fullMinutes(k.id);
        return { value: k.id, label: k.label + (full ? ', ' + full + ' minutes' : '') + ' (' + c.unused + ' of ' + c.total + ' items unseen)' };
      }), FH.state.meta.practiceKind && P.kind(FH.state.meta.practiceKind) && P.kind(FH.state.meta.practiceKind).classId === id ? FH.state.meta.practiceKind : kinds[0].id) + '</select></label>' +
      '<p class="muted">Next unseen picks at random among items you have not seen in this kind. An item counts as seen the moment its text is shown. When every item has been seen, the bank says so and starts a new cycle.</p>' +
      '<div class="actions"><button type="button" class="primary" data-act="next-unseen" id="next-unseen">Next unseen</button></div>';
    return html;
  }

  // ----- bank browser -----
  function itemHtml(it, used) {
    var head = '<div class="item" data-bank="' + esc(it.id) + '"><h3>' + esc(it.id) + ': ' + esc(it.title) + ' ' +
      '<span class="badge' + (used[it.id] ? ' ok' : '') + '" data-used>' + (used[it.id] ? 'Used' : 'Unused') + '</span></h3>';
    var sc = it.structureCheck;
    var common = '<p>Source: ' + link(it.sourceUrl) + '</p><p>Rights: ' + esc(it.rights) + '</p>' +
      '<p>Structure check: <strong>' + esc(sc.status) + '</strong>. ' + esc(sc.note) + '</p>';
    var body;
    if (it.kind === 'case') {
      body = '<p>' + (it.paper === 'p2' ? 'Paper 2 set, 75 minutes, ' : 'Paper 1 set, ') + it.totalMarks + ' marks. Topics: ' +
        esc(it.topics.map(function (t) { return U.topicLabel('ds-sl', t); }).join('; ')) + '</p><ul class="plain">' + it.sources.map(function (s) {
          return '<li>' + esc(s.label) + ': ' + (s.origin === 'fictional' ? '<span class="badge flag">' + esc(s.notice) + '</span>' : esc(s.origin) + ', ' + esc(s.attribution) + ' ' + link(s.url)) + '</li>';
        }).join('') + '</ul>';
    } else {
      body = '<p>' + esc(it.author) + ' (' + it.authorBorn + ' to ' + it.authorDied + '), first published ' + it.firstPublished + '. ' + esc(it.workTitle) + '. ' +
        esc(it.excerptNote) + ' Form: ' + esc(it.form) + '.</p>';
    }
    return head + body + common + FH.flow.questionsHtml(it) +
      '<div class="actions"><button type="button" data-act="use-item" data-id="' + esc(it.id) + '">Practice this item</button></div></div>';
  }
  function browserHtml(id) {
    var used = usedSet(), list = id === 'eng-lit-hl' ? bank().poems.concat(bank().prose) : bank().cases;
    var open = panel.querySelector('details[data-open=bank]');
    var isOpen = open ? open.open : false;
    return '<h2>Prompt bank</h2><p class="muted">Every question was written by Claude and is not an official IB question. There are no model answers. ' +
      list.filter(function (it) { return used[it.id]; }).length + ' of ' + list.length + ' items used.</p>' +
      '<details data-open="bank"' + (isOpen ? ' open' : '') + '><summary>Browse the ' + list.length + ' items for this class</summary>' +
      list.map(function (it) { return itemHtml(it, used); }).join('') + '</details>';
  }

  // ----- calibration -----
  function chartSvg(row) {
    var pts = row.points, w = 320, h = 150, l = 30, r = 8, t = 10, b = 24, max = pts[0].max;
    var x = function (i) { return pts.length === 1 ? (l + (w - r)) / 2 : l + (w - l - r) * i / (pts.length - 1); };
    var y = function (v) { return t + (h - t - b) * (1 - v / max); };
    var path = function (key) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[key]).toFixed(1); }).join(' '); };
    var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="img" aria-labelledby="t-' + esc(row.criterionId) + '" class="chart">' +
      '<title id="t-' + esc(row.criterionId) + '">Self-score (hollow circles, dashed) and examiner-style score (filled squares) for ' + esc(row.criterionId) + ' over ' + pts.length + ' points, out of ' + max + '</title>' +
      '<line x1="' + l + '" y1="' + y(0) + '" x2="' + (w - r) + '" y2="' + y(0) + '" stroke="currentColor" stroke-opacity="0.4"/>' +
      '<line x1="' + l + '" y1="' + y(max) + '" x2="' + (w - r) + '" y2="' + y(max) + '" stroke="currentColor" stroke-opacity="0.2"/>' +
      '<text x="4" y="' + (y(max) + 4) + '" font-size="11" fill="currentColor">' + max + '</text><text x="4" y="' + (y(0) + 4) + '" font-size="11" fill="currentColor">0</text>' +
      '<path d="' + path('self') + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>' +
      '<path class="exam-line" d="' + path('exam') + '" fill="none" stroke-width="2"/>';
    pts.forEach(function (p, i) {
      svg += '<circle class="self-dot" cx="' + x(i).toFixed(1) + '" cy="' + y(p.self).toFixed(1) + '" r="4" stroke="currentColor" stroke-width="1.5"/>' +
        '<rect class="exam-dot" x="' + (x(i) - 4).toFixed(1) + '" y="' + (y(p.exam) - 4).toFixed(1) + '" width="8" height="8"/>';
    });
    return svg + '<text x="' + l + '" y="' + (h - 6) + '" font-size="11" fill="currentColor">oldest to newest</text></svg>';
  }
  function calibrationHtml(id) {
    var rows = P.calibration(FH.state, id);
    var html = '<h2>Calibration tracker</h2><p class="muted">Your self-score against the examiner-style score for each criterion. Gap = your self-score minus the examiner-style score, so a plus means you marked yourself too high. These marks are estimates, not official.</p>' +
      '<p id="pattern"><strong>' + esc(P.pattern(rows)) + '</strong></p>';
    if (!rows.length) return html;
    rows.forEach(function (row) {
      html += '<div class="item" data-calib="' + esc(row.criterionId) + '"><h3>' + esc(row.criterionId) + ' ' + esc(row.name) + '</h3>' +
        '<p>Average gap: <strong>' + (row.avgGap > 0 ? '+' : '') + (Math.round(row.avgGap * 100) / 100) + '</strong> over ' + U.plural(row.points.length, 'point') + '</p>' +
        '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Text</th><th>Self</th><th>Examiner-style</th><th>Gap</th></tr></thead><tbody>' +
        row.points.map(function (p) {
          return '<tr><td>' + esc(U.dayStr(p.at)) + '</td><td>' + esc(p.itemId) + '</td><td>' + p.self + '</td><td>' + p.exam + '</td><td>' + (p.gap > 0 ? '+' : '') + p.gap + '</td></tr>';
        }).join('') + '</tbody></table></div>' + chartSvg(row) + '</div>';
    });
    return html;
  }

  // ----- exam facts (H29) -----
  var RULEBOOK = 'your study rulebook, Section 3 exam table';
  function factsHtml(id) {
    var a = FH.data.assessment[id], cls = FH.classById(id);
    if (!a) return '';
    var exams = FH.examsFor(id);
    var html = '<h2>Exam facts for ' + esc(cls.label) + '</h2><div id="exam-facts"><p class="muted">Durations come from ' + RULEBOOK + '. ' +
      'Mark totals, criteria, and paper structure come from the sources named below. No official IB file was opened directly; anything marked unverified is not confirmed.</p>';
    a.papers.forEach(function (p) {
      var ex = exams.filter(function (e) { return e.paper.toLowerCase() === p.id; })[0];
      var srcs = p.sources.map(function (s) { return link(s.url) + ' (' + esc(s.kind) + ', accessed ' + esc(s.accessed) + ')'; }).join('; ');
      html += '<div class="item" data-paper="' + esc(p.id) + '"><h3>' + esc(p.name) + '</h3>' +
        '<p>Duration: <strong>' + (ex ? ex.minutes : p.durationMinutes) + ' minutes</strong> (source: ' + RULEBOOK + ').</p>' +
        '<p>Marks: <strong>' + p.totalMarks + '</strong>, structure: ' + esc(p.structure) + ' ' + (p.verified ? '' : '<span class="badge flag">unverified</span> ') + '</p>' +
        '<p class="muted">Source for marks and structure: ' + srcs + '. ' + esc(p.verificationDetail || '') + '</p></div>';
    });
    html += '<h3>Criteria used in this tab</h3><ul class="plain">' + FH.weak.practiceCriteria(FH.state, id).map(function (c) {
      return '<li>' + esc(ui.criterionLabel(c)) + '</li>';
    }).join('') + '</ul>' + ui.criteriaNotice(id);
    html += '<details><summary>What is unverified (' + a.unverified.length + ')</summary><ul>' + a.unverified.map(function (u) { return '<li>' + esc(u) + '</li>'; }).join('') + '</ul></details></div>';
    return html;
  }

  function render() {
    if (!panel) return;
    if (FH.flow.session()) { FH.flow.render(panel); return; }
    FH.flow.stopTicker();
    var id = classId(), cls = FH.classById(id);
    panel.innerHTML = startHtml(id, cls) + browserHtml(id) + calibrationHtml(id) + factsHtml(id);
    notice = '';
  }

  FH.tabs = FH.tabs || {};
  FH.tabs.practice = {
    label: 'Practice',
    init: function (el) {
      panel = el;
      FH.flow.bind(el);
      el.addEventListener('change', function (e) {
        if (FH.flow.session()) return;
        if (e.target.id === 'practice-class') { FH.state.meta.practiceClassId = e.target.value; ui.save(); render(); document.getElementById('practice-class').focus(); }
        if (e.target.id === 'kind-select') { FH.state.meta.practiceKind = e.target.value; ui.save(); }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-act]') : null;
        if (!b || FH.flow.session()) return;
        var act = b.getAttribute('data-act');
        if (act === 'next-unseen') startKind(document.getElementById('kind-select').value);
        else if (act === 'use-item') startItem(b.getAttribute('data-id'));
        else if (act === 'record-handin') { FH.state.handIns.push(now()); ui.save(); render(); }
      });
    },
    render: render
  };
})(globalThis.FH = globalThis.FH || {});
