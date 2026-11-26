// Arunika — Island Courier
// main.js — bootstrap, game loop, camera, collisions, states and the demo
// autopilot. The game runs on requestAnimationFrame; physics steps use a
// clamped delta so a slow frame never jumps the plane through the terrain.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var renderer = null;
  var scene = null;
  var camera = null;
  var planeMesh = null;
  var camPos = null;
  var camTarget = null;

  var state = 'title';       // title | briefing | flying | paused | landed | crashed | complete
  var missionIndex = 0;
  var mission = null;        // Missions.build runtime
  var plane = null;          // Plane.createState
  var score = 0;
  var viewMode = 'chase';    // chase | cockpit
  var demo = false;
  var autopilot = false;
  var message = null;
  var now = 0;
  var paused = false;
  var fps = 0;
  var fpsCount = 0;
  var fpsTime = 0;
  var lastDebugWrite = 0;

  var $ = function (id) { return document.getElementById(id); };

  function show(id, on) {
    var el = $(id);
    if (el) el.style.display = on ? 'flex' : 'none';
  }

  function showMessage(text, seconds) {
    message = { text: text, until: now + (seconds || 2.5) };
  }

  function params() {
    var out = {};
    var q = window.location.search.replace(/^\?/, '').split('&');
    q.forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0]) out[kv[0]] = kv[1] || '1';
    });
    return out;
  }

  /** Place the plane at a strip threshold, nose on the strip heading. */
  function placeAtStrip(stripId) {
    var strip = null;
    for (var i = 0; i < A.World.runways.length; i++) {
      if (A.World.runways[i].id === stripId) strip = A.World.runways[i];
    }
    var f = A.Plane.forwardOf(A.rad(strip.heading));
    var back = strip.length / 2 - 18;
    var x = strip.cx - f.x * back;
    var z = strip.cz - f.z * back;
    var ground = A.World.terrainHeight(x, z);
    plane = A.Plane.createState(x, z, strip.heading, ground);
    plane.fuel = mission ? mission.def.fuel : 100;
    A.Plane.applyToMesh(planeMesh, plane, 0);
    snapCamera();
  }

  function startMission(index) {
    missionIndex = index;
    if (mission) A.Missions.clear(scene, mission);
    mission = A.Missions.build(scene, index);
    var def = mission.def;
    A.World.setWind(def.windFrom, def.windSpeed);
    placeAtStrip(def.startStrip);
    show('title-screen', false);
    show('end-screen', false);
    show('briefing-screen', true);
    $('briefing-title').textContent = 'Mission ' + (index + 1) + ' of 3 — ' + def.name;
    $('briefing-text').textContent = def.briefing;
    $('briefing-meta').textContent =
      'Wind ' + def.windFrom + '° at ' + def.windSpeed + ' m/s  ·  Fuel ' + def.fuel + '%  ·  ' +
      def.rings.length + ' rings  ·  Land on ' + def.destStrip.toUpperCase() + ' strip';
    state = 'briefing';
    if (demo) beginFlying();
  }

  function beginFlying() {
    show('briefing-screen', false);
    state = 'flying';
    showMessage('Mission ' + (missionIndex + 1) + ' — ' + mission.def.name, 3);
    A.Audio.resume();
  }

  function endScreen(title, lines, buttons, finalState) {
    // NB: crash() sets state='crashed' before calling this; a crash must stay
    // 'crashed' so the demo auto-restart can see it. Only a landing (or the
    // finished route) may become 'landed' / 'complete'.
    if (finalState) state = finalState;
    else if (state !== 'crashed') state = 'landed';
    $('end-title').textContent = title;
    $('end-lines').innerHTML = lines.map(function (l) {
      return '<div class="end-line">' + l + '</div>';
    }).join('');
    var box = $('end-buttons');
    box.innerHTML = '';
    buttons.forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = b.label;
      btn.addEventListener('click', b.onClick);
      box.appendChild(btn);
    });
    show('end-screen', true);
  }

  function missionComplete(quality) {
    var br = A.Missions.missionScore(mission, quality, plane.fuel);
    score += br.total;
    A.Audio.thud(false);
    if (missionIndex + 1 >= A.Missions.list.length) {
      endScreen('Route Complete!',
        ['All three deliveries are in. The islands eat tonight.',
         'Rings ' + br.rings + '  ·  Landing ' + br.landing + '  ·  Time ' + br.time + '  ·  Fuel ' + br.fuel,
         'TOTAL SCORE ' + score],
        [{ label: 'Fly the route again', onClick: function () { score = 0; startMission(0); } }],
        'complete');
    } else {
      endScreen('Mission Complete — ' + mission.def.name,
        ['Rings ' + br.rings + '  ·  Landing ' + br.landing + '  ·  Time ' + br.time + '  ·  Fuel ' + br.fuel,
         'Mission score ' + br.total + '  ·  Total ' + score],
        [{ label: 'Next mission', onClick: function () { startMission(missionIndex + 1); } }]);
    }
  }

  function crash(reason) {
    if (state !== 'flying') return;
    state = 'crashed';
    plane.damage = 100;
    window.__arunika.crashReason = reason;
    window.__arunika.crashPos = [Math.round(plane.pos.x), Math.round(plane.pos.y), Math.round(plane.pos.z)];
    window.__arunika.crashVspeed = Math.round(plane.vspeed * 10) / 10;
    window.__arunika.crashSpeed = Math.round(plane.speed * 3.6);
    A.Audio.thud(true);
    showMessage('CRASHED', 2);
    endScreen('Crashed — ' + reason,
      ['The courier is a write-off, but the pilot walks away.',
       'Rings collected ' + mission.collected + ' of ' + mission.rings.length + '  ·  Score ' + score],
      [{ label: 'Retry mission', onClick: function () { startMission(missionIndex); } },
       { label: 'Back to title', onClick: function () { show('end-screen', false); toTitle(); } }]);
    if (demo) setTimeout(function () { if (state === 'crashed') startMission(missionIndex); }, 2500);
  }

  function toTitle() {
    state = 'title';
    if (mission) A.Missions.clear(scene, mission);
    mission = null;
    // Re-park the plane on the home strip for the title backdrop.
    plane = A.Plane.createState(-105, 150, 90, 7);
    A.Plane.applyToMesh(planeMesh, plane, 0);
    show('title-screen', true);
    show('briefing-screen', false);
    show('end-screen', false);
    show('pause-screen', false);
  }

  /** Autopilot: steer toward the current objective, manage throttle, flare to land. */
  function autopilotInput(dt) {
    var landing = !A.Missions.nextRing(mission);
    var target = A.Missions.nextTarget(mission, A.World);
    var strip = null;
    var intercept = null;   // set while the plane must still join the centreline
    if (landing) {
      for (var i = 0; i < A.World.runways.length; i++) {
        if (A.World.runways[i].id === mission.def.destStrip) strip = A.World.runways[i];
      }
      // Touchdown point: 60 m before the strip centre along the runway heading.
      var sh0 = A.rad(strip.heading);
      var fx0 = Math.sin(sh0), fz0 = -Math.cos(sh0);
      var tx0 = strip.cx - fx0 * 60, tz0 = strip.cz - fz0 * 60;
      // Cross-track error from the extended centreline. A plane that starts
      // its descent while offset from the centreline descends over water or
      // hills, not over the strip (mission 2, first attempt: 139 m off, ditched
      // in the sea south of Terang). So when offset, first join the centreline
      // 500 m before the touchdown point, at pattern altitude, and only then
      // fly the final.
      var vOff = (plane.pos.x - tx0) * Math.cos(sh0) + (plane.pos.z - tz0) * Math.sin(sh0);
      if (Math.abs(vOff) > 35) {
        intercept = new THREE.Vector3(tx0 - fx0 * 500, strip.height + 45, tz0 - fz0 * 500);
        target = intercept;
      } else {
        // Land on the runway, not on the strip centre: steer for a point 250 m
        // past the centre along the runway heading, so the whole approach runs
        // down the extended centreline instead of orbiting the centre.
        var sh = A.rad(strip.heading);
        target = new THREE.Vector3(
          strip.cx + Math.sin(sh) * 250,
          strip.height + 25,
          strip.cz - Math.cos(sh) * 250);
      }
    }
    var dx = target.x - plane.pos.x;
    var dz = target.z - plane.pos.z;
    var dist = Math.hypot(dx, dz);
    // Crab into the wind: the nose must point so the GROUND track, not just
    // the heading, runs at the target — required air velocity is the desired
    // ground velocity minus the wind. Without it a crosswind walks the plane
    // off the centreline on final (mission 2: 6 m/s from 020).
    var ux = dist > 1 ? dx / dist : Math.sin(plane.heading);
    var uz = dist > 1 ? dz / dist : -Math.cos(plane.heading);
    var spd = Math.max(plane.speed, 25);
    var ax = ux * spd - A.World.wind.x;
    var az = uz * spd - A.World.wind.z;
    var desiredHeading = Math.atan2(ax, -az);
    var dh = A.angleDiff(plane.heading, desiredHeading);
    var bank = A.clamp(dh * 1.4, -1, 1);
    var altTarget = target.y;
    if (landing) {
      // Glide slope is measured along the runway from the touchdown point
      // (60 m before the strip centre), not radially from the centre: a
      // radial slope is V-shaped, so a plane a touch high sails over the
      // centre and the slope rises again instead of letting it touch down.
      // Past the touchdown point the target stays at touchdown height until
      // the wheels find the strip.
      var stripH = A.rad(strip.heading);
      var fx = Math.sin(stripH), fz = -Math.cos(stripH);
      var tx = strip.cx - fx * 60, tz = strip.cz - fz * 60;
      var u = (plane.pos.x - tx) * fx + (plane.pos.z - tz) * fz;
      var distC = Math.hypot(strip.cx - plane.pos.x, strip.cz - plane.pos.z);
      // On final only once aligned with the centreline (no intercept pending),
      // the steering point lies ahead along the runway heading and we are
      // close enough that the descent stays over the flat strip apron. Until
      // then, hold a safe pattern altitude above the hills.
      var onFinal = !intercept && Math.abs(A.angleDiff(desiredHeading, stripH)) < 0.6 && distC < 350;
      if (onFinal) {
        altTarget = strip.height + (u < 0 ? Math.max(2, -u * 0.05) : 2);
      } else {
        altTarget = strip.height + 45;
      }
    }
    var altErr = altTarget - plane.pos.y;
    // Stronger pitch gain on final so the descent tracks the glide slope
    // instead of lagging above it and sailing over the runway.
    var pitch = A.clamp(altErr * (landing ? 0.035 : 0.02), -1, 1);
    var throttle = 0;
    var brake = false;
    if (landing && !intercept && dist < 500) {
      throttle = plane.speed > 34 ? -0.5 : 0.3;
      // dist is to the steering point past the strip; brake and flare are
      // measured from the strip centre (the touchdown zone) instead.
      brake = distC < 200 && plane.speed > 40;
      if (distC < 150) {
        // Over the runway: sink firmly until low, then a gentle sink for the
        // touchdown itself. A single slow sink from altitude sails over the
        // strip; a firm sink all the way down arrives too fast to land. The
        // gentle sink starts high enough (15 m) that the sink rate has time
        // to fall inside the landing window before the wheels touch.
        pitch = (plane.pos.y > strip.height + 9) ? -0.35 : -0.2;
      }
      // Never dive for the runway: a plane too high goes around and tries
      // again instead of arriving with a sink rate that breaks the airframe.
      pitch = A.clamp(pitch, -0.55, 0.6);
    } else {
      // Cruise ~42 m/s; slow to ~32 m/s close to a ring so the turn can
      // tighten onto it.
      var targetSpeed = dist < 200 ? 32 : 42;
      throttle = plane.speed < targetSpeed ? 0.6 : (plane.speed > targetSpeed + 6 ? -0.4 : 0);
    }
    return { pitch: pitch, bank: bank, throttle: throttle, brake: brake };
  }

  function stepFlying(dt) {
    var input;
    if (autopilot) {
      input = autopilotInput(dt);
    } else {
      input = {
        pitch: A.Input.pitchInput(),
        bank: A.Input.bankInput(),
        throttle: A.Input.throttleInput(),
        brake: A.Input.brakeDown()
      };
    }
    if (plane.fuel <= 0) input.throttle = Math.min(0, input.throttle);
    A.Plane.step(plane, input, A.World.wind, dt);
    mission.elapsed += dt;

    // Takeoff rotation: fast enough and pulling up -> leave the ground.
    // (Checked here, not from vertical speed: the ground snap resets vspeed
    // every frame while rolling, so vspeed alone can never trigger liftoff.)
    if (!plane.airborne && plane.speed > 32 && input.pitch > 0.25) {
      plane.airborne = true;
      plane.vspeed = Math.max(plane.vspeed, 3);
    }

    // Rings.
    var hit = A.Missions.checkRing(mission, plane.pos);
    if (hit) {
      A.Audio.chime();
      showMessage('Ring ' + mission.collected + ' of ' + mission.rings.length + '  ·  +100', 2);
    }

    // Ground and water contact.
    var ground = A.World.terrainHeight(plane.pos.x, plane.pos.z);
    var gearY = plane.pos.y - 1.9;
    if (ground < 0 && plane.pos.y <= 1.2) {
      crash('ditched in the sea');
      return;
    }
    if (plane.pos.y > ground + 8) plane.wasHigh = true;
    if (gearY <= ground + 0.25) {
      // Liftoff needs a solid climb, not a hop: fast enough and rising.
      var lifting = plane.vspeed > 2 && plane.speed > 30;
      if (plane.airborne && !lifting && plane.wasHigh) {
        // A real touchdown: the plane genuinely flew and came back down.
        var rw = A.World.runwayAt(plane.pos.x, plane.pos.z);
        var headingDiff = rw ? Math.abs(A.angleDiff(plane.heading, A.rad(rw.heading))) : 99;
        var allRings = mission.collected >= mission.rings.length;
        if (rw && allRings && Math.abs(plane.vspeed) < 4 && Math.abs(plane.bank) < 0.3 &&
            plane.speed > 12 && plane.speed < 50 && headingDiff < 0.35) {
          var q = A.Missions.landingQuality(plane.vspeed, plane.bank, headingDiff);
          plane.pos.y = ground + 1.9;
          plane.vspeed = 0;
          missionComplete(q);
          return;
        }
        if (Math.abs(plane.vspeed) < 3.5 && plane.speed < 40) {
          // Gentle contact, survivable: damage and a bounce, still flying.
          plane.damage = Math.min(100, plane.damage + 25);
          if (plane.damage >= 100) { crash('the landing broke the airframe'); return; }
          plane.pos.y = ground + 5;
          plane.vspeed = 4;
          plane.speed *= 0.8;
          showMessage('Hard landing! Damage ' + Math.round(plane.damage) + '%', 2);
        } else {
          crash(ground > 20 ? 'into the hillside' : 'into the ground');
          return;
        }
      }
      if (!lifting) {
        // Rolling on the ground (takeoff roll, or settled back after a hop).
        plane.pos.y = ground + 1.9;
        plane.vspeed = 0;
        plane.airborne = false;
      } else {
        plane.airborne = true;
      }
    } else if (plane.pos.y > ground + 4) {
      plane.airborne = true;
    }

    if (plane.fuel <= 0 && plane.speed < 8 && !plane.airborne) {
      showMessage('Out of fuel — she will not fly again', 3);
    }
  }

  function snapCamera() {
    if (!plane) return;
    var f = forward3();
    camPos.copy(plane.pos).addScaledVector(f, -15);
    camPos.y = plane.pos.y + 5;
    camTarget.copy(plane.pos).addScaledVector(f, 25);
  }

  function forward3() {
    var cp = Math.cos(plane.pitch);
    return new THREE.Vector3(
      Math.sin(plane.heading) * cp,
      Math.sin(plane.pitch),
      -Math.cos(plane.heading) * cp
    );
  }

  function updateCamera(dt) {
    if (!plane) return;
    var f = forward3();
    if (viewMode === 'cockpit') {
      var want = new THREE.Vector3().copy(plane.pos).addScaledVector(f, 2.0);
      want.y = plane.pos.y + 1.15;
      camPos.copy(want);
      camTarget.copy(plane.pos).addScaledVector(f, 120);
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      camera.rotateZ(plane.bank * 0.5);
      return;
    }
    var desired = new THREE.Vector3().copy(plane.pos).addScaledVector(f, -15);
    desired.y = plane.pos.y + 5;
    camPos.x = A.damp(camPos.x, desired.x, 4.5, dt);
    camPos.y = A.damp(camPos.y, desired.y, 4.5, dt);
    camPos.z = A.damp(camPos.z, desired.z, 4.5, dt);
    var look = new THREE.Vector3().copy(plane.pos).addScaledVector(f, 25);
    camTarget.x = A.damp(camTarget.x, look.x, 6, dt);
    camTarget.y = A.damp(camTarget.y, look.y, 6, dt);
    camTarget.z = A.damp(camTarget.z, look.z, 6, dt);
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    camera.rotateZ(plane.bank * 0.35);
  }

  function updateTitleCamera(dt, t) {
    var a = t * 0.03;
    camera.position.set(Math.sin(a) * 420, 130 + Math.sin(t * 0.11) * 18, Math.cos(a) * 420);
    camera.lookAt(0, 30, 0);
    camera.rotateZ(0);
  }

  function tick() {
    requestAnimationFrame(tick);
    var dt = Math.min(0.05, clockDelta());
    now += dt;
    fpsCount++;
    fpsTime += dt;
    if (fpsTime >= 1) {
      fps = fpsCount;
      fpsCount = 0;
      fpsTime = 0;
    }

    // Toggles.
    if (A.Input.wasPressed('KeyC') && state === 'flying') {
      viewMode = viewMode === 'chase' ? 'cockpit' : 'chase';
      if (viewMode === 'cockpit') snapCamera();
    }
    if (A.Input.wasPressed('KeyM')) A.Audio.toggleMute();
    if (A.Input.wasPressed('KeyP') && (state === 'flying' || state === 'paused')) {
      paused = !paused;
      state = paused ? 'paused' : 'flying';
      show('pause-screen', paused);
    }
    if (A.Input.wasPressed('KeyR') && (state === 'flying' || state === 'crashed')) {
      startMission(missionIndex);
    }
    if (A.Input.wasPressed('Enter')) {
      if (state === 'title') startMission(0);
      else if (state === 'briefing') beginFlying();
    }
    if (A.Input.gestureSeen()) A.Audio.init();

    if (state === 'flying' && !paused) {
      stepFlying(dt);
      A.Plane.applyToMesh(planeMesh, plane, dt);
      A.Missions.animate(mission, now);
      A.Audio.update(plane.throttle, plane.speed, true);
    } else {
      A.Audio.update(0, 0, false);
    }
    A.World.update(dt, now);

    if (state === 'title') updateTitleCamera(dt, now);
    else if (plane) updateCamera(dt);

    renderer.render(scene, camera);
    A.Hud.draw({
      state: state,
      plane: plane || A.Plane.createState(0, 0, 0, 7),
      mission: mission,
      // Live score while flying: banked total + this mission's rings so far
      // (the mission total, rings + bonuses, is added once at landing).
      score: score + (state === 'flying' && mission ? mission.collected * 100 : 0),
      camera: camera,
      target: mission ? A.Missions.nextTarget(mission, A.World) : null,
      message: message,
      now: now,
      viewMode: viewMode
    });

    writeDebug();
    A.Input.endFrame();
  }

  var lastT = 0;
  function clockDelta() {
    var t = performance.now() / 1000;
    if (!lastT) lastT = t;
    var d = t - lastT;
    lastT = t;
    return d;
  }

  function writeDebug() {
    var dbg = window.__arunika;
    dbg.ready = true;
    dbg.state = state;
    dbg.mission = missionIndex + 1;
    dbg.rings = mission ? mission.collected : 0;
    dbg.ringsTotal = mission ? mission.rings.length : 0;
    dbg.score = score;
    dbg.fps = fps;
    if (plane) {
      dbg.fuel = Math.round(plane.fuel);
      dbg.damage = Math.round(plane.damage);
      dbg.speed = Math.round(plane.speed * 3.6);
      dbg.alt = Math.round(plane.pos.y);
      dbg.heading = Math.round((((A.deg(plane.heading) % 360) + 360) % 360));
      dbg.pos = [Math.round(plane.pos.x), Math.round(plane.pos.y), Math.round(plane.pos.z)];
      dbg.airborne = plane.airborne;
      dbg.pitch = Math.round(plane.pitch * 100) / 100;
      dbg.vspeed = Math.round(plane.vspeed * 10) / 10;
      dbg.bank = Math.round(plane.bank * 100) / 100;
    }
    if (now - lastDebugWrite > 0.5) {
      lastDebugWrite = now;
      var el = $('debug');
      if (el) {
        el.textContent = 'state=' + dbg.state + ' mission=' + dbg.mission +
          ' rings=' + dbg.rings + '/' + dbg.ringsTotal + ' score=' + dbg.score +
          ' fuel=' + dbg.fuel + '% dmg=' + dbg.damage + '% spd=' + dbg.speed +
          'km/h alt=' + dbg.alt + 'm hdg=' + dbg.heading +
          ' pos=' + (dbg.pos || []).join(',') + ' fps=' + dbg.fps;
      }
    }
  }

  function init() {
    window.__arunika = { ready: false };
    var p = params();
    demo = p.demo === '1';
    autopilot = demo;
    if (p.mission) missionIndex = A.clamp(parseInt(p.mission, 10) || 0, 0, 2);
    if (p.view === 'cockpit') viewMode = 'cockpit';
    if (p.debug === '1') document.body.classList.add('debug');

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    $('game-container').appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 6000);
    camPos = new THREE.Vector3(0, 130, 420);
    camTarget = new THREE.Vector3(0, 30, 0);

    A.World.init(scene);
    planeMesh = A.Plane.createMesh();
    scene.add(planeMesh.group);
    // Park the plane on the home strip for the title backdrop.
    plane = A.Plane.createState(-105, 150, 90, 7);
    A.Plane.applyToMesh(planeMesh, plane, 0);

    A.Input.init();
    A.Hud.init($('hud'));

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      A.Hud.resize();
    });

    $('start-btn').addEventListener('click', function () {
      A.Audio.init();
      A.Audio.resume();
      startMission(0);
    });
    $('briefing-btn').addEventListener('click', function () {
      A.Audio.init();
      A.Audio.resume();
      beginFlying();
    });
    $('resume-btn').addEventListener('click', function () {
      paused = false;
      state = 'flying';
      show('pause-screen', false);
    });

    if (demo) {
      show('title-screen', false);
      startMission(missionIndex);
      beginFlying();
    } else {
      show('title-screen', true);
    }
    tick();
  }

  A.Main = { init: init };
})(window.Arunika);
