# Finals hub

One offline study file for five IB classes. Four tabs share one data store: Log (errors and rewrites), Cards
(flashcards), Weak spots (where you are weakest), Practice (timed unseen texts and a marking prompt for Claude).
No install, no network, no accounts. Open `dist/finals-hub.html` in any browser, on a phone or a laptop.

## Backup and moving between devices (read this first)
- Everything is saved in your browser's storage on that device. **Browser storage can be cleared** (clearing site
  data, a private window, a storage cleanup by the phone, a new browser, or opening the file from a different folder
  all start an empty hub). Export often.
- Header button "Backup and settings": **Export JSON** is the full backup and imports back with no loss. The CSV files
  (errors, rewrite log, cards) are for spreadsheets only. The app shows the days since your last export.
- To move between phone and laptop: export JSON on one, send the file to yourself, import it on the other. Import
  replaces everything on the device you import into. Anki users can also export and import card text on the Cards tab (HTML is stripped, exact
  duplicates are skipped and counted, every skipped line is listed). CSV cells that start with `=`, `+`, `-` or `@` get a
  leading `'` so spreadsheets do not run them; import removes it.

## The rules in plain words
- **Card scheduler.** Interval ladder in days: 1, 3, 7, 14, 30, 60, 120. A new card has no step. Good moves up one
  step, Easy two, Hard repeats the current interval (a new card gets 1 day). Again sends the card back to the start,
  like a new card: it comes back in 10 minutes (if only such cards are left, the session counts down "Next card in mm:ss" with
  a "Finish for today" button), and then Hard or Good gives 1 day and Easy gives 3 days. Again counts as a lapse only when
  the card is in review state (answered Good or Easy since its last lapse); more Again presses while it relearns add none.
  A card with 4 or more lapses is a leech: rewrite it.
- **Redo queue.** "Start of next session" shows the 1 or 2 unresolved errors with the most marks lost, then the oldest.
  An error you mark "still wrong" goes behind the other unresolved errors until the next day, so it cannot hide them.
- **Times revisited.** A revisit is a redo attempt (fixed or still wrong) or a later day with a card review in that
  topic (the topic's first day, its earliest error or card, does not count). Each calendar day counts at most once per
  topic, and logging a new error is not a revisit. Fewer than 2 is flagged (rulebook: every topic back twice before the
  January mocks).
- **Weak-spots score** (0 to 100, higher is weaker). Per class and topic, three parts from 0 to 1.
  Errors: each error adds marks lost times 0.5 to the power of (age in days / 30); fixed errors count half; the total
  divided by 10, at most 1. Cards: (Again rate + lapse rate) / 2, only from 5 reviews. Practice: 1 minus the average
  score / maximum over the last 5 marked sessions on the topic (examiner-style score if pasted, else your self-score).
  Score = 100 x the weighted average of the parts that have data (errors 0.5, cards 0.3, practice 0.2). No data shows
  "no data", never zero. Criterion rows use the practice part only. Next action: redo errors, else make cards (fewer
  than 6), else timed chunk on the criterion, else review due cards.
- **Practice.** Pick a target criterion, plan cold (5 to 10 minutes), write (timed chunk, default 20 minutes, or a full
  timed paper with the exact exam length and no pause), self-mark for 10 minutes, copy the marking prompt into Claude,
  paste its reply back, rewrite the weakest part for 10 minutes, log it, save the next target. Timers use the clock, so a
  sleeping phone does not change them, and your answer is saved as you type, so a reload restores the session.
- "Next unseen" never repeats an item until its kind is used up; an item counts as used when its text is shown.

## Add a prompt-bank item or a school rubric, then rebuild
1. Bank: append an object to `src/bank/english-poems.json`, `english-prose.json`, or `ds-cases.json` following
   `src/bank/SCHEMA.md` (source URL, rights note, structure check, no model answers; texts public domain or fictional).
2. Rubric: put `eng-lit-hl*.md` or `ds-sl*.txt` (any suffix, .md or .txt) in `../inputs/rubrics/`, or paste it in
   "Backup and settings". A school rubric replaces the built-in criteria summary and is named as the first source.
3. Run `node build.mjs` (Node only, no packages). The build needs `../inputs/examiner-marker-skill.md` and stops with a
   message if it is missing. Then reopen `dist/finals-hub.html`.

## Run the tests
`node build.mjs && node --test --test-concurrency=1 tests/*.test.mjs` (browser tests need Playwright with Chromium).
`tests/rulebook.test.mjs` reads the study rulebook and fails if the app's dates, durations, or classes drift from it.

## Unverified exam facts
No official IB file could be opened (ibo.org blocks automated access). Facts marked verified were matched to search
extracts of ibo.org documents; the app shows "unverified" for everything else. Check these against your school's rubric:
- Guides: neither guide was read. For English, search extracts of IB Examiner Instructions 2026 say the "first
  assessment 2026" edition (an update of the 2021 guide) applies to May 2027. English Paper 2 criteria (A 10, B 10, C 5,
  D 5, from your marking procedure) and Paper 1 criterion names are unverified (2026 shows revised Paper 2: A, B1, B2, C, D).
- English: guiding-question wording and whether the question is optional; HL essay and individual oral marks; all
  level-descriptor wording. English topic categories are app labels, not an official syllabus list.
- Digital Societies: markband ranges (Paper 1 part c, Paper 2 questions 3 and 4), command-term meanings and levels,
  sub-part splits, Inquiry project marks. Paper 1 offers a choice of two from four; the app drills one set at a time.
- Business Management SL: the research counts 19 "HL only" entries but names 18, so one HL-only topic may be shown.
- Topic lists: 43 of 50 Math AA topic entries, 8 English categories, and one Business and one Digital Societies entry.
- Every bank item's structure check says "unverified": none was compared with an opened official paper.
- The course's official name is "Digital society"; "Digital Societies" is the name used in your rulebook.
