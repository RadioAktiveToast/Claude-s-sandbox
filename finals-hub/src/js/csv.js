// Delimited text (CSV, TSV): write and parse with quoted fields. Pure.
(function (FH) {
  'use strict';
  var C = FH.csv = {};

  // Spreadsheet programs run a cell that starts with = + - @ (or a tab or carriage return) as a formula.
  // On write such a cell gets a single quote in front (a cell that already starts with a quote followed by
  // one of those characters gets one more); on read, the first quote is taken off again, so the round trip is exact.
  var TRIGGER = /^'*[=+\-@\t\r]/;
  C.protect = function (s) { return TRIGGER.test(s) ? "'" + s : s; };
  C.unprotect = function (s) { return TRIGGER.test(s) && s.charAt(0) === "'" ? s.slice(1) : s; };

  function field(value, delim) {
    var s = C.protect(String(value == null ? '' : value));
    if (s.indexOf('"') >= 0 || s.indexOf(delim) >= 0 || /[\r\n]/.test(s) || /^\s|\s$/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  // rows: array of arrays. Fields with the delimiter, quotes, or line breaks are quoted.
  C.write = function (rows, delim) {
    delim = delim || ',';
    return rows.map(function (r) {
      return r.map(function (v) { return field(v, delim); }).join(delim);
    }).join('\n') + '\n';
  };

  // Returns { rows, lines }: rows are arrays of strings, lines[i] is the 1-based line where row i starts.
  // Handles quoted fields, doubled quotes, line breaks inside quotes, and both \n and \r\n line ends.
  // Fully empty lines are dropped (but still counted).
  C.parseRows = function (text, delim) {
    delim = delim || ',';
    text = String(text).replace(/^\uFEFF/, '');
    var rows = [], lines = [], row = [], cur = '', inQuotes = false, quoted = false, i = 0, ch, line = 1, startLine = 1;
    function endField() { row.push(C.unprotect(cur)); cur = ''; quoted = false; }
    function endRow() {
      endField();
      if (row.length > 1 || row[0] !== '') { rows.push(row); lines.push(startLine); }
      row = [];
    }
    while (i < text.length) {
      ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cur += '"'; i += 2; continue; }
          inQuotes = false; i += 1; continue;
        }
        if (ch === '\n') line += 1;
        cur += ch; i += 1; continue;
      }
      if (ch === '"' && cur === '' && !quoted) { inQuotes = true; quoted = true; i += 1; continue; }
      if (ch === delim) { endField(); i += 1; continue; }
      if (ch === '\r') { i += 1; continue; }
      if (ch === '\n') { endRow(); line += 1; startLine = line; i += 1; continue; }
      cur += ch; i += 1;
    }
    if (cur !== '' || row.length || quoted) endRow();
    return { rows: rows, lines: lines };
  };
  C.parse = function (text, delim) { return C.parseRows(text, delim).rows; };

  // Picks tab, semicolon, or comma from one line, ignoring text inside quotes. Tab wins if present.
  C.detectDelimiter = function (line) {
    var counts = { '\t': 0, ';': 0, ',': 0 }, inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && counts[ch] !== undefined) counts[ch] += 1;
    }
    if (counts['\t']) return '\t';
    return counts[';'] > counts[','] ? ';' : ',';
  };
})(globalThis.FH = globalThis.FH || {});
