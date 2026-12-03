// Cards tab logic: card types, the bulk-add parser, Anki text import and export, deck counts.
// Pure; no DOM, no storage.
(function (FH) {
  'use strict';
  var K = FH.cards = {};
  var U = FH.util;

  // Field names per card type, with the label shown on the form. required marks fields that cannot be empty.
  K.FIELDS = {
    basic: [{ key: 'q', label: 'Question', required: true }, { key: 'a', label: 'Answer', required: true }],
    cloze: [{ key: 'text', label: 'Text with the hidden part written as {{c1::answer}}', required: true },
      { key: 'extra', label: 'Extra note for the back (optional)' }],
    example: [{ key: 'claim', label: 'Claim', required: true },
      { key: 'evidence', label: 'Real-world evidence', required: true },
      { key: 'url', label: 'Source URL' }, { key: 'accessed', label: 'Date accessed' }],
    quote: [{ key: 'work', label: 'Text (work and author)', required: true },
      { key: 'moment', label: 'Moment (where it happens)', required: true },
      { key: 'quote', label: 'Quote', required: true },
      { key: 'note', label: 'What it shows (optional)' }]
  };
  var CLOZE = /\{\{c\d+::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

  K.typesFor = function (classId) {
    return FH.config.cardTypes.filter(function (t) { return !t.onlyClass || t.onlyClass === classId; });
  };

  // Builds a new card. Throws an Error with a plain message when something required is missing.
  K.make = function (input, now) {
    var card = Object.assign({ id: U.newId('c', now), createdAt: now, fromErrorId: null }, FH.scheduler.fresh(now));
    return K.applyEdit(card, input);
  };

  // Returns a copy of card with class, topic, type, and fields replaced after checking them.
  K.applyEdit = function (card, input) {
    var topic = String(input.topic || '').trim(), defs = K.FIELDS[input.type], fields = {};
    if (!FH.classById(input.classId)) throw new Error('Choose a class.');
    if (!topic) throw new Error('Choose or type a topic.');
    if (!defs) throw new Error('Choose a card type.');
    if (!K.typesFor(input.classId).some(function (t) { return t.id === input.type; })) {
      throw new Error('This card type is not available for this class.');
    }
    defs.forEach(function (d) {
      fields[d.key] = String((input.fields && input.fields[d.key]) || '').trim();
      if (d.required && !fields[d.key]) throw new Error('Fill in: ' + d.label.split(' (')[0] + '.');
    });
    if (input.type === 'cloze' && !new RegExp(CLOZE.source).test(fields.text)) {
      throw new Error('A cloze card needs at least one hidden part written as {{c1::answer}}.');
    }
    return Object.assign({}, card, { classId: input.classId, topic: topic, type: input.type, fields: fields });
  };

  // Plain text for the two sides of a card.
  K.faces = function (card) {
    var f = card.fields || {};
    if (card.type === 'cloze') {
      return {
        front: f.text.replace(CLOZE, function (m, ans, hint) { return '[' + (hint || '...') + ']'; }),
        back: f.text.replace(CLOZE, '$1') + (f.extra ? '\n\n' + f.extra : '')
      };
    }
    if (card.type === 'example') {
      return {
        front: 'Give a real-world example for this claim:\n' + f.claim,
        back: f.evidence + (f.url ? '\nSource: ' + f.url : '') + (f.accessed ? '\nAccessed: ' + f.accessed : '')
      };
    }
    if (card.type === 'quote') {
      return { front: f.work + '\n' + f.moment + '\nWhich quote?', back: f.quote + (f.note ? '\n\n' + f.note : '') };
    }
    return { front: f.q, back: f.a };
  };

  // Bulk add. Reads the rulebook's flashcard format, one card per line: "Q: ... | A: ...".
  // Tolerated around a line: list markers (-, *, 1., 1)), a leading "[" and a trailing "]".
  // Returns { cards: [{ q, a }], skipped: [{ line, text }] }. Blank lines are ignored, not skipped.
  K.parseBulk = function (text) {
    var cards = [], skipped = [];
    String(text).split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim();
      if (!line) return;
      var s = line.replace(/^(?:[-*\u2022]|\d+[.)])\s+/, '').replace(/^\[\s*/, '').replace(/\s*\]$/, '');
      var m = /^Q\s*:\s*([\s\S]*?)\s*\|\s*A\s*:\s*([\s\S]*)$/i.exec(s);
      if (m && m[1].trim() && m[2].trim()) cards.push({ q: m[1].trim(), a: m[2].trim() });
      else skipped.push({ line: i + 1, text: line, reason: 'it is not in the form Q: question | A: answer, or the question or answer is empty' });
    });
    return { cards: cards, skipped: skipped };
  };

  // Anki text format. One card per line: front, back, tags, separated by tabs. Class and topic travel
  // as the tags "class::<class id>" and "topic::<topic>". Anki separates tags with spaces, so in a topic a
  // space becomes "_", and a real "_" or "\" gets a backslash in front ("\_", "\\"); import undoes this exactly.
  // Cloze cards keep Anki's {{c1::...}} syntax in the front field.
  // Example and quote cards are exported as plain front and back text.
  function encodeTopic(t) { return String(t).trim().replace(/[\\_]/g, '\\$&').replace(/\s+/g, '_'); }
  function decodeTopic(t) {
    var out = '';
    for (var i = 0; i < t.length; i++) {
      if (t[i] === '\\' && i + 1 < t.length) { out += t[i + 1]; i += 1; }
      else out += t[i] === '_' ? ' ' : t[i];
    }
    return out;
  }
  function tagFor(card) { return 'class::' + card.classId + ' topic::' + encodeTopic(card.topic); }
  // The two text sides a card has in an Anki file.
  function ankiSides(c) {
    if (c.type === 'cloze') return [c.fields.text, c.fields.extra || ''];
    var f = K.faces(c);
    return [c.type === 'example' ? c.fields.claim : f.front, f.back];
  }
  K.toAnki = function (cards) {
    var rows = cards.map(function (c) { return ankiSides(c).concat(tagFor(c)); });
    return '#separator:tab\n#html:false\n#tags column:3\n' + FH.csv.write(rows, '\t');
  };

  // Removes simple HTML: <br> becomes a line break, other tags go, common entities are read.
  function stripHtml(s) {
    return s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^<>]*>/gi, '')
      .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0?39;/g, "'").replace(/&amp;/gi, '&');
  }

  // Reads Anki-style text: tab, semicolon, or comma separated, with quoted fields allowed. A line is a
  // header only in Anki's "#key:value" form ("#separator:..." and "#html:..." are honored); any other line
  // starting with # is a card. HTML is stripped unless the file says "#html:false". fallback = { classId,
  // topic } is used when a line has no class or topic tag. existing = cards already stored: exact
  // duplicates (same class, front, back) of those or of an earlier line are skipped and counted.
  // Returns { cards, skipped: [{ line, text, reason }], duplicates }.
  K.fromAnki = function (text, fallback, now, existing) {
    var named = { tab: '\t', semicolon: ';', comma: ',', pipe: '|', space: ' ' };
    var delim = null, html = true, body = [];
    String(text).replace(/^﻿/, '').split(/\r?\n/).forEach(function (line) {
      var m = /^#([A-Za-z][A-Za-z ]*):(.*)$/.exec(line);
      if (m) {
        var key = m[1].trim().toLowerCase(), val = m[2].trim();
        if (key === 'separator') delim = named[val.toLowerCase()] || val;
        if (key === 'html') html = val.toLowerCase() !== 'false';
        body.push('');   // keeps line numbers true
      } else body.push(line);
    });
    var first = body.find(function (l) { return /[\t;,]/.test(l); }) || '';
    var parsed = FH.csv.parseRows(body.join('\n'), delim || FH.csv.detectDelimiter(first));
    var cards = [], skipped = [], duplicates = 0, seen = {};
    function key(c, f, b) { return [c, f, b].join('\u0000'); }
    (existing || []).forEach(function (c) { var s = ankiSides(c); seen[key(c.classId, s[0], s[1])] = true; });
    parsed.rows.forEach(function (r, i) {
      var lineNo = parsed.lines[i];
      if (r.length < 2) { skipped.push({ line: lineNo, text: r.join(' | '), reason: 'only one column was found (a front and a back are needed)' }); return; }
      var front = clean(r[0], html), back = clean(r[1], html), tags = String(r[2] || '').split(/\s+/);
      var classId = fallback.classId, topic = fallback.topic, isCloze = new RegExp(CLOZE.source).test(front);
      tags.forEach(function (t) {
        if (t.indexOf('class::') === 0 && FH.classById(t.slice(7))) classId = t.slice(7);
        if (t.indexOf('topic::') === 0 && t.length > 7) topic = decodeTopic(t.slice(7));
      });
      var card;
      try {
        card = K.make({ classId: classId, topic: topic, type: isCloze ? 'cloze' : 'basic',
          fields: isCloze ? { text: front, extra: back } : { q: front, a: back } }, now);
      } catch (e) {
        skipped.push({ line: lineNo, text: r.join(' | '), reason: e.message.replace(/\.$/, '') });
        return;
      }
      var k = key(classId, front, back);
      if (seen[k]) { duplicates += 1; return; }
      seen[k] = true;
      cards.push(card);
    });
    return { cards: cards, skipped: skipped, duplicates: duplicates };
  };
  function clean(s, html) { s = String(s || ''); return (html ? stripHtml(s) : s).trim(); }

  // Counts for the deck list: { classId: { total, due, leeches, topics: { topic: { total, due, leeches } } } }.
  K.summary = function (cards, now) {
    var out = {};
    FH.config.classes.forEach(function (c) { out[c.id] = { total: 0, due: 0, leeches: 0, topics: {} }; });
    cards.forEach(function (c) {
      var cls = out[c.classId];
      if (!cls) return;
      var t = cls.topics[c.topic] || (cls.topics[c.topic] = { total: 0, due: 0, leeches: 0 });
      var due = FH.scheduler.isDue(c, now) ? 1 : 0, leech = FH.scheduler.isLeech(c) ? 1 : 0;
      cls.total += 1; t.total += 1; cls.due += due; t.due += due; cls.leeches += leech; t.leeches += leech;
    });
    return out;
  };

  // Cards in a session scope. scope = { classId, topic }; either may be null for "all".
  K.inScope = function (cards, scope) {
    return cards.filter(function (c) {
      return (!scope.classId || c.classId === scope.classId) && (scope.topic == null || c.topic === scope.topic);
    });
  };
})(globalThis.FH = globalThis.FH || {});
