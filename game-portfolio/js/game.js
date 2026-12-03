// Low Tide Lantern: simulation, input, camera, main loop, and test hooks.
// Fixed 60 Hz timestep with an accumulator; rendering lives in render.js and never changes state.
(function () {
  'use strict';
  var L = window.LTL;
  var W = L.W = 320, H = L.H = 180, DT = 1 / 60, SEED = 20261116;
  var PW = L.PW = 6, PH = L.PH = 10;

  // Movement tuning (pixels and seconds).
  var T = L.TUNE = {
    run: 64, accel: 560, friction: 700, turn: 950, airAccel: 420, airFriction: 150,
    jumpV: 183, gravity: 560, fallMult: 1.4, maxFall: 250, jumpCut: 0.45,
    coyoteSteps: 6, bufferSteps: 7, water: 9, cairnFuel: 0.82,
    drain: 0.023, moteFuel: 0.046, flareCost: 0.1, hitCost: 0.13, dunkCost: 0.06
  };

  var S = L.S = {};
  var P = L.P = {};
  var cam = L.cam = { shakeEnabled: true };
  var rng = null, lv = null;

  // ---------------------------------------------------------------- particles (fixed pool)
  var NP = 220;
  var part = L.part = { n: NP, x: new Float32Array(NP), y: new Float32Array(NP), vx: new Float32Array(NP),
    vy: new Float32Array(NP), life: new Float32Array(NP), max: new Float32Array(NP), kind: new Uint8Array(NP), next: 0 };
  function spawn(kind, x, y, vx, vy, life) {
    var i = part.next; part.next = (i + 1) % NP;
    part.kind[i] = kind; part.x[i] = x; part.y[i] = y; part.vx[i] = vx; part.vy[i] = vy; part.life[i] = life; part.max[i] = life;
  }
  function burst(kind, x, y, n, speed, life) {
    for (var i = 0; i < n; i++) {
      var a = rng() * 6.283, s = speed * (0.4 + rng() * 0.6);
      spawn(kind, x, y, Math.cos(a) * s, Math.sin(a) * s - (kind === 2 ? speed * 0.8 : 0), life * (0.6 + rng() * 0.6));
    }
  }
  function stepParticles() {
    // ambient drift: more particles as tension rises (density is one of the pacing levers)
    var rate = 0.05 + S.tension * 0.3 + (S.mood > 1 ? (S.mood - 1) * 0.35 : 0);
    if (rng() < rate) {
      var dawn = S.mood > 1.3;
      spawn(dawn ? 3 : 0, cam.x + rng() * (W + 60), cam.y + rng() * H, -6 - rng() * 10, dawn ? -5 - rng() * 6 : -1 + rng() * 2, 3 + rng() * 3);
    }
    for (var i = 0; i < NP; i++) {
      if (part.life[i] <= 0) continue;
      part.life[i] -= DT;
      var k = part.kind[i];
      if (k === 2) part.vy[i] += 300 * DT;
      else if (k === 1) { part.vx[i] *= 0.94; part.vy[i] *= 0.94; }
      part.x[i] += part.vx[i] * DT; part.y[i] += part.vy[i] * DT;
    }
  }

  // ---------------------------------------------------------------- input
  var keys = {};
  var latch = {}; // a key pressed and released between two steps still counts for one step
  var meta = { start: false, pause: false, restart: false, mute: false };
  var inp = { x: 0, jump: false, action: false, prevJump: false, prevAction: false };
  var test = { on: false, x: 0, jump: false, action: false };
  var pad = { x: 0, jump: false, action: false, pStart: false, pBack: false, pA: false, seen: false };
  var KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump',
    Space: 'jump', KeyZ: 'jump', KeyX: 'action', ShiftLeft: 'action', ShiftRight: 'action' };
  var METAMAP = { KeyR: 'restart', KeyP: 'pause', Escape: 'pause', Enter: 'start', KeyM: 'mute' };

  var cv0 = null, padSeen = false;
  var gesture = false; // true once a real key press or click has happened (browsers need one before sound)
  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts such as Ctrl+R and Ctrl+P alone
    gesture = true; L.audio.start();
    var k = KEYMAP[e.code];
    if (k) {
      keys[k] = true; e.preventDefault();
      if (k === 'jump' && !e.repeat && S.state === 'title') { meta.start = true; return; } // the key that starts the game does not also jump
      if (!e.repeat) latch[k] = true;
      return;
    }
    var m = METAMAP[e.code];
    if (m) { if (!e.repeat) meta[m] = true; e.preventDefault(); }
  }
  // Forget presses that happened while the game was not listening (title, pause), and treat keys that are
  // still held as already pressed, so only a fresh press can jump or flare.
  function flushInput() {
    latch.left = latch.right = latch.jump = latch.action = false;
    inp.jump = !!keys.jump || pad.jump; inp.action = !!keys.action || pad.action;
    inp.prevJump = inp.jump; inp.prevAction = inp.action;
  }
  function pauseNow() { if (!manual && !S.paused && (S.state === 'play' || S.state === 'fade' || S.state === 'ending')) S.paused = true; }
  function onKeyUp(e) { var k = KEYMAP[e.code]; if (k) keys[k] = false; }

  function pollGamepad() {
    pad.x = 0; pad.jump = false; pad.action = false;
    var list = navigator.getGamepads ? navigator.getGamepads() : null, g = null, i;
    if (list) for (i = 0; i < list.length; i++) if (list[i] && list[i].connected !== false && list[i].buttons.length > 9) { g = list[i]; break; }
    if (!g) { pad.pStart = pad.pBack = pad.pA = false; return; }
    var b = g.buttons, ax = g.axes[0] || 0, m = Math.abs(ax);
    for (i = 0; i < b.length; i++) if (b[i].pressed) padSeen = true;
    if (m > 0.25) pad.x = (ax < 0 ? -1 : 1) * Math.min(1, (m - 0.25) / 0.6);
    if (b[14] && b[14].pressed) pad.x = -1;
    if (b[15] && b[15].pressed) pad.x = 1;
    pad.jump = b[0].pressed; pad.action = b[2].pressed;
    var st = b[9].pressed, bk = b[8].pressed;
    if (st && !pad.pStart) { if (S.state === 'title' || S.state === 'done') meta.start = true; else meta.pause = true; L.audio.start(); }
    if (bk && !pad.pBack) meta.restart = true;
    if (pad.jump && !pad.pA && S.state === 'title') meta.start = true;
    pad.pStart = st; pad.pBack = bk; pad.pA = pad.jump;
  }

  function resolveInput() {
    inp.prevJump = inp.jump; inp.prevAction = inp.action;
    if (test.on) { inp.x = test.x; inp.jump = test.jump; inp.action = test.action; return; }
    var x = (keys.right || latch.right ? 1 : 0) - (keys.left || latch.left ? 1 : 0);
    inp.x = x !== 0 ? x : pad.x;
    inp.jump = !!keys.jump || !!latch.jump || pad.jump;
    inp.action = !!keys.action || !!latch.action || pad.action;
    latch.left = latch.right = latch.jump = latch.action = false;
  }

  function processMeta() {
    if (meta.mute) { meta.mute = false; L.audio.toggleMute(); S.muteT = 100; }
    if (meta.restart) { meta.restart = false; restart(); }
    if (meta.start) { meta.start = false; if (S.state === 'title') begin(); else if (S.state === 'done') restart(); }
    if (meta.pause) {
      meta.pause = false;
      if (S.state === 'play' || S.state === 'fade' || S.state === 'ending') { S.paused = !S.paused; L.audio.sfx('pause', 0); if (!S.paused) flushInput(); }
    }
  }

  // ---------------------------------------------------------------- setup
  function reset() {
    rng = L.makeRng(SEED);
    lv = L.level = L.buildLevel(SEED);
    var k;
    var s0 = { state: 'title', paused: false, steps: 0, playSteps: 0, act: 1, mood: 0, nightness: 0, tension: 0.06, hush: 0,
      fuel: 0.4, lightR: 70, lightX: 0, lightY: 0, flare: 0, flareCd: 0, danger: 0, darkA: 0.36, checkpoint: -1, fadeT: 0,
      endT: 0, finished: false, sun: 0, beaconLit: false, combo: 0, comboT: 0, hintT: 0, hintShown: false, nearBrazier: false,
      fails: 0, dunks: 0, hits: 0, flash: 0, blink: 0, hitstop: 0, zi: 0, muteT: 0, motesTaken: 0, titleT: 0, minFuel: 1 };
    for (k in s0) S[k] = s0[k];
    S.frames = S.frames || 0;
    var p0 = { x: 0, y: -PH, px: 0, py: -PH, vx: 0, vy: 0, grounded: true, coyote: 0, buffer: 0, jumping: false, facing: 1,
      squash: 0, walk: 0, lant: 0, lantV: 0, safeX: 0, safeY: -PH, fallV: 0 };
    for (k in p0) P[k] = p0[k];
    cam.anchor = 3; cam.look = 12; cam.x = cam.px = 3 + 12 - W * 0.5; cam.y = cam.py = cam.ty = -134;
    cam.trauma = 0; cam.shakeX = 0; cam.shakeY = 0; cam.t = 0;
    for (var i = 0; i < NP; i++) part.life[i] = 0;
    inp.prevJump = inp.jump = false; inp.prevAction = inp.action = false;
  }
  function begin() { if (S.state === 'title') { S.state = 'play'; flushInput(); L.audio.sfx('cairn', 0); } }
  function restart() { reset(); S.state = 'play'; flushInput(); }

  // ---------------------------------------------------------------- helpers
  function approach(v, target, d) { return v < target ? Math.min(v + d, target) : Math.max(v - d, target); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function hash(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(t) { var i = Math.floor(t), f = t - i; f = f * f * (3 - 2 * f); return (hash(i) * (1 - f) + hash(i + 1) * f) * 2 - 1; }
  L.hash = hash; L.vnoise = vnoise;
  function addTrauma(a) { cam.trauma = Math.min(1, cam.trauma + a); }

  // ---------------------------------------------------------------- player
  function stepPlayer(ix, jump, jumpPressed) {
    var p = P, i, s, n = lv.solids.length;
    // horizontal: quick to start, quicker to stop, extra snap when reversing
    var acc;
    if (p.grounded) acc = ix === 0 ? T.friction : (p.vx * ix < 0 ? T.turn : T.accel);
    else acc = ix === 0 ? T.airFriction : T.airAccel;
    p.vx = approach(p.vx, ix * T.run, acc * DT);
    if (ix > 0.1) p.facing = 1; else if (ix < -0.1) p.facing = -1;

    // coyote time and jump buffering
    if (p.grounded) p.coyote = T.coyoteSteps; else if (p.coyote > 0) p.coyote--;
    if (jumpPressed) p.buffer = T.bufferSteps; else if (p.buffer > 0) p.buffer--;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -T.jumpV; p.buffer = 0; p.coyote = 0; p.grounded = false; p.jumping = true; p.squash = -1;
      L.audio.sfx('jump', 0);
    }
    // variable jump height: letting go early cuts the rise
    if (p.jumping && !jump && p.vy < 0) { p.vy *= T.jumpCut; p.jumping = false; }
    if (p.vy >= 0) p.jumping = false;
    var g = p.vy < 0 ? T.gravity : T.gravity * T.fallMult;
    if (Math.abs(p.vy) < 22 && jump) g *= 0.7; // a little hang at the top of a held jump
    p.vy = Math.min(p.vy + g * DT, T.maxFall);

    // move X, then resolve against solids
    p.x += p.vx * DT;
    if (p.x < -180) { p.x = -180; p.vx = 0; }
    if (p.x > lv.endX) { p.x = lv.endX; p.vx = 0; }
    for (i = 0; i < n; i++) {
      s = lv.solids[i];
      if (s.x > p.x + PW) break;
      if (s.x + s.w <= p.x) continue;
      if (p.y + PH > s.y + 0.01) {
        if (p.y + PH - s.y <= 3 && p.vy >= -60) { p.y = s.y - PH; continue; } // lip forgiveness: no catching on corners
        if (p.vx > 0 || (p.vx === 0 && p.x + PW / 2 < s.x + s.w / 2)) p.x = s.x - PW; else p.x = s.x + s.w;
        p.vx = 0;
      }
    }
    // move Y
    var oldBottom = p.y + PH, wasGrounded = p.grounded;
    p.fallV = p.vy;
    p.y += p.vy * DT;
    p.grounded = false;
    if (p.vy >= 0) {
      for (i = 0; i < n; i++) {
        s = lv.solids[i];
        if (s.x >= p.x + PW) break;
        if (s.x + s.w <= p.x) continue;
        if (p.y + PH >= s.y && oldBottom <= s.y + 4) { p.y = s.y - PH; land(s, true); }
      }
      if (!p.grounded) for (i = 0; i < lv.ledges.length; i++) {
        s = lv.ledges[i];
        if (s.x >= p.x + PW || s.x + s.w <= p.x) continue;
        if (oldBottom <= s.y + 0.01 && p.y + PH >= s.y) { p.y = s.y - PH; land(s, false); break; }
      }
    }
    if (p.grounded && !wasGrounded) {
      p.squash = 1;
      L.audio.sfx('land', Math.min(1, p.fallV / T.maxFall));
      if (p.fallV > 235) addTrauma(0.18);
      spawn(1, p.x + 1, p.y + PH, -14, -8, 0.3); spawn(1, p.x + PW - 1, p.y + PH, 14, -8, 0.3);
    }
    // walk cycle, squash recovery, lantern pendulum
    if (p.grounded && Math.abs(p.vx) > 8) {
      var w0 = Math.floor(p.walk);
      p.walk += Math.abs(p.vx) * DT * 0.16;
      if (Math.floor(p.walk) !== w0 && (Math.floor(p.walk) & 1)) L.audio.sfx('step', 0);
    }
    p.squash *= 0.86;
    var la = (-p.vx * 0.008 - p.lant) * 70 - p.lantV * 5;
    p.lantV += la * DT; p.lant += p.lantV * DT;

    // falling into a tidal channel: lose a little fuel, return to the last safe footing
    if (p.y > T.water + 2) {
      burst(2, p.x + 3, T.water, 10, 60, 0.6);
      L.audio.sfx('splash', 0); addTrauma(0.5);
      S.fuel -= T.dunkCost; S.dunks++; S.blink = 50;
      p.x = p.safeX; p.y = p.safeY; p.vx = 0; p.vy = 0; p.px = p.x; p.py = p.y; p.grounded = true;
    }
  }
  function land(s, solid) {
    P.vy = 0; P.grounded = true;
    if (solid) { P.safeX = Math.max(s.x + 3, Math.min(P.x, s.x + s.w - PW - 3)); P.safeY = s.y - PH; }
  }

  // ---------------------------------------------------------------- pickups, cairns, flare, beacon
  function stepPickups(actionPressed) {
    var cx = P.x + 3, cy = P.y + 5, i, m, c, dx, dy;
    for (i = 0; i < lv.motes.length; i++) {
      m = lv.motes[i];
      if (m.taken) continue;
      dx = m.x - cx; if (dx > 12 || dx < -12) continue;
      dy = m.y - cy;
      if (dx * dx + dy * dy < 90) {
        m.taken = true; S.motesTaken++;
        S.fuel = Math.min(1, S.fuel + T.moteFuel);
        S.combo = S.comboT > 0 ? Math.min(7, S.combo + 1) : 0; S.comboT = 110;
        L.audio.sfx('mote', S.combo);
        burst(1, m.x, m.y, 6, 30, 0.5);
      }
    }
    if (S.comboT > 0) S.comboT--;
    for (i = 0; i < lv.cairns.length; i++) {
      c = lv.cairns[i];
      if (!c.lit && Math.abs(c.x - cx) < 9 && Math.abs(c.y - (P.y + PH)) < 30) {
        c.lit = true; S.checkpoint = i; S.fuel = Math.max(S.fuel, T.cairnFuel);
        L.audio.sfx('cairn', 0); burst(1, c.x, c.y - 10, 12, 40, 0.8); S.flash = Math.max(S.flash, 0.12);
      }
    }
    if (S.flareCd > 0) S.flareCd--;
    S.nearBrazier = P.grounded && Math.abs(P.y + PH - lv.topY) < 1 && Math.abs(cx - lv.brazierX) < 22;
    if (actionPressed) {
      if (S.nearBrazier) { igniteBeacon(); return; }
      if (S.flareCd <= 0 && S.fuel > 0.12) {
        S.fuel -= T.flareCost; S.flare = 1; S.flareCd = 70;
        L.audio.sfx('flare', 0); addTrauma(0.4);
        burst(1, S.lightX, S.lightY, 14, 90, 0.5);
        for (i = 0; i < lv.shades.length; i++) {
          var sh = lv.shades[i];
          if (sh.state === 0 || sh.state === 5) continue;
          dx = sh.x - cx; dy = sh.y - cy;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d < 135) { sh.state = 4; sh.timer = 4; sh.vx = dx / d * 150; sh.vy = dy / d * 150 - 30; }
        }
      }
    }
    if (S.flare > 0) S.flare = Math.max(0, S.flare - DT / 0.9);
  }
  function igniteBeacon() {
    S.state = 'ending'; S.endT = 0; S.beaconLit = true; S.flash = 1; S.fuel = 1;
    addTrauma(0.9); L.audio.sfx('ignite', 0);
    burst(1, lv.brazierX, lv.topY - 8, 30, 120, 1.2);
  }

  // ---------------------------------------------------------------- shades
  // Pale drifting shapes that hover at the rim of the light, then telegraph and lunge.
  function stepShades() {
    var cx = P.x + 3, cy = P.y + 5, danger = 0, i, sh, dx, dy, d, sp, R = S.lightR;
    for (i = 0; i < lv.shades.length; i++) {
      sh = lv.shades[i];
      if (sh.state === 5) continue;
      if (sh.state === 0) {
        if (S.act === 2 && Math.abs(cx - sh.hx) < 175) { sh.state = 1; sh.x = sh.hx + (sh.hx > cx ? 30 : -30); sh.y = sh.hy - 30; sh.vx = sh.vy = 0; sh.alpha = 0; sh.timer = 3 + rng() * 3; }
        continue;
      }
      if (S.act !== 2 || Math.abs(sh.x - sh.hx) > 760) { sh.alpha -= DT; if (sh.alpha <= 0) sh.state = 5; sh.y -= 12 * DT; continue; } // first light dissolves them
      dx = cx - sh.x; dy = cy - sh.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
      sh.ph += DT * 2.2;
      if (sh.state === 1) { // stalk: hold a place on the rim of the light
        sh.alpha = Math.min(1, sh.alpha + DT);
        var rr = R * 0.95 + 8, a = sh.ang + Math.sin(sh.ph * 0.23) * 0.5;
        var tx = cx + Math.cos(a) * rr, ty = Math.min(cy - Math.sin(a) * rr, cy - 4) + Math.sin(sh.ph) * 3;
        var ex = tx - sh.x, ey = ty - sh.y, el = Math.sqrt(ex * ex + ey * ey) || 1;
        sp = Math.min(56, el * 3);
        sh.vx += (ex / el * sp - sh.vx) * 4 * DT; sh.vy += (ey / el * sp - sh.vy) * 4 * DT;
        if (d < R + 34) sh.timer -= DT;
        if (d < 42) { S.fuel -= 0.04 * (1 - d / 42) * DT; }
        danger = Math.max(danger, clamp01(1.25 - d / 90));
        if (sh.timer <= 0) { sh.state = 2; sh.timer = 0.75; L.audio.sfx('windup', 0); }
      } else if (sh.state === 2) { // windup: shiver in place so the lunge can be read and dodged
        sh.vx *= 0.8; sh.vy *= 0.8; sh.timer -= DT; danger = 1;
        if (sh.timer <= 0) {
          sh.state = 3; sh.timer = Math.min(1.1, (d + 40) / 150);
          sh.vx = dx / d * 150; sh.vy = dy / d * 150; sh.tx = sh.vx; sh.ty = sh.vy;
        }
      } else if (sh.state === 3) { // lunge in a straight line
        sh.vx = sh.tx; sh.vy = sh.ty; sh.timer -= DT; danger = 1;
        if (d < 7.5 && S.blink <= 0) {
          S.fuel -= T.hitCost; S.hits++; S.hitstop = 4; S.blink = 40; addTrauma(0.65);
          L.audio.sfx('hit', 0); burst(1, cx, cy, 10, 70, 0.5);
          sh.state = 4; sh.timer = 3; sh.vx = -sh.vx * 0.6; sh.vy = -60;
        } else if (sh.timer <= 0) { sh.state = 4; sh.timer = 1.6; }
      } else { // stunned or burned: drift away, faint
        sh.alpha = Math.max(0.3, sh.alpha - DT * 2);
        sh.vx *= 0.96; sh.vy *= 0.96; sh.timer -= DT;
        if (d < 80) { sh.vx -= dx / d * 60 * DT; sh.vy -= dy / d * 60 * DT; }
        if (sh.timer <= 0) { sh.state = 1; sh.timer = 3 + 4 * S.fuel + rng() * 2; }
      }
      sh.x += sh.vx * DT; sh.y += sh.vy * DT;
    }
    S.danger += (danger - S.danger) * 3 * DT;
  }

  // ---------------------------------------------------------------- mood, light, pacing
  // One value (mood: 0 dusk, 1 night, 2 dawn) and one authored tension value per zone drive
  // palette, light radius, darkness, particles, camera stiffness, and every audio parameter.
  function stepMood() {
    var cx = P.x + 3, z = lv.zones;
    S.act = cx < lv.act2X ? 1 : (cx < lv.act3X ? 2 : 3);
    var m = smooth((cx - (lv.act2X - 420)) / 700) + 0.5 * smooth((cx - (lv.act3X - 120)) / 640) +
            0.5 * clamp01((lv.baseY - (P.y + PH)) / lv.towerH);
    if (S.beaconLit) m = 2;
    S.mood += (m - S.mood) * 1.5 * DT;
    S.nightness = clamp01(1 - Math.abs(S.mood - 1));
    while (S.zi < z.length - 1 && z[S.zi + 1].x <= cx) S.zi++;
    while (S.zi > 0 && z[S.zi].x > cx) S.zi--;
    var lowFuel = clamp01((0.3 - S.fuel) / 0.3) * S.nightness;
    S.tension += (clamp01(z[S.zi].tension + 0.2 * S.danger + 0.15 * lowFuel) - S.tension) * 0.8 * DT;
    S.hush += (z[S.zi].hush - S.hush) * 0.5 * DT;
    if (S.state === 'play') S.fuel -= T.drain * S.nightness * DT;
    if (S.fuel < S.minFuel) S.minFuel = S.fuel;

    // the light radius is the fuel gauge: no bar on screen
    var f = clamp01(S.fuel), mm = S.mood, r;
    var rDusk = 54 + 36 * f, rNight = 20 + 62 * Math.pow(f, 0.85), rDawn = 80 + 30 * f;
    r = mm <= 1 ? rDusk + (rNight - rDusk) * mm : rNight + (rDawn - rNight) * (mm - 1);
    r += S.flare * 60 + (S.beaconLit ? Math.min(300, S.endT * 1.2) : 0);
    S.lightR += (r - S.lightR) * 6 * DT;
    var A = L.PALETTE.acts, da = mm <= 1 ? A[0].darkAlpha + (A[1].darkAlpha - A[0].darkAlpha) * smooth(mm)
      : A[1].darkAlpha * (1 - smooth((mm - 1) / 0.85));
    S.darkA = da;
    S.lightX = P.x + 3 + P.facing * 6 + Math.sin(P.lant) * 3;
    S.lightY = P.y + 5;
    if (S.flash > 0) S.flash = Math.max(0, S.flash - DT * 0.9);
    if (S.blink > 0) S.blink--;
    if (S.muteT > 0) S.muteT--;
    if (!S.hintShown && S.state === 'play' && cx > lv.hintX) { S.hintShown = true; S.hintT = 420; }
    if (S.hintT > 0) S.hintT--;
  }

  // ---------------------------------------------------------------- camera
  // Dead zone, smoothed look-ahead, exponential follow that stiffens with tension,
  // vertical snap to the last footing, and trauma-based shake on real events only.
  var K_LOOK = 1 - Math.exp(-1.8 * DT), K_Y = 1 - Math.exp(-4 * DT);
  function stepCamera() {
    var cx = P.x + 3, feet = P.y + PH;
    if (cx > cam.anchor + 14) cam.anchor = cx - 14; else if (cx < cam.anchor - 14) cam.anchor = cx + 14;
    var lookT = P.facing * (Math.abs(P.vx) > 10 ? 34 : 12);
    cam.look += (lookT - cam.look) * K_LOOK;
    var k = 3 + 3 * S.tension;
    cam.x += (cam.anchor + cam.look - W * 0.5 - cam.x) * (1 - Math.exp(-k * DT));
    if (P.grounded) cam.ty = feet - 134;
    if (P.y - cam.ty < 34) cam.ty = P.y - 34;
    if (feet - cam.ty > 152) cam.ty = feet - 152;
    var ty = cam.ty - (S.beaconLit ? Math.min(34, S.endT * 0.08) : 0);
    cam.y += (ty - cam.y) * K_Y;
    stepShake();
  }
  function stepShake() {
    cam.t += DT;
    cam.trauma = Math.max(0, cam.trauma - 1.3 * DT);
    var s = cam.shakeEnabled ? cam.trauma * cam.trauma : 0;
    cam.shakeX = 9 * s * vnoise(cam.t * 24);
    cam.shakeY = 7 * s * vnoise(cam.t * 24 + 57.3);
  }

  // ---------------------------------------------------------------- fail and ending
  function fail() {
    S.state = 'fade'; S.fadeT = 0; S.fails++; S.fuel = 0;
    L.audio.sfx('fail', 0);
  }
  function respawn() {
    var c = S.checkpoint >= 0 ? lv.cairns[S.checkpoint] : null, i;
    P.x = c ? c.x - 3 : 0; P.y = (c ? c.y : 0) - PH; P.vx = P.vy = 0; P.px = P.x; P.py = P.y; P.grounded = true;
    P.safeX = P.x; P.safeY = P.y;
    S.fuel = T.cairnFuel; S.flare = 0; S.blink = 0;
    for (i = 0; i < lv.shades.length; i++) { lv.shades[i].state = 0; lv.shades[i].alpha = 0; }
    for (i = 0; i < lv.motes.length; i++) if (lv.motes[i].x > P.x - 40) lv.motes[i].taken = false;
    cam.anchor = P.x + 3; cam.x = cam.px = cam.anchor + cam.look - W * 0.5; cam.ty = P.y + PH - 134; cam.y = cam.py = cam.ty;
  }

  // ---------------------------------------------------------------- one fixed step
  function step() {
    S.steps++;
    P.px = P.x; P.py = P.y; cam.px = cam.x; cam.py = cam.y;
    // a few frozen frames sell a hit; input is not read meanwhile, so a press made during the freeze still fires after it
    if (S.hitstop > 0) { S.hitstop--; stepShake(); return; }
    resolveInput();
    var jp = inp.jump && !inp.prevJump, ap = inp.action && !inp.prevAction;
    if (S.state === 'title') { S.titleT++; stepPlayer(0, false, false); }
    else if (S.state === 'play') {
      S.playSteps++;
      stepPlayer(inp.x, inp.jump, jp);
      stepPickups(ap);
      stepShades();
      if (S.fuel <= 0) fail();
    } else if (S.state === 'fade') {
      S.playSteps++; S.fadeT++;
      stepPlayer(0, false, false);
      if (S.fadeT === 85) respawn();
      if (S.fadeT >= 140) S.state = 'play';
    } else { // ending, done
      if (S.state === 'ending') S.playSteps++;
      S.endT++;
      S.sun = smooth(S.endT / 480);
      stepPlayer(0, false, false);
      if (S.state === 'ending' && S.endT >= 540) { S.state = 'done'; S.finished = true; }
    }
    stepMood();
    stepParticles();
    stepCamera();
  }

  // ---------------------------------------------------------------- main loop
  var last = 0, acc = 0, manual = false;
  function frame(ts) {
    requestAnimationFrame(frame);
    var ft = (ts - last) / 1000; last = ts;
    if (ft > 0.25) ft = 0.25; if (ft < 0) ft = 0;
    var snapped = Math.abs(ft - DT) < 0.0025;
    if (snapped) ft = DT; // snap near-60 Hz frames so steps and frames stay one to one
    pollGamepad();
    processMeta();
    S.soundHint = padSeen && !gesture && L.audio.contextState() !== 'running';
    if (!manual && !S.paused) {
      acc += ft;
      var n = 0;
      while (acc >= DT && n < 5) { step(); acc -= DT; n++; }
      if (n === 5) acc = 0;
    }
    S.frames++;
    L.audio.frame(S, manual);
    L.render(manual || S.paused || snapped ? 1 : acc / DT); // on a 60 Hz display each frame shows the newest step, with no lag
  }

  // ---------------------------------------------------------------- test hooks (read-only state, input injection, stepping)
  function installHooks() {
    window.__game = {
      get state() { return S.state; }, get act() { return S.act; }, get finished() { return S.finished; },
      get paused() { return S.paused; }, get frames() { return S.frames; }, get steps() { return S.steps; },
      get playSeconds() { return S.playSteps / 60; }, get mood() { return S.mood; }, get tension() { return S.tension; },
      get fuel() { return S.fuel; }, get lightRadius() { return S.lightR; }, get checkpoint() { return S.checkpoint; },
      get player() { return { x: P.x, y: P.y, vx: P.vx, vy: P.vy, grounded: P.grounded, facing: P.facing }; },
      get camera() { return { x: cam.x, y: cam.y, trauma: cam.trauma, shakeX: cam.shakeX, shakeY: cam.shakeY, look: cam.look, shakeEnabled: cam.shakeEnabled }; },
      get stats() { return { fails: S.fails, dunks: S.dunks, hits: S.hits, motes: S.motesTaken, minFuel: S.minFuel }; },
      get nearBrazier() { return S.nearBrazier; }, get soundHint() { return !!S.soundHint; },
      get level() { return lv; }, get audioParams() { return L.audio.compute(S); }, get audioStarted() { return L.audio.isStarted(); },
      get muted() { return L.audio.isMuted(); },
      get shades() { var o = [], i, s; for (i = 0; i < lv.shades.length; i++) { s = lv.shades[i]; if (s.state > 0 && s.state < 5) o.push({ x: s.x, y: s.y, state: s.state }); } return o; },
      get view() { var v = L.view; return { sx: v.sx, sy: v.sy, flameX: v.flameX, flameY: v.flameY, sunX: v.sunX, sunY: v.sunY }; },
      palette: L.PALETTE, tune: T,
      setInput: function (o) { test.on = true; test.x = o.x || 0; test.jump = !!o.jump; test.action = !!o.action; },
      releaseInput: function () { test.on = false; },
      reset: function () { reset(); }, // back to the title screen with the generator reseeded, so scripted runs repeat exactly
      press: function (name) { if (name in meta) meta[name] = true; },
      step: function (n) { manual = true; n = n || 1; for (var i = 0; i < n; i++) { processMeta(); if (!S.paused) step(); } },
      resume: function () { manual = false; }
    };
  }

  L.boot = function () {
    reset();
    installHooks();
    addEventListener('keydown', onKeyDown);
    addEventListener('keyup', onKeyUp);
    // a click or tap starts the game, resumes from pause, and gives the page keyboard focus
    cv0 = document.getElementById('game');
    addEventListener('pointerdown', function () {
      gesture = true; L.audio.start(); if (cv0 && cv0.focus) cv0.focus();
      if (S.paused) meta.pause = true; else if (S.state === 'title' || S.state === 'done') meta.start = true;
    });
    addEventListener('blur', function () { for (var k in keys) keys[k] = false; pauseNow(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) pauseNow(); });
    if (window.matchMedia) {
      var mq = matchMedia('(prefers-reduced-motion: reduce)');
      cam.shakeEnabled = !mq.matches;
      if (mq.addEventListener) mq.addEventListener('change', function (e) { cam.shakeEnabled = !e.matches; });
    }
    L.initRender();
    requestAnimationFrame(function (ts) { last = ts; requestAnimationFrame(frame); });
  };
})();
