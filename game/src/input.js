// Arunika — Island Courier
// input.js — keyboard and mouse state. One place owns every key: the game reads
// this module and never touches DOM events itself. Arrow keys and Space are
// captured so the page never scrolls while flying.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var keys = {};        // code -> true while held
  var pressed = {};     // code -> true only on the frame it went down
  var mouse = { x: 0, y: 0, nx: 0, ny: 0, down: false, active: false };
  var anyGesture = false;

  var CAPTURED = [
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'
  ];

  function onKeyDown(e) {
    if (CAPTURED.indexOf(e.code) >= 0) e.preventDefault();
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
    anyGesture = true;
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  function onMouseMove(e) {
    var w = window.innerWidth || 1;
    var h = window.innerHeight || 1;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.nx = (e.clientX / w) * 2 - 1;   // -1 (left) .. +1 (right)
    mouse.ny = (e.clientY / h) * 2 - 1;   // -1 (top) .. +1 (bottom)
    mouse.active = true;
  }

  function onMouseDown(e) {
    mouse.down = true;
    anyGesture = true;
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onBlur() {
    keys = {};
    mouse.down = false;
  }

  /** Attach listeners. Called once at boot. */
  function init() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onBlur);
  }

  function isDown(code) {
    return !!keys[code];
  }

  /** True only on the frame the key went down. */
  function wasPressed(code) {
    return !!pressed[code];
  }

  /** Clear per-frame edge state. Called at the end of each game loop tick. */
  function endFrame() {
    pressed = {};
  }

  // Controls (also shown on the title screen):
  //   W / S ......... throttle up / down        Shift / Ctrl ... fine throttle
  //   Arrow keys .... pitch and bank            Space .......... airbrake
  //   Mouse ......... steer gently toward the cursor
  //   C camera - M mute - P pause - R restart mission - Enter confirm

  /** Pitch input: -1 (nose down) .. +1 (nose up), from keys or mouse. */
  function pitchInput() {
    var v = 0;
    if (isDown('ArrowUp')) v += 1;
    if (isDown('ArrowDown')) v -= 1;
    if (v === 0 && mouse.active) v = A.clamp(-mouse.ny, -1, 1) * 0.7;
    return A.clamp(v, -1, 1);
  }

  /** Bank input: -1 (bank left) .. +1 (bank right), from keys or mouse. */
  function bankInput() {
    var v = 0;
    if (isDown('ArrowRight') || isDown('KeyD')) v += 1;
    if (isDown('ArrowLeft') || isDown('KeyA')) v -= 1;
    if (v === 0 && mouse.active) v = A.clamp(mouse.nx, -1, 1) * 0.7;
    return A.clamp(v, -1, 1);
  }

  /** Throttle input: -1 (slower) .. +1 (faster). */
  function throttleInput() {
    var v = 0;
    if (isDown('KeyW') || isDown('ShiftLeft') || isDown('ShiftRight')) v += 1;
    if (isDown('KeyS') || isDown('ControlLeft') || isDown('ControlRight')) v -= 1;
    return v;
  }

  function brakeDown() {
    return isDown('Space');
  }

  function gestureSeen() {
    return anyGesture;
  }

  A.Input = {
    init: init,
    isDown: isDown,
    wasPressed: wasPressed,
    endFrame: endFrame,
    pitchInput: pitchInput,
    bankInput: bankInput,
    throttleInput: throttleInput,
    brakeDown: brakeDown,
    gestureSeen: gestureSeen,
    mouse: mouse
  };
})(window.Arunika);
