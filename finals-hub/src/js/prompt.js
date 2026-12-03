// The marking prompt builder and the paste-back parser. Pure; no DOM, no network. Everything the
// prompt contains is passed in or read from FH.data, so building it can never make a request.
(function (FH) {
  'use strict';
  var PR = FH.prompt = {};
  var U = FH.util;

  // ----- building the prompt -----

  function sourceLine(classId) {
    var a = FH.data && FH.data.assessment && FH.data.assessment[classId];
    if (!a) return 'No source recorded.';
    return a.guide.title + ', ' + a.guide.url + ', accessed ' + a.guide.accessed + '. ' +
      'The official file was not opened directly when this summary was written; it was matched to search extracts of ibo.org documents' +
      (a.guide.verified ? '.' : ' (guide itself unverified).');
  }

  // The criteria text: the school rubric first when there is one, otherwise the built-in summary.
  PR.criteriaBlock = function (classId, criteria, rubric) {
    var cls = FH.classById(classId);
    if (rubric && rubric.trim()) {
      return 'CRITERIA SOURCE 1 (school rubric, pasted by me; it comes first and replaces the built-in summary)\n' + rubric.trim();
    }
    var lines = ['CRITERIA (built-in summary for ' + cls.label + '; no school rubric was pasted)',
      'Source: ' + sourceLine(classId)];
    var note = FH.config.criteriaNotes[classId];
    if (note) lines.push('Note: ' + note);
    criteria.forEach(function (c) {
      lines.push('- ' + c.id + ' ' + c.name + ' (max ' + c.max + ')' + (c.unverified ? ' [unverified]' : ' [source above]'));
    });
    lines.push('If you cannot confirm these from official documents, say so and mark from the descriptors you can confirm.');
    return lines.join('\n');
  };

  function passageBlock(item, n, total) {
    var head = (total > 1 ? 'Text ' + n + ' of ' + total + ': ' : '') + item.id + ' - ' + item.title;
    if (item.kind === 'case') {
      var out = [head + ' (Claude-written practice set, not an official IB question)'];
      item.sources.forEach(function (s) {
        out.push(s.label + (s.notice ? ' (' + s.notice + ')' : s.attribution ? ' (' + s.attribution + ')' : '') + ':\n' + s.text);
      });
      return out.join('\n');
    }
    return head + '\n' + item.author + ' (' + item.authorBorn + ' to ' + item.authorDied + '), ' + item.workTitle + '. ' + item.excerptNote + '\n\n' + item.text;
  }

  function questionBlock(item, n, total) {
    var prefix = total > 1 ? 'Text ' + n + ' (' + item.id + '), ' : '';
    if (item.kind === 'case') {
      return item.questions.map(function (q) {
        return prefix + 'Question ' + q.label + ' [' + q.commandTerm + '] (' + q.marks + ' marks): ' + q.text;
      }).join('\n');
    }
    return item.guidingQuestions.map(function (q, i) { return prefix + 'Guiding question ' + (i + 1) + ': ' + q; }).join('\n');
  }

  function paperName(session) {
    var k = FH.practice.kind(session.kind);
    return k.label + (session.mode === 'full' ? ', full timed paper of ' + FH.practice.writeMinutes(session) + ' minutes'
      : ', timed chunk of ' + session.writeMinutes + ' minutes');
  }

  // input: { state, session, bank, markerSkill, rubric (optional override) }
  PR.build = function (input) {
    var state = input.state, s = input.session, bank = input.bank;
    var cls = FH.classById(s.classId), items = s.itemIds.map(function (id) { return FH.practice.itemById(bank, id); });
    var criteria = FH.practice.criteriaFor(state, s.classId, s.kind);
    var rubric = input.rubric !== undefined ? input.rubric : (state.settings.rubrics[s.classId] || (FH.data.rubrics && FH.data.rubrics[s.classId]) || '');
    var target = criteria.filter(function (c) { return c.id === s.targetId; })[0];
    var minutes = s.usedMs !== null && s.usedMs !== undefined ? Math.max(1, Math.round(s.usedMs / 60000)) : '(not recorded)';
    var parts = [];

    parts.push('MARKING REQUEST\nPlease mark my timed practice writing as an IB examiner would, using the marking procedure below exactly. ' +
      'This is practice writing, not an official IB paper. I marked myself first, and my self-scores are below.');
    parts.push('MARKING PROCEDURE (follow it exactly)\n' + input.markerSkill);
    parts.push(PR.criteriaBlock(s.classId, criteria, rubric));
    parts.push('CLASS AND PAPER\nClass: ' + cls.label + '\nPaper: ' + paperName(s) + '\nPrompt id: ' + s.itemIds.join(', '));
    parts.push((items[0].kind === 'case' ? 'STIMULUS' : 'PASSAGE') + (items.length > 1 ? 'S' : '') + '\n' +
      items.map(function (it, i) { return passageBlock(it, i + 1, items.length); }).join('\n\n'));
    parts.push('QUESTIONS (Claude-written, not official IB questions)\n' +
      items.map(function (it, i) { return questionBlock(it, i + 1, items.length); }).join('\n'));
    parts.push('TIME TAKEN\n' + minutes + ' minutes');
    parts.push('MY ANSWER\n' + items.map(function (it, i) {
      var text = (s.answers && s.answers[it.id]) || '';
      return (items.length > 1 ? 'Answer for text ' + (i + 1) + ' (' + it.id + '):\n' : '') + (text.trim() ? text : '(no answer written)');
    }).join('\n\n'));
    parts.push('MY SELF-SCORES\n' + s.results.map(function (r) {
      var c = criteria.filter(function (x) { return x.id === r.criterionId; })[0];
      return (items.length > 1 ? 'Text ' + (s.itemIds.indexOf(r.itemId) + 1) + ' (' + r.itemId + ') ' : '') + r.criterionId + ' ' + (c ? c.name : '') + ': ' + r.self + '/' + r.max;
    }).join('\n'));
    parts.push('TARGET CRITERION\nTarget criterion: ' + (target ? target.id + ' ' + target.name : s.targetId || 'none chosen'));
    var labels = criteria.map(function (c) { return c.id; }).join(', ');
    parts.push('REPLY FORMAT\nReply in the exact output format given in the marking procedure (Scores line, the Criterion | You | Me | Gap table, Weakest paragraph, Check your rewrite against, Next target, Log line). ' +
      'Use these criterion labels exactly, written as id and score over max, for example "' + criteria[0].id + ': 3/' + criteria[0].max + '": ' + labels + '.' +
      (items.length > 1 ? ' Give a separate Scores line and table for each text, each starting with a line that names its prompt id (' + s.itemIds.join(', ') + ').' : ''));
    return parts.join('\n\n');
  };

  // ----- reading a pasted reply -----

  function norm(s) {
    return String(s).toLowerCase().replace(/[*_`#>]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  // Names a reply may use for a criterion, longest and most specific first, normalized.
  function aliases(c) {
    var out = [norm(c.id), norm(c.name)];
    var tail = c.name.replace(/^Paper\s+\d+\s+/i, '');
    out.push(norm(tail));
    out.push(norm(tail.replace(/,.*$/, '')));
    var m = /^([A-D])\b/.exec(tail);
    if (m) out.push(norm('criterion ' + m[1]));
    var plain = tail.replace(/^[A-D]\s*:\s*/, '');     // "Language", "Understanding and interpretation"
    out.push(norm(plain)); out.push(norm(plain.replace(/,.*$/, '')));
    var q = /^Question\s*(\d+)/i.exec(tail);
    if (q) out.push('q' + q[1]);
    return out.filter(function (a, i) { return a && out.indexOf(a) === i; });
  }

  // Finds the criterion a label names. A match is the alias equal to the label or contained in it as
  // whole words; the longest alias wins. A bare letter ("A") matches an English criterion by its letter.
  PR.matchCriterion = function (label, criteria) {
    var n = ' ' + norm(label) + ' ', best = null, bestLen = 0;
    criteria.forEach(function (c) {
      aliases(c).forEach(function (a) {
        if (n.indexOf(' ' + a + ' ') >= 0 && a.length > bestLen) { best = c; bestLen = a.length; }
      });
    });
    if (!best) {
      var bare = norm(label);
      criteria.forEach(function (c) {
        var tl = c.name.replace(/^Paper\s+\d+\s+/i, '');
        var m = /^([A-D])\b/.exec(tl) || /^part\s*\(([a-z])\)/i.exec(tl);
        if (m && bare === m[1].toLowerCase() && !best) best = c;
      });
    }
    return best;
  };

  var SCORE = /(\d+(?:\.\d+)?)\s*\/\s*(\d+)/g;

  // The Scores section: from the word "Scores" up to the first table row, blank line, or next heading.
  function scoresSection(lines, from) {
    var out = [];
    for (var i = from; i < lines.length; i++) {
      var l = lines[i];
      if (i > from && (!l.trim() || /^\s*\|/.test(l) || /^\s*[*_#>\s]*(Evidence|Weakest|Check your|Next target|Log line)/i.test(l))) break;
      out.push(l);
    }
    return out.join(' ');
  }

  function scoresFrom(text, criteria, warnings) {
    var found = [], last = 0, m;
    SCORE.lastIndex = 0;
    var body = text.replace(/^\s*[*_#>\s]*Scores?\s*[:\-]?\s*/i, '');
    while ((m = SCORE.exec(body)) !== null) {
      var label = body.slice(last, m.index).replace(/^[\s,;:\-|*_(\[]+/, '').replace(/[\s,;:\-=|*_(]+$/, '');
      last = m.index + m[0].length;
      if (/^total\b/i.test(label) || !label) continue;
      var c = PR.matchCriterion(label, criteria);
      if (!c) { warnings.push('Could not match "' + label.slice(0, 40) + '" to a criterion.'); continue; }
      found.push({ criterionId: c.id, exam: Number(m[1]), max: Number(m[2]) });
    }
    return found;
  }

  function tableFrom(lines, criteria) {
    var found = [];
    lines.forEach(function (l) {
      if (l.indexOf('|') < 0) return;
      var cells = l.split('|').map(function (c) { return c.trim(); });
      if (cells[0] === '') cells.shift();
      if (cells.length && cells[cells.length - 1] === '') cells.pop();
      if (cells.length < 3 || /^[-:\s]+$/.test(cells.join(''))) return;
      var c = PR.matchCriterion(cells[0].replace(/[*_`]/g, ''), criteria);
      if (!c) return;
      var nums = cells.slice(1).map(function (x) { var mm = /-?\d+(?:\.\d+)?/.exec(x.replace(/[\u2212\u2013]/g, '-')); return mm ? Number(mm[0]) : null; });
      if (nums.length >= 2 && nums[0] !== null && nums[1] !== null) found.push({ criterionId: c.id, exam: nums[1], max: c.max });
    });
    return found;
  }

  var SCORES_LINE = /^\s*[*_#>\s]*Scores?\b/i;
  var TABLE_HEAD = /^\s*\|\s*\**\s*Criterion/i;

  // Splits a reply into one block of lines per text. Order of tries: lines that name a prompt id (or
  // "Text 1", "Text 2"); else one block per Scores line; else one block per table header; else one block.
  function splitBlocks(lines, itemIds, warnings) {
    if (itemIds.length < 2) return [{ itemIndex: 0, lines: lines }];
    var blocks = [{ itemIndex: 0, lines: [] }], named = 0;
    lines.forEach(function (l) {
      var hit = -1;
      if (!SCORES_LINE.test(l) && !/^\s*\|/.test(l)) {
        itemIds.forEach(function (id, i) { if (new RegExp('\\b' + id + '\\b').test(l)) hit = i; });
        if (hit < 0) { var tm = /^\W*(?:text|passage|poem|paper)\s*([12])\b/i.exec(l); if (tm) hit = Number(tm[1]) - 1; }
      }
      if (hit >= 0 && hit < itemIds.length) { named += 1; blocks.push({ itemIndex: hit, lines: [l] }); }
      else blocks[blocks.length - 1].lines.push(l);
    });
    if (named >= 2) return blocks;
    [SCORES_LINE, TABLE_HEAD].forEach(function (re) {
      if (named >= 2) return;
      var starts = [];
      lines.forEach(function (l, i) { if (re.test(l)) starts.push(i); });
      if (starts.length >= 2) {
        blocks = starts.map(function (st, k) { return { itemIndex: Math.min(k, itemIds.length - 1), lines: lines.slice(st, starts[k + 1] === undefined ? lines.length : starts[k + 1]) }; });
        named = 2;
        warnings.push('The reply did not name the texts, so the first set of scores was read as text 1 and the second as text 2. Check them.');
      }
    });
    if (named < 2) {
      blocks = [{ itemIndex: 0, lines: lines }];
      warnings.push('Only one set of scores was found for ' + itemIds.length + ' texts. It was read as text 1; enter the rest by hand.');
    }
    return blocks;
  }

  // Reads a reply in the marking procedure's output format. criteria: the criteria in scope for the
  // session. itemIds: the session's prompt ids. Returns
  //   { entries: [{ itemId, criterionId, exam, max }], nextTarget: criterionId|null, logLine, warnings: [] }
  PR.parseReply = function (reply, criteria, itemIds) {
    var text = String(reply || '').replace(/\r\n?/g, '\n'), lines = text.split('\n');
    var warnings = [], entries = [];
    splitBlocks(lines, itemIds, warnings).forEach(function (b) {
      var si = -1;
      b.lines.forEach(function (l, i) { if (si < 0 && SCORES_LINE.test(l)) si = i; });
      var fromLine = si >= 0 ? scoresFrom(scoresSection(b.lines, si), criteria, warnings) : [];
      var fromTable = tableFrom(b.lines, criteria);
      var got = {};
      fromLine.forEach(function (e) { if (!got[e.criterionId]) got[e.criterionId] = e; });
      fromTable.forEach(function (e) {
        if (!got[e.criterionId]) got[e.criterionId] = e;
        else if (got[e.criterionId].exam !== e.exam) warnings.push('The Scores line and the table disagree for ' + e.criterionId + '. Check it.');
      });
      Object.keys(got).forEach(function (k) { got[k].blockIndex = b.itemIndex; entries.push(got[k]); });
    });

    entries = entries.map(function (e) {
      var c = criteria.filter(function (x) { return x.id === e.criterionId; })[0];
      if (e.exam > c.max || e.exam < 0) { warnings.push(e.criterionId + ' score ' + e.exam + ' is outside 0 to ' + c.max + ' and was ignored.'); return null; }
      if (e.max && e.max !== c.max) warnings.push(e.criterionId + ' was read as out of ' + e.max + ' but your list says ' + c.max + '.');
      return { itemId: itemIds[e.blockIndex], criterionId: e.criterionId, exam: e.exam, max: c.max };
    }).filter(Boolean);

    var next = null, log = '';
    lines.forEach(function (l) {
      var nm = /^\s*[*_#>\s]*Next target\s*[:\-]\s*(.*)$/i.exec(l);
      if (nm && !next) { var c = PR.matchCriterion(nm[1], criteria); next = c ? c.id : null; }
      var lm = /^\s*[*_#>\s]*Log line\s*[:\-]\s*(.*)$/i.exec(l);
      if (lm && !log) log = lm[1].replace(/[*_`]/g, '').trim();
    });
    return { entries: entries, nextTarget: next, logLine: log, warnings: warnings };
  };
})(globalThis.FH = globalThis.FH || {});
