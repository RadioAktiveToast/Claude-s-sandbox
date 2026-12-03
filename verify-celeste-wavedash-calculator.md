# Verification report: Celeste wavedash calculator

Method: my own frame stepper written from Player.cs (before reading the research notes), compared with the tool over about 100,000 cases. I also ran the repo tests (32 pass), fuzzed closed form against simulation, and drove the page with Playwright.

## Failures

1. **HIGH: dash floor snapping is not modeled, so starts of 1 and 2 px give wrong frames.**
   - Repro: height 1 or 2, down-right, defaults, jump frame 1. Also height 2, subpixel -0.5, jump frame 2.
   - Expected (Player.cs 921-925): on frame 0 `DashDir` is zeroed, `dashAttackTimer` is above 0 and the player is airborne. With a solid within 3 px, `MoveVExact(3)` snaps the player to the ground. The dash then behaves as a grounded hyperdash: frame 1 is an unducked super jump (260 / -105), and the window starts at frame 2 for every subpixel.
   - Actual: frame 1 says "Too early ... not landed yet". For h=2 with a negative subpixel the window starts at frame 3.
   - The simulation (index.html 282-447) has no snap, and the tests only compare the model with itself.
   - My trace matches the tool for every other height (0 to 45 px, 7 subpixels, both directions, both diagonal settings) at the default frame time.

2. **MEDIUM: the "1/60 s as a 32-bit float" setting has the wrong dash length.**
   - `DashTime` is a C# float (Player.cs 78, 3619). Counting 0.15f down by float(1/60) takes 10 subtractions, not 9. index.html 397 and 452 start from the double 0.15.
   - Expected: the dash and window end on frame 12. Actual: 11.
   - Repro: frame time 1/60, height 0, jump frame 12. The tool says "Too late, 191.7 px/s". My trace gives a boosted jump at 325 / -52.5. Starts above 27 px are also affected.
   - constants.md and README.md both say "ends on frame 11 either way", and the page's frame-time note repeats the wrong window. This contradicts the model's own 32-bit float claim.

3. **MEDIUM: the frame-time evidence is incomplete.** The cited engine mirror sets `IsFixedTimeStep = false` (monocle/Engine.cs 121). The "Unverified: frame time" row quotes only the FNA fixed-step default.

4. **MEDIUM: the "Too early" verdict states as fact something the page marks unverified.**
   - The verdict says "the jump press does nothing" (index.html 693). The assumptions list says the game buffers jump presses (VirtualButton `Pressed` stays true while the buffer counter is positive).
   - The verdict and the how-to ("Press before it and nothing useful happens") never mention the buffer.

5. **LOW: the closed form is not exactly equal to the simulation, although the tests claim exactness.**
   - They disagree when the subpixel is within about 1e-7 of a half-pixel boundary.
   - Example: `{height:2, direction:'down-right', subpixel:-0.328432558967041, jumpFrame:1}` gives landing frame 1 (closed) against 2 (simulation).
   - Rate: 720 of 164,300 fuzz cases. The test grid uses 7 round subpixels, so it misses this.
   - The page would honestly show "Matches simulation: NO" for such input.

6. **LOW: "0x10" and "0b11" are accepted silently** as 16 and 3 (`Number()`, line 226), with no note.

7. **LOW: "moving slower than the dash" is imprecise.** Player.cs 3557 keeps a faster pre-dash X speed. The threshold is the X component, 169.7 px/s under the tool's own unit-vector assumption, not 240. Chained wavedashes from 170 to 240 px/s are unmodeled, and the wording hides this.

8. **LOW: at 360 px the diagram (minimum 620 px wide) scrolls sideways with no cue.** The page itself does not scroll.

9. **LOW: the how-to states the 3-frame freeze as plain fact**, although the freeze implementation is on the unverified list.

## Checked and found fine

- All 18 constants match Player.cs values and line references, each with a URL and the 2026-11-16 date.
- Dash start, `DashCoroutine`, the `DashUpdate` super-jump condition, the `OnCollideV` slide, `SuperJump` speeds (325 / -52.5 ducked, 260 / -105 not), the refill rule and the `Player.Update` timer order all match my trace at the default frame time, apart from items 1 and 2.
- 72,576 page combinations (every dropdown, heights, subpixels, jump frames -1 to 19, both numberings, pre-crouch):
  - No NaN, undefined or Infinity.
  - Verdict, window, plain and extended rows, dash row, speed sign and diagram highlight never contradicted each other.
  - Simulation check always "yes".
- Hostile input into every text field (empty, negative, 1e308, 1e400, Infinity, text, script tags, 400 digits, fractions, non-ASCII digits): no page or console errors, and a plain-words note each time.
- Loads from file:// with one request (itself). No external resources.
- No sideways page scroll at 360 or 320 px.
- No em dashes or double hyphens, American spelling, no game art, music or copied text.
- Ultras appear only as "not covered". Wavedash, extended hyperdash and the plain and horizontal contrast cases are all present. Unverified items carry visible badges.

## Could not check

- Any window against the community wiki or a TAS file.
- Real jump buffer length, shipped frame time, and whether the game build equals the published Player.cs.
- Non-Chromium browsers, screen readers, dark-mode appearance.
