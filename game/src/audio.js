// Arunika — Island Courier
// audio.js — procedural sound only (no audio files). An engine hum, wind rush,
// a chime for rings and a thud for touchdown/crash, all synthesized with WebAudio.
// Everything is guarded: no AudioContext exists until the player first interacts,
// and every call is safe when audio is unavailable or muted.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var ctx = null;
  var master = null;
  var engineOsc = null;
  var engineGain = null;
  var windGain = null;
  var windFilter = null;
  var muted = false;
  var started = false;

  /** Build the audio graph. Called once, from the first user gesture. */
  function init() {
    if (started) return;
    started = true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      // Engine: a sawtooth whose pitch follows the throttle, through a lowpass.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      var engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();

      // Wind: looped white noise through a bandpass, louder with airspeed.
      var len = ctx.sampleRate * 2;
      var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noise.start();
    } catch (e) {
      ctx = null;
    }
  }

  /** Resume the context (browsers suspend it until a gesture). Safe to call often. */
  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  /** Update continuous sounds from the flight state. */
  function update(throttle, speed, flying) {
    if (!ctx || !engineOsc) return;
    var t = ctx.currentTime;
    var target = flying ? 0.05 + throttle * 0.075 : 0;
    engineGain.gain.setTargetAtTime(target, t, 0.1);
    engineOsc.frequency.setTargetAtTime(52 + throttle * 95, t, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed * 0.0022) : 0, t, 0.15);
    windFilter.frequency.setTargetAtTime(500 + speed * 9, t, 0.15);
  }

  /** Two-note chime when a ring is collected. */
  function chime() {
    if (!ctx || muted) return;
    try {
      var t = ctx.currentTime;
      [880, 1318].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.22, t + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.5);
        osc.connect(g);
        g.connect(master);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.55);
      });
    } catch (e) { /* sound is decoration, never fatal */ }
  }

  /** Low thud for a touchdown or a crash. */
  function thud(hard) {
    if (!ctx || muted) return;
    try {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hard ? 90 : 120, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
      var g = ctx.createGain();
      g.gain.setValueAtTime(hard ? 0.5 : 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.32);
    } catch (e) { /* sound is decoration, never fatal */ }
  }

  /** Toggle mute. Returns the new muted state. */
  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  A.Audio = {
    init: init,
    resume: resume,
    update: update,
    chime: chime,
    thud: thud,
    toggleMute: toggleMute,
    isMuted: isMuted
  };
})(window.Arunika);
