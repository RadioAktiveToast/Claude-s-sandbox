# Low Tide Lantern

A tiny 2D mood game for the browser. You carry a lantern across a tidal flat at dusk, through the night, and up a beacon tower at dawn. One playthrough takes 5 to 8 minutes.

Everything is made in code: the art is drawn with rectangles on a 320x180 canvas and every sound is synthesized with WebAudio. There are no image files, no sound files, no libraries, and no build step.

## Run

- Open `index.html` in a current browser. That is all.
- Or serve the folder with any static server, for example `python3 -m http.server` inside this folder, then open `http://localhost:8000`.
- It also runs as is on GitHub Pages or any other static host.

Sound starts after your first key press. The game makes no network requests.

## Controls

| Action | Keyboard | Gamepad (standard layout) |
| --- | --- | --- |
| Move | Arrow keys or A and D | Left stick or d-pad |
| Jump (hold for a higher jump) | Space, Z, W, or Up | A (bottom button) |
| Flare, and light the beacon | X or Shift | X (left button) |
| Start | Enter or Space, or click | Start or A |
| Pause (click resumes) | P or Esc | Start |
| Restart the run | R | Back or Select |
| Mute | M | |

How it plays:

- Glowing motes feed the lantern. The size of your light is your fuel gauge.
- At night the light slowly burns down. Pale shades wait at its edge, shiver, then lunge. Move out of the way, or press X for a flare that scatters them and costs some light.
- Stone cairns light up as you pass. If your light goes out, you wake at the last lit cairn.
- Falling in the water costs a little light and puts you back on the last dry ground.
- The game pauses when the window loses focus. Browsers only allow sound after a key press or click, so a gamepad-only player sees a short hint.
- If your system asks for reduced motion, screen shake is turned off.

## Tests

The tests need Node 22 or newer and Playwright with Chromium. The game itself needs neither.

    node tests/run.mjs

## Upload to itch.io

1. Zip the contents of this folder without `tests/`, with `index.html` at the top level of the zip.
2. On itch.io create a new project, set "Kind of project" to HTML, upload the zip, and check "This file will be played in the browser".
3. Set the viewport size to 960 x 540 (any 16:9 size works), turn on the fullscreen button, and save.

## Files

- `index.html`: page and canvas.
- `js/palette.js`: the palette for all three acts, and the seeded random generator.
- `js/level.js`: the level, built from small chunks with a fixed seed.
- `js/game.js`: fixed 60 Hz simulation, input, camera, test hooks.
- `js/render.js`: all drawing.
- `js/audio.js`: all sound.
- `DESIGN_NOTES.md`: each mood technique, where it lives in the code, and what it is for.
