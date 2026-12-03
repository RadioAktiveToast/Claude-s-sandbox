# Spec: finals-hub (user brief, verbatim, then lead decisions)

Inputs (read-only, never edit): `/home/user/inputs/study-session-builder.md` (the rulebook) and `/home/user/inputs/examiner-marker-skill.md` (the marking procedure). If this brief and the rulebook disagree, the rulebook wins. School rubrics may appear in `/home/user/inputs/rubrics/`; they beat anything found online.

<user_brief>
Goal: one finished study hub with four tabs (Log, Cards, Weak spots, Practice) that share one data store. It turns my mistakes into a redo queue, runs my flashcards, shows where I am weakest across everything, and runs timed unseen-text practice that ends in an examiner-style marking prompt I paste into Claude.
Classes (fixed). Review-heavy: Math AA HL, Chemistry HL, Business Management SL. Practice-heavy: English A: Literature HL, Digital Societies SL. Spanish B SL is not studied, so leave it out.
Architecture: source files in /src, a build script that inlines everything (including the prompt bank) into one dist/finals-hub.html with no runtime dependencies, data in localStorage, JSON export/import and CSV backup, and a clear warning that browser storage can be cleared. Works offline on phone and laptop, keyboard-friendly, light and dark mode, large tap targets. All interface text uses American English and no em dashes.

Tab 1: Log (my "Mark and log" and rewrite-log procedures)
1. Review-heavy entry, doable in under 15 seconds: class, topic (dropdown from the official subject guide, researched and cited, free text allowed), source (past paper, mock, class test, or Claude-written practice, flagged as such), question reference, marks lost, cause (content gap, wrong method, careless, misread; editable list), fix (one line), and optional card question and answer. A button turns an entry into a flashcard.
2. Practice-heavy entry: class, prompt id, target criterion (dropdown per class from the official criteria, researched and cited, editable), what scored lowest, what I changed in the rewrite, and status.
3. Redo queue per class: "Start of next session" shows the 1 or 2 unresolved errors to redo (most marks lost first, then oldest). I mark each fixed or still wrong. Show a times-revisited count per topic and flag topics revisited fewer than two times.

Tab 2: Cards (flashcard app)
1. Decks per class and topic. Card types: basic question and answer; cloze; an "example" card for Digital Societies (claim, real-world evidence, source URL, date accessed); a quote-and-moment card for English (my own Paper 2 texts).
2. Scheduler: four buttons (Again, Hard, Good, Easy) with a simple documented interval ladder (SM-2-lite or Leitner boxes). Show a due count per class. A daily session is capped by a 15 to 20 minute timer with a clear "done for today" screen, matching my rulebook's daily card time.
3. Bulk add: paste text in the rulebook's format ("Q: ... | A: ...", many lines) and parse it into cards for a chosen class and topic. Also export and import Anki-compatible CSV, so I can move cards in or out.
4. Leech handling: a card with 4 or more lapses is flagged with a prompt to rewrite or split it.

Tab 3: Weak spots tracker
1. Compute a weakness score per class and topic from three sources: card lapse rate and Again rate, marks lost in the error log (recent errors weigh more), and criterion scores from marked practice. Document the formula in plain words on the screen.
2. Show a heatmap per class (topic by weakness), a ranked top 5 per class, and a suggested next action for each ("redo 2 logged errors", "make 6 cards", "timed chunk on criterion B").
3. Session builder block button, per class: plain text under 250 words I can paste to the session builder as the content to study: class and type, top 3 weak topics, the 1 or 2 errors to redo, marks lost by cause, and for practice-heavy classes the suggested target criterion.

