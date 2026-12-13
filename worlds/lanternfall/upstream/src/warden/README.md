# Warden fleet

Import `createWarden` from `src/warden/index.js`. Await the factory once with `{renderer, seed:73193, quality:'final'}`. Add `ships.carrier` and each of the six entries of `ships.frigates` to `scenes.near` independently. Film owns translation, orientation, flight and visibility. The ship roots face −Z with +Y up, lengths in metres and time in seconds. Preview and final use identical geometry.

## Anchors

Each `ship.userData.anchors` contains arrays of local `THREE.Vector3` positions called `engines`, `bays`, `rcs`, `turrets` and `dishes`, plus `reactor` and a nose reference `spinal`. Convert with `ship.localToWorld(anchor.clone())`. Warden has no spinal weapon.

- Carrier length 1,400 m. Four plume centres at [±70, ±47, 700], pointing along +Z. Exit radius approximately 29 m. The fore and aft quarters both reach beyond the core beam. Keep clear of the rotating ring at z = 165 m and radiator margins near |x| = 290 m.
- Launch bays ordered [128, 0, −268] and [−128, 0, −268]. Start the swept wing fighter at z = −180 m or nearer to the exit and fly along −Z. At gate travel ≥ 0.6 the tested corridor is 20 m wide with y from −3.35 to +7 m. Keep the fighter centred.
- Six 300 m frigates, twin drives at [±16, 0, 150] with exit radius approximately 8.5 m and no launch bays. Differences include pressure hull repairs, ceramic layouts, sensor assemblies, deck furniture and radiator rake.

## Motion

Call `update(t)` before per-frame overrides. The reference floor of the centrifuge is at 188 m. Its angular velocity is sqrt(9.80665 / 188) = 0.2283922764 rad/s. Spin uses an absolute phase offset during the offscreen fold to meet the opening frame at 48 s. Aperture, heat and damage are evaluated without integrating prior frames.

`ship.userData.set` supports `spin(absoluteRadians)`, `launch(openFraction)`, `radiatorHeat(fraction)`, `damage(fraction)`, and `breakup(fraction)`. The last is inert because the Warden fleet survives the battle. Spin and launch affect only the carrier. The gates open before 27 s and remain open past 33 s. Film instantiates the departing fighters.

## Final checks

Measured for production seed 73193. The instance counts exclude the large merged skins and detailed EVA figures.

| Hull | Instances | Crew | Service drones |
|---|---:|---:|---:|
| Meridian | 60,753 | 28 | 11 |
| Tarn | 21,950 | 3 | 2 |
| Flood | 22,899 | 3 | 2 |
| Sleet | 22,095 | 3 | 2 |
| Sound | 21,848 | 3 | 2 |
| Reach | 23,076 | 3 | 2 |
| Breakwater | 22,306 | 3 | 2 |

The carrier has 22 tracking blisters, nine dishes, 12 forebody attitude jets and 9,332 luminous details. Of 3,500 windows on the ring alone, 2,770 are lit. Glass, crew visor reflections and room interiors are procedural. Four equipment poses are shared between close-range suits. Distant hardware is culled by projected size.

Run these from the project root. All inspections using the GPU acquire the Producer lock.

```sh
node src/warden/inspection/check.mjs
node src/warden/inspection/shots.mjs wide medium suit spin service bridge aft drive heat bay frigate frigateMid frigateDeck squad
node src/warden/inspection/fleet.mjs 27 27.7 28.5 29.1 29.33
node tools/replay.mjs src/warden/review/replay.json --at 0,0,27.8,29.1,0,28.5,29.1,47.98333,27.8,0 --verbose
```

`check.mjs` checks finite geometry, positive instance scales, seeded rebuilds, true 1 g speed, both open and closed launch corridors using triangles and all 2,880 absolute state samples in reverse order. The film replay uses the Producer's WebGL framebuffer hashes, including the exact loop endpoint. Stills are in `src/warden/review/`. The inspection camera has its own key, fill and shadows. `film-*.png` uses the actual film camera, lighting, shutter and post chain.

## Credits

- **bow** modeled the curved prow, command crown, galleries, sensors and external supports.
- **hangar** built two launch pods, sliding gates, crane assemblies, staging, scuffed rails and ground equipment.
- **aft** modeled the gimballed drive pods, engineering deck and swept radiator banks.
- **frigates** built six escorts with individual repairs, sensor combinations and radiator sweeps.
- **ring** modeled the rotating bearing, split spokes and thirty accommodation sectors.
- **eva** created pressure suits, gloves, radio and console poses, hoses, boots and visor optics.
- **critique** independently reviewed the inspection stills and rechecked the revisions.
- **Warden lead** built the shared instancing and materials, spine, fixtures, tracking assemblies, drones, crew detail levels, animation interface and tests. The integrated review led to revised seam weathering, mechanical connections, lighting, thermal gradients and visor reflections.

## Known limits

The crew and gantry cranes stay posed while the gate leaves move. Interior glazing and helmet reflections approximate the surroundings. Inspection views emphasize equipment that appears only briefly during the flyby. The fastest foreground missiles can show distinct shutter samples in the integrated film.

## Producer integration

The additional factory method `makeSupport()` returns an independently seeded Solstice hull as `{root,pose(t)}`. The producer assigns its orbit in `src/stubs/reserves.js`. The original ship dictionary and animation controls are unchanged.
