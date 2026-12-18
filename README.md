# Far Side Of Heaven

One walkable 3D world stitched from three.js worlds made by different people. Walk in any direction and
the next world is fetched, built, and composited across the border. Each world keeps its own code,
lighting, rendering pipeline, and credits.

```sh
npm run dev            # Vite dev server, http://127.0.0.1:5173
npm run build          # dist/ plus a copy of worlds/
```

Click to look, WASD to move, Q / E to turn, Shift to run, tap Space to jump, hold Space to ascend, C to descend,
O for credits, P for performance, L to switch theme, and M for the map.
In the development server, open `?debug=1` and hold B to move and fly five times faster;
it also works with Shift. This control is unavailable in production builds.

Credits: while a world is on screen its title and builder sit in the upper right under the Credits
button, and the button (or `O`) opens the Credits panel listing every registered world with its
source and license.

URL options:

- `?start=<world>` begins in that world;
- `?worlds=a,b` limits the map to those worlds;
- `?matching=random` ignores biomes;
- `?seed=<n>` reshuffles the map;
- `?scale=0.5` applies an additional manual resolution multiplier;
- `?debug=1` or `?metrics=1` opens the performance HUD initially;
- `?trace=movement` logs the source and destination cell and coordinates at crossings;
- `?quality=high|balanced|low|critical` locks adaptive quality for profiling.

## Worlds

