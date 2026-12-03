// "Backup and settings" dialog: JSON export and import, CSV backups, theme, mock end date, cause list,
// criteria lists, and pasted school rubrics. Browser only.
(function (FH) {
  'use strict';
  var esc = FH.util.esc, ui = FH.ui;
  var S = FH.settings = {};
  var practiceClasses = FH.config.classes.filter(function (c) { return c.type === 'practice'; });

  S.applyTheme = function () {
    var theme = FH.state.settings.theme;
    if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
    else document.documentElement.removeAttribute('data-theme');
  };

  S.warningText = function () {
    var days = FH.store.daysSinceExport(FH.state, FH.clock.now());
    return 'Your data is saved only in this browser, and browser storage can be cleared. ' +
      (days === null ? 'You have never exported a backup.' : 'Last JSON export: ' + (days === 0 ? 'today' : FH.util.plural(days, 'day') + ' ago') + '.') +
      ' Export a JSON backup often from "Backup and settings".';
  };

  function render() {
    var st = FH.state.settings, d = document.getElementById('settings-dialog');
    var html = '<h2 id="settings-title">Backup and settings</h2>' +
      '<p class="warning">' + esc(S.warningText()) + '</p>' +
      '<h3>Backup</h3>' +
      '<p class="muted">The JSON export holds everything and can be imported again. The CSV files are for spreadsheets only.</p>' +
      '<div class="actions"><button type="button" class="primary" data-act="export-json">Export JSON</button>' +
      '<button type="button" data-act="csv-errors">Errors CSV</button>' +
      '<button type="button" data-act="csv-rewrites">Rewrite log CSV</button>' +
      '<button type="button" data-act="csv-cards">Cards CSV</button></div>' +
      '<label>Import JSON (replaces everything in this browser)<input type="file" id="import-json" accept=".json,application/json"></label>' +
      (FH.store.hasUndoImport() ? '<div class="actions"><button type="button" data-act="undo-import">Undo import (restore the data from before it)</button></div>' : '') +
      '<form id="settings-form">' +
      '<h3>Display and dates</h3><div class="grid">' +
      '<label>Theme<select name="theme">' + ui.options([{ value: 'system', label: 'Follow system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], st.theme) + '</select></label>' +
      '<label>Last day of the January mocks<input type="date" name="mockEndDate" value="' + esc(st.mockEndDate) + '"></label></div>' +
      '<h3>Cause list</h3>' +
      '<label>One cause per line<textarea name="causes">' + esc(st.causes.join('\n')) + '</textarea></label>';
    practiceClasses.forEach(function (c) {
      html += '<h3>' + esc(c.label) + '</h3>' +
        '<label>Criteria, one per line: id | name | max (add "| unverified" if not confirmed)' +
        '<textarea name="criteria:' + c.id + '">' + esc(FH.store.formatCriteria(st.criteria[c.id])) + '</textarea></label>' +
        ui.criteriaNotice(c.id) +
        '<label>School rubric (paste it here; it beats the list above)' +
        '<textarea name="rubric:' + c.id + '">' + esc(st.rubrics[c.id]) + '</textarea></label>';
    });
    html += '<p class="error" id="settings-error" hidden></p>' +
      '<div class="actions"><button type="submit" class="primary">Save settings</button>' +
      '<button type="button" data-act="close">Close</button></div></form>';
    d.innerHTML = html;
  }

  function saveForm(form) {
    var st = FH.state.settings, criteria = {};
    var causes = form.elements.causes.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!causes.length) throw new Error('The cause list needs at least one cause.');
    practiceClasses.forEach(function (c) {
      criteria[c.id] = FH.store.parseCriteria(form.elements['criteria:' + c.id].value);
      if (!criteria[c.id].length) throw new Error('The criteria list for ' + c.label + ' is empty.');
    });
    st.causes = causes;
    st.theme = form.elements.theme.value;
    st.mockEndDate = form.elements.mockEndDate.value || FH.config.defaultMockEnd;
    practiceClasses.forEach(function (c) {
      st.criteria[c.id] = criteria[c.id];
      st.rubrics[c.id] = form.elements['rubric:' + c.id].value.trim();
    });
    return ui.save();
  }

  // Downloads the JSON backup (also used by the banner button).
  S.exportJson = function () {
    var day = FH.util.dayStr(FH.clock.now());
    ui.download('finals-hub-backup-' + day + '.json', FH.store.exportJson(FH.clock.now()), 'application/json');
    FH.app.refresh();
  };

  S.open = function () {
    render();
    document.getElementById('settings-dialog').showModal();
  };

  S.init = function () {
    var d = document.getElementById('settings-dialog');
    document.getElementById('open-settings').addEventListener('click', S.open);
    d.addEventListener('click', function (e) {
      var act = e.target.getAttribute && e.target.getAttribute('data-act');
      var day = FH.util.dayStr(FH.clock.now());
      if (act === 'close') d.close();
      if (act === 'export-json') { S.exportJson(); render(); }
      if (act === 'undo-import') {
        try { FH.store.undoImport(FH.clock.now()); S.applyTheme(); render(); FH.app.refresh(); ui.banner(FH.store.blocked ? FH.store.BLOCKED : ''); ui.toast('Import undone. Your previous data is back.'); }
        catch (err) { ui.toast(err.message); }
      }
      // The byte order mark lets spreadsheet programs read accented letters correctly.
      if (act === 'csv-errors') ui.download('finals-hub-errors-' + day + '.csv', '\uFEFF' + FH.store.errorsCsv(FH.state), 'text/csv');
      if (act === 'csv-rewrites') ui.download('finals-hub-rewrites-' + day + '.csv', '\uFEFF' + FH.store.rewritesCsv(FH.state), 'text/csv');
      if (act === 'csv-cards') ui.download('finals-hub-cards-' + day + '.csv', '\uFEFF' + FH.store.cardsCsv(FH.state), 'text/csv');
    });
    d.addEventListener('change', function (e) {
      if (e.target.name === 'theme') {   // preview at once; kept only on Save
        document.documentElement.setAttribute('data-theme', e.target.value);
        if (e.target.value === 'system') document.documentElement.removeAttribute('data-theme');
      }
      if (e.target.id === 'import-json' && e.target.files[0]) {
        var file = e.target.files[0], input = e.target;
        if (file.size > FH.store.MAX_IMPORT_BYTES) { ui.toast('This file is too large to be a finals-hub export. It was not imported.'); input.value = ''; return; }
        var reader = new FileReader();
        reader.onload = function () {
          if (!confirm('Replace everything saved in this browser with this file?')) { input.value = ''; return; }
          try {
            FH.store.importJson(String(reader.result), FH.clock.now());
            ui.banner(FH.store.blocked ? FH.store.BLOCKED : '');
            S.applyTheme(); render(); FH.app.refresh(); ui.toast('Import complete. You can undo it in Backup and settings.');
          } catch (err) { ui.toast(err.message); input.value = ''; }
        };
        reader.readAsText(file);
      }
    });
    d.addEventListener('submit', function (e) {
      e.preventDefault();
      var box = document.getElementById('settings-error');
      var saveOk = false;
      try { saveOk = saveForm(e.target); } catch (err) { box.textContent = err.message; box.hidden = false; return; }
      S.applyTheme(); d.close(); FH.app.refresh();
      if (saveOk) ui.toast('Settings saved.');
    });
    d.addEventListener('close', S.applyTheme);
  };
})(globalThis.FH = globalThis.FH || {});