Tab 4: Practice (unseen-text and case-study bank, timed)
1. Prompt bank content, embedded in the build. English A: Literature HL: at least 30 items (15 poems, 15 prose passages), each with 1 or 2 IB-style guiding questions, plus a feature to pair one poem and one prose passage as an exam-style Paper 1 set (135 minutes). Digital Societies SL: at least 20 case-study sets, each with a stimulus and structured questions in the official command-term style, with marks shown.
2. Text sourcing rules. English texts must be in the public domain in both the United States and Spain: choose works first published before 1930 whose authors died before 1950 (or whose translations are also public domain), and record the source URL (Project Gutenberg or similar) and a one-line rights note for every item. Digital Societies stimuli must be one of: a US government work, material under an open license that permits reuse (for example CC BY), with attribution shown, or a realistic fictional scenario written by you and labeled "Claude-written fictional scenario, not real data". Never copy news articles or other copyrighted text. Every question is labeled "Claude-written", never presented as an official IB question. Include no model answers.
3. Practice flow that follows my rulebook Section 6: pick the target criterion, plan cold (5 to 10 minute timer), write under time (timed chunk or exam-length timer from rulebook Section 3, no pause in a full paper), self-mark (enter my own scores first), then "Copy marking prompt".
4. "Copy marking prompt" builds a ready-to-paste text from the marking procedure in examiner-marker-skill.md plus the criteria for that class, the passage, the question, my answer, and my self-scores. It makes no network calls.
5. After I paste Claude's marks back in, show self-score versus examiner-style score per criterion over time (calibration tracker), then prompt the rewrite log and set the next target criterion.
6. Track used and unused items so "next unseen" never repeats until the bank is exhausted.

Accuracy rules for exam facts: official IB subject guides, specimen papers, and past-paper markschemes are the only authority for criteria, mark totals, and paper structure. Third-party sites disagree (especially about Digital Societies), so do not use them as the final word. Anything you cannot confirm is shown as "unverified" in the app and in the README, and I will check it against my school's rubric.

Definition of done: every feature above passes an automated test; JSON export and import round-trips with no data loss; 300 seeded fake log entries and 500 fake cards load instantly; the weak-spots formula is covered by unit tests with hand-computed examples; the session builder block for each of the five classes matches the format above; every bank item has a source, a rights note, and an official-structure check; a fresh-context verifier reviews the bank for public-domain status and for any leaked model answers; a one-page README explains backup, the formulas, and how to add new items.
</user_brief>

## Lead decisions

### Layout and build
- Folder `/home/user/finals-hub/`: `src/` (HTML shell, CSS, JS, `src/data/` researched topic and criteria JSON, `src/bank/*.json`), `build.mjs`, `dist/finals-hub.html`, `tests/*.test.mjs`, `README.md`.
- `node build.mjs` (Node built-ins only, no packages) inlines CSS, JS, data, bank, the full text of `inputs/examiner-marker-skill.md`, and any `inputs/rubrics/<classId>*.md|txt` into the one HTML file. The built file must work from `file://` with the network off and make zero requests.
- Pure logic (scheduler, redo queue, weak-spots score, parsers, CSV, prompt builder, phase calculation) lives in files that Node tests can load directly. No bundler, no framework.
- One localStorage key (`finalsHub.v1`) holds everything. A header button opens "Backup and settings": JSON export/import, CSV backup, theme, editable cause list, editable criteria lists, pasted school rubric per practice-heavy class, mock-exam end date. A visible warning says browser storage can be cleared and shows days since the last export.
- Class ids and labels: `math-aa-hl` "Math AA HL", `chem-hl` "Chemistry HL", `bm-sl` "Business Management SL" (review-heavy); `eng-lit-hl` "English A: Literature HL", `ds-sl` "Digital Societies SL" (practice-heavy). "Digital Societies" is the rulebook's label; the official IB course name is "Digital society" (README says so).
- Text rules (rulebook Section 1): American English; no em dashes and no double hyphens in any text the app shows or generates.

