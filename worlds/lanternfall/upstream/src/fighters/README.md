# LANTERNFALL flight assets

`await createFighters({renderer, seed, quality})` returns synchronous builders. The preview and final versions use the same geometry and attachment points. Film attaches these objects to the near scene and controls all poses. Units are metres. Forward is −Z, up is +Y and exhaust points along +Z.

## Foreground craft

| Property | Warden Kestrel | Hollow Thorn |
| --- | --- | --- |
| Builder | `makeWarden(opts={})` | `makeHollow(opts={})` |
| Length | 19.103 m | 21.980 m |
| Span, deployed / swept | 16.203 / 10.551 m | 14.352 / 13.808 m |
| Crew | One | Two in tandem |
| Modelled pieces before batching | 7,833 plus 5,336 instanced pins | 2,820 |
| `cockpit` | (0, 1.62, −3.85) | (0, 1.16, −5.4) |
| `engines` | (±2.05, 0, 9.45), exit radius 0.75 | (±2.6, 0, 10.96), exit radius 0.83 |
| `muzzle` | (0, −0.19, −9.65) | (0, −0.18, −11) |
| `laser` | (0, 1.37, 0.35) | (0, 1.68, −1.65) |
| `bay` | (0, −1.26, 0.6) | (0, −1.38, 0.55) |
| `rcs` and `rcsDirs` | 16 clusters in four stations | 12 clusters |

`ship.userData.anchors` holds local THREE.Vector3 values. Use `ship.localToWorld(anchors.cockpit.clone())` for points. Rotate directions by the world quaternion only. Array indices pair each RCS point with its outward unit vector. The Kestrel ordering is fore to aft, port upper and lower, then starboard upper and lower. Thorn also exposes `crew` for both seats. The Kestrel canopy roof reaches 2.256 m.

Both craft have `ship.userData.set` methods taking absolute values in [0,1]. The same properties are accepted in builder options. Call `wings(1)` to deploy the foils and tails or `wings(0)` to sweep them. `bayDoors(1)` opens the doors and `gear(1)` deploys the landing legs. `throttle` controls drive luminosity and the Kestrel gimbals and radiator. `damage` controls wear and thermal discolouration. A Warden `seed` option overrides the factory seed for tile variation.

The Warden lifting body has 1,616 curved tiles. The orbit viewer finds the exposed high-resolution fasteners on the engine saddles by the mesh name containing `locking pins`. All 5,336 fasteners are instanced. The surface shaders add fine wear within about a metre of the lens. The visor and glass use analytic reflections. Pilots hold a fixed pose. The stowed bay pair is displayed with open doors. Film controls the separate flying objects.

## Darts and formations

`makeMissile(opts={})` builds a 3.6 m foreground dart with `userData.anchors.nozzle` at (0, 0, 1.8). Pass `{team:'hollow'}` for copper trim.

`swarm(kind,count)` accepts `warden`, `hollow`, `drone` or `missile`. Add the returned `object` once and call `setPose(i,positionVector3,quaternion)` for each active or parked slot on every frame. The casing, running lights and engine glow share the same instance transforms. Dormant craft start below the scene. Film pools 52 Wardens, 44 Hollows, 44 drones and 108 instanced missiles, plus two foreground darts. At handoff the timeline peaked at 140 active formation craft and 85 simultaneous instanced missiles. There were 397 distinct instanced flights during the 27–41 s battle.

## Verification

Run these commands from the project root.

```sh
node src/fighters/qa/check.mjs
node src/fighters/qa/render.mjs final wide mid glass pin oblique bells bay hollow copper foil swarm
node src/fighters/qa/film.mjs 0 2 17.4 37.3 43.9 44
```

The CPU check validates finite geometry, indices, measured bounds, anchor directions, pose replay, instancing, the Film timeline and the minimum camera distance to the tessellated canopy. The isolated `glass` preset measures 2.000 m from the nearest glass triangle. Film at 43.9 s passes at about 1.21 m. Both render scripts use the Producer GPU lock at 1620 × 2025 internal and 1080 × 1350 output. See `qa/final/` for isolated shots and `qa/scene/` for integrated stills.

## Final credits

The Fighters lead built the Warden lifting body, tiles, fins, wing mechanisms, fasteners, hull materials, sensors and thrusters, then integrated the assemblies and tested them. Eight native subagents contributed.

| Agent | Work |
| --- | --- |
| cockpit | Canopy, deck, helmeted pilot and suit |
| engines | Twin magnetic drives, gimbals and heat tint |
| hollow | Thorn interceptor structure, trusses and foil tanks |
| ordnance | Opening bay, stowed darts and landing assemblies |
| swarm | Instanced formations, drone and dart models |
| tandem | Thorn crew and controls |
| occlusion | Exterior contact shading |
| review | Independent critique of full-resolution stills |
