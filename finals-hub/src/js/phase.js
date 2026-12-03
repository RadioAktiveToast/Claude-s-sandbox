// Study phase for a class on a date (rulebook Section 3). Pure. Dates are 'YYYY-MM-DD' strings.
(function (FH) {
  'use strict';

  // 1 Build: up to and including the day the mocks end.
  // 2 Strengthen: after the mocks until the day before the class's Phase 3 start.
  // 3 Final: from the class's Phase 3 start until the day before the exam period.
  // 4 Exam period: from 2027-04-27 on (also returned after the last exam).
  FH.phaseFor = function (classId, day, mockEndDate) {
    var c = FH.config;
    var mockEnd = mockEndDate || c.defaultMockEnd;
    if (day >= c.examPeriod.start) return 4;
    if (day >= c.phase3Start[classId]) return 3;
    if (day > mockEnd) return 2;
    return 1;
  };

  // Exam rows for one class, in date order.
  FH.examsFor = function (classId) {
    return FH.config.exams.filter(function (e) { return e.classId === classId; });
  };
})(globalThis.FH = globalThis.FH || {});
