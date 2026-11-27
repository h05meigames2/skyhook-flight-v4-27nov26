/* SKYHOOK — Aurora Fjord Run
 * audio.js — every sound is synthesized with WebAudio. No audio files,
 * no network. Engine hum, wind rush, ring chimes, drop whistle, touchdown
 * thud, stall and low-fuel warnings. Created lazily on the first user
 * gesture so browsers allow it. */
(function () {
  'use strict';
  var C = window.SKYHOOK;

  function SkyAudio() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windSrc = null;
    this.windGain = null;
    this.windFilter = null;
    this.muted = false;
    this.started = false;
  }

  SkyAudio.prototype.ensure = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: detuned saws through a low-pass, pitch follows throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 1.2;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth'; this.engineOsc2.frequency.value = 93;
    var g2 = ctx.createGain(); g2.gain.value = 0.4;
    this.engineOsc.connect(lp); this.engineOsc2.connect(g2); g2.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();

    // Wind: looped noise buffer through a band-pass, gain follows speed.
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = buf; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 480; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSrc.start();
    this.started = true;
  };

  // Called every frame with live flight state.
  SkyAudio.prototype.update = function (throttle, speed01, airborne) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var eg = airborne ? 0.05 + throttle * 0.11 : 0.0;
    this.engineGain.gain.setTargetAtTime(eg, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(52 + throttle * 68, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(78 + throttle * 102, t, 0.1);
    this.windGain.gain.setTargetAtTime(airborne ? speed01 * speed01 * 0.16 : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(320 + speed01 * 900, t, 0.2);
  };

  SkyAudio.prototype.tone = function (freq, dur, type, vol, when) {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime + (when || 0);
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.25, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  };

  SkyAudio.prototype.chime = function () {
    // Ring collected: bright major arpeggio.
    this.tone(523.25, 0.5, 'sine', 0.3, 0);
    this.tone(659.25, 0.5, 'sine', 0.3, 0.07);
    this.tone(783.99, 0.7, 'sine', 0.32, 0.14);
    this.tone(1046.5, 0.9, 'sine', 0.22, 0.21);
  };
  SkyAudio.prototype.dropWhistle = function () {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(); var g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 1.1);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1.25);
  };
  SkyAudio.prototype.thud = function (hard) {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(); var g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(hard ? 70 : 95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    g.gain.setValueAtTime(hard ? 0.5 : 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.35);
    if (hard) this.tone(140, 0.4, 'square', 0.12, 0);
  };
  SkyAudio.prototype.warnBeep = function () {
    this.tone(880, 0.18, 'square', 0.12, 0);
    this.tone(880, 0.18, 'square', 0.12, 0.25);
  };
  SkyAudio.prototype.fanfare = function () {
    var notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.55, 'triangle', 0.28, i * 0.12);
  };
  SkyAudio.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  };

  window.SkyAudio = SkyAudio;
})();
