# Verification report: finals-hub (dist matches src; the builder's 123 tests pass)

## Failures

1. HIGH. Save failure reported as success. Make localStorage reject writes (real quota exhaustion reproduced), then save a Log entry. Expected: a lasting failure message. Actual: the failure toast is overwritten by "Entry saved." (tab-log.js:165,173; tab-cards.js:250 "Card saved."). The banner never changes, and the entry is gone after reload.
2. HIGH. Two tabs silently destroy data. Open the file in tabs A and B. A logs an error; B (stale) adds a card. Storage then holds 0 errors, 1 card. A saves again and the card is gone. Every save writes the whole store (store.js St.save), with no `storage` listener or version check.
3. MEDIUM. Import does not validate shape and saves before rendering. Files with `errors:[null]`, an error without `redos`, `settings.causes` as a string, or `meta.logClassId:"nope"` leave the previous data overwritten (no pre-import backup) and the next load shows an empty page with no message. Re-importing a good file recovers, but nothing says so. `version:99` and a missing version are accepted (store.js:181). A 30 MB file shows as imported while storage keeps the old data and later saves fail (see 1). Malformed JSON, arrays and missing lists are refused correctly.
4. MEDIUM. Blocked storage gives a blank app. If reading `window.localStorage` throws (main.js:34, outside the try in St.load), only the header shows, with no message. A throwing getItem is handled.
5. MEDIUM. Prompt and facts contradict the research. The marking prompt cites the English guide as "first assessment 2021" (assessment.json); topics.json and ib-topics.md say the May 2027 edition is first assessment 2026. The Exam facts block gives Paper 2 "criteria A 10 / B 10 / C 5 / D 5" as official, with no unverified badge, while ib-topics.md says Examiner Instructions 2026 show revised criteria (A, B1, B2, C, D). Paper 1 criteria are marked "[source above]" although ib-topics.md calls their names unverified.
6. LOW. CSV formula injection. Errors, cards and Anki exports write `=1+1`, `+SUM(A1)`, `-2+3`, `@cmd` unescaped (csv.js:6). Commas, quotes, newlines, non-ASCII and edge spaces round-trip correctly.
7. LOW. "Again" does not return after 10 minutes. With three cards, Again on Q0 brings Q0 back after Q1 and Q2 (seconds later); with one card, at once (scheduler.js pickNext/isDue treat `relearn` as always due). The button says "10 min".
8. LOW. One session can make a leech. `passed` is never cleared (scheduler.js:55), so four Again presses on a card once answered Good give lapses=4. This follows the spec wording literally.
9. LOW. Interpretation: after Again, Good gives 1 day. If "first step" means the 1-day step, Good should give 3 days. Documented in the README.
10. LOW. Prompt order: the target criterion sits before the passage (prompt.js:77), not after the self-scores.
11. LOW. Paste-back parser misses "Language", "Q1", "(a)" and the bare table row "Understanding and interpretation" (it says nothing was found; manual entry works). Bold "**Total: 12/20**" gives a spurious warning. "Next target: language (D)" gives null.
12. LOW. Anki import: topic underscores become spaces. Cards whose front starts with `#` are dropped silently (not listed as skipped). Raw HTML from real Anki exports shows as tags. Importing twice duplicates cards.
13. LOW. Bulk-add text is erased when the class dropdown changes (tab-cards.js:227).
14. LOW. Revisit counts: each later-day new error and each same-day "still wrong" click counts as a revisit, so a topic can leave the flag without being reviewed. Two "still wrong" items stay on top and hide the rest of the queue.
15. LOW. About 30 inline source links in the bank browser are 20 px tall (under 44 px).
16. LOW. Business SL shows 34 topics. ib-topics.md says 19 entries are HL only (33 remain for SL); the data flags 18.
17. LOW. The session block reaches 296 words with about 120 causes, and long cause names are cut to identical "cause numbe...".

## Checked and found fine
- JSON export, wipe, import deep-equal with 300 errors and 500 cards of nasty text. Script tags, `__proto__` and extra keys executed nothing and polluted nothing. User text is escaped in every view.
- Ladder 1,3,7,14,30,60,120; Easy two steps; Hard repeat; cap 120; lapse only after Good or Easy; leech at 4; midnight boundary; 15 and 20 minute card timers and the done screen; redo order (6 hand cases) and revisit counts.
- Weak spots hand-checked: 57.5, 30, 75.625, 50, 56.57, 22.857 and criterion rows 28 and 32. Under 5 reviews gives no data; the 6th-oldest session is dropped. Block format correct for all five classes; empty store reads "none logged yet"; worst-case text gave 209 to 221 words.
- Phase dates (16 cases); 135, 75 and 90 minute papers; no pause in a full paper; reloads keep text and wall-clock timers; the prompt button stays disabled for missing, 9, 2.5 or -1 scores.
- Prompt holds the procedure byte for byte, makes 0 requests, and the clipboard equals the textarea. Parser read clean, markdown, reordered, two-text and DS replies. "Next unseen" never repeated before exhaustion.
- One file, no network, works from file://. No em or en dashes or double hyphens; no Spanish B; American English; every question labeled Claude-written. Keyboard (Tab, arrows, Space, 1 to 4, focus rings) works. No horizontal scroll at 360 px. Contrast passes in light and dark. With 300 errors and 500 cards, startup is about 25 ms and tab renders take at most 5 ms.

## Could not check
- Real background throttling and phone sleep (simulated by moving the clock).
- Time-zone travel with existing data (reasoned only).
- Safari, Firefox, iOS storage and clipboard; whether file:// storage is shared across folders.
- Public-domain status and leaked answers in the bank (another verifier's job).
- I ran `node build.mjs` once; the output is byte-identical to the existing dist.
