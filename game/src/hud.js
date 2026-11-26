// Arunika — Island Courier
// hud.js — the 2D instrument overlay: mission readout, fuel and damage bars,
// an artificial horizon with airspeed / altitude / heading, a marker pointing
// at the next ring, and centre-screen messages. Drawn every frame on a canvas
// layered over the 3D view.

window.Arunika = window.Arunika || {};

(function (A) {
  'use strict';

  var canvas = null;
  var g = null;
  var W = 0;
  var H = 0;

  var INK = '#f3ead2';
  var AMBER = '#ffd76a';
  var DIM = 'rgba(243, 234, 210, 0.65)';

  function init(cv) {
    canvas = cv;
    g = cv.getContext('2d');
    resize();
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function panel(x, y, w, h) {
    g.fillStyle = 'rgba(8, 16, 26, 0.55)';
    g.strokeStyle = 'rgba(255, 215, 106, 0.35)';
    g.lineWidth = 1;
    roundRect(x, y, w, h, 8);
    g.fill();
    g.stroke();
  }

  function roundRect(x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function bar(x, y, w, h, frac, color) {
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(x, y, w, h);
    g.fillStyle = color;
    g.fillRect(x, y, w * A.clamp(frac, 0, 1), h);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function headingLabel(deg) {
    var names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return names[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  }

  /** Draw the artificial horizon + speed / altitude / heading cluster. */
  function instruments(cx, cy, S) {
    var st = S.plane;
    var R = 46;
    // Horizon disc.
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    g.rotate(-st.bank);
    var pitchPx = A.clamp(st.pitch, -0.5, 0.5) * R * 1.6;
    g.fillStyle = '#7fb2dd';
    g.fillRect(-R - 2, -R - 2 - pitchPx, R * 2 + 4, R + 2 + pitchPx);
    g.fillStyle = '#6b4a2f';
    g.fillRect(-R - 2, -pitchPx, R * 2 + 4, R + 2 + pitchPx);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-R, -pitchPx);
    g.lineTo(R, -pitchPx);
    g.stroke();
    g.restore();
    g.strokeStyle = AMBER;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.stroke();
    // Fixed aircraft symbol.
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx - 16, cy);
    g.lineTo(cx - 4, cy);
    g.moveTo(cx + 4, cy);
    g.lineTo(cx + 16, cy);
    g.moveTo(cx, cy);
    g.lineTo(cx, cy + 4);
    g.stroke();

    // Airspeed, left of the horizon.
    g.fillStyle = INK;
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'right';
    g.fillText(String(Math.round(st.speed * 3.6)), cx - R - 14, cy + 2);
    g.font = '11px sans-serif';
    g.fillStyle = DIM;
    g.fillText('km/h SPD', cx - R - 14, cy + 18);

    // Altitude, right of the horizon.
    g.fillStyle = INK;
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'left';
    g.fillText(String(Math.round(Math.max(0, st.pos.y))), cx + R + 14, cy + 2);
    g.font = '11px sans-serif';
    g.fillStyle = DIM;
    g.fillText('m ALT', cx + R + 14, cy + 18);

    // Heading tape above the horizon.
    var hdg = (((A.deg(st.heading) % 360) + 360) % 360);
    g.font = 'bold 15px sans-serif';
    g.textAlign = 'center';
    g.fillStyle = INK;
    g.fillText(headingLabel(hdg) + ' ' + String(Math.round(hdg)).padStart(3, '0') + '°', cx, cy - R - 26);
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 1;
    for (var d = -30; d <= 30; d += 10) {
      var x = cx + d * 3;
      var deg = hdg + d;
      g.beginPath();
      g.moveTo(x, cy - R - 14);
      g.lineTo(x, cy - R - 8);
      g.stroke();
      if (d % 30 === 0) {
        g.fillStyle = DIM;
        g.font = '10px sans-serif';
        g.fillText(headingLabel(deg), x, cy - R - 18);
      }
    }

    // Vertical speed below.
    g.fillStyle = DIM;
    g.font = '11px sans-serif';
    g.textAlign = 'center';
    var vs = st.vspeed;
    g.fillText((vs >= 0 ? '+' : '') + vs.toFixed(1) + ' m/s', cx, cy + R + 18);
  }

  /** Project a world point to screen pixels; returns null when behind the camera. */
  function project(p, camera) {
    var v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2 * W, y: (-v.y + 1) / 2 * H };
  }

  /** Diamond marker (and edge arrow) toward the current objective. */
  function targetMarker(S) {
    if (!S.target) return;
    var p = project(S.target, S.camera);
    var dist = Math.round(S.plane.pos.distanceTo(S.target));
    g.font = 'bold 13px sans-serif';
    if (p && p.x > 30 && p.x < W - 30 && p.y > 30 && p.y < H - 30) {
      g.strokeStyle = AMBER;
      g.lineWidth = 2;
      var s = 11;
      g.beginPath();
      g.moveTo(p.x, p.y - s);
      g.lineTo(p.x + s, p.y);
      g.lineTo(p.x, p.y + s);
      g.lineTo(p.x - s, p.y);
      g.closePath();
      g.stroke();
      g.fillStyle = AMBER;
      g.textAlign = 'center';
      g.fillText(dist + ' m', p.x, p.y - s - 8);
    } else {
      // Off-screen: an arrow on the screen edge pointing at it.
      var cx = W / 2;
      var cy = H / 2;
      var dx = p ? p.x - cx : (S.target.x - S.plane.pos.x);
      var dy = p ? p.y - cy : (S.target.z - S.plane.pos.z);
      var ang = Math.atan2(dy, dx);
      var ex = cx + Math.cos(ang) * (W / 2 - 40);
      var ey = cy + Math.sin(ang) * (H / 2 - 40);
      ex = A.clamp(ex, 40, W - 40);
      ey = A.clamp(ey, 40, H - 40);
      g.save();
      g.translate(ex, ey);
      g.rotate(ang);
      g.fillStyle = AMBER;
      g.beginPath();
      g.moveTo(12, 0);
      g.lineTo(-8, -9);
      g.lineTo(-8, 9);
      g.closePath();
      g.fill();
      g.restore();
      g.fillStyle = AMBER;
      g.textAlign = 'center';
      g.fillText(dist + ' m', ex, ey + 26);
    }
  }

  /** Centre reticle. */
  function reticle() {
    g.strokeStyle = 'rgba(243, 234, 210, 0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(W / 2, H / 2, 7, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(243, 234, 210, 0.9)';
    g.beginPath();
    g.arc(W / 2, H / 2, 1.6, 0, Math.PI * 2);
    g.fill();
  }

  /** Draw everything for one frame. S carries the whole game state. */
  function draw(S) {
    g.clearRect(0, 0, W, H);
    if (S.state !== 'flying' && S.state !== 'paused') return;
    var st = S.plane;
    var rt = S.mission;

    // Top-left: mission + objective.
    panel(14, 14, 330, 64);
    g.fillStyle = AMBER;
    g.font = 'bold 15px sans-serif';
    g.textAlign = 'left';
    g.fillText(rt ? rt.def.name.toUpperCase() : 'ARUNIKA', 26, 36);
    g.fillStyle = INK;
    g.font = '13px sans-serif';
    var obj = rt ? (A.Missions.nextRing(rt)
      ? 'Fly through ring ' + (rt.collected + 1) + ' of ' + rt.rings.length
      : 'All rings done — land on ' + rt.def.destStrip.toUpperCase() + ' strip') : '';
    g.fillText(obj, 26, 58);
    g.fillStyle = DIM;
    g.font = '12px sans-serif';
    g.fillText('SCORE ' + S.score, 26, 74);

    // Top-right: fuel, damage, time.
    panel(W - 214, 14, 200, 64);
    g.fillStyle = INK;
    g.font = 'bold 12px sans-serif';
    g.textAlign = 'left';
    g.fillText('FUEL', W - 202, 34);
    bar(W - 202, 40, 176, 9, st.fuel / 100, st.fuel < 20 ? '#ff5533' : '#ffd76a');
    g.fillText('DMG', W - 202, 64);
    bar(W - 202, 70, 176, 9, st.damage / 100, st.damage > 60 ? '#ff5533' : '#7fd08a');
    g.fillStyle = DIM;
    g.font = '11px sans-serif';
    g.textAlign = 'right';
    g.fillText('TIME ' + Math.floor((rt ? rt.elapsed : 0)) + 's', W - 26, 34);

    // Ring pips under the mission panel.
    if (rt) {
      for (var i = 0; i < rt.rings.length; i++) {
        g.fillStyle = rt.rings[i].done ? '#35d05a' : 'rgba(255,255,255,0.25)';
        g.beginPath();
        g.arc(26 + i * 20, 92, 6, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Bottom-centre instruments.
    instruments(W / 2, H - 92, S);

    // Controls hint, bottom-left.
    g.fillStyle = DIM;
    g.font = '11px sans-serif';
    g.textAlign = 'left';
    g.fillText('W/S throttle · Arrows fly · Space brake · C camera · M sound · P pause', 14, H - 14);

    // View + mute state, bottom-right.
    g.textAlign = 'right';
    g.fillText((S.viewMode === 'cockpit' ? 'COCKPIT' : 'CHASE') + (A.Audio.isMuted() ? ' · MUTED' : ''), W - 14, H - 14);

    targetMarker(S);
    reticle();

    // Warnings.
    if (st.fuel < 20 && Math.floor(S.now * 2) % 2 === 0) {
      g.fillStyle = '#ff5533';
      g.font = 'bold 22px sans-serif';
      g.textAlign = 'center';
      g.fillText('LOW FUEL', W / 2, 120);
    }
    if (st.damage > 60) {
      g.fillStyle = '#ff5533';
      g.font = 'bold 22px sans-serif';
      g.textAlign = 'center';
      g.fillText('DAMAGE ' + Math.round(st.damage) + '%', W / 2, 148);
    }

    // Centre message.
    if (S.message && S.now < S.message.until) {
      g.fillStyle = 'rgba(8, 16, 26, 0.6)';
      var tw = g.measureText(S.message.text).width + 36;
      g.font = 'bold 24px sans-serif';
      tw = g.measureText(S.message.text).width + 36;
      roundRect(W / 2 - tw / 2, H / 2 - 96, tw, 44, 8);
      g.fill();
      g.fillStyle = AMBER;
      g.textAlign = 'center';
      g.fillText(S.message.text, W / 2, H / 2 - 66);
    }
  }

  A.Hud = {
    init: init,
    resize: resize,
    draw: draw
  };
})(window.Arunika);
