// Arunika — Island Courier
// world.js — the island chain: procedural terrain, sea, dawn sky, clouds,
// airstrips, palms, huts and a lighthouse. The height function is pure and
// deterministic, so the flight model, the renderer and the landing checks all
// agree on where the ground is.
//
// Compass: heading 0 = North (-Z), 90 = East (+X), 180 = South (+Z), 270 = West.
// A heading h (radians) flies toward (sin h, 0, -cos h).

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var scene = null;
  var clouds = [];
  var windsocks = [];
  var waterMat = null;

  // The islands: x, z, radius, peak height.
  var ISLANDS = [
    { x: 0, z: 0, r: 430, h: 52, name: 'Arunika' },
    { x: 720, z: -380, r: 300, h: 38, name: 'Karang' },
    { x: -680, z: 320, r: 330, h: 74, name: 'Bara' },
    { x: -380, z: -620, r: 190, h: 26, name: 'Kecil' },
    { x: 680, z: 620, r: 230, h: 30, name: 'Terang' },
    { x: 200, z: -820, r: 95, h: 12, name: 'Pasir' },
    { x: -920, z: -220, r: 120, h: 16, name: 'Batu' }
  ];

  // Airstrips: centre, compass heading (deg), length, width, ground height.
  var RUNWAYS = [
    { id: 'home', name: 'ARUNIKA FIELD', cx: 40, cz: 150, heading: 90, length: 320, width: 34, height: 7 },
    { id: 'karang', name: 'KARANG STRIP', cx: 720, cz: -380, heading: 40, length: 260, width: 30, height: 6 },
    { id: 'terang', name: 'TERANG STRIP', cx: 680, cz: 620, heading: 140, length: 240, width: 28, height: 6 },
    { id: 'kecil', name: 'KECIL STRIP', cx: -380, cz: -620, heading: 10, length: 180, width: 24, height: 5 }
  ];

  var wind = { x: 0, z: 0, fromDeg: 0, speed: 0 };

  /** Ground height at (x, z): seabed -14 plus island domes, flattened near strips. */
  function terrainHeight(x, z) {
    var h = -14;
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i];
      var dx = x - isl.x;
      var dz = z - isl.z;
      var d = Math.sqrt(dx * dx + dz * dz) / isl.r;
      if (d >= 1) continue;
      var s = 1 - d * d;
      var detail = 0.82 + 0.18 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.019 + 0.7);
      h += isl.h * s * s * detail;
    }
    // Flatten a plateau around each strip so the runway sits on level ground.
    for (var j = 0; j < RUNWAYS.length; j++) {
      var rw = RUNWAYS[j];
      var hr = A.rad(rw.heading);
      var lx = x - rw.cx;
      var lz = z - rw.cz;
      // Local axes: u along the strip, v across it.
      var u = lx * Math.sin(hr) + lz * -Math.cos(hr);
      var v = lx * Math.cos(hr) + lz * Math.sin(hr);
      var au = Math.abs(u);
      var av = Math.abs(v);
      var margin = 90;
      if (au < rw.length / 2 + margin && av < rw.width / 2 + margin) {
        var fu = 1 - A.smoothstep((au - rw.length / 2) / margin);
        var fv = 1 - A.smoothstep((av - rw.width / 2) / margin);
        var f = Math.min(fu, fv);
        h = A.lerp(h, rw.height, f);
      }
    }
    return h;
  }

  /** The runway whose rectangle contains (x, z), or null. */
  function runwayAt(x, z) {
    for (var j = 0; j < RUNWAYS.length; j++) {
      var rw = RUNWAYS[j];
      var hr = A.rad(rw.heading);
      var lx = x - rw.cx;
      var lz = z - rw.cz;
      var u = lx * Math.sin(hr) + lz * -Math.cos(hr);
      var v = lx * Math.cos(hr) + lz * Math.sin(hr);
      if (Math.abs(u) <= rw.length / 2 && Math.abs(v) <= rw.width / 2) return rw;
    }
    return null;
  }

  function groundColor(h, x, z) {
    var n = A.hash2(Math.floor(x / 7), Math.floor(z / 7)) * 0.12 - 0.06;
    var c;
    if (h < 1.5) c = [0.85, 0.77, 0.55];       // sand
    else if (h < 12) c = [0.36, 0.62, 0.29];  // grass
    else if (h < 30) c = [0.24, 0.48, 0.23];  // deep green
    else if (h < 55) c = [0.54, 0.50, 0.45];  // rock
    else c = [0.66, 0.60, 0.55];              // high rock
    return [A.clamp(c[0] + n, 0, 1), A.clamp(c[1] + n, 0, 1), A.clamp(c[2] + n, 0, 1)];
  }

  function buildTerrain() {
    var size = 3000;
    var seg = 150;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      var h = terrainHeight(x, z);
      pos.setY(i, h);
      var c = groundColor(h, x, z);
      colors[i * 3] = c[0];
      colors[i * 3 + 1] = c[1];
      colors[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);
  }

  function buildWater() {
    var geo = new THREE.PlaneGeometry(7000, 7000);
    geo.rotateX(-Math.PI / 2);
    waterMat = new THREE.MeshPhongMaterial({
      color: 0x1e6f9e, transparent: true, opacity: 0.86,
      shininess: 120, specular: 0x99ccff
    });
    var mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = 0;
    scene.add(mesh);
  }

  function buildSky() {
    scene.background = new THREE.Color(0x93c4e6);
    scene.fog = new THREE.Fog(0xa9c9dd, 700, 2800);
    var sun = new THREE.DirectionalLight(0xffe3b3, 1.15);
    sun.position.set(500, 350, -600);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xcfe4f5, 0x4a6b43, 0.8));
    // Low dawn sun disc on the horizon.
    var disc = new THREE.Mesh(
      new THREE.CircleGeometry(55, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false })
    );
    disc.position.set(1500, 190, -2200);
    disc.lookAt(0, 120, 0);
    scene.add(disc);
  }

  function buildClouds() {
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    for (var i = 0; i < 12; i++) {
      var group = new THREE.Group();
      var puffs = 3 + Math.floor(A.hash2(i, 7) * 3);
      for (var p = 0; p < puffs; p++) {
        var r = 26 + A.hash2(i, p) * 30;
        var s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
        s.position.set((A.hash2(p, i) - 0.5) * 90, (A.hash2(i, p + 3) - 0.5) * 10, (A.hash2(p + 5, i) - 0.5) * 46);
        s.scale.y = 0.42;
        group.add(s);
      }
      group.position.set((A.hash2(i, 11) - 0.5) * 2800, 190 + A.hash2(i, 13) * 90, (A.hash2(i, 17) - 0.5) * 2800);
      scene.add(group);
      clouds.push(group);
    }
  }

  function runwayTexture(rw) {
    var cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 512;
    var g = cv.getContext('2d');
    g.fillStyle = '#3a3f44';
    g.fillRect(0, 0, 128, 512);
    // Subtle asphalt noise (deterministic, so the strip looks the same every load).
    for (var i = 0; i < 500; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (A.hash2(i, 3) * 0.05) + ')';
      g.fillRect(A.hash2(i, 5) * 128, A.hash2(i, 7) * 512, 2, 2);
    }
    g.fillStyle = '#e8e8e8';
    g.fillRect(6, 0, 4, 512);            // edge lines
    g.fillRect(118, 0, 4, 512);
    for (var y = 30; y < 480; y += 44) g.fillRect(62, y, 4, 24); // centreline
    for (var b = 0; b < 4; b++) {         // threshold bars, both ends
      g.fillRect(18 + b * 26, 12, 16, 10);
      g.fillRect(18 + b * 26, 490, 16, 10);
    }
    g.fillStyle = '#ffd76a';
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.fillText(String(Math.round(rw.heading / 10)), 64, 470);
    var tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function buildRunways() {
    RUNWAYS.forEach(function (rw) {
      var tex = runwayTexture(rw);
      var mat = new THREE.MeshLambertMaterial({ map: tex });
      // Group yawed so the strip's long axis follows its compass heading.
      var g = new THREE.Group();
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(rw.width, rw.length), mat);
      mesh.rotation.x = -Math.PI / 2;
      g.add(mesh);
      g.rotation.y = -A.rad(rw.heading);
      g.position.set(rw.cx, rw.height + 0.25, rw.cz);
      scene.add(g);
      buildWindsock(rw);
    });
  }

  function buildWindsock(rw) {
    var hr = A.rad(rw.heading);
    var along = rw.length / 2 + 26;
    var px = rw.cx + Math.sin(hr) * along;
    var pz = rw.cz + -Math.cos(hr) * along;
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 7, 6),
      new THREE.MeshLambertMaterial({ color: 0xdddddd })
    );
    pole.position.set(px, rw.height + 3.5, pz);
    scene.add(pole);
    var cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 4.2, 10),
      new THREE.MeshLambertMaterial({ color: 0xff7722 })
    );
    cone.rotation.z = Math.PI / 2;
    cone.position.set(px, rw.height + 6.6, pz);
    scene.add(cone);
    windsocks.push({ cone: cone, x: px, z: pz, y: rw.height + 6.6 });
  }

  function buildPalms() {
    var trunkGeo = new THREE.CylinderGeometry(0.28, 0.5, 8, 6);
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
    var frondGeo = new THREE.ConeGeometry(2.4, 5.5, 4);
    var frondMat = new THREE.MeshLambertMaterial({ color: 0x2f7d33 });
    var spots = [];
    for (var i = 0; i < 900; i++) {
      var x = (A.hash2(i, 3) - 0.5) * 2400;
      var z = (A.hash2(i, 5) - 0.5) * 2400;
      var h = terrainHeight(x, z);
      if (h < 4 || h > 22) continue;
      if (runwayAt(x, z)) continue;
      // Keep clear of strip approaches.
      var near = false;
      for (var j = 0; j < RUNWAYS.length; j++) {
        var dx = x - RUNWAYS[j].cx;
        var dz = z - RUNWAYS[j].cz;
        if (dx * dx + dz * dz < 260 * 260) { near = true; break; }
      }
      if (near) continue;
      spots.push({ x: x, z: z, h: h, s: 0.8 + A.hash2(i, 9) * 0.5, r: A.hash2(i, 13) * Math.PI * 2 });
      if (spots.length >= 64) break;
    }
    var trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    var fronds = new THREE.InstancedMesh(frondGeo, frondMat, spots.length * 6);
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var e = new THREE.Euler();
    var v = new THREE.Vector3();
    var sc = new THREE.Vector3();
    spots.forEach(function (s, idx) {
      e.set(0, s.r, 0);
      q.setFromEuler(e);
      v.set(s.x, s.h + 4 * s.s, s.z);
      sc.set(s.s, s.s, s.s);
      m.compose(v, q, sc);
      trunks.setMatrixAt(idx, m);
      for (var f = 0; f < 6; f++) {
        var a = (f / 6) * Math.PI * 2 + s.r;
        e.set(Math.PI / 2 - 0.5, a, 0, 'YXZ');
        q.setFromEuler(e);
        v.set(s.x + Math.cos(a) * 1.6 * s.s, s.h + 8.4 * s.s, s.z + Math.sin(a) * 1.6 * s.s);
        sc.set(s.s, s.s * 0.55, s.s);
        m.compose(v, q, sc);
        fronds.setMatrixAt(idx * 6 + f, m);
      }
    });
    trunks.instanceMatrix.needsUpdate = true;
    fronds.instanceMatrix.needsUpdate = true;
    scene.add(trunks);
    scene.add(fronds);
  }

  function buildHuts() {
    var wallMat = new THREE.MeshLambertMaterial({ color: 0xd8b98a });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x8a4a2a });
    var spots = [[-40, 210], [-18, 236], [120, 210], [150, 176], [-70, 168], [96, 250]];
    spots.forEach(function (s) {
      var h = terrainHeight(s[0], s[1]);
      var g = new THREE.Group();
      var walls = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4.4), wallMat);
      walls.position.y = 1.5;
      g.add(walls);
      var roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 2.4, 4), roofMat);
      roof.position.y = 4.2;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      g.position.set(s[0], h, s[1]);
      g.rotation.y = A.hash2(s[0], s[1]) * Math.PI;
      scene.add(g);
    });
  }

  function buildLighthouse() {
    var g = new THREE.Group();
    var tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 2.4, 16, 10),
      new THREE.MeshLambertMaterial({ color: 0xf2f2f2 })
    );
    tower.position.y = 8;
    g.add(tower);
    var band = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 2.1, 3, 10),
      new THREE.MeshLambertMaterial({ color: 0xc23a2a })
    );
    band.position.y = 10;
    g.add(band);
    var lamp = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc860 })
    );
    lamp.position.y = 17;
    g.add(lamp);
    g.position.set(760, terrainHeight(760, -320), -320);
    scene.add(g);
  }

  /** Wind FROM a compass direction (deg), at speed m/s. */
  function setWind(fromDeg, speed) {
    wind.fromDeg = fromDeg;
    wind.speed = speed;
    var a = A.rad(fromDeg + 180);
    wind.x = Math.sin(a) * speed;
    wind.z = -Math.cos(a) * speed;
  }

  function update(dt) {
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      c.position.x += wind.x * dt * 0.6;
      c.position.z += wind.z * dt * 0.6;
      if (c.position.x > 1500) c.position.x = -1500;
      if (c.position.x < -1500) c.position.x = 1500;
      if (c.position.z > 1500) c.position.z = -1500;
      if (c.position.z < -1500) c.position.z = 1500;
    }
    // Windsock cones point downwind and lift with the wind.
    for (var j = 0; j < windsocks.length; j++) {
      var w = windsocks[j];
      var a = Math.atan2(wind.x, -wind.z);
      w.cone.rotation.order = 'YXZ';
      w.cone.rotation.y = a;
      w.cone.rotation.z = Math.PI / 2 - A.clamp(wind.speed / 22, 0.15, 1) * (Math.PI / 2 - 0.15);
    }
  }

  function init(s) {
    scene = s;
    buildTerrain();
    buildWater();
    buildSky();
    buildClouds();
    buildRunways();
    buildPalms();
    buildHuts();
    buildLighthouse();
  }

  A.World = {
    init: init,
    update: update,
    terrainHeight: terrainHeight,
    runwayAt: runwayAt,
    setWind: setWind,
    wind: wind,
    runways: RUNWAYS,
    islands: ISLANDS
  };
})(window.Arunika);
