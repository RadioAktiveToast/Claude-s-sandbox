// Low Tide Lantern: level builder. One continuous side-scrolling level in three acts,
// assembled from small chunk functions with a seeded generator so every run is identical.
(function () {
  'use strict';
  var L = window.LTL;

  L.buildLevel = function (seed) {
    var rng = L.makeRng(seed);
    var lv = { solids: [], ledges: [], motes: [], cairns: [], shades: [], decor: [], zones: [],
               act2X: 0, act3X: 0, baseY: 0, towerX: 0, towerW: 130, towerH: 0, topY: 0,
               brazierX: 0, hintX: 0, endX: 0 };
    var x = -220, h = 0, gapOpen = false; // gapOpen: the last thing placed was water, so never add more

    function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }
    function mote(mx, my) { lv.motes.push({ x: mx, y: my, taken: false, ph: rng() * 6.283 }); }
    function decor(type, dx, dy, s) { lv.decor.push({ type: type, x: dx, y: dy, s: s }); }
    function seg(len) {
      gapOpen = false;
      lv.solids.push({ x: x, y: h, w: len, h: 700 });
      // light scatter of reeds and stakes so the flat never feels empty
      var n = Math.floor(len / 70);
      for (var i = 0; i < n; i++) {
        var r = rng();
        if (r < 0.45) decor('reed', x + 8 + rng() * (len - 16), h, ri(3, 7));
        else if (r < 0.6) decor('post', x + 8 + rng() * (len - 16), h, ri(5, 13));
        else if (r < 0.7) decor('rock', x + 8 + rng() * (len - 20), h, ri(2, 4));
      }
      x += len;
    }
    function zone(name, tension, hush) { lv.zones.push({ x: x, name: name, tension: tension, hush: hush || 0 }); }
    function stroll(len, n) {
      var x0 = x; seg(len);
      for (var i = 0; i < n; i++) mote(x0 + len * (i + 1) / (n + 1), h - 8 - rng() * 5);
    }
    function channel(w, arc) {
      if (gapOpen) return;
      gapOpen = true;
      if (arc) { mote(x + w / 2 - 9, h - 17); mote(x + w / 2, h - 24); mote(x + w / 2 + 9, h - 17); }
      x += w;
    }
    function stones(n, withMotes) {
      var h0 = h;
      if (gapOpen) seg(40);
      for (var i = 0; i < n; i++) {
        x += ri(19, 22);
        var w = ri(22, 26); h = h0 + ri(-2, 2);
        if (withMotes && (i % 2 === 0)) mote(x + w / 2, h - 12);
        lv.solids.push({ x: x, y: h, w: w, h: 700 }); x += w;
      }
      x += ri(19, 22); h = h0; gapOpen = true;
    }
    function stepUp(d) { h -= d; }
    function stepDown(d) { h += d; }
    function shelf() {
      var x0 = x; seg(130);
      lv.ledges.push({ x: x0 + 44, y: h - 22, w: 42 });
      mote(x0 + 54, h - 31); mote(x0 + 65, h - 31); mote(x0 + 76, h - 31);
    }
    function wreck() {
      var x0 = x; seg(150);
      for (var i = 0; i < 6; i++) decor('rib', x0 + 22 + i * 20, h, 16 + Math.round(8 * Math.sin((i + 0.5) / 6 * Math.PI)));
      mote(x0 + 62, h - 12); mote(x0 + 92, h - 12);
    }
    function cairn() {
      var x0 = x; seg(120);
      lv.cairns.push({ x: x0 + 60, y: h, lit: false });
    }
    function shade(dx) {
      lv.shades.push({ hx: x + dx, hy: h - 46 - rng() * 14, x: 0, y: 0, vx: 0, vy: 0, state: 0, timer: 0,
                       tx: 0, ty: 0, alpha: 0, ang: 0.5 + rng() * 2.1, ph: rng() * 6.283 });
    }
    // A run of random chunks. o.hard raises the share of jumps, o.motes thins or thickens pickups,
    // o.shade is the chance that a chunk brings a shade with it.
    function mix(n, o) {
      for (var i = 0; i < n; i++) {
        if (o.shade && rng() < o.shade) shade(ri(40, 140));
        var r = rng(), m = o.motes;
        if (r < 0.26) stroll(ri(150, 230), Math.round(m * ri(1, 3)));
        else if (r < 0.26 + 0.2 * o.hard) { stroll(ri(70, 110), Math.round(m)); stones(ri(2, 4), m >= 0.6); }
        else if (r < 0.52 + 0.1 * o.hard) { stroll(ri(80, 130), Math.round(m * ri(0, 1))); channel(ri(15, 25), m >= 0.6 || rng() < m); }
        else if (r < 0.72) {
          var d = ri(7, 11);
          if (h - d > -40 && rng() < 0.55) { stroll(ri(60, 100), 0); stepUp(d); stroll(ri(90, 140), Math.round(m * ri(1, 2))); }
          else if (h < -6) { stroll(ri(70, 110), Math.round(m)); stepDown(Math.min(d, -h)); stroll(ri(70, 110), Math.round(m)); }
          else stroll(ri(140, 200), Math.round(m * 2));
        }
        else if (r < 0.86) { if (m >= 0.5) shelf(); else stroll(130, 1); }
        else wreck();
        if (rng() < 0.5) channel(ri(14, 22), rng() < m * 0.7);
      }
      stroll(90, 0);
    }

    // ---------- Act 1: Dusk. Calm, teaches walking, jumping, and that motes feed the light.
    zone('shore', 0.06);
    seg(420);
    stroll(240, 3);
    channel(14, true);
    stroll(200, 2);
    stepUp(8); stroll(150, 2); stepDown(8);
    stroll(120, 1); channel(18, true);
    shelf();
    stroll(90, 0); stones(2, true);
    wreck();
    zone('flats', 0.14);
    mix(19, { hard: 0.35, motes: 0.9, shade: 0 });
    while (h < 0) { stepDown(Math.min(8, -h)); stroll(80, 1); }
    cairn();
    lv.act2X = x;

    // ---------- Act 2: Night. The light follows the fuel and shades gather at its rim.
    zone('nightfall', 0.35);
    stroll(200, 3);
    lv.hintX = x;
    shade(150); stroll(260, 2);
    mix(12, { hard: 0.45, motes: 0.55, shade: 0.45 });
    cairn();
    zone('deep', 0.55);
    mix(17, { hard: 0.7, motes: 0.45, shade: 0.6 });
    cairn();
    zone('pocket', 0.22);
    stroll(260, 5);
    zone('wrecks', 0.72);
    wreck(); channel(20, true);
    mix(17, { hard: 0.9, motes: 0.38, shade: 0.75 });
    while (h < 0) { stepDown(Math.min(8, -h)); stroll(80, 1); }
    cairn();
    // The long dark: almost no pickups, almost no music, three shades at the rim.
    zone('longdark', 0.95, 1);
    shade(120); stroll(600, 0);
    shade(60); channel(18, false); stroll(560, 1);
    shade(100); stones(2, false); stroll(520, 0);
    zone('firstlight', 0.4);
    stroll(260, 5);
    cairn();
    lv.act3X = x;

    // ---------- Act 3: Dawn. A rising causeway, then the climb.
    zone('causeway', 0.25);
    for (var c = 0; c < 8; c++) { stroll(ri(110, 150), 1); stepUp(9); }
    stroll(140, 2);
    zone('climb', 0.15);
    var bx = x; seg(520);
    lv.baseY = h;
    lv.towerX = bx + 190;
    var N = 38, pos = 0, dir = 1;
    for (var i = 0; i < N; i++) {
      var w = (i % 7 === 6) ? 52 : ri(26, 32);
      var lx = lv.towerX + 4 + pos;
      if (i % 7 === 6) { lx = Math.min(lx, lv.towerX + 76); mote(lx + 16, h - 20 * (i + 1) - 9); mote(lx + 34, h - 20 * (i + 1) - 9); }
      else if (i % 3 === 1) mote(lx + w / 2, h - 20 * (i + 1) - 10);
      lv.ledges.push({ x: lx, y: h - 20 * (i + 1), w: w });
      pos += dir * ri(20, 27);
      if (pos > 92) { pos = 92; dir = -1; } else if (pos < 0) { pos = 0; dir = 1; }
    }
    lv.topY = h - 20 * (N + 1);
    lv.towerH = lv.baseY - lv.topY;
    lv.ledges.push({ x: lv.towerX - 12, y: lv.topY, w: lv.towerW + 24, top: true });
    lv.brazierX = lv.towerX + lv.towerW / 2;
    lv.endX = bx + 500;
    lv.nightShadeCount = lv.shades.length;
    return lv;
  };
})();
