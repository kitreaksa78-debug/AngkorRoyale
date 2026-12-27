/*
 * audio.js — WebAudio synthesised SFX for Angkor Royale (no audio files).
 */
export function createAudio() {
  var ctx = null, master = null, noiseBuf = null, muted = false, planeNodes = null;

  function ensure() {
    try {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return ctx;
    } catch (e) { return null; }
  }

  function now() { return ctx.currentTime; }

  function tone(type, f0, f1, dur, vol, delay) {
    if (!ctx || vol <= 0.001) return;
    var t = now() + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise(dur, vol, ftype, f0, f1, q, delay) {
    if (!ctx || vol <= 0.001) return;
    var t = now() + (delay || 0);
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = ftype; f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    var off = Math.random() * 0.6;
    s.start(t, off); s.stop(t + dur + 0.04);
  }

  var api = {
    ensure: ensure,
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    ui: function () { ensure(); tone('triangle', 520, 430, 0.06, 0.2); },
    shot: function (w, vol) {
      ensure(); vol = vol === undefined ? 1 : vol;
      if (vol <= 0.02) return;
      if (w === 'pistol') { noise(0.11, 0.45 * vol, 'bandpass', 1500, 600, 0.8); tone('triangle', 200, 80, 0.09, 0.3 * vol); }
      else if (w === 'smg') { noise(0.075, 0.34 * vol, 'bandpass', 1900, 1000, 1.0); tone('square', 230, 120, 0.045, 0.14 * vol); }
      else if (w === 'shotgun') { noise(0.3, 0.7 * vol, 'lowpass', 1700, 240, 0.6); tone('sine', 135, 45, 0.22, 0.5 * vol); }
      else if (w === 'sniper') { noise(0.42, 0.8 * vol, 'lowpass', 2400, 190, 0.5); tone('sine', 110, 36, 0.3, 0.52 * vol); }
      else { noise(0.16, 0.55 * vol, 'bandpass', 1150, 400, 0.8); tone('sawtooth', 150, 60, 0.11, 0.28 * vol); }
    },
    hit: function (vol) { ensure(); vol = vol === undefined ? 1 : vol; tone('square', 1350, 950, 0.045, 0.2 * vol); noise(0.035, 0.16 * vol, 'highpass', 2600, 2600, 0.7); },
    kill: function () { ensure(); tone('sine', 880, 880, 0.09, 0.26); tone('sine', 1320, 1320, 0.16, 0.24, 0.08); },
    hurt: function (vol) { ensure(); vol = vol === undefined ? 1 : vol; tone('sawtooth', 150, 70, 0.16, 0.32 * vol); noise(0.1, 0.26 * vol, 'lowpass', 650, 220, 0.7); },
    pickup: function () { ensure(); tone('sine', 660, 660, 0.06, 0.22); tone('sine', 990, 990, 0.09, 0.2, 0.055); },
    reload: function () { ensure(); noise(0.06, 0.22, 'highpass', 2200, 1600, 0.8); tone('square', 330, 280, 0.05, 0.12, 0.03); },
    reloaded: function () { ensure(); tone('square', 420, 560, 0.06, 0.16); noise(0.04, 0.18, 'highpass', 2600, 2600, 0.8, 0.02); },
    heal: function () { ensure(); tone('sine', 523, 523, 0.1, 0.2); tone('sine', 659, 659, 0.1, 0.2, 0.09); tone('sine', 784, 784, 0.16, 0.2, 0.18); },
    hurtZone: function () { ensure(); tone('square', 240, 160, 0.08, 0.18); },
    zoneWarn: function () { ensure(); tone('square', 540, 700, 0.1, 0.16); tone('square', 700, 540, 0.1, 0.16, 0.13); },
    land: function () { ensure(); noise(0.16, 0.35, 'lowpass', 500, 120, 0.7); },
    win: function () {
      ensure();
      var notes = [523, 587, 659, 784, 880, 1047, 1319];
      for (var i = 0; i < notes.length; i++) {
        tone('triangle', notes[i], notes[i], 0.3, 0.24, i * 0.11);
        tone('sine', notes[i] * 2, notes[i] * 2, 0.2, 0.08, i * 0.11);
      }
      tone('sine', 523, 523, 0.8, 0.18, notes.length * 0.11);
      tone('sine', 659, 659, 0.8, 0.16, notes.length * 0.11);
      tone('sine', 784, 784, 0.9, 0.16, notes.length * 0.11);
    },
    lose: function () {
      ensure();
      var ns = [392, 349, 311, 262, 196];
      for (var i = 0; i < ns.length; i++) tone('triangle', ns[i], ns[i] * 0.98, 0.32, 0.22, i * 0.18);
    },
    planeStart: function () {
      ensure(); if (!ctx || planeNodes) return;
      try {
        var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; f.Q.value = 0.8;
        var g = ctx.createGain(); g.gain.value = 0.0001;
        s.connect(f); f.connect(g); g.connect(master); s.start();
        g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.6);
        var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 62;
        var og = ctx.createGain(); og.gain.value = 0.0001; o.connect(og); og.connect(master); o.start();
        og.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.8);
        planeNodes = { s: s, g: g, o: o, og: og };
      } catch (e) { planeNodes = null; }
    },
    planeStop: function () {
      if (!ctx || !planeNodes) return;
      try {
        var t = ctx.currentTime, p = planeNodes;
        p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), t); p.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        p.og.gain.cancelScheduledValues(t); p.og.gain.setValueAtTime(Math.max(0.0001, p.og.gain.value), t); p.og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        p.s.stop(t + 0.35); p.o.stop(t + 0.35);
      } catch (e) { /* ignore */ }
      planeNodes = null;
    }
  };
  return api;
}
