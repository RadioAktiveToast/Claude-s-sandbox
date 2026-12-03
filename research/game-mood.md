# Mood in a tiny 2D canvas game: build notes

**Source status (updated by the lead, 2026-11-16):** verified by direct fetch on 2026-11-16: the WCAG relative-luminance and contrast formulas (https://www.w3.org/TR/WCAG21/ , note the sRGB threshold is 0.04045), and the three Machado 2009 severity-1.0 matrices below, digit for digit, against two independent code copies (https://raw.githubusercontent.com/DaltonLens/DaltonLens-Python/master/daltonlens/simulate.py and https://raw.githubusercontent.com/colour-science/colour/develop/colour/blindness/datasets/machado2010.py ; the authors' own page did not load). Everything else tagged [S] is recalled from the cited source and was NOT re-read that day: treat it as unverified. Tags: [S] = from the cited source, [H] = a starting value to tune by eye or ear.

## 1. Palette
- 4-6 colours: 3-4 ramp steps of one hue plus 1 accent reserved for what matters (light, goal, danger). [H]
- Design in greyscale first. Relative luminance `L = 0.2126R + 0.7152G + 0.0722B` on linearised channels; contrast `(L1+0.05)/(L2+0.05)`. Target 3:1 for gameplay shapes, 4.5:1 for text. [S] https://www.w3.org/TR/WCAG21/#contrast-minimum , https://www.w3.org/TR/WCAG21/#non-text-contrast
- Shift over time: keep palette as arrays of `[h,s,l]`; lerp per channel with one global `mood` 0..1 (take hue the short way round). Calm = cool, low saturation, close values; tension = darker background, higher accent saturation. Change over 20-60 s. [H]
- Colour-blind confusions: protan/deutan confuse red/green, green/brown, orange/yellow-green, blue/purple, pink/grey; protan also sees red as dark. Tritan confuses blue/green and yellow/pink. Safe default pair: blue vs orange/yellow with a clear luminance gap; never encode meaning by hue alone (add shape, motion, brightness). [S for confusion axes] https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
- Simulation, Machado, Oliveira, Fernandes 2009, severity 1.0, applied to **linear** RGB (un-gamma, multiply, re-gamma). Verified 2026-11-16 (see source status). [S]
  - Protan: `[0.152286, 1.052583, -0.204868 / 0.114503, 0.786281, 0.099216 / -0.003882, -0.048116, 1.051998]`
  - Deutan: `[0.367322, 0.860646, -0.227968 / 0.280085, 0.672501, 0.047413 / -0.011820, 0.042940, 0.968881]`
  - Tritan: `[1.255528, -0.076749, -0.178779 / -0.078411, 0.930809, 0.147602 / 0.004733, 0.691367, 0.303900]`

## 2. Camera
- Techniques named in Itay Keren, "Scroll Back": camera-window (dead zone; camera moves only when the player pushes its edge), lerp-smoothing, lookahead, platform-snapping, dual-forward-focus. [S] https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers
- Frame-rate independent smoothing: `cam += (target - cam) * (1 - Math.exp(-k*dt))`, k = 3-6 /s. [H]
- Look-ahead: `target = player + facing*lookDist`, lookDist about 15-25% of view width, itself smoothed with a slower k (1.5-2). Dead zone about 10-15% of view width. [H]
- Trauma shake (Squirrel Eiserloh, GDC 2016 "Math for Game Programmers: Juicing Your Cameras With Math"): keep `trauma` in 0..1; events add (0.2 small, 0.5 big); it decays linearly; `shake = trauma^2` (or ^3); `angle = maxAngle*shake*noise(t)`, `offsetX = maxOffset*shake*noise(t+seed)`; smooth noise rather than white random. [S] https://www.gdcvault.com/play/1023557/Math-for-Game-Programmers-Juicing
- Shake the draw transform only, never the logical camera or HUD. Starts: decay 0.8-1.5 /s, maxOffset 8-16 px, maxAngle 2-3 degrees, noise frequency about 15-25 Hz; smooth 1D value noise is enough. [H]
- Nijman ("The Art of Screenshake", https://www.youtube.com/watch?v=AJdEqssNZ-U) and Jonasson and Purho ("Juice it or lose it", https://www.youtube.com/watch?v=Fy0aCDmgnxg): stack small feedbacks (hit-pause, camera kick, easing, squash, particles, bass) instead of one big shake. [S]
- Do not shake: in calm scenes, continuously, or when `prefers-reduced-motion` is set. Give a shake on/off option. [H]

## 3. Parallax and cheap lighting
- Layer scroll = `camX * f`: sky 0, far 0.1-0.2, mid 0.4-0.5, play layer 1, foreground silhouettes 1.2-1.5. Farther = lower contrast, closer to the sky colour (aerial perspective). 3-4 layers is plenty. [H]
- Darkness mask: on an offscreen canvas fill the ambient colour (e.g. `rgba(5,8,20,0.92)`), set `globalCompositeOperation='destination-out'`, draw a radial gradient (alpha 1 centre to 0 edge) per light, reset to `'source-over'`, then `drawImage` the mask over the scene. [S] https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/globalCompositeOperation
- Glow: draw the same gradient on the main canvas with `'lighter'` (additive) in a warm tint, alpha 0.15-0.3. [S same]
- Vignette: one cached radial gradient, transparent at 55% radius to `rgba(0,0,0,0.6)` at the corner. [H]
- Fog: 2-3 soft blobs pre-rendered once, alpha 0.05-0.15, drifting at different speeds. [H]
- Particles: fixed pool (200-500) in typed arrays; dust motes slow, with a sine wobble, additive near lights; fade by life; never `shadowBlur`; no per-frame allocations anywhere (no object literals, closures or colour strings). [H]

## 4. Sound from game state (WebAudio)
- Autoplay: create the `AudioContext` early but call `ctx.resume()` inside the first `pointerdown`/`keydown` handler while `ctx.state === 'suspended'`. [S] https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
- Pad: 3 saw or triangle oscillators per note with `detune` at -7, 0, +7 cents, through a lowpass at 400-1200 Hz; a 0.05-0.1 Hz LFO oscillator into `filter.frequency` via a gain node. [H] https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode
- Noise (wind, footsteps): fill a 2 s `AudioBuffer` once with `Math.random()*2-1`, loop it in an `AudioBufferSourceNode`, shape with bandpass/lowpass; modulate cutoff and gain for gusts. [S] https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques
- No clicks: never assign `gain.value` abruptly. Use `param.setTargetAtTime(v, ctx.currentTime, tau)`: exponential approach, about 63% after one tau, about 95% after 3 tau; tau 0.01-0.03 for notes, 0.5-2 for mood. `exponentialRampToValueAtTime` cannot reach 0; use 0.0001 or a linear ramp. Stop oscillators after the release. [S] https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/setTargetAtTime
- Tension mapping, once per frame: `cutoff = 300 * Math.pow(12, tension)` Hz; raise detune spread, add a low drone gain, raise pulse rate. [H]
- Scheduling: all event times are `ctx.currentTime + offset`. A timer every 25 ms schedules notes falling in the next 100 ms (Chris Wilson, "A Tale of Two Clocks"); never time notes with `setTimeout` alone. [S] https://web.dev/articles/audio-scheduling

## 5. Pacing a 5-8 minute arc
- Drive everything from one authored `tension(t)` curve, 0..1, smoothed. Suggested: 0-90 s calm (0.1); 90-240 s rise to 0.7 in steps with small dips; 240-330 s peak (1.0); a 3-5 s near-silence just before the peak; 330 s to end release (down to 0.05, lower than the start). [H]
- Levers at calm / peak: light radius 220 / 90 px; ambient darkness alpha 0.6 / 0.95; pulse 50 / 110 bpm; filter cutoff 300 / 3600 Hz; particle spawn 5 / 40 per s; accent saturation 30% / 90%; camera k 3 / 6; trauma only above tension 0.6. [H]
- Silence: fade the pad out over 2 s before the key beat; return brighter (wider light, warmer palette) for the release. [H]

## 6. Performance
- Fixed timestep (Glenn Fiedler, "Fix Your Timestep!"): `acc += min(frameTime, 0.25); while (acc >= dt) { step(dt); acc -= dt; } render(acc/dt)` with dt = 1/60; interpolate positions by alpha. [S] https://gafferongames.com/post/fix_your_timestep/
- Loop with `requestAnimationFrame(ts)`; it pauses in background tabs, hence the clamp. [S] https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
- MDN canvas tips: pre-render repeated or static art to an offscreen canvas; use integer coordinates (`x|0`) to avoid sub-pixel anti-aliasing; avoid `shadowBlur`; `getContext('2d',{alpha:false})`; batch state changes. [S] https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas
- devicePixelRatio: `canvas.width = cssW*dpr; canvas.style.width = cssW+'px'; ctx.scale(dpr,dpr)`; cap dpr at 2; redo on resize. [S same]
- Create gradients once in light-local coordinates and `translate` to place them; rebuild only when the radius changes by more than about 4 px. Round the camera once, then all layers. [H]

## 7. Gamepad
- Poll `navigator.getGamepads()` every frame (snapshot, may contain nulls); pads appear only after a button press; listen for `gamepadconnected`. [S] https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
- `mapping === 'standard'` buttons: 0 A/bottom, 1 B/right, 2 X/left, 3 Y/top, 4 LB, 5 RB, 6 LT, 7 RT, 8 select, 9 start, 10 L3, 11 R3, 12-15 d-pad up/down/left/right, 16 home. Axes 0/1 left stick X/Y, 2/3 right stick; -1 is left/up. Read `buttons[i].pressed` and `.value`. [S] https://w3c.github.io/gamepad/#remapping
- Radial dead zone: `m = hypot(x,y); if (m < 0.2) 0 else scale by (m-0.2)/(0.8*m)`. Track previous pressed state for edge-triggered actions. [H]
