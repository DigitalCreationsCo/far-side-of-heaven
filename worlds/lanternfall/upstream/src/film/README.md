# LANTERNFALL film

`await createFilm({renderer, scenes, cameras, modules, width, height, quality, cfg})` owns the draw and returns `{render(t), cues, events, hero, actors, evaluate, dispose}`. Time is seconds. `quality` defaults to preview. The supplied drawing dimensions are the internal render size. The harness installs Sky, Planets, Atmosphere and VFX. Film adds the near terrain, actors, probe and lights.

The factory primes the dynamic ice geometry in a disposable offscreen buffer. The finished render has no history buffer. Film calls the far pass with the camera at zero, clears depth, then draws the near scene in world metres. Both use matching orientations and projection jitter. The near camera has the logarithmic depth used for lens focus. The shutter integrates positive HDR light before a single ACES film transform. See [post/README.md](post/README.md) for lens settings and the bright-pass limitation.

The following data can be used directly in Node.

- `import {cues} from './cues.js'` returns frame-aligned seconds, type, strength, pan, and source. Source is `story` for a visual marker, `air` for atmospheric sound or `hull` for a pilot cue.
- `import {evaluate,capitals} from './flight.js'` resolves the hero, pursuers, camera, focus, exposure, location and capital poses. The flight origin is local to each world. The ocean surface is at y=0. In the ocean chart the sky, primary light, horizon and lens share the normalized vector (0.965, 0.155, 0.205). The other locations use Sky's original system direction. Each draw restores the site's direction independently. The battle stage is at (0,350000,-20000). The carrier, frigates, flagship and escorts are independent actors. The sister stays at the rings. Four pilots in the approaching formation are promoted to full cockpit and hull geometry during their close passes. The switch happens off camera.
- `import {buildEvents} from './events.js'` returns `{events,flights}`. Pass the actor dictionary for attachment events. Events are fed to VFX once, after construction. Missile objects and exhaust use the same analytic paths. Ring events spanning the loop are repeated with time-shifted motion functions and matching seeds.
- `film.hero` is the Warden Object3D. `film.actors` includes hero, enemyA, enemyB, carrier, frigates, flagship, sister, escorts and flights. Model anchors are in ship-local coordinates.

## Camera and action

| Seconds | Staging |
|---|---|
| 0–5 | A held diagonal in the ice, two converging missiles, an ice impact at 0.70, a cold flip, retro burn and the sister's recoil at 3.35. The crane withdraws to reveal the planet and ring plane. |
| 5–11 | Race over sulfur frost, under the Warden and around to its nose. The pursuer hit at 7.85 tumbles on a ballistic descent to the melt at 9.60. |
| 11–14 | Look across the hurricane eye and turn with the fighter as it plunges into the air. Amber plasma illuminates the nose. |
| 14–20 | Lightning, canopy weather, descent to the sea, pursuit along a forested coast. The stack clips the pursuer at 19.40. |
| 20–27 | A single move from the spray through clouds, indigo, the end of the contrail, 95 km oxygen band and the curtains. A cold rotation, braking pulse and second reorientation lead into the launch. |
| 27–33 | Carrier ring and alternating rail launches. The strike flight emerges from the swarms, returns fire and slips below the spinal muzzle. |
| 33–37 | Two supporting fighters divide around the hot panels. Bay open, releases at 34.31 and 34.56. Both hits are held in the gate as the camera passes the stern. |
| 37–41 | Failure starts at 37.10 and peaks at 37.30. Three moving sections and a debris sweep pass through the same camera move. |
| 41–48 | Return to the ring shadow. The lens comes to 2 m from the pilot at 43.90 then drops aft to reveal the launch. Frame 2879 repeats frame zero exactly, including shutter and grain. |

Only folds at 5, 11 and 41 seconds change locations. Each lasts 0.90 s. The two scenes share a weighted exposure for the central portion of the lensing event.

## Reproduction and limitations

From the project root run `node src/film/check/run.mjs` for the 60 fps projection, pose, formation, timing and contact checks. `node src/film/wings/check.mjs` and `node src/film/wings/ice.mjs` check flight clearances. `node src/film/check/replay.mjs --width 1080 --final` compares RGBA bytes after out-of-order GPU seeks. `node src/film/review/take.mjs take 0 4.1 31.5 43.9 --final --separate` captures selected frames. Both browser tools use the Producer's GPU lock.

Final mode uses seven subframes, nine on close passes, thirteen at cloud exit and the aurora and fifteen through the closest debris. The shutter briefly shortens at the sea-stack collision and pull-up to keep ocean glints from strobing between taps. Use `cfg.samples` to override. `cfg.eye`, `cfg.target` and `cfg.fov` allow an inspection angle. `cfg.exposure` is a multiplier.

The release review is in [review/release.jpg](review/release.jpg) and its full-size `release-*.png` stills. Use `node src/film/review/meter.mjs release` to print display-referred luma percentiles and clipped areas. The 2 m canopy is `release-43.9.png`. The integrated [projection and event report](check/geometry.json) and [GPU replay](check/replay.json) record the checks before handoff.

The prescribed 350 km rise in seven seconds compresses real travel time. Its inferred peak speed and deceleration are beyond human tolerance. The shot preserves continuous position, angle, velocity and lens at the joins, the physical ordering of atmospheric layers and unpowered coasting before the opposed burn. Most distant craft use analytic lanes and conservative hull bounds. Detached geometry and effects have to be checked visually.

