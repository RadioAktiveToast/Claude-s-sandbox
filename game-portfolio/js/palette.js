// Low Tide Lantern: palette data and helpers.
// The whole game uses one small palette per act. Everything on screen is tinted
// from this structure, and the colorblind test reads it directly.
(function () {
  'use strict';
  var L = window.LTL = window.LTL || {};

  L.PALETTE = {
    // Minimum WCAG contrast ratio that every gameplay-critical pair must keep,
    // also under simulated protanopia, deuteranopia, and tritanopia.
    minContrast: 3.0,
    // Every color that can sit directly behind the player, a pickup, or a hazard.
    backgroundKeys: ['skyTop', 'skyLow', 'far', 'mid', 'water', 'ground'],
    // Pairs checked in every act. Hazard pairs are checked where hasHazard is true
    // (hazards only exist during the night act; the level test asserts that).
    criticalPairs: [['player', 'background'], ['pickup', 'background'],
                    ['hazard', 'background'], ['pickup', 'hazard']],
    acts: [
      { name: 'dusk', hasHazard: false,
        skyTop: [40, 30, 68], skyLow: [88, 40, 64], far: [62, 36, 66], mid: [44, 28, 54],
        water: [34, 30, 62], ground: [17, 12, 26], rim: [168, 98, 88],
        player: [240, 226, 200], hazard: [100, 120, 165], pickup: [255, 236, 150],
        dark: [10, 6, 20], darkAlpha: 0.36 },
      { name: 'night', hasHazard: true,
        skyTop: [5, 7, 18], skyLow: [13, 19, 38], far: [9, 13, 28], mid: [7, 9, 21],
        water: [9, 17, 33], ground: [3, 4, 10], rim: [56, 76, 112],
        player: [226, 228, 216], hazard: [100, 120, 165], pickup: [255, 240, 160],
        dark: [2, 3, 10], darkAlpha: 0.95 },
      { name: 'dawn', hasHazard: false,
        skyTop: [54, 78, 126], skyLow: [156, 98, 94], far: [112, 88, 108], mid: [80, 66, 92],
        water: [56, 82, 120], ground: [28, 22, 36], rim: [236, 176, 132],
        player: [252, 246, 232], hazard: [150, 160, 215], pickup: [255, 250, 206],
        dark: [22, 16, 32], darkAlpha: 0.0 }
    ]
  };

  var KEYS = ['skyTop', 'skyLow', 'far', 'mid', 'water', 'ground', 'rim', 'player', 'hazard', 'pickup', 'dark'];
  L.PALETTE.keys = KEYS;

  function lerp(a, b, t) { return a + (b - a) * t; }

  // Numeric palette at mood m (0 dusk, 1 night, 2 dawn). Used by tests and by the cache below.
  L.paletteAt = function (m, out) {
    out = out || {};
    if (m < 0) m = 0; if (m > 2) m = 2;
    var i = m < 1 ? 0 : 1, t = m - i, A = L.PALETTE.acts[i], B = L.PALETTE.acts[i + 1];
    for (var k = 0; k < KEYS.length; k++) {
      var key = KEYS[k], o = out[key] || (out[key] = [0, 0, 0]);
      o[0] = Math.round(lerp(A[key][0], B[key][0], t));
      o[1] = Math.round(lerp(A[key][1], B[key][1], t));
      o[2] = Math.round(lerp(A[key][2], B[key][2], t));
    }
    out.darkAlpha = lerp(A.darkAlpha, B.darkAlpha, t);
    return out;
  };

  // Cached CSS strings. Strings are rebuilt only when the quantized mood changes,
  // so the render loop never builds color strings per frame.
  var cur = L.pal = { q: -1, num: {}, band: [] };
  function css(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  L.updatePalette = function (m) {
    var q = Math.round(m * 64);
    if (q === cur.q) return cur;
    cur.q = q;
    var n = L.paletteAt(q / 64, cur.num);
    for (var k = 0; k < KEYS.length; k++) cur[KEYS[k]] = css(n[KEYS[k]]);
    for (var i = 0; i < 7; i++) {
      var t = i / 6;
      cur.band[i] = 'rgb(' + Math.round(lerp(n.skyTop[0], n.skyLow[0], t)) + ',' +
        Math.round(lerp(n.skyTop[1], n.skyLow[1], t)) + ',' + Math.round(lerp(n.skyTop[2], n.skyLow[2], t)) + ')';
    }
    return cur;
  };

  // Seeded generator (mulberry32). All simulation randomness comes from one of these.
  L.makeRng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
})();
