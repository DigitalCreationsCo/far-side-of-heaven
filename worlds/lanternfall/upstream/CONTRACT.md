# LANTERNFALL: a 48-second cinematic space battle for X

## What we're making
A single fighter pilot's chase across a star system at war. It starts in the rings of a gas giant, crosses a volcanic moon, dives into the atmosphere of a living ocean world and climbs back out to orbit in one unbroken shot. There a full fleet battle is raging, and it ends with the enemy flagship breaking apart. Then the film loops to its first frame.

**The bar is a real cinematic.** It should be detailed enough that people pause and zoom in, like the best shots from a feature film's space battle, or real orbital footage. Everything is code: no downloaded models, textures, images, HDRIs, fonts or audio.

**A team of 10 agents builds it together in this folder, starting at the same time.** Each agent is expected to spawn its own subagents for its sub-parts: as many as is useful, at least three each. The film is too detailed for any one agent.

## Why there is a team: the first attempt failed
One agent built this alone in 40 minutes, and the result was thrown away:
- **The ships:** the hero fighter was a flat tiled wedge with a dome. The enemy fighters were boxes with orange lights, and the capital ships were grey slabs.
- **The worlds:** the ice and lava were plain textured surfaces.
- **The overall look:** it read like a cheap video game.

Nothing in this film may look like that. Every agent checks its work on rendered stills at full resolution and at close range, and keeps adding detail until a close-up still looks like a frame from a film.

## Format
- **Video:** 1080×1350 (4:5), 60 fps, exactly 48 s (2880 frames), H.264 High plus AAC 48 kHz stereo, faststart, BT.709.
- **Rendering:** three.js (WebGL2), rendered offline frame by frame in headless Edge or Chrome on the GPU (an NVIDIA RTX 3090), encoded with ffmpeg. Render internally at 1.5× (1620×2025) or more, then downscale.
- **Determinism:** every frame is a pure function of `t`. Seeded randomness only, no clock reads, no state carried between frames. The same `t` must give the same image.
- **Flashes:** no more than 3 full-screen flashes in any one second. Every flash ramps up and down over several frames, and none is ever a full-frame white flash.
- **No text anywhere:** no titles, captions, credits, logos or HUD numbers, and no lettering or hull numbers on any ship. Markings are abstract stripes, chevrons and shapes only.
- **Original designs:** nothing resembles any existing film, show or game. No X-wings, TIEs, Star Destroyers, Vipers, Battlestars, the Enterprise, the Normandy, Halo ships, trench runs or hyperspace star-streaks.

## The look
- **Like real footage.** Real cameras, real light: a hard key light from the system's star, with blackbody colour, sharp vacuum shadows and planetshine fill. Shadowed sides are never flat black.
- **Materials** are physically based: ceramic tiles, titanium, anodised steel, copper, gold insulation foil, glass, ice, basalt and water.
- **Space is vivid.** The system sits inside a glowing emission nebula: magenta hydrogen, teal oxygen, gold dust lanes, dark pillars and a dense, colourful starfield. Every frame is full of colour; no frame is murky or dark.
- **Post-processing:**
  - depth of field with real bokeh at true scale (never a tilt-shift miniature look)
  - motion blur from sub-frame accumulation
  - bloom only on emissive parts
  - AgX or ACES tone mapping, subtle chromatic aberration and vignette, and fine grain
  - lens flares only from the star and the biggest explosions
- **Scale.** Ships are huge, and the worlds are thousands of kilometres across: show it with detail density, atmospheric haze, depth of field and slow, heavy motion for big things.

