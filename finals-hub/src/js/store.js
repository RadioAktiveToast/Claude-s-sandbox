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

  // Reads the store from a Storage object. A missing key gives a fresh store. Unreadable data is
  // copied to '<key>.corrupt' (so nothing is silently lost) and St.loadError is set.
  St.load = function (storage, now) {
    St.storage = storage;
    St.loadError = null;
    var raw = null;
    try { raw = storage.getItem(cfg.STORAGE_KEY); } catch (e) { St.loadError = 'Browser storage is not available. Nothing can be saved in this browser.'; }
    if (raw) {
      try {
        var data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
        FH.state = St.normalize(data, now);
        return FH.state;
      } catch (e2) {
        try { storage.setItem(cfg.STORAGE_KEY + '.corrupt', raw); } catch (e3) { /* nothing more to do */ }
        St.loadError = 'Saved data could not be read, so the app started empty. Import your last JSON export.';
      }
    }
    FH.state = St.defaults(now);
    return FH.state;
  };

  // Writes FH.state. Returns false (and sets St.saveError) if the browser refuses, for example when full.
  St.save = function () {
    try {
      St.storage.setItem(cfg.STORAGE_KEY, JSON.stringify(FH.state));
      St.saveError = null;
      return true;
    } catch (e) {
      St.saveError = 'Could not save to browser storage. Export a JSON backup now.';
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

  // JSON import: replaces the whole store. Throws an Error with a plain message if the text is not
  // a finals-hub export.
  St.importJson = function (text, now) {
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not valid JSON.'); }
    if (!data || typeof data !== 'object' || data.app !== 'finals-hub') {
      throw new Error('This file is not a finals-hub export.');
    }
    if (!Array.isArray(data.errors) || !Array.isArray(data.cards) || !Array.isArray(data.rewrites)) {
      throw new Error('This export is missing its log or card lists.');
    }
    FH.state = St.normalize(data, now);
    St.save();
    return FH.state;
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
