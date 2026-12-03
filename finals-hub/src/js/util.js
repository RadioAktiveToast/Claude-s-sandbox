// Small pure helpers: dates, ids, HTML escaping, topic lookup. No DOM access.
(function (FH) {
  'use strict';
  var U = FH.util = {};
  var DAY = 86400000;
  var idCounter = 0;

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  // Local calendar day of a timestamp, as 'YYYY-MM-DD'.
  U.dayStr = function (ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  };
  U.dayStart = function (ms) { var d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  // Start of the local day n days after the day of ms (safe across clock changes).
  U.dayStartPlus = function (ms, n) {
    var d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime();
  };
  // Whole calendar days from a to b.
  U.daysBetween = function (aMs, bMs) { return Math.round((U.dayStart(bMs) - U.dayStart(aMs)) / DAY); };

  U.newId = function (prefix, now) {
    idCounter += 1;
    return prefix + '_' + (now || Date.now()).toString(36) + '_' + idCounter.toString(36) +
      Math.floor(Math.random() * 1296).toString(36);
  };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };

  U.plural = function (n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); };

  // Topics for a class from the researched data (FH.data.topics). SL classes hide "HL only" entries.
  U.topicsFor = function (classId) {
    var entry = FH.data && FH.data.topics && FH.data.topics[classId];
    if (!entry) return [];
    var sl = /-sl$/.test(classId);
    return entry.topics.filter(function (t) { return !(sl && t.level === 'HL only'); });
  };

  // A stored topic is either a guide topic id or free text. This returns the text to show.
  U.topicLabel = function (classId, topic) {
    var entry = FH.data && FH.data.topics && FH.data.topics[classId];
    if (entry) {
      for (var i = 0; i < entry.topics.length; i++) {
        if (entry.topics[i].id === topic) {
          return entry.topics[i].name + (entry.topics[i].verified ? '' : ' (unverified)');
        }
      }
    }
    return topic || 'No topic';
  };
})(globalThis.FH = globalThis.FH || {});