## The law (real physics, one fiction)
- **The one fiction: the fold drive.** Ships jump between worlds by folding space. It looks like gravity: starlight bends into a lensing ring, the background slides and smears, there is a blue shift ahead and a red shift behind, and the ship is gone. There are no tunnels, lightning or rainbow streaks. A fold lasts 0.5–1 s, and folds are the film's only transitions.
- **Flight in vacuum.** Ships turn with reaction-control thrusters (RCS) and then burn their main engines. There is no banking like planes and no drag, and they flip to brake.
- **Momentum is conserved:** debris tumbles forever, and recoil shoves the ship that fires.
- **Flight in air** is aerodynamic: banked turns, vapour cones, contrails, wingtip vortices and shock diamonds.
- **Weapons:**
  - **Railguns:** a plasma puff at the muzzle, a glowing tracer core in flight, and a flash plus incandescent fragments on impact.
  - **Lasers** are invisible in vacuum. They show only where they cross gas, ice or vented air, and they burn glowing spots into armour.
  - **Missiles** have the right plume for their surroundings: wide and faint in vacuum, narrow with smoke and shock diamonds in air.
- **Explosions:**
  - **In vacuum:** a ramped flash, then a shell of incandescent debris cooling from white to orange to red, plus vented air and propellant freezing into glittering crystal clouds. No billowing fireball and no smoke.
  - **In air:** a real fireball and smoke.
- **No shields or force fields.** Armour and spaced Whipple shields only.
- **Radiators** glow by their temperature: dark at rest, dull red under load, orange in heavy combat.
- **Ascent order.** The ascent passes through the sky's real layers in order: the cloud deck, the sky turning blue to indigo to black, the contrail ending, the green airglow band at about 95 km, aurora curtains from 100 to 250 km, then the thin blue limb.

## Beats
| Seconds | Beat |
|---|---|
| 0–5 | **Hook, in the gas giant's rings.** Frame 0 is the thumbnail, so it must be one of the three best images in the film. The hero fighter is close to camera, banking hard between house-sized ice boulders. The enemy battleship fires a broadside from the ring shadow, with tracer streams crossing the frame, and a missile plume is closing in. The nebula fills the sky. At about 0.7 s the missile hits a boulder: a ramped flash and a burst of glittering ice. The fighter flips and burns. The battleship's spinal railgun fires and its recoil shoves the ship. The camera pulls back to show the banded giant, the rings and their shadow, and both fleets. |
| 5–11 | **The volcanic moon.** Fold. The hero races 200 m over sulfur-yellow plains with two enemy fighters on its tail, weaving between the columns of a 300 km umbrella plume that falls in slow, glittering curtains. Lava lakes glow orange on the ships' bellies, and the gas giant fills the sky. An enemy fighter is hit, tumbles into a lava lake and throws up a slow, low-gravity splash. |
| 11–14 | **Entry.** Fold into orbit above the ocean world: purple continents, turquoise seas, a hurricane, and the fleet battle sparkling far ahead. The hero dives in, wrapped in a glowing plasma sheath. |
| 14–20 | **Storm and sea.** It punches through the cloud tops into a thunderstorm, with lightning inside the clouds and rain streaking across the canopy. It breaks out at wave-top height over a turquoise sea, tearing up spray past sea stacks and a coast of purple forest. The pursuing enemy fighter clips a sea stack and explodes in a real fireball. |
| 20–27 | **The ascent, in one unbroken shot.** The fighter pulls vertical and climbs from the sea to orbit through the sky's layers, in the order set out in "The law". The fleet battle appears above the line between day and night. |
| 27–41 | **The fleet battle.** The carrier launches fighters from its bays while its spin ring turns. Swarms of missiles meet point-defence fire, and lasers show where they cross vented gas. The hero leads a strike low along the flagship's hull, through radiator wings glowing orange and under the spinal railgun as it fires, and puts missiles into the drive section. At about 36–39 s the reactor fails: a ramped flash, plasma jets, and the hull breaking into three tumbling sections that vent air into a vast glittering crystal cloud lit by the star. Debris sweeps past the camera. |
| 41–48 | **Return and loop.** The fleet folds back to the rings, where the sister battleship waits in the ring shadow. A missile launches, and the camera settles into the exact composition of frame 0. The last frame matches frame 0. |

Keep the hero in the upper two-thirds of the frame, and nothing important in the bottom 12%. Something new and spectacular arrives at least every 3 seconds.