### Rulebook mapping (rulebook wins over the brief)
- Section 2: the class list and types above, fixed. Spanish B SL never appears.
- Section 3: `src/config.js` holds the exam calendar rows for the five classes exactly as in the rulebook (date, AM/PM, paper, minutes). Full-paper timers: English P1 135, P2 105; Digital Societies P1 90, P2 75. Phase per class from the date: 1 Build until the mocks end (setting, default 2027-01-31, since exact mock dates are unknown); 2 Strengthen until the class's Phase 3 start (Business 2027-03-30, Chemistry 04-07, English 04-08, Math 04-15, Digital Societies 04-16); 3 Final until 2027-04-27; 4 Exam period 2027-04-27 to 05-18. The Practice tab shows the phase line for the class ("Phase 1: timed chunks on one criterion; one full timed paper every 2 weeks", and so on) and defaults to timed chunk in Phase 1.
- Section 5 "Mark and log": an error entry records question, cause (content gap, wrong method, careless, misread), and fix; the next session starts by redoing 1 or 2 logged errors (the redo queue). Claude-written practice is flagged so official past papers are preferred.
- Section 6: target criterion first (suggest from latest feedback; if none, rotate through the criteria); plan cold timer selectable 5 to 10 minutes; write as timed chunk (default 20 minutes, editable) or full timed paper (exact Section 3 length, no pause, no break); self-mark timer 10 minutes with 2 or 3 check questions for the target criterion (labeled Claude-written); the marking prompt; then "rewrite the weakest part" (10 minute timer) and a rewrite-log entry (what I changed), which sets the next target. Show the reminder "Every 1 to 2 weeks, hand one full piece to your teacher" with days since the last hand-in (one button records it).
- Section 7: daily card session timer 15 or 20 minutes (default 20). "Every reviewed topic should come back at least twice before the January mocks" is the reason for the times-revisited flag.
- Flashcard paste format (Section 8): `Q: ... | A: ...`, one per line; a leading `[` or trailing `]` and list markers are tolerated.

### Scheduler (documented on screen and in the README)
Interval ladder in days: 1, 3, 7, 14, 30, 60, 120. A card has a step (new cards have none). Again: back to the first step, shown again after 10 minutes in the same session; counts as a lapse if the card had been answered Good or Easy at least once before. Hard: repeat the current interval (a new card gets 1 day). Good: move up one step. Easy: move up two steps. Steps stop at 120 days. A card with 4 or more lapses is a leech.

### Weak-spots formula (documented on screen in plain words; unit tests with hand-computed numbers)
For each class and topic, three parts, each from 0 to 1:
- Errors E: every logged error in the topic contributes `marksLost x 0.5^(ageInDays / 30)` (an error loses half its weight every 30 days; errors marked fixed count at half weight). `E = min(1, sum / 10)`.
- Cards C: `(againRate + lapseRate) / 2`, where againRate is Again presses divided by all reviews of the topic's cards and lapseRate is lapses divided by all reviews. Counts only once the topic has 5 or more reviews.
- Practice P: `1 - average(examinerScore / max)` over the last 5 marked practice sessions tagged with the topic (use self-scores only when no examiner-style score exists, and say so).
- Score = 100 x weighted average of the parts that have data, with weights E 0.5, C 0.3, P 0.2. No data means no score (shown as "no data", not zero).
- Practice-heavy classes also get one row per criterion: `P_criterion = 1 - average(score / max)` over the last 5 marked sessions. The suggested target criterion is the highest P_criterion; with no marked sessions, rotate from the last target.
- Next action per row, first match wins: unresolved logged errors -> "Redo N logged errors" (N is 1 or 2); fewer than 6 cards in the topic -> "Make K cards" (K = 6 minus the count); criterion row -> "Timed chunk on criterion X"; otherwise "Review due cards".

### Session builder block (plain text, under 250 words, one per class)
```
SESSION BUILDER BLOCK
Class: <label> (<Review-heavy|Practice-heavy>)
Content to study, weakest first:
1. <topic> (weakness <score>/100)
2. ...
3. ...
Errors to redo first (1 or 2):
- <source> <question ref>, <topic>: lost <n> marks, cause <cause>. Fix: <fix>
Marks lost by cause: content gap <n>, wrong method <n>, careless <n>, misread <n>
Suggested target criterion: <id> <name>      (practice-heavy classes only)
```
Empty parts say "none logged yet" instead of disappearing, so the block always has the same lines.

