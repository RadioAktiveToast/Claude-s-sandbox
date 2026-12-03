// Low Tide Lantern: rendering. Everything is drawn with rectangles and a few pre-rendered
// light sprites on a 320x180 canvas that CSS scales up. Rendering never changes game state.
(function () {
  'use strict';
  var L = window.LTL;
  var W = 320, H = 180, PH = 10;
  var cv, ctx, mask, mctx, lightSprite, warmSprite, coldSprite, vignette, fogSprite;
  var FAR = new Float32Array(1024), MID = new Float32Array(1024), FORE = new Uint8Array(512);
  var STAR_X = new Uint16Array(70), STAR_Y = new Uint8Array(70), STAR_P = new Float32Array(70);
  var pal, S, P, cam, lv, time = 0, SUN_X = 236;
  var view = L.view = { sx: 0, sy: 0, flameX: 0, flameY: 0, sunX: 236, sunY: 0 };
  var EMBER = '#d9643e', SUN = '#fff0c4', WHITE = '#ffffff';

  // ---------------------------------------------------------------- one-time setup
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Radial light with a few hard alpha steps: reads as hand-placed pixel light, costs one drawImage.
  function makeLightSprite(r, g, b, steps, peak) {
    var n = 128, c = makeCanvas(n, n), x = c.getContext('2d'), img = x.createImageData(n, n), d = img.data;
    for (var py = 0; py < n; py++) for (var px = 0; px < n; px++) {
      var dx = (px + 0.5 - n / 2) / (n / 2), dy = (py + 0.5 - n / 2) / (n / 2), dist = Math.sqrt(dx * dx + dy * dy);
      var a = dist >= 1 ? 0 : Math.ceil((1 - dist) * steps * 1.6) / steps;
      if (a > 1) a = 1;
      var i = (py * n + px) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.round(255 * a * peak);
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function periodicNoise(arr, period, seed, octaves) {
    var n = arr.length, o, i;
    for (i = 0; i < n; i++) arr[i] = 0;
    var amp = 1, cells = period;
    for (o = 0; o < octaves; o++) {
      for (i = 0; i < n; i++) {
        var t = i / n * cells, c0 = Math.floor(t), f = t - c0; f = f * f * (3 - 2 * f);
        arr[i] += amp * (L.hash(seed + (c0 % cells) * 7.3 + o * 31) * (1 - f) + L.hash(seed + ((c0 + 1) % cells) * 7.3 + o * 31) * f);
      }
      amp *= 0.5; cells *= 2;
    }
  }

  L.initRender = function () {
    cv = document.getElementById('game');
    ctx = cv.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    mask = makeCanvas(W, H); mctx = mask.getContext('2d'); mctx.imageSmoothingEnabled = false;
    lightSprite = makeLightSprite(255, 255, 255, 5, 1);
    warmSprite = makeLightSprite(255, 176, 96, 4, 0.36);
    coldSprite = makeLightSprite(150, 180, 255, 3, 0.4);
    var i, r = L.makeRng(4242);
    periodicNoise(FAR, 6, 3, 3); periodicNoise(MID, 10, 91, 3);
    for (i = 0; i < FORE.length; i++) FORE[i] = r() < 0.1 ? 8 + Math.floor(r() * 26) : 0;
    for (i = 0; i < 70; i++) { STAR_X[i] = Math.floor(r() * W); STAR_Y[i] = Math.floor(r() * r() * 120); STAR_P[i] = r() * 6.283; }
    // vignette, stepped like the light
    vignette = makeCanvas(W, H);
    var v = vignette.getContext('2d'), img = v.createImageData(W, H), d = img.data;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2), q = Math.sqrt(dx * dx + dy * dy) / 1.414;
      var a = q < 0.55 ? 0 : Math.ceil((q - 0.55) / 0.45 * 5) / 5 * 0.55;
      d[(y * W + x) * 4 + 3] = Math.round(255 * a);
    }
    v.putImageData(img, 0, 0);
    // fog: one soft pre-rendered blob, reused at different sizes and speeds
    fogSprite = makeCanvas(96, 32);
    var f = fogSprite.getContext('2d'), fi = f.createImageData(96, 32), fd = fi.data;
    for (y = 0; y < 32; y++) for (x = 0; x < 96; x++) {
      var ex = (x - 48) / 48, ey = (y - 16) / 16, e = 1 - Math.sqrt(ex * ex + ey * ey);
      var k = (y * 96 + x) * 4; fd[k] = 170; fd[k + 1] = 190; fd[k + 2] = 230; fd[k + 3] = e > 0 ? Math.round(Math.ceil(e * 4) / 4 * 70) : 0;
    }
    f.putImageData(fi, 0, 0);
  };

  // ---------------------------------------------------------------- tiny 3x5 pixel font (drawn by code)
  var GLYPH = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227',
    J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216',
    T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', '0': '75557', '1': '26227',
    '2': '71747', '3': '71717', '4': '55711', '5': '74717', '6': '74757', '7': '71122', '8': '75757', '9': '75717',
    '.': '00002', ',': '00024', ':': '02020', '-': '00700', '!': '22202', '/': '11244', '+': '02720' };
  // M, W, and N get wider glyphs so they read clearly: [width, five rows of bits]
  var WIDE = { M: [5, 17, 27, 21, 17, 17], W: [5, 17, 17, 21, 27, 17], N: [4, 9, 13, 11, 9, 9] };
  function glyphWidth(ch) { return WIDE[ch] ? WIDE[ch][0] : 3; }
  function textWidth(str) { var w = 0; for (var i = 0; i < str.length; i++) w += glyphWidth(str.charAt(i)) + 1; return w - 1; }
  function drawText(str, x, y, sc, color) {
    ctx.fillStyle = color;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i), g = GLYPH[ch], wd = WIDE[ch], gw = wd ? wd[0] : 3;
      if (g || wd) for (var r = 0; r < 5; r++) {
        var bits = wd ? wd[r + 1] : g.charCodeAt(r) - 48;
        for (var b = 0; b < gw; b++) if (bits & (1 << (gw - 1 - b))) ctx.fillRect(x + b * sc, y + r * sc, sc, sc);
      }
      x += (gw + 1) * sc;
    }
  }
  function textCentered(str, y, sc, color) { drawText(str, Math.round((W - textWidth(str) * sc) / 2), y, sc, color); }

  function disc(cx, cy, r) {
    for (var dy = -r; dy <= r; dy++) { var hw = Math.round(Math.sqrt(r * r - dy * dy)); ctx.fillRect(cx - hw, cy + dy, hw * 2, 1); }
  }
  function light(c, sprite, x, y, r) { c.drawImage(sprite, Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2)); }

  // ---------------------------------------------------------------- background: sky, stars, sun, sea, parallax
  function drawBackdrop(camX, vy) {
    var i, x, hgt, horizon = Math.round(120 - vy * 0.08), dawn = S.mood > 1 ? S.mood - 1 : 0, dusk = S.mood < 1 ? 1 - S.mood : 0;
    for (i = 0; i < 7; i++) { ctx.fillStyle = pal.band[i]; ctx.fillRect(0, i * 20, W, 20); }
    ctx.fillStyle = pal.band[6]; ctx.fillRect(0, 140, W, 40);
    // stars come out as the dark deepens
    if (S.nightness > 0.15) {
      ctx.fillStyle = '#cdd6ff';
      for (i = 0; i < 70; i++) {
        var tw = 0.55 + 0.45 * Math.sin(time * 1.3 + STAR_P[i]);
        ctx.globalAlpha = (S.nightness - 0.15) * tw;
        ctx.fillRect(STAR_X[i], STAR_Y[i] + Math.round(-vy * 0.02), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    // dusk: an ember sun sinking into the sea as the first act goes on
    if (dusk > 0.02) {
      var pr = Math.min(1, Math.max(0, (P.x + 200) / (lv.act2X - 200)));
      var sy = horizon - 10 + Math.round(pr * 26);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = dusk * (1 - pr * 0.6);
      ctx.drawImage(warmSprite, 236 - 110, sy - 36, 220, 72);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = dusk;
      ctx.fillStyle = EMBER; disc(236, sy, 11);
      ctx.globalAlpha = 1;
    }
    // dawn: a band of first light on the horizon, then the sun itself once the beacon burns
    if (dawn > 0.02) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(0.6, dawn * 0.7);
      ctx.drawImage(warmSprite, 40, horizon - 46, 320, 92);
      // the sun lives in screen space, so it is in view at the top of the tower where the horizon is far below
      if (S.sun > 0) { ctx.globalAlpha = S.sun * 0.12; ctx.drawImage(warmSprite, SUN_X - 50, view.sunY - 50, 100, 100); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (S.sun > 0) { ctx.fillStyle = SUN; disc(SUN_X, view.sunY, 12); }
    }
    // far headlands (slowest layer, closest to the sky color)
    ctx.fillStyle = pal.far;
    var off = Math.floor(camX * 0.1);
    for (x = 0; x < W; x++) {
      hgt = (FAR[(x + off) & 1023] - 0.95) * 34;
      if (hgt > 0) ctx.fillRect(x, horizon - Math.round(hgt), 1, Math.round(hgt));
    }
    // the unlit beacon, tiny and far away from the first screen on: the goal is always in view
    var bd = lv.towerX - P.x;
    if (bd > 420) {
      var bxs = Math.round(250 - 70 * (1 - bd / (lv.towerX + 200)));
      ctx.globalAlpha = Math.min(1, (bd - 420) / 300);
      ctx.fillRect(bxs, horizon - 15, 3, 15); ctx.fillRect(bxs - 1, horizon - 17, 5, 2); ctx.fillRect(bxs - 2, horizon - 2, 7, 2);
      ctx.globalAlpha = 1;
    }
    // sea
    ctx.fillStyle = pal.water; ctx.fillRect(0, horizon, W, H - horizon);
    if (dusk > 0.3) { // a broken column of reflected light under the sinking sun
      ctx.fillStyle = EMBER; ctx.globalAlpha = dusk * 0.3;
      var rx = 236;
      for (i = 0; i < 6; i++) {
        var wv = 3 + Math.round(3 * Math.sin(time * 2 + i * 1.7));
        ctx.fillRect(rx - wv, horizon + 2 + i * 3, wv * 2, 1);
      }
      ctx.globalAlpha = 1;
    }
    // mid sandbars
    ctx.fillStyle = pal.mid;
    off = Math.floor(camX * 0.45);
    var midBase = Math.round(137 - vy * 0.45);
    if (midBase < H + 20) for (x = 0; x < W; x++) {
      hgt = Math.round(MID[(x + off) & 1023] * 8);
      ctx.fillRect(x, midBase - hgt, 1, H - midBase + hgt);
    }
  }

  // ---------------------------------------------------------------- world: tower, ground, water, decor
  function drawWorld(cx, cy) {
    var i, s, x, y, n = lv.solids.length, wy = Math.round(L.TUNE.water - cy);
    // tower body and lantern room
    var tx = Math.round(lv.towerX - cx);
    if (tx < W + 20 && tx + lv.towerW > -20) {
      var ty = Math.round(lv.topY - cy), by = Math.round(lv.baseY - cy);
      ctx.fillStyle = pal.ground; ctx.fillRect(tx + 6, ty, lv.towerW - 12, by - ty);
      ctx.fillRect(tx + 30, ty - 30, 3, 30); ctx.fillRect(tx + lv.towerW - 33, ty - 30, 3, 30);
      ctx.fillStyle = pal.dark; ctx.globalAlpha = 0.92; ctx.fillRect(tx + 33, ty - 30, lv.towerW - 66, 30); ctx.globalAlpha = 1; ctx.fillStyle = pal.ground;
      ctx.fillRect(tx + 22, ty - 36, lv.towerW - 44, 6); ctx.fillRect(tx + 40, ty - 41, lv.towerW - 80, 5);
      ctx.fillStyle = pal.rim; ctx.globalAlpha = 0.16;
      for (y = ty + 20; y < by; y += 20) ctx.fillRect(tx + 6, y, lv.towerW - 12, 1);
      ctx.globalAlpha = 0.5; ctx.fillRect(tx + 6, ty, 1, by - ty);
      ctx.globalAlpha = 1;
      // brazier
      var bx = Math.round(lv.brazierX - cx);
      ctx.fillStyle = pal.rim; ctx.fillRect(bx - 5, ty - 6, 10, 2); ctx.fillRect(bx - 3, ty - 4, 6, 4);
    }
    // tidal water shows wherever the ground is missing
    if (wy < H) {
      ctx.fillStyle = pal.water; ctx.fillRect(0, wy, W, H - wy);
      ctx.fillStyle = pal.rim; ctx.globalAlpha = 0.45;
      var c0 = Math.floor(cx / 9);
      for (i = 0; i < 38; i++) {
        var hsh = L.hash(c0 + i + Math.floor(time * 1.5 + L.hash(c0 + i) * 4) * 13.1);
        if (hsh < 0.3) ctx.fillRect(Math.round((c0 + i) * 9 - cx), wy + 1 + Math.floor(hsh * 20), 3, 1);
      }
      ctx.globalAlpha = 1;
    }
    for (i = 0; i < n; i++) {
      s = lv.solids[i];
      if (s.x + s.w < cx) continue;
      if (s.x > cx + W) break;
      x = Math.round(s.x - cx); y = Math.round(s.y - cy);
      var w = Math.round(s.x + s.w - cx) - x;
      ctx.fillStyle = pal.ground; ctx.fillRect(x, y, w, H - y + 4);
      ctx.fillStyle = pal.rim; ctx.fillRect(x, y, w, 1);
      ctx.globalAlpha = 0.35; ctx.fillRect(x, y + 1, 1, 10); ctx.fillRect(x + w - 1, y + 1, 1, 10);
      for (var px = (s.x | 0) % 11; px < w - 2; px += 11) if (L.hash(s.x + px) < 0.5) ctx.fillRect(x + px, y + 2 + ((px * 7) % 5), 2, 1);
      ctx.globalAlpha = 1;
    }
    for (i = 0; i < lv.ledges.length; i++) {
      s = lv.ledges[i]; x = Math.round(s.x - cx); y = Math.round(s.y - cy);
      if (x > W || x + s.w < 0 || y > H || y < -4) continue;
      ctx.fillStyle = pal.rim; ctx.fillRect(x, y, s.w, 1);
      ctx.fillStyle = pal.mid; ctx.fillRect(x + 1, y + 1, s.w - 2, 2);
      if (!s.top) { ctx.fillRect(x + 3, y + 3, 1, 3); ctx.fillRect(x + s.w - 4, y + 3, 1, 3); }
    }
    for (i = 0; i < lv.decor.length; i++) {
      var d = lv.decor[i]; x = Math.round(d.x - cx);
      if (x < -30 || x > W + 30) continue;
      y = Math.round(d.y - cy);
      if (d.type === 'reed') {
        ctx.fillStyle = pal.rim; ctx.globalAlpha = 0.7;
        var sway = Math.round(Math.sin(time * 1.4 + d.x * 0.1) * 1.2);
        ctx.fillRect(x, y - d.s, 1, d.s); ctx.fillRect(x + sway, y - d.s - 2, 1, 2); ctx.fillRect(x + 3, y - d.s + 2, 1, d.s - 2);
        ctx.globalAlpha = 1;
      } else if (d.type === 'post') {
        ctx.fillStyle = pal.ground; ctx.fillRect(x, y - d.s, 2, d.s);
        ctx.fillStyle = pal.rim; ctx.fillRect(x, y - d.s, 2, 1);
      } else if (d.type === 'rock') {
        ctx.fillStyle = pal.ground; ctx.fillRect(x, y - d.s, d.s * 2, d.s); ctx.fillRect(x + 1, y - d.s - 1, d.s * 2 - 2, 1);
        ctx.fillStyle = pal.rim; ctx.globalAlpha = 0.5; ctx.fillRect(x + 1, y - d.s - 1, d.s * 2 - 2, 1); ctx.globalAlpha = 1;
      } else { // rib of an old boat, curving inward
        ctx.fillStyle = pal.ground;
        for (var k = 0; k < d.s; k++) ctx.fillRect(x + Math.round(k * k / d.s * 0.35), y - k - 1, 2, 1);
        ctx.fillStyle = pal.rim; ctx.globalAlpha = 0.6; ctx.fillRect(x + Math.round(d.s * 0.35), y - d.s - 1, 2, 1); ctx.globalAlpha = 1;
      }
    }
    for (i = 0; i < lv.cairns.length; i++) {
      var c = lv.cairns[i]; x = Math.round(c.x - cx); y = Math.round(c.y - cy);
      if (x < -20 || x > W + 20) continue;
      ctx.fillStyle = pal.mid; ctx.fillRect(x - 5, y - 3, 10, 3); ctx.fillRect(x - 3, y - 6, 7, 3); ctx.fillRect(x - 2, y - 9, 4, 3);
      ctx.fillStyle = pal.rim; ctx.fillRect(x - 5, y - 3, 10, 1); ctx.fillRect(x - 3, y - 6, 7, 1); ctx.fillRect(x - 2, y - 9, 4, 1);
      ctx.fillRect(x - 2, y - 11, 4, 1);
    }
  }

  // ---------------------------------------------------------------- the lantern bearer
  function drawPlayer(x, y) {
    if (S.blink > 0 && (S.blink & 4)) return;
    var f = P.facing, sq = P.squash, dy = sq > 0.4 ? 1 : 0, wide = sq > 0.4 ? 1 : 0, thin = sq < -0.4 ? 1 : 0;
    var moving = P.grounded && Math.abs(P.vx) > 8, fr = Math.floor(P.walk * 2) & 3;
    ctx.fillStyle = pal.player;
    ctx.fillRect(x + 1, y + dy - thin, 4, 4);                                     // hood
    ctx.fillRect(x - wide + thin, y + 4, 6 + 2 * wide - 2 * thin, 4);              // cloak
    if (moving || !P.grounded) ctx.fillRect(f > 0 ? x - 1 : x + 6, y + 5 + (fr & 1), 1, 2); // cloak tail
    if (!P.grounded) { ctx.fillRect(x + 1, y + 8, 1, 1); ctx.fillRect(x + 4, y + 8, 1, 1); }
    else if (moving) { ctx.fillRect(x + 1 + (fr === 1 ? 1 : 0), y + 8, 1, fr === 3 ? 1 : 2); ctx.fillRect(x + 4 - (fr === 3 ? 1 : 0), y + 8, 1, fr === 1 ? 1 : 2); }
    else { ctx.fillRect(x + 1, y + 8, 1, 2); ctx.fillRect(x + 4, y + 8, 1, 2); }
    ctx.fillStyle = pal.ground; ctx.fillRect(f > 0 ? x + 3 : x + 1, y + 1 + dy - thin, 2, 2); // face in shadow
    // pole, chain, and the swinging lantern
    var tipX = x + 3 + f * 6, lx = tipX + Math.round(Math.sin(P.lant) * 3);
    ctx.fillStyle = pal.rim;
    ctx.fillRect(Math.min(x + 3 + f * 2, tipX), y + 3, Math.abs(f * 4) + 1, 1);
    ctx.fillRect(lx, y + 4, 1, 1); ctx.fillRect(lx - 1, y + 5, 3, 1);
    ctx.fillStyle = pal.pickup; ctx.fillRect(lx - 1, y + 6, 3, 2);
    if (S.fuel > 0.05) { ctx.fillStyle = WHITE; ctx.fillRect(lx, y + 6, 1, 1); }
  }

  // ---------------------------------------------------------------- things that glow on their own (drawn after the darkness)
  function drawMotes(cx, cy) {
    var i, m, x, y;
    ctx.fillStyle = pal.pickup;
    for (i = 0; i < lv.motes.length; i++) {
      m = lv.motes[i];
      if (m.taken || m.x < cx - 8) continue;
      if (m.x > cx + W + 8) { if (m.y > lv.baseY - 30) break; continue; }
      x = Math.round(m.x - cx); y = Math.round(m.y - cy + Math.sin(time * 2.4 + m.ph) * 1.6);
      ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
      if (Math.sin(time * 3 + m.ph * 3) > 0.6) { ctx.fillRect(x - 3, y, 1, 1); ctx.fillRect(x + 3, y, 1, 1); ctx.fillRect(x, y - 3, 1, 1); ctx.fillRect(x, y + 3, 1, 1); }
    }
  }
  function drawShades(cx, cy) {
    for (var i = 0; i < lv.shades.length; i++) {
      var sh = lv.shades[i];
      if (sh.state === 0 || sh.state === 5 || sh.alpha <= 0) continue;
      var x = Math.round(sh.x - cx), y = Math.round(sh.y - cy), wind = sh.state === 2, lunge = sh.state === 3;
      if (x < -20 || x > W + 20) continue;
      if (wind) { x += Math.round(Math.sin(time * 60) * 1.2); }
      ctx.globalAlpha = Math.min(1, sh.alpha);
      ctx.fillStyle = (wind && (S.steps & 4)) || lunge ? WHITE : pal.hazard;
      ctx.fillRect(x - 4, y - 2, 9, 5); ctx.fillRect(x - 3, y - 4, 7, 2); ctx.fillRect(x - 2, y - 5, 5, 1);
      for (var k = 0; k < 4; k++) ctx.fillRect(x - 4 + k * 3 - (k === 3 ? 1 : 0), y + 3, 1, 2 + Math.round((Math.sin(sh.ph * 2.3 + k * 1.9) + 1) * (lunge ? 3 : 1.6)));
      ctx.fillStyle = pal.dark; ctx.fillRect(x - 2, y - 1, 5, 1); ctx.fillRect(x - 1, y - 3, 3, 1); // a hollow slit: the shade is a torn piece of fog, not a face
      ctx.globalAlpha = 1;
    }
  }
  function drawFlames(cx, cy) {
    var i, c, x, y, fl;
    for (i = 0; i < lv.cairns.length; i++) {
      c = lv.cairns[i];
      if (!c.lit) continue;
      x = Math.round(c.x - cx); y = Math.round(c.y - cy);
      if (x < -20 || x > W + 20) continue;
      fl = Math.round(Math.sin(time * 9 + i) + Math.sin(time * 14.3));
      ctx.fillStyle = pal.pickup; ctx.fillRect(x - 1, y - 14, 2, 3); ctx.fillRect(x - 1 + (fl > 0 ? 1 : 0), y - 16 - (fl > 0 ? 1 : 0), 1, 2);
      ctx.fillStyle = WHITE; ctx.fillRect(x - 1, y - 12, 1, 1);
    }
    if (S.beaconLit) {
      x = Math.round(lv.brazierX - cx); y = Math.round(lv.topY - cy);
      fl = Math.round(Math.sin(time * 9) * 2 + Math.sin(time * 14.3));
      ctx.fillStyle = pal.pickup; ctx.fillRect(x - 4, y - 13, 8, 7); ctx.fillRect(x - 3, y - 17 - fl, 5, 5); ctx.fillRect(x - 1 + fl, y - 21 - fl, 2, 4);
      ctx.fillStyle = WHITE; ctx.fillRect(x - 2, y - 11, 4, 5); ctx.fillRect(x - 1, y - 14, 2, 3);
    }
  }
  function drawParticles(cx, cy) {
    var p = L.part, i, k, a;
    for (i = 0; i < p.n; i++) {
      if (p.life[i] <= 0) continue;
      k = p.kind[i]; a = p.life[i] / p.max[i];
      var x = Math.round(p.x[i] - cx), y = Math.round(p.y[i] - cy + (k === 0 || k === 3 ? Math.sin(time * 2 + i) * 2 : 0));
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      ctx.globalAlpha = k === 0 ? 0.3 * Math.sin(a * 3.14159) : (k === 3 ? 0.6 * Math.sin(a * 3.14159) : a);
      ctx.fillStyle = k === 2 ? pal.rim : (k === 0 ? pal.rim : pal.pickup);
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- darkness and light
  // Fill an offscreen canvas with the ambient dark, punch stepped holes for every light, lay it over the scene.
  function drawDarkness(cx, cy, lx, ly) {
    var i, c, m;
    if (S.darkA > 0.01) {
      mctx.globalCompositeOperation = 'source-over';
      mctx.clearRect(0, 0, W, H);
      mctx.globalAlpha = S.darkA; mctx.fillStyle = pal.dark; mctx.fillRect(0, 0, W, H);
      mctx.globalAlpha = 1; mctx.globalCompositeOperation = 'destination-out';
      var flick = 1 + 0.025 * L.vnoise(time * 9) + 0.015 * Math.sin(time * 23);
      light(mctx, lightSprite, lx, ly, S.lightR * flick);
      for (i = 0; i < lv.cairns.length; i++) { c = lv.cairns[i]; if (c.lit && c.x > cx - 60 && c.x < cx + W + 60) light(mctx, lightSprite, c.x - cx, c.y - cy - 12, 44 + 2 * Math.sin(time * 5 + i)); }
      mctx.globalAlpha = 0.75;
      for (i = 0; i < lv.motes.length; i++) {
        m = lv.motes[i];
        if (m.taken || m.x < cx - 12) continue;
        if (m.x > cx + W + 12) { if (m.y > lv.baseY - 30) break; continue; }
        light(mctx, lightSprite, m.x - cx, m.y - cy, 9);
      }
      mctx.globalAlpha = 1;
      if (S.beaconLit) light(mctx, lightSprite, lv.brazierX - cx, lv.topY - cy - 12, 60 + S.endT);
      ctx.drawImage(mask, 0, 0);
    }
    // warm additive glow so the light has color, not just absence of dark
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.08 + 0.6 * S.nightness;
    light(ctx, warmSprite, lx, ly, Math.min(S.lightR, 110) * 0.8);
    ctx.globalAlpha = 0.5;
    for (i = 0; i < lv.cairns.length; i++) { c = lv.cairns[i]; if (c.lit && c.x > cx - 60 && c.x < cx + W + 60) light(ctx, warmSprite, c.x - cx, c.y - cy - 12, 30); }
    if (S.beaconLit) {
      var bx = lv.brazierX - cx, by = lv.topY - cy - 12, ang = S.endT * 0.014;
      ctx.globalAlpha = 0.45; light(ctx, warmSprite, bx, by, 60);
      // the sweeping beam: two soft wedges
      ctx.fillStyle = SUN; ctx.globalAlpha = 0.045 + 0.02 * Math.sin(ang * 2);
      for (i = 0; i < 2; i++) {
        var a = ang + i * 3.14159, sp = 0.09;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - sp) * 420, by + Math.sin(a - sp) * 60);
        ctx.lineTo(bx + Math.cos(a + sp) * 420, by + Math.sin(a + sp) * 60 + 26);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function drawForeground(camX, vy) {
    // near silhouettes move faster than the play layer and pass in front of it
    var base = Math.round(H + 4 - vy * 1.4), off = Math.floor(camX * 1.4), x, i, hgt;
    if (base > H + 40) return;
    ctx.fillStyle = pal.dark;
    for (x = -4; x < W + 4; x++) {
      i = (x + off) & 511; hgt = FORE[i];
      if (hgt) { ctx.fillRect(x, base - hgt, 2, hgt); if (hgt > 20) ctx.fillRect(x - 1, base - hgt, 4, 2); else ctx.fillRect(x + 2 + Math.round(Math.sin(time * 1.2 + i)), base - hgt - 3, 1, 4); }
    }
  }
  function drawFog(camX) {
    var a = S.nightness * (0.25 + 0.5 * S.tension);
    if (a < 0.02) return;
    ctx.globalAlpha = a;
    for (var i = 0; i < 4; i++) {
      var w = 150 + i * 40, x = ((i * 137 - camX * (0.6 + i * 0.12) - time * (4 + i * 3)) % (W + w) + (W + w)) % (W + w) - w;
      ctx.drawImage(fogSprite, Math.round(x), 96 + i * 12, w, 34 + i * 6);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- text and overlays
  function drawOverlay(cx, cy) {
    var txt = pal.pickup;
    if (S.state === 'fade') { var f = S.fadeT < 85 ? S.fadeT / 70 : 1 - (S.fadeT - 85) / 55; ctx.globalAlpha = Math.max(0, Math.min(1, f)); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (S.flash > 0) { ctx.globalAlpha = Math.min(1, S.flash); ctx.fillStyle = SUN; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (S.state === 'title') {
      ctx.globalAlpha = 0.45; ctx.fillStyle = '#000'; ctx.fillRect(0, 34, W, 40); ctx.globalAlpha = 1;
      textCentered('LOW TIDE LANTERN', 44, 3, '#f0e2c8');
      textCentered('CARRY THE LIGHT TO THE BEACON', 64, 1, '#c8a8a0');
      if ((S.titleT >> 5) & 1 || S.titleT < 40) textCentered('PRESS ENTER', 96, 1, WHITE);
      textCentered('MOVE: ARROWS OR A D   JUMP: SPACE OR Z   FLARE: X', 160, 1, '#c8a8a0');
      textCentered('P: PAUSE   R: RESTART   M: MUTE   GAMEPAD WORKS TOO', 168, 1, '#c8a8a0');
    }
    if (S.hintT > 0 && S.state === 'play') { ctx.globalAlpha = Math.min(1, S.hintT / 40, (420 - S.hintT) / 40); textCentered('X: FLARE. IT COSTS LIGHT.', 164, 1, txt); ctx.globalAlpha = 1; }
    if (S.nearBrazier && S.state === 'play') { var bx = Math.round(lv.brazierX - cx), by = Math.round(lv.topY - cy); drawText('X', bx - 1, by - 22 + Math.round(Math.sin(time * 4)), 1, WHITE); }
    if (S.soundHint) textCentered('PRESS ANY KEY OR CLICK FOR SOUND', S.state === 'title' ? 144 : 172, 1, txt);
    if (S.muteT > 0) drawText(L.audio.isMuted() ? 'SOUND OFF' : 'SOUND ON', 4, 4, 1, txt);
    if (S.state === 'done') {
      var a = Math.min(1, (S.endT - 540) / 120);
      ctx.globalAlpha = 0.4 * a; ctx.fillStyle = '#000'; ctx.fillRect(0, 50, W, 62); ctx.globalAlpha = a;
      textCentered('THE BEACON IS LIT', 60, 2, WHITE);
      textCentered('THE TIDE CAN FIND ITS WAY HOME', 78, 1, '#ffe9c4');
      textCentered('LOW TIDE LANTERN', 92, 1, '#ffe9c4');
      textCentered('R: WALK AGAIN', 102, 1, '#ffe9c4');
      ctx.globalAlpha = 1;
    }
    if (S.paused) {
      ctx.globalAlpha = 0.6; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      textCentered('PAUSED', 72, 2, WHITE);
      textCentered('P: RESUME   R: RESTART   M: MUTE', 94, 1, '#c8c8d8');
    }
  }

  // ---------------------------------------------------------------- frame
  L.render = function (alpha) {
    S = L.S; P = L.P; cam = L.cam; lv = L.level;
    pal = L.updatePalette(S.mood);
    time = S.steps / 60 + (S.paused ? 0 : 0);
    // interpolate between the last two simulation steps; shake offsets the draw only, never the logic
    var cxf = cam.px + (cam.x - cam.px) * alpha, cyf = cam.py + (cam.y - cam.py) * alpha;
    var cx = Math.round(cxf + cam.shakeX), cy = Math.round(cyf + cam.shakeY);
    var px = P.px + (P.x - P.px) * alpha, py = P.py + (P.y - P.py) * alpha;
    var sx = Math.round(px - cx), sy = Math.round(py - cy);
    var lx = sx + 3 + P.facing * 6 + Math.round(Math.sin(P.lant) * 3), ly = sy + 6;
    var vy = cy + 134;
    view.sx = sx; view.sy = sy; view.sunY = Math.round(122 - S.sun * 70); view.sunX = SUN_X;
    view.flameX = Math.round(lv.brazierX - cx); view.flameY = Math.round(lv.topY - cy) - 11;

    drawBackdrop(cx, vy);
    drawWorld(cx, cy);
    drawDarkness(cx, cy, lx, ly);
    drawPlayer(sx, sy);
    drawFlames(cx, cy);
    drawMotes(cx, cy);
    drawShades(cx, cy);
    drawParticles(cx, cy);
    drawForeground(cx, vy);
    drawFog(cx);
    ctx.globalAlpha = 0.35 + 0.65 * S.nightness; ctx.drawImage(vignette, 0, 0); ctx.globalAlpha = 1;
    drawOverlay(cx, cy);
  };
})();
