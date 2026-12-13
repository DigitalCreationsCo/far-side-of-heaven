# Hollow
`await createHollow({renderer, seed, quality})` returns `{ships:{flagship, sister, escorts},update(t)}`. Add the 8 Object3Ds to the near scene and pose explicitly. Units metres. -Z bow, +Y dorsal, +Z exhaust. Call update with absolute seconds. Nothing moves the ship root. Film owns recoil, translations and VFX.

* `ship.userData.anchors` are local Vector3 values. Pass `ship.localToWorld(anchor.clone())` to convert after posing. References follow breakup and reset with breakup(0).
* `spinal` (0,-125,-1100), `reactor` (0,0,624), `engines[]` in two rows y signs -,+, each with (-78,±51,1100), (78,±51,1100), (0,±45,1072), radii 42,42,22. `turrets[]` has six pairs ordered port (-X) then starboard (+X) at stations z=-840,-754,-215,+215,+500,+773 offset 27 m forward, plus two dorsal at stations -215 and +215. `fractures[]` (0,0,-330),(0,0,380) are the core cut centres. `radiators[]` points on four wings. `bays[]` empty.
* `ship.userData.set.radiatorHeat(p)`, `.damage(p)`, `.breakup(p)`, `.throttle(p)` absolute controls range 0..1, defaults .64,0,0,.77. Ramp breakup linearly from onset of secondary failure to last shot (~4 s). Three sections rotate about their own centres and drift apart. No state integration. Use breakup(0) to reset.
* Hull 2200 m. Reserve x ±210, y ±165. Four wings flare diagonally from |x|=135 to 523 at z=415..865. Corridor between at |x|>225 and |y|<65. Fly under keel y<-175. Set ship visibility as appropriate. 
* 6 escorts, 400 m. Same local axes. Anchors engines, turrets, bays, reactor, spinal. Use a clear radius of 300 m for blocking. Their two main engines are (±24,0,200), clear radius 16.6 m. Their four blister anchors are at x=±61, z=-117,88. Their spine and reactor centres are (0,-18,-200) and (0,0,99). Only the two battleships have a breakup rig. The spin and launch setters are inert on all Hollow ships.

## Asset audit

With production seed 73193, Sinter has 43,581 instanced parts while intact and another 7,986 on the fracture faces. Cinder has 43,389 plus 7,999. Brass, Bloom, Basalt, Flint, Cast and Spall have respectively 27,080, 28,126, 28,091, 26,694, 28,238 and 27,627 instances. Numbers exclude custom loft and patch geometry. The count is stored on each root as `userData.partCount`, with `userData.breakParts` separate for the two large vessels.

The camera controls visibility through zero-hysteresis Three LOD groups. The smallest EVA hardware appears inside 340 m of the deck. Near, medium and distant views use the same geometry seeds. Damage and heat are uniforms, and all anchors remain stable Vector3 references. A 3D occupancy texture provides ambient occlusion over the entire main hull, with a second 2.5 cm grid on the maintenance deck. Procedural panel joints, textile weave, foil and thermal spill use ship-local coordinates. Main engine glow fades with throttle. Film owns the placement and timing. Plumes, projectile lines, flash, vent clouds and free debris come from VFX.

## Reproducing the checks

Run from the project root. The GPU tests use the Producer capture and lock. Each recorded still is appended to the production log.

```powershell
node src/hollow/review/check.mjs
node src/hollow/review/lens.mjs final portrait aft 2m 20m keel chase driveFace gallery radiators passage hull plating breakup forecut
node src/hollow/review/lens.mjs sister portrait 2m 20m --object sister
node src/hollow/review/lens.mjs escort skiff skiffMed skiffEVA --object escort0
node src/hollow/review/sequence.mjs
```

The sequence check requests nine samples and compares SHA-256 hashes of integrated frames at 32.8 s and 34.5 s after rendering the breakup and seeking backward. The 2 m and 20 m presets use the studio raycast. The initial ray lands on a starboard pressure-suit visor. Local camera positions for the 2 m shots are (105.048,96.438,278.291) and (104.533,96.834,278.362). The break presets isolate hull geometry. The integrated frame at 39.4 s adds the VFX crystal cloud, debris and light.

## Credits

* prow built the forecastle, optics and lower keel.
* citadel built the central truss, layered armor, tanks and offset bridge.
* foundry built the reactor, pressure hoops and six drive bells.
* breach built the exposed decks, broken spars and cable bundles.
* cinders built three pairs of escorts and their repair crews.
* riggers built the inspection gantry, EVA technicians, maintenance drone and tools.
* filigree built the forward cheek galleries, pipes, vents and survey fittings.
* dailies reviewed twelve full-resolution stills. Revisions covered the damaged side panel, shoulder braces, plating, suit geometry, drive glow, wing mounts and breakup silhouette.
* Hollow lead built the control rig, instancing and material systems, occlusion, radiators, fourteen blisters, telemetry and lighting, and integrated and revised the fleet.

The severed cables travel with their hull sections. Their bends are modeled. The crew figures pose for scale and do not animate independently.

## Producer integration

The additional factory method `makeSupport()` returns an independently seeded Flintglass hull as `{root,pose(t)}`. The producer assigns its orbit in `src/stubs/reserves.js`. The original ship dictionary and animation controls are unchanged.
