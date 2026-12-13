# LANTERNFALL planets

All meshes, displacements, optical-depth profiles and noise volumes are generated from code. The production seed is 73193. All dimensions are metres and all times are seconds.

## Integration

```js
const worlds = await createPlanets({ renderer, seed, quality });
scenes.far.add(worlds.far);
scenes.near.add(worlds.near.rings(), worlds.near.volcanoTerrain());
// Before each draw, including free orbit
worlds.update(t, camera.position, location);
```

* Import `createPlanets` from `./index.js`. Use quality `'preview'` or `'final'`. Both near accessors accept an optional position for compatibility and always return the same groups. The update supplies their camera position.
* Keep the far camera at zero with the same orientation and projection as the near camera. Use a far-pass near clip of 100 m and far clip of at least 2 billion m. Clear depth between passes. The near geometry uses unscaled world coordinates and logarithmic depth.
* `update(t,cameraPos,location?)` needs the current world-space THREE.Vector3. It also handles arbitrary seeks. Without the optional location override, the flight site is `rings` before 5 s and from 41 s, `volcano` from 5 to 11 s and `ocean` from 11 to 41 s. 48 s wraps to 0.
* Each fold changes the local origin and the orientation of the distant system. On both surface sites y=0 is the nominal level and the centre is one radius directly below the origin. `sun` is a mutable normalized Vector3 pointing toward the star, initialized to Sky's direction. After setting the light in each local chart, Film can call `worlds.sun.copy(sky.sunDir)`. The review rig uses normalized (.965, .155, .205) on the ocean chart and (.68, .46, −.57) elsewhere. The small rubble contact map is baked for the production key.
* `bodies.giant`, `bodies.volcano`, `bodies.ocean`, `bodies.rings` and `bodies.umbrella` are Object3Ds. `bodies.satellites` is an array of three more. Use `getWorldPosition(vec).add(cameraPos)` to recover an object's centre in the current local frame. The globe and satellite radii are in `userData.radius`, the hurricane's planet-local position in `bodies.ocean.userData.hurricane`. The giant and the ring sheet share a tilted parent and the same radial opacity profile.
* `layout.js` exports `radius`, `strike`, `lakes` and `vents` in local coordinates. The ice target at (−19, 4, −131) disappears at 0.70 s. It returns in the next ring sequence. Lake zero is centred at (80, 0, −1748) for the splash. VFX owns both impact events. The first boulder's surface radius along the review ray and its centre are stored on `near.rings().userData.closeup`.
* At the production seed, the ring chase contains 24,565 ice meshes in 51 instanced batches and 148,000 unresolved fragments in final quality. The 33 foreground pieces and impact target each have their own eroded hull. Ice culls beyond 150 km from the ring origin.
* The terrain refines below y=120 m for the macro camera. The globe draws behind it beyond 3 km from the volcano origin. The ground fades into orbital detail by 84.5 km, and the near group culls at 100 km. The four near vents have 104,000 particles, displaced gas columns and 192 secondary curtains. The two long-range plumes follow ballistic arcs with peaks of 300 km and 211 km.
* Atmosphere owns the sea, weather and coast near sea level. The ocean globe draws above 4 km radial altitude, and the small moons appear above 40 km local y there. The hurricane integrates 19 density samples per ray at final quality. The other orbital cloud decks use layered relief with shadows.

## Verification

Run from the project root. The render scripts use the Producer's GPU lock and record their still paths in TEAM.md.

```sh
node src/planets/review/check.mjs
node src/planets/review/render.mjs wide medium ice plate crust giant storms shield upland patera moon umbrella orbit night sat1 sat2 sat3 --sky --tag final --width 1080
node src/planets/review/cut.mjs 0 0.65 0.8 4.5 5.55 6.38 8.3 9.62 11.56 27 47.983333 48 --tag assembled
```

The CPU check covers both quality levels, all 2,880 Film poses, all ice bounds in the 720 ring frames, the 11 m fighter envelope, the target cut, the loop and the 2 m and 20 m surface distances. The still rig accepts `f11.56` and other Film times with just planets and optional preview Sky. It uses ACES and 1.5× supersampling. `night` deliberately changes the light for a terminator study. The assembled rig uses all modules and Film's production post-processing. Its stills reflect the versions of the other owners' work present at the time of each review.
