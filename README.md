# IB finals tools

Three static, dependency-free web tools. Open each `index.html` (or the built hub file) in a browser. No server or install needed. Last updated 2026-12-03.

| Folder | What it is | Status |
|---|---|---|
| `celeste-wavedash-calculator/` | Wavedash and extended hyperdash timing calculator | Finished. Checked independently twice. Frame time, jump buffer, and diagonal dash speed are unverified (shown on the page). |
| `game-portfolio/` | "Low Tide Lantern", a tiny mood-focused 2D game | Nearly finished. 44 tests pass. Its second independent check did not finish. Sound, real gamepads, and touch were never tested by hand. |
| `finals-hub/` | Study hub: Log, Cards, Weak spots, Practice. Built file: `finals-hub/dist/finals-hub.html` | Built, 142 tests pass, and the 17 problems found by an independent reviewer are fixed (data-loss protection, import checks, scheduler, parser). The fixes have not been re-checked by a second independent review. Back up your data often. |

Notes
- Practice bank (15 poems, 15 prose passages, 20 Digital Societies sets): `finals-hub/BANK_LIST.md` is the index, `finals-hub/BANK_TEXTS.md` has every full text.
- IB exam facts (criteria, marks, paper structure) are from web-search extracts, not opened official documents, and are marked "unverified" where unconfirmed. Check them against your school's rubric.
- `verify-*.md` are the independent reviewers' reports (they describe the problems as found, before the fixes). `features.json`, `progress.md`, and `decisions.md` track the work.
- Third-party source files used for research are not included.
- Run all tests: `./init.sh` (needs Node 22 and Playwright with Chromium).
