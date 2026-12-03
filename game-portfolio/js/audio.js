// Low Tide Lantern: all sound is synthesized with WebAudio. No audio files.
// compute() maps game state to a handful of parameters; frame() glides the live nodes toward them.
(function () {
  'use strict';
  var L = window.LTL;
  var ctx = null, started = false, muted = false;
  var master, padF, padG, droneG, windF, windG, delay, fxBus, noiseBuf;
  var voices = [], drone = null, lastChord = -1, nextPulse = 0, nextSpark = 0, sparkStep = 0;
  var arng = L.makeRng(7); // separate generator so sound never disturbs the simulation's randomness

  // Pad chords: the third drops to minor at night and returns, an octave brighter, at dawn.
  var CHORDS = [[146.83, 220.0, 329.63, 369.99], [146.83, 174.61, 220.0, 329.63], [146.83, 220.0, 369.99, 440.0]];
  var SCALES = [[293.66, 329.63, 369.99, 440.0, 493.88], [293.66, 349.23, 440.0, 261.63, 329.63],
                [587.33, 659.26, 739.99, 880.0, 987.77, 1174.66]];
  var params = { chord: 0, cutoff: 700, pad: 0.5, drone: 0, pulse: 0, wind: 0.25, sparkle: 0.2, master: 0.8 };

  function lerp(a, b, t) { return a + (b - a) * t; }

  // State-driven audio: every value here depends on mood, tension, danger, fuel, or hush.
  function compute(S) {
    var m = S.mood, t = S.tension, n = S.nightness, lit = S.beaconLit;
    params.chord = lit ? 2 : (m < 0.5 ? 0 : (m < 1.5 ? 1 : 2));
    var nightBright = 0.06 + 0.26 * t;
    var bright = m <= 1 ? lerp(0.42, nightBright, m) : lerp(nightBright, 0.92, m - 1);
    params.cutoff = 260 * Math.pow(12, bright);
    params.pad = (m <= 1 ? lerp(0.5, 0.34, m) : lerp(0.34, 0.62, m - 1)) * (1 - 0.94 * S.hush);
    params.drone = n * (0.12 + 0.5 * t) * (1 - 0.4 * S.hush);
    var fear = Math.max(S.danger, S.fuel < 0.3 ? (0.3 - S.fuel) / 0.3 : 0, S.hush * 0.5);
    params.pulse = n > 0.3 && fear > 0.06 ? 44 + 66 * fear : 0;
    params.wind = m <= 1 ? lerp(0.22, 0.4, m) : lerp(0.4, 0.16, m - 1);
    params.sparkle = (m <= 1 ? lerp(0.22, 0.05, m) : lerp(0.05, 0.75, m - 1)) * (1 - S.hush);
    params.master = muted ? 0 : (S.paused ? 0.2 : 0.8);
    return params;
  }

  function start() {
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    started = true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); buildGraph(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; }
  }

  function buildGraph() {
    var t = ctx.currentTime, i, j;
    master = ctx.createGain(); master.gain.setValueAtTime(0, t);
    var comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // short feedback delay gives the plucked notes some air
    fxBus = ctx.createGain(); fxBus.gain.value = 1; fxBus.connect(master);
    delay = ctx.createDelay(1); delay.delayTime.value = 0.34;
    var fb = ctx.createGain(); fb.gain.value = 0.36;
    var wet = ctx.createGain(); wet.gain.value = 0.4;
    fxBus.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
    // pad: four voices, each a detuned pair, through one lowpass
    padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 500; padF.Q.value = 0.7;
    padG = ctx.createGain(); padG.gain.value = 0;
    padF.connect(padG); padG.connect(master);
    for (i = 0; i < 4; i++) {
      var pair = [];
      for (j = 0; j < 2; j++) {
        var o = ctx.createOscillator(); o.type = j ? 'sawtooth' : 'triangle';
        o.frequency.value = CHORDS[0][i]; o.detune.value = j ? 7 : -6;
        var g = ctx.createGain(); g.gain.value = j ? 0.05 : 0.11;
        o.connect(g); g.connect(padF); o.start(t); pair.push(o);
      }
      voices.push(pair);
    }
    // slow filter wobble
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoG = ctx.createGain(); lfoG.gain.value = 90;
    lfo.connect(lfoG); lfoG.connect(padF.frequency); lfo.start(t);
    // night drone: two low sines a hair apart, beating slowly
    droneG = ctx.createGain(); droneG.gain.value = 0; droneG.connect(master);
    for (i = 0; i < 2; i++) { var d = ctx.createOscillator(); d.type = 'sine'; d.frequency.value = i ? 73.9 : 73.42; d.connect(droneG); d.start(t); }
    // sea and wind: one looped noise buffer through a moving bandpass
    var len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuf.getChannelData(0), nr = L.makeRng(99);
    for (i = 0; i < len; i++) data[i] = nr() * 2 - 1;
    var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 420; windF.Q.value = 0.5;
    windG = ctx.createGain(); windG.gain.value = 0;
    src.connect(windF); windF.connect(windG); windG.connect(master); src.start(t);
    master.gain.setTargetAtTime(0.8, t, 0.8); // fade in, never a hard start
  }

  // Called once per rendered frame.
  function frame(S, silentSfx) {
    compute(S);
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime, i;
    master.gain.setTargetAtTime(params.master, t, muted ? 0.04 : 0.25);
    padF.frequency.setTargetAtTime(params.cutoff, t, 0.6);
    padG.gain.setTargetAtTime(params.pad, t, 0.9);
    droneG.gain.setTargetAtTime(params.drone * 0.5, t, 0.9);
    // the wash of the sea: gain and color swell on a slow cycle
    var wash = 0.6 + 0.4 * Math.sin(t * 0.55) * Math.sin(t * 0.13 + 1);
    windG.gain.setTargetAtTime(params.wind * wash * 0.5, t, 0.3);
    windF.frequency.setTargetAtTime(300 + 500 * wash + 500 * S.tension, t, 0.4);
    if (params.chord !== lastChord) {
      lastChord = params.chord;
      for (i = 0; i < 4; i++) {
        voices[i][0].frequency.setTargetAtTime(CHORDS[lastChord][i], t, 0.7);
        voices[i][1].frequency.setTargetAtTime(CHORDS[lastChord][i], t, 0.7);
      }
    }
    if (S.paused) return;
    // look-ahead scheduling on the audio clock
    if (params.pulse > 1) {
      if (nextPulse < t) nextPulse = t + 0.05;
      while (nextPulse < t + 0.15) {
        tone(52, 'sine', nextPulse, 0.012, 0.16, 0.5, 38, master);
        tone(48, 'sine', nextPulse + 0.17, 0.012, 0.14, 0.3, 36, master);
        nextPulse += 60 / params.pulse;
      }
    }
    if (nextSpark < t + 0.15) {
      if (nextSpark < t) nextSpark = t + 0.03;
      if (params.sparkle > 0.01 && S.state !== 'title' || S.state === 'title' && arng() < 0.6) {
        var sc = SCALES[params.chord], idx;
        if (params.chord === 2) { sparkStep = (sparkStep + 1 + (arng() < 0.3 ? 1 : 0)) % sc.length; idx = sparkStep; } // dawn notes climb
        else idx = Math.floor(arng() * sc.length);
        pluck(sc[idx], nextSpark, 0.1);
      }
      nextSpark += Math.min(7, (0.5 + arng() * 1.2) / Math.max(0.03, params.sparkle));
    }
  }

  // ---- small synthesis helpers. Every envelope ramps in and out, so nothing clicks.
  function tone(f, type, t0, attack, decay, gain, fEnd, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t0 + attack + decay);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + attack + decay);
    g.gain.linearRampToValueAtTime(0, t0 + attack + decay + 0.02);
    o.connect(g); g.connect(dest || master);
    o.start(t0); o.stop(t0 + attack + decay + 0.05);
  }
  function pluck(f, t0, gain) {
    tone(f, 'triangle', t0, 0.008, 1.1, gain, 0, fxBus);
    tone(f * 2.005, 'sine', t0, 0.008, 0.5, gain * 0.35, 0, fxBus);
  }
  function noise(t0, dur, gain, freq, type, fEnd) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t0);
    if (fEnd) f.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.3));
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0, arng() * 1.5); s.stop(t0 + dur + 0.02);
  }

  var silent = false;
  function sfx(name, a) {
    if (!ctx || ctx.state !== 'running' || silent) return;
    var t = ctx.currentTime + 0.005, i;
    switch (name) {
      case 'jump': tone(300, 'triangle', t, 0.006, 0.12, 0.09, 520); break;
      case 'land': noise(t, 0.09, 0.1 + 0.2 * a, 500, 'lowpass', 120); break;
      case 'step': noise(t, 0.04, 0.035, 1400, 'bandpass'); break;
      case 'mote': var sc = SCALES[0]; pluck(sc[a % 5] * (a >= 5 ? 4 : 2), t, 0.13); break;
      case 'cairn': for (i = 0; i < 3; i++) { pluck([293.66, 440, 587.33][i], t + i * 0.13, 0.16); } break;
      case 'flare': noise(t, 0.6, 0.3, 500, 'bandpass', 5000); tone(220, 'sawtooth', t, 0.02, 0.5, 0.07, 660, fxBus); break;
      case 'splash': noise(t, 0.4, 0.35, 2600, 'lowpass', 300); break;
      case 'windup': tone(880, 'sine', t, 0.25, 0.4, 0.05, 1320, fxBus); noise(t, 0.6, 0.06, 3000, 'highpass'); break;
      case 'hit': noise(t, 0.25, 0.35, 900, 'lowpass', 90); tone(110, 'sawtooth', t, 0.01, 0.3, 0.14, 50); break;
      case 'fail': for (i = 0; i < 4; i++) tone([440, 349.23, 293.66, 220][i], 'triangle', t + i * 0.22, 0.02, 0.7, 0.1, 0, fxBus); break;
      case 'ignite':
        noise(t, 1.6, 0.4, 200, 'lowpass', 6000);
        for (i = 0; i < 5; i++) pluck([146.83, 220, 293.66, 369.99, 587.33][i], t + 0.15 + i * 0.16, 0.2);
        tone(73.42, 'sine', t, 0.05, 2.5, 0.4, 0); break;
      case 'pause': tone(440, 'sine', t, 0.01, 0.15, 0.06, 0); break;
    }
  }

  L.audio = {
    start: start, frame: function (S, manual) { silent = !!manual; frame(S); }, sfx: sfx, compute: function (S) { var p = compute(S), o = {}; for (var k in p) o[k] = p[k]; return o; },
    toggleMute: function () { muted = !muted; if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.04); },
    isMuted: function () { return muted; }, isStarted: function () { return started; },
    contextState: function () { return ctx ? ctx.state : 'none'; }
  };
})();
