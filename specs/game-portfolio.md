# Spec: game-portfolio (user brief, verbatim, then lead decisions)

<user_brief>
Goal: one finished, polished tiny 2D game (plus a second only if the first is verified and time allows) that demonstrates one idea from my application: a creator can build strong mood and immersion in 2D with simple means, without high-end 3D.

Requirements
1. Plain HTML/JS canvas, single folder, no dependencies, under 300 KB total, runs from a static host (GitHub Pages or itch.io HTML5).
2. All art, sound, and text must be original. Draw with code or simple pixel shapes and generate audio with WebAudio. Do not copy or imitate the characters, sprites, music, or distinctive visuals of any existing game.
3. Design for mood: use a deliberate small palette, camera and screen-shake rules, parallax or lighting tricks, sound that changes with game state, and pacing that shifts the emotional tone over a 5 to 8 minute playthrough. Write DESIGN_NOTES.md listing each mood technique, the code that implements it, and what I intend the player to feel. I will write my own personal statement; do not draft it.
4. Tight controls, restart in one key, pause, gamepad plus keyboard support, and a colorblind-safe palette check.
5. Include a short README with the build-free run instructions and a three-line itch.io upload guide. Do not publish anything yourself.

Definition of done: automated test drives the game for 2 minutes of scripted input with no console errors and a steady frame rate; a fresh-context verifier plays through the logic and reports bugs; I can finish a full playthrough.
</user_brief>

## Lead decisions
- Folder: `/home/user/game-portfolio/`. Shipped files: `index.html` plus a few plain `.js` files (classic scripts, no modules, so it also runs from `file://`), `README.md`, `DESIGN_NOTES.md`. Tests live in `tests/` and do not count toward the 300 KB (README says to leave `tests/` out of the upload zip).
- Concept (original; working title "Low Tide Lantern", rename freely): a small figure carries a lantern across a tidal flat to light a far beacon. Three acts in one continuous side-scrolling level: Dusk (calm, warm, wide light, teaches move and jump), Night (light radius follows lantern fuel, dark shapes keep away from light and close in when it is small, sound tightens), Dawn (climb to the beacon, light it, palette opens, sound resolves, short ending card). Collect glow motes to feed the lantern. One extra action at most beyond move and jump. Gentle failure: return to the last checkpoint. Target 5 to 8 minutes for a first clear.
- Engine rules: fixed 60 Hz timestep with an accumulator; rendering separate from update; all randomness from a seeded generator so runs are repeatable; no per-frame allocations in the hot path.
- Test hooks: expose `window.__game` with read-only state (act, player position, finished flag, frame count) and a way to inject input and advance N fixed steps without rendering, so a test can fast-forward a scripted or rule-based player to the ending. Hooks must not change normal play.
- Controls: arrows or WASD plus Space/Z to jump, X or Shift for the extra action, R restart (one key), P or Esc pause, Enter to start. Gamepad standard mapping: left stick or d-pad, A jump, X action, Start pause, Back/Select restart. Coyote time and jump buffering for tightness.
- Colorblind check: an automated test simulates protanopia, deuteranopia, and tritanopia on the palette and asserts that every gameplay-critical pair (player vs background, hazard vs background, pickup vs background, pickup vs hazard) keeps a stated minimum luminance contrast. Never rely on hue alone: hazards and pickups also differ in shape and motion.
- Audio starts only after the first key or button press (browser autoplay policy). A mute key (M) is allowed.
- All on-screen text: American English, no em dashes.
