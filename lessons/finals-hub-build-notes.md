finals-hub tests: load Playwright with createRequire (not ESM import), seed localStorage then reload, and never trust the details toggle event to track open state.

- `import('playwright')` fails from the project folder because ESM ignores NODE_PATH; `createRequire(import.meta.url)('playwright')` finds the global install (see finals-hub/tests/helpers.mjs).
- Seeding the store with `context.addInitScript` re-seeded after `localStorage.clear()` plus reload on file:// pages. Seed with `page.evaluate` and reload once instead.
- The `toggle` event of `<details>` fires late; a re-draw right after a click closed the section. The Cards tab now reads `details.open` from the DOM just before each re-draw.
- Shell heredocs in this environment turned `\uXXXX` escapes into the literal characters. After writing source files, grep for non-ASCII and restore the escapes.
- Source files are plain scripts that attach to one global `FH`; Node tests load them with `vm.runInThisContext` so `assert.deepEqual` sees same-realm objects.
- Moving time in browser tests: `sessionStorage` and `localStorage` offsets did not survive `page.reload()` reliably on file:// pages. `tests/helpers.mjs` (`setClock`, `advanceClock`) keeps a Date.now offset in `window.name`, which does survive reloads. Timers in the app read `FH.clock.now()` (Date.now), so this shifts them all.
- Panels stay in the DOM when hidden, so element ids must be unique across all four tabs (the Log tab already owns `rewrite-form`; the Practice flow uses `flow-rewrite-form`).
- The dash scan of source files also flags `--` inside JS strings, so do not write CSS custom properties (`var(--x)`) in JS string literals; use CSS classes or inline `hsl()` instead.
- The Again rule: a card answered Again goes back to step null (a new card's start), so on the 10 minute repeat Hard and Good give 1 day and Easy gives 3 days.
- Every save goes through `FH.ui.save()` / `ui.saved(msg)` (store.js `St.save` checks `meta.rev` against the loaded rev, so a stale tab reloads instead of overwriting). Show success toasts only when it returns true; a failure shows the `#save-banner`, not a toast.
- `meta.rev` is internal and changes on every save and import, so tests that compare a store before and after must ignore it.
- A browser test that clicks a tab or changes a class select also saves (meta.tab, meta.logClassId), which can trigger the stale-tab reload earlier than you expect.
- Playwright selectors for card form fields need quotes: `[name="f:q"]`.
- `Storage.prototype.setItem` cannot be restored with `delete` after being overwritten; keep the original and assign it back.
- An Again card is due 10 real minutes later; browser tests move the clock with `advance(page, ms)` and wait for `#card-front`.