## Detail bars (hard minimums, checked on stills)
- **Hero fighter (Warden, about 19 m long, one pilot).**
  - **Shape and parts:** at least 250 separately modelled parts, with bevelled edges everywhere and no primitive boxes in the silhouette. It has a blended lifting body, deployable wings and tail surfaces, and a framed bubble canopy with the pilot visible in a helmet and suit.
  - **Engines and armament:** twin fusion engines with magnetic-nozzle rings and gimbals, 16 RCS clusters, a missile bay with opening doors, a nose railgun, a laser turret, a sensor blister, spine radiator fins and landing-gear doors.
  - **Hull detail:** thousands of instanced fasteners, and individual ceramic tiles in varied shades with seams. Wear includes chipped paint, soot rings around the RCS nozzles, heat-tint rainbows on the nozzles and scorched leading edges.
  - **Close-up test:** a still with the camera 2 m from the canopy must look like a frame from a feature film.
- **Enemy fighters (Hollow, about 22 m long, two crew).** Gunmetal and burnished copper, with exposed truss structure, foil-wrapped tanks, crimson running lights and at least 150 parts. They are clearly not boxes.
- **Capital ships.**
  - **The Warden carrier:** about 1.4 km, white ceramic and cobalt. A spin-gravity ring, lit hangar bays with launch rails and crews, and thousands of lit windows.
  - **Hollow battleships:** about 2.2 km, gunmetal and copper. A spinal railgun along the keel, at least 12 turret blisters, layered Whipple armour, radiator wings and an armoured reactor.
  - **Frigates and escorts:** at least 10 of them, each with its own wear.
  - **Detail on every capital ship:** at least 20,000 instanced detail parts (greebles, pipes, antennas, dishes, hatches, gantries, maintenance drones and crew in EVA suits), with panel-level variation so that no two hull sections look the same.
- **Worlds.** Real terrain detail at every altitude, never a blurry texture stretched over a sphere.
  - **Gas giant and rings:** flowing bands and storms, with real 3D ice boulders near the camera blending into the ring sheet beyond.
  - **Volcanic moon:** crusted lava plates, sulfur frost and plume curtains.
  - **Ocean world:** an animated ocean with foam and spray, volumetric clouds, individual trees in the forest at low altitude, cloud shadows, sun glint and a hurricane seen from orbit.
- **Fleet battle counts:** at least 2 capital ships per side, at least 80 fighters and drones, at least 300 missiles over the battle, and thousands of tracers and debris pieces, all instanced.

## Owners (edit only your own folder)
| Role | Folder | Owns |
|---|---|---|
| Producer | `index.html`, `src/main.js`, `src/stubs/`, `tools/`, `package.json`, `out/` | Harness, still and contact-sheet tools, the GPU lock, integration, QA, final render and delivery |
| Fighters | `src/fighters/` | Warden hero fighter, Hollow fighters, drones, missiles |
| Warden capital | `src/warden/` | Carrier, frigates |
| Hollow capital | `src/hollow/` | Two battleships (flagship and sister, with breakup), escorts |
| Planets | `src/planets/` | Gas giant, rings and boulder field, volcanic moon (globe and low-altitude terrain), ocean world from orbit, small moons |
| Atmosphere | `src/atmosphere/` | Sky scattering from sea level to space, volumetric clouds, storm and lightning, ocean surface and spray, coast, sea stacks and forest, airglow, aurora |
| Sky | `src/sky/` | Nebula, starfield, the star (disc, flare source and light colour), the fold distortion |
| VFX | `src/vfx/` | Engine plumes, RCS puffs, railgun shots and tracers, lasers, missile trails, explosions in vacuum and air, debris, frozen venting, entry plasma, damage and burn marks, lava splash, ring-ice burst |
| Film | `src/film/` | Shot list, choreography of every ship, camera, lights, exposure, post-processing, cue list |
| Sound | `src/sound/` | Original score and sound design, rendered offline from the cue list, mastered |

Once `status/<role>.done` exists, the Producer may fix that role's files too.

