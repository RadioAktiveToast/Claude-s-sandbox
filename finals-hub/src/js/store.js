// The one shared data store. Everything the app saves lives under one localStorage key
// (FH.config.STORAGE_KEY = 'finalsHub.v1') as one JSON object. All tabs read and change FH.state
// and then call FH.store.save().
//
// STORED DATA SHAPE (version 1). Times are milliseconds since 1970 (Date.now()); days are local
// 'YYYY-MM-DD' strings. A "topic" is a guide topic id from src/data/topics.json for the class
// (for example "S1.1") or free text typed by the student; use FH.util.topicLabel to show it.
//
// {
//   app: 'finals-hub',            // marks the file as ours on import
//   version: 1,
//
//   settings: {
//     theme: 'system' | 'light' | 'dark',
//     causes: [string],           // editable cause list for error entries
//     criteria: {                 // editable criteria lists, practice-heavy classes only
//       'eng-lit-hl': [{ id, name, max, unverified }],   // id is a stable key such as 'P1-A'
//       'ds-sl':      [{ id, name, max, unverified }]
//     },
//     rubrics: { 'eng-lit-hl': string, 'ds-sl': string },  // pasted school rubric, '' if none
//     mockEndDate: 'YYYY-MM-DD',  // last day of the January mocks (phase 1 ends here)
//     cardMinutes: 15 | 20        // daily card session timer
//   },
//
//   meta: {
//     createdAt: ms,
//     lastExportAt: ms | null,    // last JSON export, for the "days since last export" warning
//     tab: 'log' | 'cards' | 'weak' | 'practice',   // tab to reopen
//     logClassId: classId,        // class last chosen on the Log tab
//     lastSource: string,         // source of the last error entry (prefilled next time)
//     lastTopic: { classId: topic },                // topic of the last error entry per class
//     cardsDoneOn: 'YYYY-MM-DD' | null,             // day the last card session reached "Done for today"
//     weakClassId: classId,       // class shown on the Weak spots tab
//     practiceClassId: classId,   // class shown on the Practice tab (a practice-heavy class)
//     activePracticeId: id | null,   // the unfinished practice session, restored after a reload
//     nextTarget: { classId: criterionId }   // next target criterion saved at the end of a session
//   },
//
//   errors: [{                    // review-heavy log entries ("Mark and log")
//     id, classId, topic,
//     source,                     // one of FH.config.sources; 'Claude-written practice' is flagged
//     questionRef,                // for example '2023 May P2 Q4b'
//     marksLost,                  // whole number, 1 or more
//     cause,                      // one of settings.causes at the time of entry
//     fix,                        // one line
//     cardQ, cardA,               // optional flashcard text, '' if none
//     cardId,                     // id of the card made from this entry, or null
//     createdAt,
//     resolved,                   // true once a redo was marked fixed
//     resolvedAt,                 // ms or null
//     redos: [{ at: ms, result: 'fixed' | 'still wrong' }]   // every redo attempt; redo count = length
//   }],
//
//   rewrites: [{                  // practice-heavy log entries (rewrite log)
//     id, classId,
//     promptId,                   // bank item id or free text
//     criterionId,                // target criterion, an id from settings.criteria[classId]
//     scoredLowest,               // what scored lowest
//     changed,                    // what I changed in the rewrite
//     status,                     // one of FH.config.rewriteStatuses
//     createdAt,
//     sessionId                   // id of the practice session it belongs to, or null
//   }],
//
//   cards: [{
//     id, classId, topic,         // a deck is one class plus one topic
//     type,                       // 'basic' | 'cloze' | 'example' | 'quote'
//     fields,                     // basic:   { q, a }
//                                 // cloze:   { text, extra }   text uses Anki's {{c1::answer}} syntax
//                                 // example: { claim, evidence, url, accessed }   (Digital Societies)
//                                 // quote:   { work, moment, quote, note }        (English Paper 2 texts)
//     createdAt,
//     fromErrorId,                // id of the error entry it was made from, or null
//     // Scheduling (see scheduler.js):
//     step,                       // index into the interval ladder, null for a new card
//     due,                        // ms when it is next due
//     lapses,                     // Again presses after the card had been answered Good or Easy
//     reviews,                    // all answers
//     agains,                     // all Again presses
//     passed,                     // true once answered Good or Easy
//     relearn,                    // true while waiting 10 minutes after Again
//     lastReviewed,               // ms or null
//     reviewDays: ['YYYY-MM-DD']  // distinct days with at least one answer (for times revisited)
//   }],
//
//   practiceSessions: [],         // one object per practice session; its shape is described at the top of practice-logic.js
//   bankUsed: [],                 // used prompt bank item ids (an item is used the moment its text is shown)
//   handIns: []                   // ms timestamps of times a full piece was handed to the teacher
// }
//
// Unknown top-level keys are kept on load and import, so a later version can add data safely.
(function (FH) {
  'use strict';
  var St = FH.store = {};
  var cfg = FH.config;

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  St.defaults = function (now) {
    return {
      app: 'finals-hub',
      version: 1,
      settings: {
        theme: 'system',
        causes: cfg.defaultCauses.slice(),
        criteria: clone(cfg.defaultCriteria),
        rubrics: { 'eng-lit-hl': '', 'ds-sl': '' },
        mockEndDate: cfg.defaultMockEnd,
        cardMinutes: 20
      },
      meta: { createdAt: now, lastExportAt: null, tab: 'log', logClassId: cfg.classes[0].id,
        lastSource: cfg.sources[0], lastTopic: {}, cardsDoneOn: null,
        weakClassId: cfg.classes[0].id, practiceClassId: 'eng-lit-hl', activePracticeId: null, nextTarget: {} },
      errors: [],
      rewrites: [],
      cards: [],
      practiceSessions: [],
      bankUsed: [],
      handIns: []
    };
  };

  // Fills in anything missing so old or partial data still works. Keeps every key it is given.
  St.normalize = function (data, now) {
    var d = St.defaults(now);
    var out = Object.assign({}, d, data);
    out.settings = Object.assign({}, d.settings, data.settings);
    out.settings.criteria = Object.assign({}, d.settings.criteria, out.settings.criteria);
    out.settings.rubrics = Object.assign({}, d.settings.rubrics, out.settings.rubrics);
    out.meta = Object.assign({}, d.meta, data.meta);
    ['errors', 'rewrites', 'cards', 'practiceSessions', 'bankUsed', 'handIns'].forEach(function (k) {
      if (!Array.isArray(out[k])) out[k] = [];
    });
    return out;
  };

  St.VERSION = 1;
  St.MAX_IMPORT_BYTES = 10 * 1024 * 1024;
  St.SAVE_FAILED = 'Not saved: browser storage is full or blocked. Export a backup now.';
  St.CONFLICT = 'Another tab changed your data. It was reloaded; please repeat your last change if it is missing.';
  St.BLOCKED = 'Your data will be lost when you close this tab. Browser storage is blocked, so the app is running in memory only.';
  St.BEFORE_IMPORT = cfg.STORAGE_KEY + '.beforeImport';

  function revOf(raw) {
    try { var d = JSON.parse(raw); return d && d.meta && typeof d.meta.rev === 'number' ? d.meta.rev : 0; } catch (e) { return 0; }
  }

  // Reads the store from a Storage object (null when the browser blocks storage: the app then runs
  // in memory and says so). A missing key gives a fresh store. Unreadable data is copied to
  // '<key>.corrupt' (so nothing is silently lost) and St.loadError is set.
  St.load = function (storage, now) {
    St.blocked = !storage;
    St.storage = storage || { getItem: function () { return null; }, setItem: function () { throw new Error('blocked'); }, removeItem: function () {} };
    St.loadError = St.blocked ? 'Browser storage is blocked in this browser.' : null;
    St.saveError = null; St.conflict = false; St.loadedRev = 0;
    var raw = null;
    try { raw = St.storage.getItem(cfg.STORAGE_KEY); } catch (e) { St.blocked = true; St.loadError = 'Browser storage is not available. Nothing can be saved in this browser.'; }
    if (raw) {
      try {
        var data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
        FH.state = St.normalize(data, now);
        St.loadedRev = typeof FH.state.meta.rev === 'number' ? FH.state.meta.rev : 0;
        FH.state.meta.rev = St.loadedRev;
        return FH.state;
      } catch (e2) {
        try { St.storage.setItem(cfg.STORAGE_KEY + '.corrupt', raw); } catch (e3) { /* nothing more to do */ }
        St.loadError = 'Saved data could not be read, so the app started empty. Import your last JSON export.';
      }
    }
    FH.state = St.defaults(now);
    return FH.state;
  };

  // Replaces FH.state with what is stored now (after another tab changed it).
  St.reload = function (now) {
    var raw = null;
    try { raw = St.storage.getItem(cfg.STORAGE_KEY); } catch (e) { return false; }
    if (!raw) return false;
    try {
      var state = St.normalize(JSON.parse(raw), now);
      state.meta.rev = typeof state.meta.rev === 'number' ? state.meta.rev : 0;
      FH.state = state; St.loadedRev = state.meta.rev;
      return true;
    } catch (e) { return false; }
  };

  // Writes FH.state. Returns true only when the data really is stored. False means one of:
  //   St.conflict: another tab saved since this tab loaded; the stored data was loaded instead and nothing was written.
  //   St.saveError: the browser refused (full, blocked, throws); nothing was written.
  St.save = function () {
    St.lastOk = St.save1();
    return St.lastOk;
  };
  St.save1 = function () {
    St.conflict = false;
    if (St.blocked) { St.saveError = St.SAVE_FAILED; return false; }
    try {
      var current = St.storage.getItem(cfg.STORAGE_KEY);
      if (current !== null && revOf(current) !== St.loadedRev) {
        St.conflict = true; St.reload(Date.now()); St.saveError = null;
        return false;
      }
      var next = St.loadedRev + 1, old = FH.state.meta.rev;
      FH.state.meta.rev = next;
      try { St.storage.setItem(cfg.STORAGE_KEY, JSON.stringify(FH.state)); } catch (e) { FH.state.meta.rev = old; throw e; }
      St.loadedRev = next;
      St.saveError = null;
      return true;
    } catch (e) {
      St.saveError = St.SAVE_FAILED;
      return false;
    }
  };

  // JSON export: the whole store, pretty printed. Records the export time first so the file and
  // the store are identical.
  St.exportJson = function (now) {
    FH.state.meta.lastExportAt = now;
    St.save();
    return JSON.stringify(FH.state, null, 2);
  };

  // ----- import -----
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function isStr(x) { return typeof x === 'string'; }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function knownClass(id) { return !!FH.classById(id); }

  // Checks the shape of an exported file. Throws an Error with a plain message; changes nothing.
  St.validate = function (data) {
    if (!isObj(data) || data.app !== 'finals-hub') throw new Error('This file is not a finals-hub export.');
    if (data.version === undefined) throw new Error('This file has no version number, so it cannot be checked. It was not imported.');
    if (!isNum(data.version) || data.version < 1) throw new Error('This file has an invalid version number. It was not imported.');
    if (data.version > St.VERSION) throw new Error('This file was made by a newer version of the app (version ' + data.version + '). It was not imported.');
    ['errors', 'cards', 'rewrites'].forEach(function (k) {
      if (!Array.isArray(data[k])) throw new Error('This export is missing its ' + k + ' list. It was not imported.');
    });
    ['practiceSessions', 'bankUsed', 'handIns'].forEach(function (k) {
      if (data[k] !== undefined && !Array.isArray(data[k])) throw new Error('The ' + k + ' list in this file is not a list. It was not imported.');
    });
    function bad(what, i) { throw new Error('Entry ' + (i + 1) + ' in ' + what + ' is damaged. The file was not imported.'); }
    data.errors.forEach(function (e, i) {
      if (!isObj(e) || !isStr(e.id) || !knownClass(e.classId) || !isStr(e.topic) || !isNum(e.marksLost) || !isStr(e.cause) ||
        !isNum(e.createdAt) || !Array.isArray(e.redos)) bad('errors', i);
    });
    data.rewrites.forEach(function (r, i) {
      if (!isObj(r) || !isStr(r.id) || !knownClass(r.classId) || !isStr(r.criterionId) || !isNum(r.createdAt)) bad('rewrites', i);
    });
    var types = cfg.cardTypes.map(function (t) { return t.id; });
    data.cards.forEach(function (c, i) {
      if (!isObj(c) || !isStr(c.id) || !knownClass(c.classId) || !isStr(c.topic) || types.indexOf(c.type) < 0 || !isObj(c.fields) ||
        !isNum(c.due) || !isNum(c.reviews) || !isNum(c.agains) || !isNum(c.lapses) || !(c.step === null || isNum(c.step))) bad('cards', i);
    });
    (data.practiceSessions || []).forEach(function (s, i) {
      if (!isObj(s) || !isStr(s.id) || (s.classId !== undefined && !knownClass(s.classId))) bad('practiceSessions', i);
    });
    (data.bankUsed || []).forEach(function (x, i) { if (!isStr(x)) bad('bankUsed', i); });
    (data.handIns || []).forEach(function (x, i) { if (!isNum(x)) bad('handIns', i); });
    if (data.settings !== undefined) {
      var st = data.settings;
      if (!isObj(st)) throw new Error('The settings in this file are damaged. It was not imported.');
      if (st.causes !== undefined && !(Array.isArray(st.causes) && st.causes.length && st.causes.every(isStr))) throw new Error('The cause list in this file is damaged. It was not imported.');
      if (st.theme !== undefined && ['system', 'light', 'dark'].indexOf(st.theme) < 0) throw new Error('The theme in this file is not known. It was not imported.');
      if (st.cardMinutes !== undefined && cfg.cardMinuteChoices.indexOf(st.cardMinutes) < 0) throw new Error('The card timer in this file is not known. It was not imported.');
      if (st.mockEndDate !== undefined && !(isStr(st.mockEndDate) && /^\d{4}-\d\d-\d\d$/.test(st.mockEndDate))) throw new Error('The mock end date in this file is damaged. It was not imported.');
      if (st.rubrics !== undefined && !(isObj(st.rubrics) && Object.keys(st.rubrics).every(function (k) { return isStr(st.rubrics[k]); }))) throw new Error('The rubrics in this file are damaged. It was not imported.');
      if (st.criteria !== undefined) {
        if (!isObj(st.criteria)) throw new Error('The criteria lists in this file are damaged. It was not imported.');
        Object.keys(st.criteria).forEach(function (k) {
          var l = st.criteria[k];
          if (!knownClass(k) || !Array.isArray(l) || !l.length || !l.every(function (c) { return isObj(c) && isStr(c.id) && isStr(c.name) && isNum(c.max) && c.max > 0; })) {
            throw new Error('The criteria list for ' + k + ' in this file is damaged. It was not imported.');
          }
        });
      }
    }
    if (data.meta !== undefined) {
      var m = data.meta;
      if (!isObj(m)) throw new Error('The meta data in this file is damaged. It was not imported.');
      ['logClassId', 'weakClassId', 'practiceClassId'].forEach(function (k) {
        if (m[k] !== undefined && !knownClass(m[k])) throw new Error('The saved class "' + m[k] + '" is not one of your classes. It was not imported.');
      });
      if (m.tab !== undefined && cfg.tabOrder.indexOf(m.tab) < 0) throw new Error('The saved tab in this file is not known. It was not imported.');
      if (m.lastTopic !== undefined && !isObj(m.lastTopic)) throw new Error('The meta data in this file is damaged. It was not imported.');
      if (m.nextTarget !== undefined && !isObj(m.nextTarget)) throw new Error('The meta data in this file is damaged. It was not imported.');
    }
    return true;
  };

  // JSON import: replaces the whole store. Everything is checked before anything is written. The
  // previous store is kept under '<key>.beforeImport' so St.undoImport can restore it. Throws an Error
  // with a plain message and leaves the current data alone if anything fails.
  St.importJson = function (text, now) {
    if (typeof text !== 'string' || text.length > St.MAX_IMPORT_BYTES) throw new Error('This file is too large to be a finals-hub export (limit ' + Math.round(St.MAX_IMPORT_BYTES / 1048576) + ' MB). It was not imported.');
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not valid JSON.'); }
    St.validate(data);
    var next = St.normalize(data, now);
    if (St.blocked) { FH.state = next; return FH.state; }   // memory only: nothing to protect or to write
    var previous = null;
    try { previous = St.storage.getItem(cfg.STORAGE_KEY); } catch (e1) { previous = null; }
    var rev = previous === null ? 0 : revOf(previous);
    next.meta.rev = rev + 1;
    try {
      if (previous !== null) St.storage.setItem(St.BEFORE_IMPORT, previous);
      St.storage.setItem(cfg.STORAGE_KEY, JSON.stringify(next));
    } catch (e2) {
      try { if (previous !== null) St.storage.setItem(cfg.STORAGE_KEY, previous); } catch (e3) { /* nothing more to do */ }
      throw new Error('The file is valid but browser storage is full or blocked, so it was not imported. Your data is unchanged.');
    }
    FH.state = next; St.loadedRev = next.meta.rev; St.saveError = null;
    return FH.state;
  };

  St.hasUndoImport = function () {
    try { return !!St.storage.getItem(St.BEFORE_IMPORT); } catch (e) { return false; }
  };

  // Puts back the store that was there before the last import.
  St.undoImport = function (now) {
    var raw = St.storage.getItem(St.BEFORE_IMPORT);
    if (!raw) throw new Error('There is no import to undo.');
    var data = JSON.parse(raw), cur = St.storage.getItem(cfg.STORAGE_KEY);
    var state = St.normalize(data, now);
    state.meta.rev = (cur === null ? 0 : revOf(cur)) + 1;
    try { St.storage.setItem(cfg.STORAGE_KEY, JSON.stringify(state)); } catch (e) { throw new Error('Browser storage is full or blocked, so the import could not be undone.'); }
    St.storage.removeItem(St.BEFORE_IMPORT);
    FH.state = state; St.loadedRev = state.meta.rev;
    return state;
  };

  St.daysSinceExport = function (state, now) {
    return state.meta.lastExportAt ? FH.util.daysBetween(state.meta.lastExportAt, now) : null;
  };

  // Criteria lists are edited as text, one per line: "id | name | max" with an optional "| unverified".
  St.formatCriteria = function (list) {
    return list.map(function (c) {
      return c.id + ' | ' + c.name + ' | ' + c.max + (c.unverified ? ' | unverified' : '');
    }).join('\n');
  };
  St.parseCriteria = function (text) {
    var out = [], seen = {};
    String(text).split('\n').forEach(function (line, i) {
      if (!line.trim()) return;
      var p = line.split('|').map(function (s) { return s.trim(); });
      var max = Number(p[2]);
      if (p.length < 3 || !p[0] || !p[1] || !(max > 0)) {
        throw new Error('Criteria line ' + (i + 1) + ' should look like: id | name | max');
      }
      if (seen[p[0]]) throw new Error('Criteria line ' + (i + 1) + ' repeats the id ' + p[0] + '.');
      seen[p[0]] = true;
      out.push({ id: p[0], name: p[1], max: max, unverified: /^unverified$/i.test(p[3] || '') });
    });
    return out;
  };

  // CSV backups (for spreadsheets; the JSON export is the full backup). Each returns CSV text.
  function iso(ms) { return ms ? new Date(ms).toISOString() : ''; }
  function className(id) { var c = FH.classById(id); return c ? c.label : id; }

  St.errorsCsv = function (state) {
    var rows = [['id', 'class', 'topic', 'source', 'question', 'marks_lost', 'cause', 'fix', 'card_question',
      'card_answer', 'created', 'resolved', 'resolved_at', 'redo_count']];
    state.errors.forEach(function (e) {
      rows.push([e.id, className(e.classId), FH.util.topicLabel(e.classId, e.topic), e.source, e.questionRef,
        e.marksLost, e.cause, e.fix, e.cardQ, e.cardA, iso(e.createdAt), e.resolved ? 'yes' : 'no',
        iso(e.resolvedAt), e.redos.length]);
    });
    return FH.csv.write(rows);
  };
  St.rewritesCsv = function (state) {
    var rows = [['id', 'class', 'prompt_id', 'target_criterion', 'scored_lowest', 'changed', 'status', 'created']];
    state.rewrites.forEach(function (r) {
      rows.push([r.id, className(r.classId), r.promptId, r.criterionId, r.scoredLowest, r.changed, r.status,
        iso(r.createdAt)]);
    });
    return FH.csv.write(rows);
  };
  St.cardsCsv = function (state) {
    var rows = [['id', 'class', 'topic', 'type', 'front', 'back', 'interval_days', 'due', 'reviews', 'agains',
      'lapses', 'created']];
    state.cards.forEach(function (c) {
      var f = FH.cards.faces(c);
      rows.push([c.id, className(c.classId), FH.util.topicLabel(c.classId, c.topic), c.type, f.front, f.back,
        c.step === null ? '' : FH.scheduler.LADDER[c.step], iso(c.due), c.reviews, c.agains, c.lapses,
        iso(c.createdAt)]);
    });
    return FH.csv.write(rows);
  };
})(globalThis.FH = globalThis.FH || {});
