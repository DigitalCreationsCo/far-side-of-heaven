# LANTERNFALL atmosphere

## Integration

`await createAtmosphere({ renderer, seed, quality })` returns `{ near, setState, skyColor }`. Use seed 73193 for the film and quality `'preview'` or `'final'`. All geometry, volumes, patterns, spectra and optical tables are generated in code. The factory attaches no lights, renderer passes or post effects.

Add `near` to the near scene once. It starts hidden. Call `setState` at every ocean-world shutter sample before drawing. This enables the group. Hide it with `near.visible = false` elsewhere. Keep the far colour attachment, clear depth, and use a logarithmic depth buffer. Match both camera orientations and fields of view.

```js
atmosphere.setState({
  t, cameraPos, altitude, sunDir, storm, lightningSeed,
  heroPos, heroAt, flashCamera
})
const diffuse = atmosphere.skyColor(direction)
```

- Positions are world-space THREE.Vector3 values in metres. The sea datum is `cameraPos.y - altitude`. Time is absolute seconds. The normalized `sunDir` points toward the primary. The coast and water share a directional shadow map. It is regenerated when the projection changes.
- `storm` is the overcast fraction from zero to one. Omitting it selects the descent envelope. Three local, ramped discharges peak at 14.44, 15.24 and 15.77 seconds. `lightningSeed` defaults to the scene seed. The optional `flashCamera` is the centre exposure's `{pos, target, up}` and holds the brief return stroke in place across shutter taps.
- Optional `heroPos` sets the ship shadow and exhaust reflection. The wake samples 33 stations from the preceding 0.8 seconds through Film's deterministic `evaluate(u).hero.pos`. For a custom flight, pass `heroAt(u)` returning a world-space THREE.Vector3. The sea filters glints over a fraction of the shutter for Film's chase cameras. Independent turntables retain their full spatial detail.
- `skyColor(direction)` gives an approximate diffuse probe as a linear THREE.Color for a unit world direction. The image shader integrates the actual view ray separately.

## Layers and coordinates

The world radius is 6,200 km. A spherical integrator combines Rayleigh and Mie scattering with an ozone column and estimated secondary scatter. A 224 × 112 half-float table carries optical columns toward the primary. The sky blends with Planets between 23 and 60 km. Planets owns the far limb, orbital clouds and hurricane.

The shared 3D cloud field drives cloud self-shadow, crepuscular rays, illumination inside storm cells, coastal shade and ocean shade. The deck occupies 0.58–12.65 km. Local clouds fade from 14–34 km and the curved wave mesh from 6–18 km. Oxygen emission at 95 km uses a shell integral. Two folded sheets of field-aligned emission occupy 100–250 km and fade from view above them.

Sixteen stacks flank the track. The forest lies to port at negative X. The impact stack is centred at (64, 0, −1020) with a nominal 28 m radius and 85 m height. The contact point is (42, 17, −1001) at 19.4 seconds. The ocean and cliff respond to the fireball here. Reflections use surveyed rock heights and a distance map to the 20 cm contour. The water uses 24 Gerstner components and a Fourier spectrum for capillary detail. The wake and airborne brine use analytic trajectories and the local surface height.

## Review

From the project root in PowerShell, use the following commands. GPU checks use the Producer's shared lock. The image scripts append completed paths to TEAM.md.

```powershell
node src/atmosphere/review/geometry.mjs
node src/atmosphere/review/repeat.mjs
$env:ATMO_LABEL='dusk'
$env:ATMO_FAR='atmosphere,planets,sky'
$env:ATMO_WIDTH='1080'
node src/atmosphere/review/shoot.mjs wide medium close touch trees 15.233333
node src/atmosphere/review/cut.mjs dusk 1080 13.583333 14.433333 15.766667 16.866667 17.8 19.533333 19.866667 20.15 20.333333 21.5 22.316667 23.983333 24.5 25 26.5
```

The 1080 × 1350 PNGs in `review/dusk-*.png` were drawn internally at 1620 × 2025. The close camera is 2 m above mean sea level. The touch camera is 2 m from the actual basalt intersection. The geometry check evaluates 960 Film poses, checks the low pass against nearby rock triangles and waves, and verifies the upper atmosphere. The GPU replay checks the SHA-256 of ten out-of-order renders, including a change of light and lightning seed between passes.

The least exact features are reflected overhangs in the height map, near-parallel glints in fast shutter motion, and the edges of nearby auroral folds seen almost tangentially. Rain streaks are world-space drops. Canopy surface materials belong to Fighters.

## Credits

Atmosphere lead built the spherical scattering, shared assembly, coast survey, pressure wake, shoreline spray, motion filtering, impact lighting, material refinements and review tools. Six native subagents contributed.

| Agent | Work |
| --- | --- |
| storm | Volumetric cloud density, self-shadow, silver linings, lightning illumination and light shafts |
| swell | Adaptive curved ocean, Gerstner swells, spectral capillaries, foam and spindrift |
| headlands | Basalt formations, rock materials, light map, wind-driven trees and terrain |
| curtains | Oxygen shell and auroral sheets with height-dependent emission |
| discharge | Branched lightning channels and wind-borne rain |
| critique | Independent review of the isolated and integrated stills, including the cloud exit, wake, coast and aurora |