## Interfaces
Units are metres and seconds, with Y up. Import with `import * as THREE from 'three'` and `'three/addons/...'`; the Producer installs a pinned three.js and provides the import map.

**Large-scale rendering.** Worlds sit thousands of kilometres away, while fasteners are millimetres. The Producer's renderer draws in two passes:
- **Far pass:** the sky, the planets and the distant ring sheet, with its own near and far planes, positioned camera-relative.
- **Near pass:** ships, effects and nearby terrain, cleared depth, with a logarithmic depth buffer.

Each module puts its objects in `far` or `near` groups as below.

Every module exports one async factory taking `{ renderer, seed, quality }`, where `quality` is `'preview'` or `'final'`.
```js
// src/fighters/index.js
createFighters(ctx) -> {
  makeWarden(opts),   // Object3D; userData.anchors: cockpit, engines[], rcs[], muzzle, laser, bay;
                      // userData.set: { wings(p), bayDoors(p), gear(p), throttle(p), damage(p) }
  makeHollow(opts),   // same shape of anchors and setters
  makeMissile(opts),  // Object3D with anchors.nozzle
  swarm(kind, count), // instanced fleet of small craft: { object, setPose(i, pos, quat) }
}
// src/warden/index.js, src/hollow/index.js
createWarden(ctx) / createHollow(ctx) -> {
  ships: { carrier | flagship | sister | frigates[] | escorts[] },
                      // each one an Object3D with userData.anchors (engines[], turrets[], bays[], spinal, reactor ...)
                      // and userData.set (spin(angle), launch(p), radiatorHeat(p), damage(p), breakup(p) ...)
  update(t)
}
// src/planets/index.js
createPlanets(ctx) -> { far: Group, near: { rings(cameraPos), volcanoTerrain(cameraPos) }, bodies: { giant, volcano, ocean, ... }, update(t, cameraPos) }
// src/atmosphere/index.js
createAtmosphere(ctx) -> { near: Group, setState({ t, altitude, sunDir, cameraPos, storm, lightningSeed }), skyColor(dir) }
// src/sky/index.js
createSky(ctx) -> { far: Group, sunDir, sunColor, setFold(p, centre) }
// src/vfx/index.js
createVFX(ctx) -> { near: Group, setEvents(events), update(t, camera) }
                      // events: [{ type, t0, ... }], from Film; every effect is a pure function of t and its event
// src/film/index.js
createFilm({ renderer, scenes, cameras, modules, width, height }) -> { render(t), cues, events }
                      // cues: [{ t, type, strength, pan }] for sound
// src/sound/index.js (Node or browser)
renderAudio(cues, { sampleRate: 48000, duration: 48 }) -> { left: Float32Array, right: Float32Array }
// src/main.js exposes: window.ready (Promise), window.renderFrame(t), window.cues, window.renderAudio()
```
Each owner documents its own exports, anchors and setters in `src/<role>/README.md` as soon as they exist. If an interface needs to change, agree it in `TEAM.md` first.

## Working together
1. **The Producer goes first.** Within the first 20 minutes it delivers:
   - the harness, with stub modules for every role
   - `node tools/still.mjs <seconds> <out.png> [--module <role>] [--camera <preset>]`
   - `node tools/sheet.mjs <from> <to> <step> <out.jpg>`
   - `node tools/turntable.mjs <role> <object> <out.png>`, which renders one object alone at 2 m, 20 m and full view under standard light
2. **Owners start at once.** Every owner begins immediately against the stubs, with its own little test page if needed, and swaps in the real modules as they land.
3. **Film** blocks the whole 48 s with stand-ins first, then tunes every shot against the real modules once their `.done` files exist.
4. **Notes to the team:** append to `TEAM.md` with `>>`, never rewriting it, and read it often. Post the path of every review still you render.
5. **The GPU is shared.** Every render goes through the Producer's lock (`tools/gpu-lock`), with at most 2 browser renders on the GPU at once. Delete test frames you no longer need: C: has about 70 GB free.
6. **Finishing a part:**
   - check it on rendered stills: wide, medium and the 2 m close-up
   - spawn a fresh-eyed reviewer subagent to critique those stills harshly against this contract
   - fix what it finds
   - then create `status/<role>.done`
