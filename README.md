# IB finals tools: snapshot

Snapshot of work in progress, taken 2026-12-03. Three static, dependency-free web tools. Open each `index.html` (or the built hub file) in a browser. No server or install needed.

| Folder | What it is | Status in this snapshot |
|---|---|---|
| `celeste-wavedash-calculator/` | Wavedash and extended hyperdash timing calculator | Finished. Checked independently twice. Frame time, jump buffer, and diagonal dash speed are unverified (shown on the page). |
| `game-portfolio/` | "Low Tide Lantern", a tiny mood-focused 2D game | Nearly finished. 44 tests pass. Its second independent check did not finish. Sound and real gamepads were never tested by hand. |
| `finals-hub/` | Study hub: Log, Cards, Weak spots, Practice. Built file: `finals-hub/dist/finals-hub.html` | NOT final. This version has two known data-loss bugs (a full browser storage is reported as saved; two open tabs can overwrite each other). Fixes were in progress. Do not store real study data in it yet. |

Notes
- IB exam facts (criteria, marks, paper structure) are from web-search extracts, not opened official documents, and are marked "unverified" where unconfirmed. Check them against your school's rubric.
- `verify-*.md` are the independent reviewers' reports. `features.json`, `progress.md`, and `decisions.md` track the work.
- Third-party source files used for research are not included.
- Run all tests: `./init.sh` (needs Node 22 and Playwright with Chromium).