### Practice tab and bank
- Bank files and their schema: `src/bank/SCHEMA.md`. Every question shows the label "Claude-written"; fictional stimuli show "Claude-written fictional scenario, not real data"; no model answers anywhere.
- "Next unseen" picks at random among unused items of the chosen kind; when all are used, it says the bank is exhausted and starts a new cycle.
- Marking prompt = a short header, the full marking procedure text from `inputs/examiner-marker-skill.md` (inlined at build, unchanged), then the pasted school rubric if there is one (it comes first, per the procedure) or else the built-in criteria summary with its source and verified/unverified status, then class and paper, prompt id, passage, question(s) with marks, time taken, the answer, the self-scores, the target criterion, and one closing line asking for the procedure's exact output format with the app's criterion labels so the reply can be read back in.
- Paste-back reads the procedure's output format ("Scores:" line, the Criterion | You | Me | Gap table, "Next target:", "Log line:"). Parsed scores are shown in editable fields before saving, and manual entry always works.
- Calibration tracker: per class and criterion, a table and a small chart of self-score vs examiner-style score per session over time, plus the average gap.

### Researched data and its honesty rules
- `src/data/topics.json` and `src/data/assessment.json` are copies of the research output (`/home/user/research/ib-topics.*`, `ib-assessment.*`; read the two `.md` notes for sources and caveats). ibo.org could not be opened from the build machine (it blocks automated access), so NO official IB file was read directly. In the data, `"verified": true` means "matched to search-result extracts of documents hosted on ibo.org"; `false` means third-party or memory only.
- The app must say this plainly wherever topics or criteria are shown (one short notice with the source list), and must show the word "unverified" next to every entry with `verified: false`. The README repeats the list of unverified facts.
- Topic dropdowns: Business Management SL hides entries with `level: "HL only"`. Free text is always allowed. Each class shows its guide title and source URL with the date accessed.

### Default criteria lists (editable in settings; ids are stable keys)
English A: Literature HL
- `P1-A` Paper 1 A: Understanding and interpretation (max 5)
- `P1-B` Paper 1 B: Analysis and evaluation (max 5)
- `P1-C` Paper 1 C: Focus and organization (max 5)
- `P1-D` Paper 1 D: Language (max 5)
- `P2-A` Paper 2 A: Knowledge, understanding and interpretation (max 10, unverified)
- `P2-B` Paper 2 B: Analysis and evaluation (max 10, unverified)
- `P2-C` Paper 2 C: Focus and organization (max 5, unverified)
- `P2-D` Paper 2 D: Language (max 5, unverified)
- Note shown with the Paper 2 list: "Unverified. Teacher sites report revised Paper 2 criteria for exams from May 2026 (A, B1, B2, C, D). Your marking procedure says 30 marks and four criteria. Check your school's rubric and edit this list."
- The Practice tab uses only the Paper 1 criteria for English (each text is marked A to D out of 5; a full Paper 1 set is two texts, 40 marks, 135 minutes).

Digital Societies SL (marked per question, with markbands on the longer parts)
- `P1-a` Paper 1 part (a) (max 6), `P1-b` Paper 1 part (b) (max 6), `P1-c` Paper 1 part (c), markbands (max 8)
- `P2-Q1` Paper 2 Question 1 (max 2), `P2-Q2` Question 2 (max 4), `P2-Q3` Question 3, markbands (max 6), `P2-Q4` Question 4, markbands (max 12)
- Markband ranges and command-term definitions are unverified (see `assessment.json`).
- A full Digital Societies Paper 2 is one `p2` set (75 minutes, 24 marks). A full Paper 1 is two `p1` sets (90 minutes, 40 marks; the real paper offers a choice of two from four).