7. **The Producer's final steps:** wait for every `.done` file, integrate, and review contact sheets of the whole cut at 1-second steps and full-size stills of every beat. Send fixes back through `TEAM.md`, then render the final.

## Subagents: use a lot of them
This film needs a large team.
- **Every role spawns its own subagents.** Use your native subagent tool, or any delegation tool you have. Run them in parallel on independent sub-parts.
- **Examples of good splits:**
  - **Fighters:** hull and tiles, the cockpit and pilot, engines and RCS, weapons and bays, wear and materials, missiles and swarm craft.
  - **Each capital ship:** bow, midsection, stern and engines, the radiator wings, the hangar or turrets, window and greeble instancing, materials.
  - **Planets:** one subagent per world.
  - **Atmosphere:** sky scattering, clouds, the ocean, the coast and forest, the aurora.
  - **VFX:** one subagent per effect family.
  - **Film:** one per beat, plus a choreography checker.
  - **Sound:** the score, sound design, mastering and the audio report.
  - **Reviewers:** fresh-eyed reviewers everywhere.
- **Owners stay responsible.** Give each subagent a precise brief that includes this contract's bar, keep it inside your folder (in its own subfolder), review what it returns on rendered stills, and integrate it yourself.
- **Credit.** List in `TEAM.md` every subagent you used and what it built.

## Sound
- **Everything is synthesised in code, deterministically:** seeded noise only, no samples, no speech.
- **The pilot's-ears rule.** Space is silent outside the ship.
  - **In vacuum** we hear the original score plus what the pilot hears through the hull: engine rumble, RCS knocks, recoil thuds, debris pings and airframe creaks.
  - **In air** the air carries sound again: wind roar, sonic booms, thunder, the sea and fireballs.
  - **The fold** is a deep, soft, rising swell.
- **The score** is an original epic hybrid-orchestral piece (strings, brass-like swells, wordless choir pads, deep drums and a pulsing bass) with a hummable main theme. It is not any existing theme.
  - It holds its breath at the top of the ascent, erupts when the battle appears, and peaks at the flagship's breakup.
  - It loops seamlessly at 48 s.
- **Sync:** every cue lands on its frame.
- **Pleasant on phones:** no harsh 2–5 kHz peaks, no sirens or "laser zaps", soft attacks and weighty, low-passed impacts.
- **Mastering:** −14 LUFS integrated, true peak at −1 dBTP or lower.

## Deliverables (the Producer)
- **`out/space-battle.mp4`** in the format above, verified with ffprobe.
- **`out/space-battle.html`:** the page. Opened normally it plays the film with sound from a play icon. `E` switches to a free orbit camera with wheel zoom from the fighter's fasteners out to the whole system.
- **`out/contact_sheet.jpg`:** the whole film at 1-second steps.
- **`out/stills/`:** at least 20 full-size beat stills, plus close-ups of the hero fighter's canopy and engines and of a battleship's hull section.
- **`out/hook/`:**
  - `phone_0s.png` and `phone_2s.png` at 432×540
  - `luma.png`, mean brightness over the whole film
  - a measured peak of flashes per second
- **`out/audio_report/`:** ebur128 and astats readings, a spectrogram and a short-term loudness plot.
- **`NOTES.md`:** what was built, the team and every subagent, the measurements, the render commands, and the three weakest moments.

## Rules
- Work only inside this folder, apart from tool installs and caches.
- Don't publish, push, upload or post anything.
- Other agents are rendering on this PC. Never kill processes by name, only ones you started.
- Don't drive the user's open apps (Blender, Unity, DaVinci Resolve and so on).
- If you need a local HTTP server, use a random high port (4xxxx).
- Do not end your turn early. Quality matters more than speed. Keep improving your part against the stills until it truly meets the bar, then finish with `.done` and your final reply.
