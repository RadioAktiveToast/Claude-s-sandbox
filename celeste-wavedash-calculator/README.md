# Celeste wavedash and hyperdash timing calculator

A single static page that tells a Celeste player which jump frames give a wavedash or hyperdash, which of those also refill the dash ("extended"), and the speed after the jump. A plain horizontal ground dash is included as a contrast case. Ultras are not covered.

The numbers come from a frame-stepped simulation that follows the player source code the developers published, plus a closed-form model derived from it. The page computes its output from the closed form and re-runs the simulation for every input to show that the two agree.

## Open it

Open `index.html` in any modern browser. It works from a local file, has no dependencies, and makes no network requests.

## Run the tests

From the repository root run `./init.sh`. To run only this project, point Node's built-in test runner at `celeste-wavedash-calculator/tests/*.test.mjs`, one file at a time.

The tests need Node 22 or newer and Playwright with Chromium (for the page tests only). They read the model code straight out of `index.html`, so there is one copy of the model.

## Frame convention

- Frame 0 is the frame on which dash is pressed.
- The model then freezes the game for 3 frames (the freeze code is not public, so this length is unverified). In the default "game frames" counting these are skipped, so frame 1 is the first frame the dash moves the player. The page can also count every 60 fps frame, in which case the freeze frames are 1 to 3 and everything later is 3 higher.
- With the default frame time (0.0166667 s): hyperdash window frames 2 to 11, dash refilled from frame 7, so plain is 2 to 6 and extended is 7 to 11. A wavedash window opens the frame after landing and also ends on frame 11. With the alternative frame time (1/60 s as a 32-bit float) the dash refills on frame 8 and the window ends on frame 12.
- A start 1 or 2 px above the ground is pulled onto it by the dash (dash floor snapping) and behaves as a hyperdash.

## Limits of the model

- Several inputs to the model are not confirmed from a primary source: the exact frame time, the diagonal aim length, the freeze implementation, the jump buffer, and subpixel rounding. They are shown on the page as "unverified" and listed in `constants.md`. The frame time and diagonal aim can be switched on the page to see their effect.
- The frame windows have not been compared against the community wiki or a TAS input file, because those could not be read when this was built.
- Flat motionless ground only. No walls, ceilings, moving platforms, wind, chained dash speed, or jump buffering.
- Nothing vertical is modeled after the jump frame. The look-ahead gives horizontal speed and distance only.
- Landing after the dash has ended (ultra territory) is out of scope; the page says so and does not guess.

## Files

- `index.html`: the page, the simulation, and the closed form.
- `constants.md`: every constant with its source and line reference, the unverified list, the assumptions, and the formulas.
- `tests/`: simulation cases, closed form against simulation, constants check, and page tests.

Unofficial fan-made tool. It names the game and its techniques only and contains no game assets.
