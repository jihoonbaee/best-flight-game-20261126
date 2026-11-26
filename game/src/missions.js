// Arunika — Island Courier
// missions.js — the delivery route: three missions across the island chain.
// Each mission is data (start strip, glowing rings, destination strip, wind,
// fuel); this module builds the ring meshes, tracks progress and scores.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  // Ring positions are [x, altitude, z]. Altitudes clear the local terrain.
  var LIST = [
    {
      id: 'm1',
      name: 'First Light',
      briefing: 'Dawn over the lagoon. Lift off from Arunika Field, thread the three marker rings over the water, and set her down gently on Karang Strip. Mind your throttle — fuel is finite.',
      startStrip: 'home',
      destStrip: 'karang',
      rings: [
        [300, 60, 100],
        [520, 80, -120],
        [580, 45, -200]
      ],
      windFrom: 350, windSpeed: 2,
      fuel: 100,
      par: 150
    },
    {
      id: 'm2',
      name: 'Crosswind Courier',
      briefing: 'A parcel for Terang, and the wind has other ideas. Four rings past the volcano and over Kecil, then a short strip with a crosswind trying to push you off it. Keep your wings level on final.',
      startStrip: 'karang',
      destStrip: 'terang',
      rings: [
        [300, 70, -500],
        [-100, 90, -450],
        [-500, 100, -100],
        [100, 70, 300]
      ],
      windFrom: 20, windSpeed: 6,
      fuel: 100,
      par: 210
    },
    {
      id: 'm3',
      name: 'Storm Run',
      briefing: 'The last delivery, and the weather turned. Five rings on a long loop home through the Bara gap, gusts shaking the airframe, and only three-quarters of a tank. Fly smooth, fly patient.',
      startStrip: 'terang',
      destStrip: 'home',
      rings: [
        [300, 60, 400],
        [-100, 80, 500],
        [-500, 110, 200],
        [-300, 70, -200],
        [100, 55, -50]
      ],
      windFrom: 270, windSpeed: 8,
      fuel: 75,
      par: 260
    }
  ];

  var RING_RADIUS = 18;
  var PASS_DIST = 19;

  function ringMesh() {
    var group = new THREE.Group();
    var torus = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 1.4, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xff8c1a })
    );
    group.add(torus);
    var disc = new THREE.Mesh(
      new THREE.CircleGeometry(RING_RADIUS - 1, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff8c1a, transparent: true, opacity: 0.10, side: THREE.DoubleSide
      })
    );
    group.add(disc);
    return { group: group, torus: torus, disc: disc };
  }

  /** Build a mission's rings into the scene. Returns the mission runtime. */
  function build(scene, index) {
    var def = LIST[index];
    var rings = def.rings.map(function (p) {
      var m = ringMesh();
      m.group.position.set(p[0], p[1], p[2]);
      scene.add(m.group);
      return { pos: new THREE.Vector3(p[0], p[1], p[2]), mesh: m, done: false };
    });
    return { def: def, index: index, rings: rings, collected: 0, score: 0, elapsed: 0 };
  }

  /** Remove a mission's ring meshes from the scene. */
  function clear(scene, runtime) {
    if (!runtime) return;
    runtime.rings.forEach(function (r) { scene.remove(r.mesh.group); });
  }

  /** The next ring, or null when all are collected. */
  function nextRing(runtime) {
    for (var i = 0; i < runtime.rings.length; i++) {
      if (!runtime.rings[i].done) return runtime.rings[i];
    }
    return null;
  }

  /** Check whether the plane just flew through the next ring. Returns it or null. */
  function checkRing(runtime, planePos) {
    var ring = nextRing(runtime);
    if (!ring) return null;
    if (planePos.distanceTo(ring.pos) < PASS_DIST) {
      ring.done = true;
      runtime.collected++;
      ring.mesh.torus.material.color.setHex(0x35d05a);
      ring.mesh.disc.material.color.setHex(0x35d05a);
      return ring;
    }
    return null;
  }

  /** Where the pilot should aim: the next ring, or the destination strip. */
  function nextTarget(runtime, world) {
    var ring = nextRing(runtime);
    if (ring) return ring.pos;
    var strip = null;
    for (var i = 0; i < world.runways.length; i++) {
      if (world.runways[i].id === runtime.def.destStrip) strip = world.runways[i];
    }
    return new THREE.Vector3(strip.cx, strip.height + 25, strip.cz);
  }

  /** Landing quality 0..1 from touchdown conditions. */
  function landingQuality(vspeed, bank, headingDiff) {
    var q = 0;
    q += A.clamp(1 - Math.abs(vspeed) / 4, 0, 1) * 0.5;
    q += A.clamp(1 - Math.abs(bank) / 0.3, 0, 1) * 0.3;
    q += A.clamp(1 - Math.abs(headingDiff) / 0.35, 0, 1) * 0.2;
    return q;
  }

  /** Mission score: rings, landing bonus, time and fuel bonuses. */
  function missionScore(runtime, quality, fuelLeft) {
    var rings = runtime.collected * 100;
    var landing = Math.round(50 + 150 * quality);
    var timeBonus = Math.max(0, Math.round((runtime.def.par - runtime.elapsed) * 2));
    var fuelBonus = Math.round(fuelLeft * 1.5);
    return { rings: rings, landing: landing, time: timeBonus, fuel: fuelBonus, total: rings + landing + timeBonus + fuelBonus };
  }

  /** Pulse the next ring so it reads as the active target. */
  function animate(runtime, t) {
    var ring = nextRing(runtime);
    if (!ring) return;
    var s = 1 + 0.06 * Math.sin(t * 4);
    ring.mesh.group.scale.set(s, s, s);
  }

  A.Missions = {
    list: LIST,
    build: build,
    clear: clear,
    nextRing: nextRing,
    checkRing: checkRing,
    nextTarget: nextTarget,
    landingQuality: landingQuality,
    missionScore: missionScore,
    animate: animate
  };
})(window.Arunika);
