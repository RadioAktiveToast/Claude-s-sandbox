# Re-run verification: Celeste wavedash calculator

Method: a fresh frame stepper written from Player.cs and the Monocle mirror, with floor snap (919 to 925), 32-bit float timers and both frame times. I compared it with the page's simulation and closed form on 1,488,080 cases (heights 0 to 45, all four directions, both diagonal settings, both frame times, pre-crouch, jump frames -1 to 20, subpixels including values within 1e-7 to 5e-5 of half-pixel boundaries). I added 60,000 random cases, a 167,000-case boundary fuzz and 2,640 cases in "every 60 fps frame" numbering.

Result: zero disagreements with the simulation. The closed form differs only where the page flags a near-half-pixel case (128 in the grid). Window, extended start, frame-1 jump and "highest start" also matched. Repo tests: 38 of 38 pass.

| # | Original finding | Status | Evidence |
|---|---|---|---|
| 1 | Floor snap missing | FIXED | Heights 1 and 2 give window 2 to 11 with an unducked jump on frame 1. Heights 0, 3 and 4 are correct, and the rule matches mine at every subpixel. |
| 2 | DashTime not 32-bit float | FIXED | Float 1/60 gives dash end 12, refill 8 and cooldown 13, matching mine. README, constants.md and the page agree, and "either way" is gone. |
| 3 | Frame-time evidence incomplete | FIXED | constants.md cites Engine.cs line 121 (`IsFixedTimeStep = false`, correct). The page bullet omits it but links to constants.md. |
| 4 | "Too early" overconfident | FIXED | Verdicts and how-to say "in this model" and "may remember an early press". |
| 5 | Closed form versus simulation near half pixels | FIXED | The page says "yes, within one frame" and explains. No unflagged disagreement found. |
| 6 | Hex input | FIXED | "0x10" and "0b11" give "not a number. Using 0". |
| 7 | "Slower than the dash" | FIXED | Now "not moving sideways faster than the horizontal part of the dash", with 169.7 and 240 px/s. |
| 8 | Diagram overflow at 360 px | FIXED | No page scroll at 320 or 360 px. A visible cue says to scroll the diagram sideways, and the region is focusable and labeled. |
| 9 | Freeze stated as fact | PARTLY | The how-to is now tagged unverified. See new failure 1. |

Hostile inputs (empty, negative, 1e308, 1e400, Infinity, NaN, text, hex, binary, script tag, 400 digits, non-ASCII digits, 200 rapid edits, every dropdown combination, 320 and 360 px): no page or console errors, no NaN, undefined or Infinity, one request (the file itself).

Honesty: all 18 constants match Player.cs lines and values, each with a URL and the 2026-11-16 date. Unverified items show as badges. No ultras and no game assets. No em dashes.

## New failures

1. LOW: the freeze is still stated plainly in three places.
   - Where: the convention line under Inputs ("The game then freezes for 3 frames"), the diagram "Freeze" legend and README line 20.
   - Expected: "in this model" or an unverified tag. Actual: plain fact. This is the unfixed remainder of finding 9.
2. LOW: heights 2.4 and 2.5 round to 2 (snapped hyperdash) and 3 (wavedash).
   - The note says only "rounded to the nearest pixel", not that the technique changed.

No HIGH or MEDIUM failures found.

## Could not check

- Any window against the community wiki or a TAS file.
- The real jump buffer, the shipped frame time and the real freeze length.
- The subpixel remainder rule (Actor.cs is not public).
- Whether the cited URLs resolve today (offline).
- Non-Chromium browsers, screen readers and dark mode.
- Chained speed above the dash speed (marked not modeled).
