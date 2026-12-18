# Adding a world to Far Side Of Heaven

Point your coding agent at this file and your three.js project. One world is one folder and one pull
request. Read [WORLD-BOUNDARIES.md](WORLD-BOUNDARIES.md) before choosing dimensions and
[PERFORMANCE.md](PERFORMANCE.md) before optimizing or declaring assets for preload.

## 1. Make the folder

```
worlds/<your-world>/        lower-case letters, digits and dashes
  world.json                who made it and how it fits the map
  world.js                  cheap metadata exports plus async create(ctx)
  upstream/                 original code and assets, as unmodified as possible
```

Add `"<your-world>"` to `worlds/registry.json`.

## 2. world.json

```json
{
  "name": "Coral Atoll",
  "authors": [{ "name": "Your Name", "url": "https://github.com/you" }],
  "source": { "repo": "https://github.com/you/atoll", "commit": "<sha>", "license": "MIT" },
  "biome": ["island", "water"],
  "unitsPerMeter": 1,
  "halfSize": 60
}
```

- `authors` is shown in the upper right whenever your world is visible (title and builder only) and,
  with the source and license, in the Credits panel. It is required.
- `biome` tags influence neighbours: worlds that share tags are placed next to each other more often.
  Reuse existing tags (`forest`, `water`, `city`, `island`, `space`, `house`, `interior`, `storm`, ...).
- **Scale is normalised.** Everyone walks at 3 m/s with eyes 1.7 m above the ground. Set
  `unitsPerMeter` to how many of your scene units make one metre.
- `halfSize`, `origin`, and `yaw` remain compatibility/fallback metadata. The authoritative walkable
  plot and portal shape live in `world.js` as `export const boundary`.

## 3. world.js metadata must be cheap

`world.js` is imported at startup for validation and atlas metadata. Do not import the upstream scene,
GLTF loaders, large textures, or post-processing modules at top level.

```js
export const boundary = {
  plot: { center: [0, 0], yaw: 0 },
  shape: { type: 'rect', center: [0, 0], width: 180, depth: 120, rotation: 0 },
};

export const preload = [
  'upstream/assets/island.glb',
  'upstream/assets/albedo.ktx2',
];

export async function create(ctx) {
  const { buildIsland } = await import('./upstream/src/island.js');
  // ...
}
```

`preload` entries are relative to the world folder, must exist on disk, and are fetched in a worker
before construction. Declare large deterministic assets: GLB/bin files, large textures, compressed KTX2
textures, and other bytes the adapter will certainly need. Do not list every tiny file; the worker cache
is bounded.

Keep `upstream/` byte-identical for every upstream file you vendor. If a large asset needs repository-
size packaging, put the derivative in an adapter-owned `assets/` folder and document its exact
transformation. Lossless gzip packaging is acceptable when the adapter inflates before the upstream
parser consumes the bytes; visually reviewed resolution/quality derivatives are acceptable for large
raster atlases when the walking port genuinely cannot use the originals at full size. Never overwrite an
upstream asset with a resized, cropped, recompressed or subset version.

See [WORLD-BOUNDARIES.md](WORLD-BOUNDARIES.md) for the exact boundary schema, rotation convention,
coverage annotations, validation rules, and common measurement mistakes.
For a fenced world, `boundary.hardClip` clips the colour pass as well as coverage, and
`boundary.openings` limits crossings to authored gates.

## 4. Pick the adapter that fits

Your code keeps `import * as THREE from 'three'` (the host serves three.js r187 to everyone) and keeps
calling `new THREE.WebGLRenderer()`: it receives a view of the single shared renderer. Drawing to "the
screen" draws into your world's own image, and renderer settings you change (tone mapping, shadows,
clear colour) only apply to your world. `setSize`, `setPixelRatio`, and the animation loop belong to
the host.

### A scene you assemble yourself — preferred

```js
import * as THREE from 'three';

export async function create({ renderer, camera, breathe, disposeScene, quality }) {
  const scene = new THREE.Scene();
  // Build in batches. Yield so the current world keeps animating during speculative construction.
  for (const batch of batches) {
    buildBatch(scene, batch);
    await breathe();
  }

  return {
    groundAt: (x, z) => 0,
    groundDatum: 0,                 // fixed local surface that maps to boundary.floor
    frame: ({ time, dt, qualityTier }) => renderer.render(scene, camera),
    resize: (width, height) => {},
    coverageExclude: [],          // skies/backdrops omitted from material coverage
    coverageScene: undefined,     // optional replacement simplified occluder scene
    coverageProxies: undefined,   // optional additive proxies for shader-generated surfaces
    coverageClip: true,           // false only for intentional exterior opaque scenery
    dispose: () => disposeScene(scene),
  };
}
```

