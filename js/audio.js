/* Lumen — WebAudio synth. No files. Safe if AudioContext is missing. */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var padTimer = null;
  var arpTimer = null;
  var windStarted = false;
  var chordIndex = 0;
  var intensity = 0;
  var layerGains = { pluck: null, drum: null, pulse: null };
  var pluckTimer = null, drumTimer = null, pulseTimer = null, pluckMs = 0;
  var pluckStep = 0, drumStep = 0;
  var SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
  var PROGRESSION = [[38, 45, 50], [41, 48, 53], [36, 43, 48]];

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      ['pluck', 'drum', 'pulse'].forEach(function (k) {
        var lg = ctx.createGain(); lg.gain.value = 0; lg.connect(master); layerGains[k] = lg;
      });
    } catch (e) { ctx = null; }
    return ctx;
  }

  function resume() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }

  function tone(opts) {
    if (muted || !ensure()) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + (opts.dur || 0.2));
    var vol = opts.vol == null ? 0.25 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.2));
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + (opts.dur || 0.2) + 0.03);
  }

  function noise(opts) {
    if (muted || !ensure()) return;
    var dur = opts.dur || 0.25;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = opts.filter || 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 800, ctx.currentTime);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, ctx.currentTime + dur);
    var g = ctx.createGain(); g.gain.value = opts.vol == null ? 0.2 : opts.vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function layerTone(layer, opts) {
    if (muted || !ctx || !layerGains[layer]) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'triangle';
    o.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + (opts.dur || 0.2));
    var vol = opts.vol == null ? 0.2 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.2));
    o.connect(g); g.connect(layerGains[layer]);
    o.start(t0); o.stop(t0 + (opts.dur || 0.2) + 0.03);
  }

  function layerNoise(layer, opts) {
    if (muted || !ctx || !layerGains[layer]) return;
    var dur = opts.dur || 0.2;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = opts.filter || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 700, ctx.currentTime);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, ctx.currentTime + dur);
    var g = ctx.createGain(); g.gain.value = opts.vol == null ? 0.2 : opts.vol;
    src.connect(f); f.connect(g); g.connect(layerGains[layer]);
    src.start();
  }

  function arpTick() {
    if (muted || !ctx || intensity < 1) return;
    var chord = PROGRESSION[chordIndex % PROGRESSION.length];
    var seq = [0, 7, 12, 7, 4, 12, 7, 16];
    var n = chord[0] + 24 + seq[pluckStep % seq.length] + (intensity >= 3 ? 12 : 0);
    pluckStep += 1;
    layerTone('pluck', { type: 'triangle', freq: midi(n), dur: 0.34, vol: 0.16, attack: 0.008 });
    if (intensity >= 3) layerTone('pluck', { type: 'sine', freq: midi(n + 12), dur: 0.2, vol: 0.06, delay: 0.05 });
  }

  var DRUM_PATTERN = [1, 0, 0.55, 0.3, 0, 0.7, 0.25, 0];
  function drumTick() {
    if (muted || !ctx || intensity < 2) return;
    var v = DRUM_PATTERN[drumStep % DRUM_PATTERN.length];
    drumStep += 1;
    if (!v) return;
    layerTone('drum', { type: 'sine', freq: 112, to: 54, dur: 0.18, vol: 0.34 * v, attack: 0.004 });
    layerNoise('drum', { dur: 0.09, freq: 1900, to: 420, vol: 0.12 * v });
  }

  function pulseTick() {
    if (muted || !ctx || intensity < 3) return;
    layerTone('pulse', { type: 'sine', freq: 62, to: 44, dur: 0.9, vol: 0.24, attack: 0.12 });
    layerTone('pulse', { type: 'triangle', freq: 124, to: 88, dur: 0.7, vol: 0.07, attack: 0.1, delay: 0.04 });
  }

  function syncLayers() {
    var wantArp = intensity >= 1, arpMs = intensity >= 3 ? 190 : 340;
    if (wantArp && (!pluckTimer || arpMs !== pluckMs)) {
      if (pluckTimer) clearInterval(pluckTimer);
      pluckMs = arpMs; pluckTimer = setInterval(arpTick, arpMs);
    } else if (!wantArp && pluckTimer) { clearInterval(pluckTimer); pluckTimer = null; }
    var wantDrum = intensity >= 2;
    if (wantDrum && !drumTimer) drumTimer = setInterval(drumTick, 260);
    else if (!wantDrum && drumTimer) { clearInterval(drumTimer); drumTimer = null; }
    var wantPulse = intensity >= 3;
    if (wantPulse && !pulseTimer) pulseTimer = setInterval(pulseTick, 1150);
    else if (!wantPulse && pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
  }

  var api = {
    init: function () { ensure(); resume(); },
    unlock: resume,
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.55;
    },
    setIntensity: function (level) {
      level = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
      intensity = level;
      if (!ensure()) return;
      var t = ctx.currentTime;
      function ramp(layer, target) {
        var g = layerGains[layer];
        if (!g) return;
        try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(target, t, 0.35); }
        catch (e) { g.gain.value = target; }
      }
      ramp('pluck', level >= 1 ? 0.85 : 0);
      ramp('drum', level >= 2 ? 0.9 : 0);
      ramp('pulse', level >= 3 ? 0.95 : 0);
      syncLayers();
    },
    getIntensity: function () { return intensity; },
    click: function () { tone({ type: 'triangle', freq: 520, to: 660, dur: 0.07, vol: 0.12 }); },
    mote: function (chain) {
      var n = 62 + SCALE[Math.min(SCALE.length - 1, chain % SCALE.length)];
      tone({ type: 'triangle', freq: midi(n), dur: 0.22, vol: 0.2 });
      tone({ type: 'sine', freq: midi(n + 12), dur: 0.16, vol: 0.07, delay: 0.01 });
    },
    pulse: function () {
      tone({ type: 'sine', freq: 150, to: 42, dur: 0.42, vol: 0.5 });
      noise({ dur: 0.3, freq: 2200, to: 300, vol: 0.16 });
      tone({ type: 'triangle', freq: 880, to: 1320, dur: 0.25, vol: 0.08 });
    },
    dash: function () { noise({ dur: 0.22, freq: 300, to: 2600, filter: 'bandpass', vol: 0.22 }); },
    burn: function () {
      noise({ dur: 0.2, freq: 1200, to: 180, vol: 0.2 });
      tone({ type: 'sawtooth', freq: 220, to: 70, dur: 0.2, vol: 0.12 });
    },
    hit: function () {
      tone({ type: 'square', freq: 110, to: 55, dur: 0.35, vol: 0.3 });
      noise({ dur: 0.25, freq: 500, to: 100, vol: 0.25 });
    },
    heartbeat: function () {
      tone({ type: 'sine', freq: 58, to: 40, dur: 0.16, vol: 0.4, attack: 0.02 });
      tone({ type: 'sine', freq: 52, to: 36, dur: 0.2, vol: 0.28, attack: 0.02, delay: 0.17 });
    },
    combo: function (mult) {
      var n = 72 + Math.min(12, mult * 2);
      tone({ type: 'triangle', freq: midi(n), to: midi(n + 7), dur: 0.16, vol: 0.12 });
      tone({ type: 'sine', freq: midi(n + 12), dur: 0.22, vol: 0.05, delay: 0.03 });
    },
    power: function () {
      [0, 4, 7, 12].forEach(function (s, i) { tone({ type: 'triangle', freq: midi(72 + s), dur: 0.2, vol: 0.16, delay: i * 0.06 }); });
    },
    waveClear: function () {
      [0, 7, 12, 16, 19].forEach(function (s, i) { tone({ type: 'sine', freq: midi(67 + s), dur: 0.5, vol: 0.18, delay: i * 0.07 }); });
    },
    boss: function () {
      tone({ type: 'sawtooth', freq: 55, to: 41, dur: 1.4, vol: 0.32, attack: 0.15 });
      tone({ type: 'sawtooth', freq: 82.5, to: 61, dur: 1.4, vol: 0.18, attack: 0.15 });
    },
    over: function () {
      [0, -3, -7, -12, -17].forEach(function (s, i) { tone({ type: 'triangle', freq: midi(69 + s), dur: 0.6, vol: 0.2, delay: i * 0.14 }); });
    },
    startPad: function () {
      if (padTimer || !ensure()) return;
      function chord() {
        if (muted || !ctx) return;
        var notes = PROGRESSION[chordIndex % PROGRESSION.length];
        chordIndex += 1;
        var t = ctx.currentTime;
        notes.forEach(function (n, idx) {
          var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
          o.type = idx === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = midi(n);
          f.type = 'lowpass'; f.frequency.value = 360 + idx * 60; f.Q.value = 0.7;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.045 : 0.03, t + 2.2);
          g.gain.linearRampToValueAtTime(0.0001, t + 5.6);
          o.connect(f); f.connect(g); g.connect(master);
          o.start(t); o.stop(t + 5.8);
        });
      }
      function bell() {
        if (muted || !ctx) return;
        var n = 74 + SCALE[Math.floor(Math.random() * SCALE.length)];
        tone({ type: 'triangle', freq: midi(n), dur: 1.5, vol: 0.035, attack: 0.04 });
      }
      function wind() {
        if (windStarted || !ctx) return;
        windStarted = true;
        var dur = 5;
        var len = Math.floor(ctx.sampleRate * dur);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / len * Math.PI * 2));
        var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.5;
        var g = ctx.createGain(); g.gain.value = 0.018;
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
      }
      chord();
      wind();
      padTimer = setInterval(chord, 5600);
      arpTimer = setInterval(bell, 2100);
    }
  };

  global.LumenAudio = api;
})(window);
