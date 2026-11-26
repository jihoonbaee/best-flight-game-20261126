// Arunika — Island Courier
// plane.js — the courier plane: a low-poly bush plane built from primitives,
// and its arcade flight model. The model faces -Z (three.js convention):
// with rotation order 'YXZ', mesh.rotation.y = -heading, .x = pitch (nose up
// positive), .z = -bank (bank right positive). Heading 0 = North (-Z).

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var MAX_BANK = 0.9;      // rad, hardest bank
  var MAX_PITCH = 0.38;    // rad
  var STALL_SPEED = 24;    // m/s: slower than this, the wing stops lifting
  var MIN_SPEED = 16;
  var MAX_SPEED = 74;

  /** Build the plane mesh. Returns { group, prop } (prop spins with throttle). */
  function createMesh() {
    var group = new THREE.Group();
    var cream = new THREE.MeshLambertMaterial({ color: 0xf3e2c2 });
    var orange = new THREE.MeshLambertMaterial({ color: 0xe8641f });
    var dark = new THREE.MeshLambertMaterial({ color: 0x2c3844 });
    var glass = new THREE.MeshPhongMaterial({ color: 0x1c4a6b, shininess: 120, specular: 0xaaddff });

    // Fuselage: nose at -Z.
    var body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.72, 6.4, 10), cream);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.4;
    group.add(body);
    var nose = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 1.2, 10), orange);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = -3.1;
    group.add(nose);
    // Canopy.
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), glass);
    canopy.scale.set(0.85, 0.62, 1.5);
    canopy.position.set(0, 0.85, -1.2);
    group.add(canopy);
    // Main wings (high wing, bush-plane style).
    var wing = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.22, 2.1), orange);
    wing.position.set(0, 0.95, -0.6);
    group.add(wing);
    var wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 2.1), cream);
    wingTipL.position.set(-6.6, 0.95, -0.6);
    group.add(wingTipL);
    var wingTipR = wingTipL.clone();
    wingTipR.position.x = 6.6;
    group.add(wingTipR);
    // Tail.
    var tail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.3), orange);
    tail.position.set(0, 0.35, 3.4);
    group.add(tail);
    var fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 1.5), orange);
    fin.position.set(0, 1.15, 3.4);
    group.add(fin);
    // Propeller (spins around the Z axis at the nose).
    var prop = new THREE.Group();
    var bladeMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    var b1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.6, 0.12), bladeMat);
    prop.add(b1);
    var b2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.28, 0.12), bladeMat);
    prop.add(b2);
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 8), dark);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    prop.position.z = -3.85;
    group.add(prop);
    // Landing gear.
    var gearMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    [-1, 1].forEach(function (s) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 6), gearMat);
      leg.position.set(s * 0.95, -1.15, -1.4);
      group.add(leg);
      var wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), gearMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(s * 0.95, -1.85, -1.4);
      group.add(wheel);
    });
    // Navigation lights: red left, green right, white tail.
    var navL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2222 }));
    navL.position.set(-6.8, 0.95, -0.6);
    group.add(navL);
    var navR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x22ff66 }));
    navR.position.set(6.8, 0.95, -0.6);
    group.add(navR);

    group.rotation.order = 'YXZ';
    group.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
    return { group: group, prop: prop };
  }

  /** Fresh flight state, parked at a runway threshold. */
  function createState(x, z, headingDeg, groundY) {
    return {
      pos: new THREE.Vector3(x, groundY + 1.9, z),
      heading: A.rad(headingDeg),
      pitch: 0,
      bank: 0,
      speed: 0,
      throttle: 0,
      vspeed: 0,
      fuel: 100,
      damage: 0,
      airborne: false,
      // True once the plane has genuinely flown (8 m above the ground) since
      // takeoff. Ground contact before that is just rolling, never a landing.
      wasHigh: false
    };
  }

  /** Forward unit vector for a heading (radians). */
  function forwardOf(heading) {
    return { x: Math.sin(heading), z: -Math.cos(heading) };
  }

  /**
   * One physics step. input = { pitch, bank, throttle } each -1..1, brake bool.
   * wind = { x, z } m/s. Returns nothing; mutates state.
   */
  function step(state, input, wind, dt) {
    // Throttle: 0.45 per second of holding the key, eased.
    state.throttle = A.clamp(state.throttle + input.throttle * 0.45 * dt, 0, 1);
    if (input.brake) state.throttle = Math.max(0, state.throttle - 0.8 * dt);

    // Bank and pitch ease toward what the pilot asks for.
    var targetBank = input.bank * MAX_BANK;
    var targetPitch = input.pitch * MAX_PITCH;
    state.bank = A.damp(state.bank, targetBank, 2.6, dt);
    state.pitch = A.damp(state.pitch, targetPitch, 2.2, dt);

    // Coordinated turn: banking right turns the nose right (heading grows).
    state.heading += state.bank * (state.speed / 55) * 1.1 * dt;

    // Speed chases the throttle, bled by climbing and helped by diving.
    var targetSpeed = MIN_SPEED + state.throttle * (MAX_SPEED - MIN_SPEED);
    targetSpeed *= 1 - 0.22 * Math.sin(state.pitch);
    if (input.brake) targetSpeed = Math.min(targetSpeed, 20);
    state.speed = A.damp(state.speed, targetSpeed, 0.45, dt);

    // Vertical speed: climb from pitch, sink when stalled (capped: a stall
    // near the ground is a heavy sink, not a plummet).
    var vs = state.speed * Math.sin(state.pitch);
    if (state.speed < STALL_SPEED) vs -= Math.min(8, (STALL_SPEED - state.speed) * 0.9);
    state.vspeed = A.damp(state.vspeed, vs, 2.0, dt);

    // Move: forward plus wind drift.
    var f = forwardOf(state.heading);
    state.pos.x += (f.x * state.speed + wind.x) * dt;
    state.pos.z += (f.z * state.speed + wind.z) * dt;
    state.pos.y += state.vspeed * dt;
    if (state.pos.y < 0.4) state.pos.y = 0.4;

    // Fuel: thirst grows with throttle; idling sips.
    if (state.speed > 1) {
      state.fuel = Math.max(0, state.fuel - (0.12 + state.throttle * 0.55) * dt);
    }
    // NB: airborne is owned by the ground-contact logic in main.js (rolling
    // vs flying), not by altitude here — do not set it in this step.
  }

  /** Write the state into the mesh (position + orientation + prop spin). */
  function applyToMesh(mesh, state, dt) {
    mesh.group.position.copy(state.pos);
    mesh.group.rotation.y = -state.heading;
    mesh.group.rotation.x = state.pitch;
    mesh.group.rotation.z = -state.bank;
    mesh.prop.rotation.z += (3 + state.throttle * 42) * dt;
  }

  A.Plane = {
    createMesh: createMesh,
    createState: createState,
    forwardOf: forwardOf,
    step: step,
    applyToMesh: applyToMesh,
    STALL_SPEED: STALL_SPEED
  };
})(window.Arunika);
