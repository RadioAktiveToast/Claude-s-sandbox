# PLAN

## Goal
Three small, finished, static tools (plain HTML/CSS/JS, no backend, no accounts, no runtime dependencies) that still open in five years:
1. `finals-hub/` : IB finals study hub (Log, Cards, Weak spots, Practice).
2. `game-portfolio/` : one polished tiny 2D mood game.
3. `celeste-wavedash-calculator/` : wavedash and extended hyperdash timing calculator.

Project folder: `/home/user`. Inputs (read-only): `inputs/`. Research notes: `research/`.

## Architecture
- **finals-hub**: sources in `src/`, bank in `src/bank/*.json` (schema: `src/bank/SCHEMA.md`), `node build.mjs` inlines everything into `dist/finals-hub.html`. Data in one localStorage key. Rulebook-derived values live in `src/config.js`. The marking procedure is inlined from `inputs/examiner-marker-skill.md` at build time.
- **game-portfolio**: `index.html` plus plain JS files, canvas 2D, WebAudio, fixed timestep, no build.
- **celeste-wavedash-calculator**: one `index.html`; frame-stepped simulation is the source of truth; closed form is tested against it.
- Tests: `node --test` plus the preinstalled Playwright. `./init.sh` builds and runs everything.

## Definition of done
**finals-hub**: every feature passes an automated test; JSON export/import round-trips with no loss; 300 fake log entries and 500 fake cards load instantly; weak-spots formula has unit tests with hand-computed examples; session builder block for each of the five classes matches the format; every bank item has a source, rights note, and official-structure check; a fresh verifier reviews the bank for public-domain status and leaked model answers; one-page README (backup, formulas, adding items).

**game-portfolio**: automated test drives 2 minutes of scripted input with no console errors and a steady frame rate; a fresh verifier plays through the logic and reports bugs; a full playthrough can be finished.

**celeste-wavedash-calculator**: closed-form and simulation tests pass; every constant is cited; a verifier tries edge inputs (zero height, negatives, extreme timing) and the tool fails gracefully.

## Workflow
Setup, research (5 subagents), build (6 subagents), verify (fresh verifier per project, fix, one re-run), finalize. State lives in `features.json` (update with `node scripts/feature.mjs`), `progress.md`, `decisions.md`, `lessons/`.
