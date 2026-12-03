# Verification: Low Tide Lantern

Result: 0 high, 2 medium, 8 low. The shipped suite (31 tests) passes.

## Failures

1. **Medium: the ending washes out the player, the flame, and the sunrise.**
   - Repro: run a bot to state `ending`, step 240 fixed steps, screenshot at 960x540. The player pixel (484,442) is rgb(255,255,255) and the background beside it (470,445) is rgb(255,255,215). Contrast is 1.02.
   - Expected: figure and flame stay readable at the payoff, and the "sunrise" in DESIGN_NOTES is visible.
   - Actual: both vanish into white-yellow, and the sun disc (`js/render.js` `drawBackdrop`) is never visible, including on the end card.
   - Cause: stacked additive glows in `drawDarkness` and the `S.sun*0.16` overlay in `render`. The palette test cannot see composited light.

2. **Medium: the night has no stakes, so failure and checkpoints are almost never seen.**
   - Repro: 26 clumsy bot seeds (early jumps, short taps, random stops, no flares) gave 26/26 clears, 0 fails, lowest fuel 0.29 to 0.40, and 2.75 shade hits per run on average.
   - Expected: the shrinking light threatens a walking player.
   - Actual: drain 0.016/s, +0.06 per mote, and cairn refill to 0.85 (`js/game.js` `T`, `stepPickups`) are too generous. The arc is visible and audible, but the player never feels at risk.
   - Caveat: my bot reads level geometry.

3. **Low: a jump or flare pressed during the 4 hit-stop steps is swallowed, even if held.**
   - Repro: reach a shade hit, then hold jump for 12 steps from the hit. `vy` never goes negative.
   - Cause: `step()` runs `resolveInput` (`game.js:405`) then returns at `:407`, so `prevJump` is already true and no press edge fires. This hits exactly when the player is fleeing.

4. **Low: stale input latches.**
   - Starting with Space also jumps once (`game.js:67`, `:105`). Confirmed: `vy` is -173 on the first play step.
   - A jump tapped while paused fires on resume.

5. **Low: click or tap does nothing.**
   - `pointerdown` only calls `audio.start` (`game.js:481`). In an itch.io iframe a reader who clicks, sees nothing, and has no keyboard focus may think it is broken.
   - There is no touch input. At 360 px wide the scale is 1.125, so the 1x text is tiny.

6. **Low: browser shortcuts are blocked.**
   - `preventDefault` ignores modifiers (`game.js:64-70`). Ctrl+R returns `defaultPrevented: true` and restarts the game instead of reloading. Ctrl+P and Ctrl+D are affected too.

7. **Low: no pause on window blur.**
   - Only `document.hidden` pauses, and only in state `play` (`game.js:483`). A visible but unfocused window keeps burning fuel, and `fade` and `ending` never pause on hide.

8. **Low: the picture is permanently one simulation step behind at 60 Hz.**
   - `ft` snaps to DT, so `acc` is always 0 and render alpha is 0 (91 of 91 frames logged; `game.js:437-450`). That is 16.7 ms of extra latency, and interpolation only works on non-60 Hz displays.

9. **Low: the palette check has gaps.**
   - Backgrounds cover six keys. Hazard pairs are tested only in the night palette, yet shades render while dissolving at the act 3 start. Light glows, fog, and the sun are not covered. Minimum contrast is 3.44, so the check is real but narrow.

10. **Low: the README says "From the repository root, `./init.sh` runs these together with the other projects."**
    - This is an internal workspace reference in a file meant for itch.io.

## Checked and found fine

- 30 scripted playthroughs (4 mild, 26 clumsy) finished 30/30. Clumsy runs took 6.0 to 6.6 min, mild 5.6 to 5.7 min. Nothing got stuck.
- Repeated dunks lead to fail, fade, and respawn at x=0 with 0.85 fuel. Pause during fade freezes timers. Restart during fade resets everything.
- The ending triggers once. Pause works in the ending but not on the done card. Restart from the ending, and Enter or R on the card, clear shake, flash, sun, and pause. After 60 simulated minutes on the card, frame time was unchanged.
- Input: opposing directions cancel. Blur clears keys and key-repeat resumes. A hidden tab pauses. Gamepad stick, A, Start, Back, start-from-title, disconnect while holding, and stale entries all behave.
- A 3 s stall advanced only 9 steps, so no spiral. Bad deltas are clamped.
- A 150 s real-time keyboard run had 0 console or page errors and no network requests. Frame time was median 16.70, p99 16.80, max 16.8 ms. Heap after GC went from 2.4 to 2.7 MB, so no leak.
- Reduced motion gives shake 0. Audio parameters change by act (chord, pad, drone, pulse, sparkle, cutoff).
- Spec: 82 KB, no dependencies, no `Math.random`, runs from `file://`. No em dashes, double hyphens, or non-ASCII in text. README has exactly 3 itch.io lines. DESIGN_NOTES functions exist and match the code. No personal statement. Art looks original, and the shade is a generic ghost, not a copy.
- The canvas fits at 360, 640, 1366, and 1920 px with no scroll, and is crisp at integer scales. Screenshots of every act show a clear arc and nothing clipped.

## Could not check

- Actual hearing of the sound.
- Real gamepad hardware.
- Whether Chrome counts the Gamepad API as a user activation. If not, a gamepad-only player gets no audio, because `audio.start` is called from `pollGamepad`. Headless allows audio, so I could not reproduce it.
- Esc-as-pause during itch.io fullscreen.
- Real GPU frame times and human difficulty.