`camera` is posed by the host every frame. Post-processing is fine: render through private targets and
finish by rendering to `null`. `ctx.bakeGround(object, options)` can derive walkable height data.
`groundAt` must return the surface a pedestrian should stand on, not merely raw physics terrain: if the
source game permits driving or falling into water but the walking port has no collision/swimming model,
clamp or reshape the height so the eye cannot pass underneath an opaque water or ground plane.
Set `boundary.floor: 0` for ground worlds, or a positive level for scenes intended to sit
above them. Use `groundDatum` to select the authored local height for that level. See
[floor alignment](WORLD-BOUNDARIES.md#floor-alignment). Use `boundary.impostorClip: true` to limit
neighbouring material to the traversal shape while retaining an extended occupied material closure.
`ctx.quality` is the construction-time tier (`high`, `balanced`, `low`, or `critical`);
`frame.qualityTier` is the live tier name for inexpensive dynamic decisions.

### A film or scene that moves its own camera

Call `ctx.followCameras()` before the first render. The host puts every camera the adapter renders with
at the player's pose and uses the opening camera pose as the plot anchor. Measure and declare the
corresponding `boundary.plot`; do not rely on guesses.

### A single-file page

```js
export const create = ({ loadPage }) => loadPage('upstream/index.html');
```

The page runs unmodified in a hidden same-origin iframe whose `requestAnimationFrame` and three.js
imports are driven by the host. Page worlds are convenient, but monolithic page construction is hardest
to time-slice; keep them small or convert them to explicit adapters when they are performance-critical.

If a single-file page contains large DOM-only sections that cannot contribute pixels to the composited
world — embedded marketing images, alternate canvases, private copies of three.js, terminal demos, or
raw-WebGL overlays — remove those scripts/images with `loadPage(path, { transform })` rather than
editing `upstream/`. Keep the main scene module and every DOM element it actually queries. This is an
important root-cause optimisation: an invisible iframe does not make DOM layout, image decode, or a
private WebGL context free.


### Procedural generation workers

Native module workers do not inherit the page import map. If upstream worker source or any of its
dependencies import the bare specifier `three`, constructing that worker directly will fail even though
the same modules import correctly in the page. Keep the upstream file unmodified and either bundle the
worker graph as an adapter-owned artifact or rewrite the small acyclic module graph to Blob URLs at
runtime, mapping `three` to `/vendor/three/three.module.js`. Always retain the synchronous generation
path as a fallback and terminate/revoke worker resources in `dispose()`.

## 5. Performance porting model

The host enforces the frame budget globally; adapters still control scene complexity and asset format.
The target is **60 fps on desktop and recent high-end mobile** (16.67 ms per whole frame).

### Lifecycle mapping

Use the four-radius lifecycle as a mental model:

1. **Outer asset ring:** the host worker-fetches `preload` bytes while the player is still far outside
   the visual transition. Continue rendering the current world normally.
2. **Scene-build ring:** the host constructs one world at a time before it becomes visible. Heavy work
   must yield through `breathe()` so this does not freeze the current world.
3. **Edge/fade ring:** the host displays the most convincing cheap representation first — a cached
   low-resolution view-dependent impostor — then swaps to live rendering as weight and crossing risk
   increase. In this composited architecture the impostor is not literally a two-triangle billboard in
   the source scene; it is the same world image reused temporally and composited through the same portal
   pipeline, which is more accurate for first-person transitions.
4. **Exit radius:** after the player crosses into the next world and the departed world is no longer
   visible or being approached, the host releases it. Adapter `dispose()` must free GPU memory:
   `geometry.dispose()`, `material.dispose()`, `texture.dispose()`, private targets, workers, and other
   resources.

Residency, preloading, representation, and rasterization are intentionally separate. A resident world
may be invisible; a visible world may be an impostor; at most two cell layers are rasterized.

### Eliminate upload and shader stalls

Downloading bytes is only the first half of loading. Avoid a synchronous frame freeze when the scene is
mounted:

- **Use KTX2/Basis Universal textures** for texture-heavy worlds. Standard PNG/JPEG assets cost CPU
  decode and full-format upload bandwidth. GPU-compressed KTX2 textures upload much more directly with
  `KTX2Loader`. When KTX2 is not available and very large panoramas or noise atlases dominate memory,
  compare visually reviewed downscaled WebP derivatives against the originals, store those derivatives
  outside `upstream/`, and prune unneeded copied source assets rather than editing files in place.
- **Mount progressively.** If the adapter controls scene assembly, add roughly 1–2 heavy meshes per
  frame while the impostor remains visible:

  ```js
  async function mountProgressively(meshes, targetGroup, breathe, batchSize = 2) {
    for (let index = 0; index < meshes.length; index += batchSize) {
      for (const mesh of meshes.slice(index, index + batchSize)) targetGroup.add(mesh);
      await breathe();
    }
  }
  ```

- **Warm up off the critical path.** Use `await renderer.compileAsync(group, camera)` after background
  streaming where possible. The host already intercepts renderer passes and warms them incrementally,
  but adapter-controlled warm-up can be more precise.
- **Expose textures before the first live frame.** The host stages `renderer.initTexture(texture)`
  gradually during warm-up. Do not create large textures lazily in the first visible frame.
- **Use `breathe()` generously** in procedural generation, texture processing, geometry merging, and
  baked ground extraction.

### Budget scene cost

- Prefer instancing/merged geometry for repeated props; keep draw calls predictable.
- Provide LODs or density switches for forests, crowds, particles, reflection passes, volumetrics, and
  shadow maps.
- Use `ctx.quality` for construction-time choices that cannot change cheaply (mesh density, baked
  shadow resolution). Use `frame.qualityTier` for dynamic choices (effect update rate, reflections,
  volumetric resolution).
- Do not render private post-processing at full resolution when the host has scaled the world output;
  honor the size passed to `resize(width, height)` and, for frame-driven adapters, `frame.renderScale`.
  If a wrapped page owns its own intermediate target, cap that target to the host backing-store pixel
  ratio instead of the raw device pixel ratio.
- Provide `coverageExclude` for sky/backdrop objects. Provide `coverageScene` when full-scene depth is
  expensive; include only large meaningful occluders. Add cheap `coverageProxies` when water, terrain,
  or another important occluder exists only through custom vertex-shader expansion.
- Cache per-frame allocations and lookups. Adapter CPU time counts against the same frame budget as GPU
  rasterization.

The full measurements, quality-tier values, diagnostics, and profiling workflow are in
[PERFORMANCE.md](PERFORMANCE.md).

## 6. Check it

```sh
npm ci
npm run check:worlds
npm test
npm run coverage
npm run dev
```

Useful URLs:

```text
http://127.0.0.1:5173/?worlds=<your-world>&debug=1
http://127.0.0.1:5173/?start=<your-world>&debug=1
http://127.0.0.1:5173/?start=<your-world>&u=0.9&debug=1
http://127.0.0.1:5173/?worlds=<your-world>&quality=critical&debug=1
```

Press **P** to toggle the performance HUD. Verify:

- all four edges and at least one corner;
- portal clipping while looking sideways/backwards, not only walking forward;
- impostor-to-live swap does not pop objectionably;
- no stale coverage mask while rotating or moving parallel to the edge;
- no frame freeze when the neighbour first becomes visible;
- memory returns downward after leaving the world;
- the folder stays under 30 MB.

## Rules

- Only add worlds you have the right to share, and keep the original license and credits in `upstream/`.
- A world pull request touches only `worlds/<your-world>/` and `worlds/registry.json`.
- Never edit files under `worlds/*/upstream/`; adapt in `world.js` or adapter-owned helper files.
- Worlds run in the same page as everyone else's: no network calls beyond loading your own assets, no
  storage, cookies, or tracking.
- Do not bypass host scheduling by creating private animation loops, extra renderers, or unbounded asset
  caches.

## Reusing gameplay

Inventory the upstream movement, collision, interaction and animation modules before porting.
FreeBlock imports its walking module through a separate Vite entry so the other worlds can load
without Rapier. Keep the upstream modules intact and adapt their APIs in the world adapter.

A ready instance may expose `gameplay.enter({ i, j, player, dt, input })`, `gameplay.update`
with the same arguments, and `gameplay.leave({ i, j })`. The occupied cell receives one update
per player tick after horizontal movement and before elevation resolution. Input includes forward,
strafe, vertical and sprinting. Rendering a preview or additional impostor does not tick gameplay.
Release resources in the instance's `dispose()`.

For walking, expose `physics.blocks({ x, y, z }, radius, height)` with local scene coordinates
at the feet, `physics.curbStepClearance` in metres and a baseline `groundAt(x, z)`.
Optional `physics.floorAt(x, z, fromY, maxDistance)` returns the nearest floor below the
given local Y or NaN on a miss. Set `boundary.requiresPhysics: true` to hold movement into
the cell until the adapter is ready. The host tests a 0.28 m radius, 1.8 m high capsule in
steps of at most 0.1 m and tries each horizontal axis separately after a blocked diagonal.
