// Shared screen helpers: clock, toast, file download, topic picker, and the honesty notices that
// go wherever topics or criteria are shown. Browser only.
(function (FH) {
  'use strict';
  var ui = FH.ui = {};
  var U = FH.util, esc = U.esc;

  // The app reads the time only through FH.clock.now(), so tests can move the clock.
  FH.clock = { now: function () { return Date.now(); } };

  var toastTimer = null;
  ui.toast = function (message) {
    var el = document.getElementById('toast');
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.textContent = ''; }, 5000);
  };

  // Saves after a change and reports a storage failure instead of losing data quietly.
  ui.save = function () {
    if (!FH.store.save()) ui.toast(FH.store.saveError);
  };

  ui.download = function (filename, text, mime) {
    var url = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' }));
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  // Copies text to the clipboard. Uses navigator.clipboard, then a fallback that selects the box and
  // uses execCommand. The text is always also visible in a selectable box, so a failure is never
  // the end: the message says to copy by hand. box is the read-only textarea holding the same text.
  ui.copyText = function (text, box) {
    function fallback() {
      var ok = false;
      try {
        box.focus(); box.select();
        ok = document.execCommand('copy');
      } catch (e) { ok = false; }
      ui.toast(ok ? 'Copied.' : 'Could not copy automatically. The text is selected: copy it by hand.');
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { ui.toast('Copied.'); }, fallback);
        return;
      }
    } catch (e) { /* use the fallback */ }
    fallback();
  };

  ui.options = function (values, selected) {
    return values.map(function (v) {
      var value = typeof v === 'string' ? v : v.value, label = typeof v === 'string' ? v : v.label;
      return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
  };

  ui.classOptions = function (selected) {
    return ui.options(FH.config.classes.map(function (c) { return { value: c.id, label: c.label }; }), selected);
  };

  ui.fmtDay = function (ms) { return U.dayStr(ms); };

  // Topic picker: a dropdown of the guide topics (grouped), the student's own free-text topics, and
  // "Other" which reveals a text box. Read the result with ui.readTopic(form).
  ui.topicPicker = function (classId, selected) {
    var guide = U.topicsFor(classId), groups = [], byGroup = {}, own = {}, inGuide = {};
    guide.forEach(function (t) {
      inGuide[t.id] = true;
      if (!byGroup[t.group]) { byGroup[t.group] = []; groups.push(t.group); }
      byGroup[t.group].push(t);
    });
    FH.state.errors.concat(FH.state.cards).forEach(function (x) {
      if (x.classId === classId && !inGuide[x.topic]) own[x.topic] = true;
    });
    if (selected && !inGuide[selected]) own[selected] = true;
    var html = '<label>Topic<select name="topic" data-topic-select>' +
      '<option value="">Choose a topic</option>';
    var ownList = Object.keys(own).sort();
    if (ownList.length) html += '<optgroup label="Your topics">' + ui.options(ownList, selected) + '</optgroup>';
    groups.forEach(function (g) {
      html += '<optgroup label="' + esc(g) + '">' + ui.options(byGroup[g].map(function (t) {
        return { value: t.id, label: t.name + (t.verified ? '' : ' (unverified)') };
      }), selected) + '</optgroup>';
    });
    html += '<option value="__other">Other (type your own)</option></select></label>' +
      '<input name="topicOther" type="text" aria-label="Your own topic" placeholder="Type your own topic" hidden>';
    return html;
  };
  ui.readTopic = function (form) {
    var sel = form.elements.topic;
    return sel.value === '__other' ? form.elements.topicOther.value.trim() : sel.value;
  };

  var HONESTY = 'No official IB file was opened directly when this list was researched (ibo.org blocks ' +
    'automated access). Entries without a mark were matched to search-result extracts of documents hosted on ' +
    'ibo.org. Entries marked unverified come from third-party sites or memory.';

  function link(url) { return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>'; }

  // Notice shown with every topic dropdown: guide title, source URL, date accessed, and what "unverified" means.
  ui.topicNotice = function (classId) {
    var entry = FH.data.topics[classId];
    if (!entry) return '';
    var g = entry.guide, extra = FH.config.topicNotes[classId];
    return '<p class="muted" data-notice="topics">Topic list source: ' + esc(g.title) + ', first assessment ' + esc(g.firstAssessment) +
      (g.verified ? '' : ' (unverified)') + ', ' + link(g.url) + ', accessed ' + esc(g.accessed) + '. ' +
      (extra ? esc(extra) + ' ' : '') + HONESTY + '</p>';
  };

  // Notice shown with every criteria dropdown or list: sources and the class note.
  ui.criteriaNotice = function (classId) {
    var a = FH.data.assessment[classId], urls = [], seen = {};
    if (a) {
      a.papers.forEach(function (p) {
        p.sources.forEach(function (s) {
          if (!seen[s.url]) { seen[s.url] = true; urls.push(link(s.url) + ' (' + esc(s.kind) + ', accessed ' + esc(s.accessed) + ')'); }
        });
      });
    }
    return '<div class="muted" data-notice="criteria"><p>' + esc(FH.config.criteriaNotes[classId] || '') + ' ' + HONESTY +
      ' Your school\'s rubric beats this list. Edit the list in Backup and settings.</p>' +
      (urls.length ? '<details><summary>Criteria sources (' + urls.length + ')</summary><ul><li>' + urls.join('</li><li>') + '</li></ul></details>' : '') +
      '</div>';
  };

  ui.criterionLabel = function (c) {
    return c.id + ' ' + c.name + ' (max ' + c.max + (c.unverified ? ', unverified' : '') + ')';
  };
})(globalThis.FH = globalThis.FH || {});
