// Delimited text (CSV, TSV): write and parse with quoted fields. Pure.
(function (FH) {
  'use strict';
  var C = FH.csv = {};

  function field(value, delim) {
    var s = String(value == null ? '' : value);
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

  // Returns an array of rows (arrays of strings). Handles quoted fields, doubled quotes,
  // line breaks inside quotes, and both \n and \r\n line ends. Fully empty lines are dropped.
  C.parse = function (text, delim) {
    delim = delim || ',';
    text = String(text).replace(/^\uFEFF/, '');
    var rows = [], row = [], cur = '', inQuotes = false, quoted = false, i = 0, ch;
    function endField() { row.push(cur); cur = ''; quoted = false; }
    function endRow() {
      endField();
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    }
    while (i < text.length) {
      ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cur += '"'; i += 2; continue; }
          inQuotes = false; i += 1; continue;
        }
        cur += ch; i += 1; continue;
      }
      if (ch === '"' && cur === '' && !quoted) { inQuotes = true; quoted = true; i += 1; continue; }
      if (ch === delim) { endField(); i += 1; continue; }
      if (ch === '\r') { i += 1; continue; }
      if (ch === '\n') { endRow(); i += 1; continue; }
      cur += ch; i += 1;
    }
    if (cur !== '' || row.length || quoted) endRow();
    return rows;
  };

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
