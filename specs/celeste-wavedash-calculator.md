# Spec: celeste-wavedash-calculator (user brief, verbatim, then lead decisions)

<user_brief>
Goal: a static web tool that tells a Celeste player the timing window and resulting speed for wavedashes and extended hyperdashes, built from a verified physics model.

Requirements
1. Research the community-documented Celeste physics (frame rate, gravity, jump and dash speeds, dash timing, and the relevant floor and ceiling rules). Record every constant with a source and date in constants.md, and list anything you could not verify under "unverified". Do not guess a constant.
2. Implement a frame-stepped simulation as the source of truth. Derive a closed-form model from it for the calculator, and write a test that the closed form matches the simulation over a grid of inputs within a stated tolerance.
3. Inputs: starting height, dash direction, input timing. Outputs: the valid frame window, resulting speed, and a simple diagram. Wavedash and extended hyperdash only; treat plain hyperdash as a contrast case. Leave ultras out for now.
4. Single static HTML file, no dependencies. Add a "how to read this" panel for beginners.
5. [OPTIONAL: if my Math IA model is already submitted, I will place it in ./inputs/ for comparison. If it is not, ignore ./inputs/ entirely and build only from the cited community sources.]

Definition of done: closed-form and simulation tests pass; every constant is cited; a verifier subagent tries edge inputs (zero height, negative values, extreme timing) and the tool fails gracefully.
</user_brief>

## Lead decisions
- Folder: `/home/user/celeste-wavedash-calculator/`. Shipped files: `index.html` (everything inline), `constants.md`, `README.md`. Tests in `tests/` (`node --test`, they read the model code out of `index.html`, so there is one copy of the model).
- No Math IA file was supplied, so `./inputs/` is ignored for this project (requirement 5).
- Research notes: `/home/user/research/celeste-physics.md`; the developers' public player source is at `/home/user/research/sources/Player.cs`. The simulation must follow that code's order of operations; where the notes mark something unverified, the calculator shows it as unverified and does not hide it.
- The tool is a calculator only. It contains no game art, levels, music, or names beyond naming the game and the techniques.
- Units: pixels and frames at the game's fixed frame rate; show seconds alongside. Height in pixels with a tiles helper (state the tile size only if cited).
- Dash direction input: down-diagonal left or right (wavedash from the air, hyperdash from the ground at height 0) plus horizontal on the ground as a labeled contrast case. Input timing: the frame on which jump is pressed, counted from the dash input frame (state the convention on screen).
- Output: the full window of jump frames that produce the boosted jump, split into "plain" and "extended (dash refilled)" parts, the result for the entered frame (success or what happens instead), the resulting horizontal and vertical speed, and a frame-timeline diagram drawn with inline SVG or canvas.
- Invalid input never throws and never shows NaN: clamp or explain in plain words.
- All on-screen text: American English, no em dashes.
