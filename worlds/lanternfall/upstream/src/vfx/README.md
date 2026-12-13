# LANTERNFALL • effects for the near scene

`await createVFX({renderer, seed, quality})` returns `{near, setEvents(events), update(t, camera)}`. Set the list once, then call update *after* posing actors and camera on each sample. Resending live events is OK. Units are metres, seconds, linear RGB for THREE.Color.

## Event vocabulary for Film

All fields except type/t0/pos are optional. Vectors may be THREE.Vector3, [x,y,z], or functions (absoluteTime) => vector in world space. `strength`, `throttle`, `size`, `air` and `color` may be functions too. Event start and duration are numbers. `pos` aliases `from`. Set `duration` in seconds. `dir` is emission direction (exhaust points aft, impact normal points out). `vel` is inherited world velocity of a burst in m/s. `size` is radius in metres, `strength` defaults to 1, `air` is 0 vacuum to 1 air. Negative t0 allowed. For loop tails repeat events offset by 48. `seed` stabilises instances across duplicate events. Otherwise a hash of the event type, timing, anchor and scene seed is used. All effects require explicit events.

- engine / rcs / missile — pos at nozzle, dir exhaust, size nozzle radius (.75/.075/.12), throttle 0–1, team 'warden' or 'hollow', air. Missile effect supplies exhaust and the atmospheric trail. Fighters owns the body. For moving missiles supply pos(t), or from/to for linear travel. For attachments use {object: ship, anchor: localVector, dir: localVector} instead of world pos/dir.
- rail / tracer / pd — from, to, duration (flight time), size (core radius), team. rail includes a muzzle cloud that can inherit `vel`. Add an impact separately. 
- laser — from, to, air, size, gas: [{pos, radius}] with world-space spheres of ice/vent. Invisible outside gas in vacuum. Add burn at to.
- burn / damage — pos at surface, dir outward normal, size, duration. 
- impact / explosion / ice / lava / vent / debris / reactor — pos, vel, optional dir/size/air. Default radii 2/12/14/32/30/15/260. Reactor is the whole flagship failure including plasma, venting crystals and debris, centred on the reactor. Air > .5 on explosion or impact selects fireball with smoke. 
- entry — pos at fighter centre, quat (THREE.Quaternion or [x,y,z,w], -Z forward), size (length, 19), strength. Or set object to fighter.

## Attachment and timing details

A hero engine event with `object.userData.isHero` and `air > 0` also produces condensation over the shoulders, wing-tip trails and contrails. The current film supplies the analytical hero and camera paths via `evaluate(t)` in `src/film/flight.js`. For alternate experiments, supply `poseAt(t) => {pos,quat,wings}` for a curved flight path. Without either source the plume uses the instantaneous local tangent. The two hero events share a wake. Atmospheric missile smoke samples the given analytic trajectory. Both approaches work in reverse time.

The flagship event expects the world position of the reactor at failure, the ship orientation and the linear drift velocity. Its model-space origin is local (0,0,624). Jets and frozen parcels leave individual breaches using the Hollow section rotation and translation at the moment of emission. The fastest five plates are staged to overtake the existing fleet camera around 38 s. Their constant velocities are defined in the reactor frame. A new chase path may need adjustments to the pass coordinates in fragments/index.js. The central flash peaks 0.20 s after failure. Tiny ice reflections and atmospheric sparks integrate their projected motion within the production shutter taps using the same public camera path. Free orbit skips camera smear.

## Checks

Run these commands from the film directory. GPU tests acquire the Producer lock via tools/capture.mjs.

- `node src/vfx/review/check.mjs` sweeps 2,880 timeline frames, tests deterministic CPU replay, reports close reactor passes and checks empty-event reset.
- `node src/vfx/review/exposure.mjs` measures isolated VFX at 192×240 and checks pixel hashes on seeks. The result excludes scene lighting, actors, atmosphere and the other environment modules.
- `node src/vfx/review/plates.mjs nozzle2m nozzle20m ice reactor` renders selected plates under Film post. Run without arguments for all studies. The high-speed shrapnel plate uses a short shutter to inspect its structure.
- `node src/vfx/review/cut.mjs 0 .79 10.18 13.23 19.58 37.3 38.183333 39.55` runs the actual modules and film camera at 1620×2025 before reduction to 1080×1350.