| World | Built by | Source | License |
|---|---|---|---|
| Canopy Passage | [shubhu121](https://x.com/positronx_) | [canopy-passage](https://github.com/shubhu121/canopy-passage) | MIT |
| Vespera, the Floating City | [Zach Miller (millZach)](https://x.com/ZryMiller) | [agent-demos/vespera-floating-city](https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city) | MIT |
| Frozen Battle | [Zach Miller (millZach)](https://x.com/ZryMiller) | [frozen-battle](https://github.com/millZach/frozen-battle) | MIT |
| FreeBlock: Mercer Street | [ZeshenTian](https://x.com/zeshen_tian) | [freeblock](https://github.com/ZeshenTian/freeblock) | MIT |
| Strada: Lago di Sera | [Leonxlnx](https://x.com/lexnlin) | [Strada](https://github.com/Leonxlnx/Strada) | MIT |
| The Narrows | [ramijayd](https://x.com/ramijayd) | [the-narrows](https://github.com/ramijayd/the-narrows) | none granted, permission pending |
| Lanternfall | [RezAIT00](https://x.com/RezAIT00) | [agent-demos/lanternfall](https://github.com/RezAIT00/agent-demos/tree/main/prompts/lanternfall) | none granted, permission pending |
| Seijaku | [Meng To](https://x.com/MengTo) | [seijaku](https://github.com/MengTo/seijaku) | none granted, permission pending |
| Sublevel Studio | [Meng To](https://x.com/MengTo) | [sublevel-studio](https://github.com/MengTo/sublevel-studio) | none granted, permission pending |
| Kōenji Station | [norio](https://x.com/norio) | [tokyo-platform](https://github.com/norio/tokyo-platform) | MIT |
| Port Solana | [RezAIT00](https://x.com/RezAIT00) | [port-solana](https://github.com/rezait00/port-solana) | none granted, permission pending |

Relevant original code and assets are in `worlds/<world>/upstream/`, pinned to the commit in its
`world.json`; lossy/resized or losslessly repacked packaging derivatives live in adapter-owned
`assets/` folders where present. **Five of the eleven source repositories publish no license.** Get each
author's permission before this repository is made public.

The new ports are deliberately scoped walking adaptations rather than whole-game embeds. Frozen Battle
is a procedural scene held at its frozen film instant. Its adapter bakes the static ship/fleet graph,
quality-scales detail classes and ballistic debris, freezes the static shadow map, and caps the private
film post-processing chain; locked `high` remains intentionally cinematic, while the adaptive tiers are
the supported realtime path. FreeBlock keeps the MIT Mercer Street GLB district and walk-in shop modules
with upstream Rapier walking collisions. The vehicle and NPC systems are still separate. Strada keeps the procedural Lago di Sera road, first viaduct, vegetation,
lake and ridge systems without driving, traffic, cockpit, audio or HUD. Its generation worker graph is
rewritten into Blob modules at runtime because native module workers do not inherit the page import map.
Strada's large raster panoramas and material atlases are visually reviewed, adapter-owned half-resolution
WebP derivatives in `worlds/strada/assets/surface/`. Its first-viaduct masonry survey is extracted
without requantization from the pinned upstream bridge binary; the later ten viaducts are outside the
walking plot and are not redistributed. The habitat survey is gzip-compressed losslessly and inflated
before the ordinary upstream parser runs, while lake, headland, ridge, forest-floor and wind binaries
remain under `worlds/strada/upstream/`. See `worlds/strada/assets/README.md`. The walking adapter
samples Strada's surveyed verge/bridge footway rather than dropping the player at the pavement edge.
Because Strada has no swimming controller, Strada's walking height never drops below the lake
surface when the player leaves the elevated road; raw survey terrain under the water is lake bed, not a
walkable valley floor. FreeBlock's compressed GLBs use the MIT meshoptimizer decoder vendored in
`vendor/meshoptimizer/`.

## Add a world

Start with [PORTING.md](PORTING.md). A world is a folder plus one line in `worlds/registry.json`,
submitted as a pull request. Boundary authoring is specified in
[WORLD-BOUNDARIES.md](WORLD-BOUNDARIES.md); the performance contract and profiling workflow are in
[PERFORMANCE.md](PERFORMANCE.md). CI validates the manifest, boundary metadata, tests, and size limit.
Run `npm run coverage` locally for coverage.

## World composition

The host joins worlds at their boundaries rather than merging them into one scene. This preserves
each world's lighting and effects while keeping movement, streaming, and credits consistent.
Only nearby worlds load their heavy assets, but startup still reads metadata for every registered
world. Each imported codebase also adds porting, compatibility, asset, and licensing work.

Prefer a self-contained scene that uses the host camera and renderer for new contributions. For
worlds whose appearance can travel as geometry, materials, and baked lighting, a GLB plus a small
`world.js` adapter can avoid importing an entire upstream app. Keep code-based adapters for
procedural scenes and effects that don't survive that export. The same-origin page adapter is for
trusted legacy worlds, not a sandbox for arbitrary contributor code.

## How it works

- **One renderer, one loop, one three.js.** The page creates a single `WebGLRenderer`. The import map
  points `three` at `src/three-shared.js`, which re-exports the vendored three.js r187 except
  `WebGLRenderer`: constructing one returns that world's view of the shared renderer
  (`src/shared-renderer.js`). A view redirects "the screen" to the world's offscreen target and keeps
  tone mapping, shadow settings, and clear colour per world.
- **The map** (`src/atlas.js`) is an infinite deterministic grid. Cells are coloured like a chessboard:
  odd cells pick a world that differs from cardinal neighbours where possible, weighted toward shared
  biome tags. When an open world is available, walled worlds stay off the connected routes along
  odd rows and columns. A Seijaku-only preview still has walls on both sides of each seam; use
  `?worlds=seijaku,lanternfall&start=seijaku` to test a gate crossing.
- **Authored boundaries** (`src/boundaries.js`). Every `world.js` exports a rect/circle boundary and
  plot frame in scene units. Movement distances, edge fades, portal clipping, streaming radii, and
  validation use those authored boundaries rather than fixed square guesses.
  Open edges connect end to end to their cardinal neighbours, even when their lengths differ.
  Neighbours are placed for the approach before they reveal, and stay anchored through entry and
  fade-out. They can take a fresh placement on a later approach once they are out of view.
  Vespera starts on its east promenade and uses the measured shoreline envelope.
- **Directional streaming** (`src/streaming.js`). Large declared assets are worker-fetched in an outer
  positional ring; world construction begins in an inner ring with enough lead time to hide loading.
  Up to three worlds may be resident: current, the visible departure or strongest neighbour, and
  one directional preload. Scene readiness alone never makes a world visible.
- **Portal compositing** (`src/compositor.js`). Nearer material geometry hides farther geometry even
  across worlds for valid in-bound material. Exterior scenery stays behind portal geometry. Entering
  or leaving the outer 20% of the occupied plot (or 30 m from its edge, whichever is earlier)
  triggers a 250 ms impostor reveal or retreat.
  Seijaku clips scenery at its walls and allows crossings only through the front gate.
  A neighbour fades in as an impostor from its first valid raster. Crossing makes the new world
  live and gives it exterior ground and equal-depth priority; the old world fades as an impostor.
  Skies crossfade separately over 1.9 seconds, starting at the walkable seam crossing.
  Orbital celestial backdrops stay local to the occupied world. Strada uses its traversal
  envelope for neighbouring coverage while retaining the full landscape in its live view.
- **Shared floor datum** (`src/transitions.js`). Worlds project the same physical eye elevation
  relative to a fixed local datum and `boundary.floor` level. Ground worlds use floor 0.
  The orbital battles use floor 1, 64 metres above the ground reference. Only the current plot supplies floor collisions;
  flight preserves absolute elevation until landing. See [floor alignment](WORLD-BOUNDARIES.md#floor-alignment) for adapter authoring.
- **Newtonian player physics** (`src/player.js`, `src/tuning.js`). Vertical motion integrates
  gravity plus quadratic drag in fixed sub-steps (`position.physicsSubstepSeconds`), giving a true
  terminal velocity per posture: `terminalVelocityUpright` (spread fall) vs
  `terminalVelocityStreamlined` (holding descend/KeyC tucks). Water is a fluid boundary, never a
  support: feet crossing the plane keep their momentum, hydrodynamic drag
  (`waterDragUpright`/`waterDragStreamlined`, blended by submerged body fraction) plus
  `waterLinearDrag` bleed off kinetic energy over a realistic stopping distance, and
  `waterBuoyancy` plus `swimThrust` (Space up, KeyC down) govern submerged motion. Crossing the
  plane faster than `waterEntrySpeed` is a plunge; every crossing dispatches a `watersplash`
  window event and calls `start.onSplash` with intensity, energy, and scaled particle/audio
  parameters for FX layers to consume.
- **Performance scheduling** (`src/main.js`, `src/performance.js`). At most two cell layers are
  rasterized per frame: the current cell plus one nearby impostor. See the [layer scheduler](PERFORMANCE.md#layer-scheduler)
  for selection rules. Impostors use 42–52% base angular resolution plus a 20% overscan guard band
  and refresh more often as you approach the seam.
  Resolution, MSAA, and coverage adapt to a 60 fps frame budget.
- **Coverage masks** (`src/worlds.js`). Portal coverage classifies inside/exterior material in a single depth pass at
  the same resolution as the color raster. Material closures may differ from traversal plots.
  Coverage updates are coupled to the colour image they describe, and adapters can supply replacement
  `coverageScene` occluders, additive `coverageProxies` for shader-generated surfaces, and
  `coverageBackdrops` for shader-generated celestial solids, and `coverageExclude` for actual skies. Decorative transparency and alpha-tested cutout cards are omitted
  along with attribute-driven GPU instances whose transforms a generic depth override cannot reproduce.
- **Metrics** (`src/metrics.js`, `src/performance-hud.js`). The HUD shows frame percentiles, CPU and
  compositor time, whole-frame draw calls/triangles, rasterized layer modes, target memory,
  page-wide JS heap, resolution, quality tier, and per-world status/timing. Renderer counters are manually accumulated
  across every pass because the host performs many renders per frame.

## Development

```sh
npm ci
npm test               # vitest; npm run coverage for the coverage report
npm run check:worlds   # validates worlds/registry.json, manifests, and boundary exports
npm run vendor:three   # re-vendors three.js and the add-ons listed in vendor/three/manifest.json
```

For profiling, prefer a locked tier and representative traversal:

```text
http://127.0.0.1:5173/?debug=1&quality=balanced
http://127.0.0.1:5173/?debug=1&quality=critical
```

`window.farSideOfHeaven` exposes the atlas, host, player, metrics, and quality controller in the browser
console. The HUD's heap row is Chromium's whole-page JS heap, not a per-world or GPU-memory measurement;
target bytes are the renderer-target estimate to use when comparing raster memory.

## Known limitations

- Worlds are composited as separate render pipelines; they do not share lighting, shadows, physics, or
  a true depth buffer.
- Portal correctness is reconstructed from depth-only coverage masks. Transparent materials, unusual
  depth shaders, and multi-pass effects can require adapter annotations.
- Temporal impostors trade a small amount of motion latency for large rasterization savings. The host
  refreshes them on translation/rotation thresholds scaled by visual weight, but extremely fast scene
  animation can still lag.
- The compositor can enforce global budgets, not make an unbounded world cheap. Worlds with millions of
  triangles or large baked shadow/reflection targets still need adapter-level quality scaling.
- Worlds without a floor sampler are treated as free-flight space; grounded worlds supply `groundAt`.
- Lanternfall needed a logarithmic depth buffer, which the shared renderer cannot switch per world, so
  very distant geometry may z-fight. Its battle is held around 29 s of the film.
