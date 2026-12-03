Count game timers by simulating 32-bit float subtraction, never by ceil(T/dt); and ESM `import 'playwright'` ignores NODE_PATH.

- With dt = 0.0166667f the 0.1 / 0.15 / 0.2 s timers last 6 / 9 / 12 frames. With float(1/60) they last 7 / 9 / 13 (the research note said 10 for 0.15; the Math.fround simulation gives 9). Exact division gives the wrong answer for float(1/60).
- Playwright is installed globally: `import('playwright')` fails from the repo, `createRequire(import.meta.url)('playwright')` works (see celeste-wavedash-calculator/tests/load-model.mjs).
- raw.githubusercontent.com/wiki/<owner>/<repo>/<Page>.md served only Home and _Sidebar for the CelesteTAS wiki; `gh search code` worked and found `DeltaTime = 0.0166667f` in CelesteTAS.
