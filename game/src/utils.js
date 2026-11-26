// Arunika — Island Courier
// utils.js — small math helpers shared by every other module.
// No dependencies. Everything here is a pure function.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  /** Clamp v into [lo, hi]. */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /** Linear interpolation between a and b. */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /** Exponential smoothing: move current toward target, lambda = responsiveness. */
  function damp(current, target, lambda, dt) {
    return lerp(current, target, 1 - Math.exp(-lambda * dt));
  }

  /** Shortest-path interpolation between two angles (radians). */
  function angleLerp(a, b, t) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /** Smallest signed difference from angle a to angle b (radians). */
  function angleDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /** Radians to degrees. */
  function deg(rad) {
    return rad * 180 / Math.PI;
  }

  /** Degrees to radians. */
  function rad(deg) {
    return deg * Math.PI / 180;
  }

  /** Smoothstep between 0 and 1 for t in [0, 1]. */
  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  /** Deterministic pseudo-random from two coordinates (for terrain detail). */
  function hash2(x, z) {
    var s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  /** Format a number with a fixed amount of decimals, no grouping. */
  function fixed(v, decimals) {
    return Number(v).toFixed(decimals);
  }

  A.clamp = clamp;
  A.lerp = lerp;
  A.damp = damp;
  A.angleLerp = angleLerp;
  A.angleDiff = angleDiff;
  A.deg = deg;
  A.rad = rad;
  A.smoothstep = smoothstep;
  A.hash2 = hash2;
  A.fixed = fixed;
})(window.Arunika);
