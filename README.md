# Arunika — Island Courier

[![Arunika on make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/jihoonbaee/best-flight-game-20261126/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/jihoonbaee/best-flight-game-20261126/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme)

A small original 3D flight game built for make.fun's `best-flight-game-20261126-0057`
bounty. Fly a little orange bush plane between tropical island airstrips at dawn:
thread the glowing marker rings, mind your fuel, and set her down gently on the
destination strip. Three delivery missions, increasing wind and tighter fuel.

## Play

Serve `game/` with any static server and open `index.html` in a desktop browser
(no network needed once loaded):

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

- **W / S** — throttle up / down (Shift / Ctrl fine throttle)
- **Arrow keys** — pitch and bank
- **Mouse** — steer gently toward the cursor
- **Space** — airbrake
- **C** — chase / cockpit camera
- **M** — mute · **P** — pause · **R** — restart mission · **Enter** — confirm

## The game

- **Missions:** First Light (3 rings, light wind), Crosswind Courier (4 rings,
  6 m/s crosswind), Storm Run (5 rings, 8 m/s gusts, 75% fuel).
- **Scoring:** rings 100 each, landing bonus by softness / alignment, time and
  fuel bonuses.
- **Systems:** fuel burn tied to throttle, damage from hard landings and
  impacts, stall sink below 24 m/s, wind drift, airbrake.
- **Views:** chase camera with banking feel, and a cockpit view with the same
  live instruments (artificial horizon, airspeed, altitude, heading tape).
- **Sound:** fully procedural WebAudio — engine hum, wind rush, ring chime,
  touchdown thud. No audio files.

## Structure

```
game/
  index.html            page shell + overlays
  style.css             page chrome and overlay screens
  vendor/three.min.js   Three.js r128 (vendored library, MIT)
  src/utils.js          math helpers
  src/audio.js          procedural sound
  src/input.js          keyboard + mouse
  src/world.js          island terrain, sea, sky, strips, scenery
  src/plane.js          plane mesh + flight model
  src/missions.js       mission data, rings, scoring
  src/hud.js            2D instrument overlay
  src/main.js           bootstrap, loop, camera, collisions, states
```

## Demo mode

Open `index.html?demo=1` to watch the autopilot fly the route (used to capture
the screenshots). `?mission=2` starts at a mission, `?view=cockpit` starts in
the cockpit, `?debug=1` shows a live state readout.

## License

MIT. Three.js is vendored under its own MIT license.
