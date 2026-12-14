# The Geography of Heaven performance model

The host targets **44 fps on desktop and on recent high-end mobile devices**. That is a 22.7 ms
whole-frame budget. The compositor is responsible for enforcing that budget because contributors cannot
know which other worlds, devices, or transition states their world will share the frame with.

The model is deliberately first-principles: a world can cost time or memory in four different phases,
and each phase needs a different treatment.

| Phase | Cost | Host policy |
|---|---|---|
| **Fetch** | Network/byte cache memory | Fetch declared bytes in a worker in the outer positional ring. |
| **Build** | CPU construction, shader compile, texture upload | Instantiate one world at a time in the inner positional ring; time-slice with `breathe()` and warm up gradually. |
| **Rasterize** | GPU draw calls, vertices, fragments, post-processing | Rasterize at most two cell layers: current plus strongest visible neighbour. Use low-resolution/view-dependent impostors below the live threshold. |
| **Reside** | geometries, textures, render targets, JS heap | Keep at most three worlds resident and dispose a world after it is no longer visible or being approached. |

## Positional lifecycle

Distances are measured against the authoritative boundary edges in `world.js`; they are not fixed
screen-space or cell-size constants.

1. **Outer asset ring** — up to 180 m or 95% of the centre-to-edge distance, whichever is smaller,
   but never less than the visual fade band. The host fetches paths listed in `export const preload`
   through `src/asset-worker.js`. The worker retains compressed bytes in a bounded 64 MB LRU cache.
   No scene is constructed in this ring.
2. **Scene-build ring** — up to 120 m or 80% of the centre-to-edge distance, whichever is smaller,
   but never less than the visual fade band. The host queues real world construction here. At sprint
   speed, 120 m is roughly ten seconds of lead time.
3. **Visible/fade ring** — the innermost 20% of each edge distance. At most two worlds are rasterized,
   even if three are resident or four cells mathematically contribute at a corner.
4. **Exit** — the departing cell fades with distance to its own footprint, over a range
   scaled to both plot sizes and capped at 24 m. Beyond that range, the host disposes the world if
   no other nearby cell needs it. Adapter `dispose()` implementations must release geometries,
   materials, textures, and private render targets they own.

The prefetch and build rings are direction-aware. Standing still does not keep every behind-the-player
world alive outside its distance fade; visible worlds remain resident until their fade is complete.

## Layer scheduler

Each frame chooses at most two cell ordinals:

1. the current cell, always;
2. the departing cell while it fades, otherwise the strongest non-negligible neighbour.

Repeated uses of the same world in different cells are **not** collapsed visually: they are different
poses of one shared instance and may both be required at a diagonal corner. They share geometry/textures
but use separate output ordinals. Only the current pose is live; repeated non-current poses are always
impostors because vegetation uniforms, reflections, shadow state, and post-processing pipelines are
stateful adapter resources rather than pure functions of the camera. This bounds the otherwise severe
thrashing cost when two poses alternate within one frame. Because those ordinals share the same pipeline,
they also use the current world's colour scale rather than resizing that pipeline back and forth.

A non-current layer has two representations:

- **impostor** — a low-resolution, view-dependent cached raster. It refreshes after camera
  translation/rotation or staleness, with cadence scaled by visual contribution: a neighbour close to
  the live threshold refreshes roughly twice as eagerly as a distant sliver. Because the host already
  composites worlds as screen-space images,
  this is more faithful than a two-triangle billboard placed inside the source scene: it preserves the
  same portal clipping, sky crossfade, and coverage semantics without paying a full scene render.
- **live** — rasterized at a quantized resolution that rises as the weight approaches the crossing.

The exact thresholds change with quality tier. In the high tier a neighbour becomes live at weight
0.14; in critical mode at weight 0.36.

## Adaptive quality tiers

The runtime measures the rolling average frame time over up to 90 frames. It degrades quickly when the
average exceeds the 22.7 ms budget and recovers slowly to avoid oscillation and render-target churn.

| Tier | Pixel scale | MSAA | Live cadence current/neighbour | Coverage cadence | Coverage detail filter |
|---|---:|---:|---:|---:|---:|
| high | 1.00 | 4x | every frame / every frame | every frame | full |
| balanced | 0.85 | 2x | every frame / every frame | every 2 frames | omit occluders under 0.2 m |
| low | 0.70 | off | every frame / every 2 frames | every 3 frames | omit occluders under 0.35 m |
| critical | 0.55 | off | every frame / every 2 frames | every 4 frames | omit occluders under 0.75 m |

Instanced meshes use a 1.5x radius multiplier for the detail filter because a small instanced primitive
often represents many small plants or ornaments that are unimportant as portal occluders. This filter is
only for coverage masks; the colour pass remains complete.

Use `?quality=high`, `?quality=balanced`, `?quality=low`, or `?quality=critical` to lock a tier for
profiling. Without the parameter the tier is adaptive; coarse-pointer/mobile devices start at balanced.

## Coverage-mask economics

Portal-correct compositing needs coverage information. Naively it costs two complete depth-only scene
renders for every visible layer. The host reduces that cost by:

- storing depth in the existing coverage texture's RGB channels to compare worlds without an extra target;
- using a single clipped depth pass for hard-clipped colour scenes;
- rendering coverage masks at the same reduced resolution as a neighbour, or a lower fraction for the
  current world;
- spacing updates out according to the quality tier;
- never refreshing coverage independently of the colour image it describes;
- recapturing coverage when a raster changes camera pose, resolution or cell ordinal; cadence may reuse
  coverage for stationary animation-only updates;
- caching coverage-exclusion traversals across the paired outside/inside passes;
- adaptively omitting small occluders at lower tiers;
- supporting an optional adapter-supplied replacement `coverageScene` or additive `coverageProxies`
  containing simplified proxy geometry.

A `coverageScene` should contain only terrain, large buildings, walls, major tree trunks, ships, and
other meaningful occluders. It must use the same coordinate system and camera pose as the colour scene.
Do not include skies, backdrops, particles, transparent decorative surfaces, alpha-tested cutout cards,
small plants, or small props. The host omits those non-material/degenerate coverage cases automatically;
use additive proxies for large water or terrain surfaces generated inside custom vertex shaders.

## Metrics and profiling

Press **P** to toggle the performance HUD. `?debug=1` or `?metrics=1` opens it initially.

The HUD shows:

- fps and average/p50/p95/p99 frame times;
- CPU and compositor timing;
- draw calls and triangles for the entire multi-pass frame;
- rendered layer count, representation modes, and raster updates;
- render-target count and estimated bytes, texture/geometry/program counts, page-wide JS heap;
- drawing-buffer resolution, pixel ratio, quality tier;
- per-cell/per-world status, representation, cached/live state, and draw time.

```js
const { host, renderer, metrics, qualityController } = window.geographyOfHeaven;
metrics.snapshot({ host, renderer, quality: qualityController.quality() });
```
returns the same data for console profiling. `renderer.info.autoReset` is disabled and reset once per
host frame, so draw calls/triangles include world colour passes, coverage passes, post-processing, and
the final composite rather than only the last render call.

The heap value is Chromium's `performance.memory.usedJSHeapSize` for the whole page, including the
host and every resident world. It is not a per-world measurement and does not include GPU render-target
or texture memory. Use it as a global GC/retention signal only; use render-target bytes for the host's
VRAM estimate and browser task-manager/process tools for GPU-process memory. Private post-processing
targets can dominate real memory while leaving the JS heap almost unchanged. The Sublevel Studio adapter
therefore initializes its private target at the host-backed DPR and tier MSAA setting, keeps it aligned
with dynamic quality/render scale, reuses the CRT static `ImageData` backing store, and strips invisible
DOM-only scripts and embedded image payloads during the page transform.

When investigating a regression, first establish whether the cost is:

1. **draw-call/vertex bound** — high calls/triangles even at tiny resolution;
2. **fragment/bandwidth bound** — improves strongly with pixel scale and MSAA off;
3. **coverage bound** — draw time rises on coverage frames;
4. **compile/upload bound** — long spikes during load/warm-up;
5. **adapter CPU bound** — high CPU time with modest raster counts;
6. **memory bound** — large render-target/heap counts causing eviction, GC, or browser GPU process pressure.

## Validation snapshot for the cinematic ports

These are representative local Chrome/Metal measurements at 1280×720 with a locked quality tier, not
guarantees or hard limits. Startup compile spikes are included in the average; render-target bytes are
the host's conservative estimate and depend on the output resolution.

| Case | Tier | Mean frame | Draw calls | Triangles | Estimated targets |
|---|---|---:|---:|---:|---:|
| Frozen Battle centre | critical | 20.7 ms (about 48 fps) | 612 | 2.16 M | 11.2 MB |
| Frozen Battle centre | high | 34.1 ms (about 29 fps) | 688 | 10.29 M | 67.5 MB |
| FreeBlock centre | low | 16.7 ms (about 60 fps) | 68 | 0.11 M | 3.9 MB |
| Strada centre | critical | 17.4 ms (about 58 fps) | 65 | 0.36 M | 8.8 MB |
| Strada centre | high | 17.6 ms (about 57 fps) | 66 | 0.46 M | 31.7 MB |
| Strada repeated-world edge | critical | 16.7 ms (about 60 fps) | 14 | 0.08 M | 11.3 MB |
| Frozen Battle ⇄ Strada edge | critical | about 53 fps | two live layers | both worlds | 20.5 MB |

Frozen Battle is intentionally the outlier: it preserves a film-grade procedural battlefield. The
adapter's static batching, detail classes, debris density, resolution caps, and frozen shadow pass make
`critical` fit the whole-frame budget in the measured single-world and transition cases. Locked `high`
retains substantially more cinematic geometry, MSAA, ambient occlusion, volumetrics, and framebuffer
memory; adaptive quality is expected to step down from it on GPUs that cannot sustain the budget.
Its roughly five-second procedural build is normally hidden by the directional scene-build ring rather
than performed at the portal edge.

The Strada rows include the first-viaduct masonry survey and the compressed-texture packaging described
in the README. A final six-position critical-quality sweep (centre, four edges and one corner) stayed
between 56.0 and 58.7 fps with zero page errors, failed asset URLs, or shader/console errors; the
repeated-world edge row confirms the policy of one live current pose plus one impostor duplicate pose.

## Contributor requirements

The compositor enforces system-level budgets, but it cannot make an arbitrarily heavy world cheap.
Contributors should treat these as porting requirements rather than optional polish:

- Keep `world.js` cheap at top level. Export `boundary` and `preload` without importing upstream scenes.
  Put heavy imports inside `create()`.
- Declare large GLTF/bin/image/KTX2 assets in `export const preload = [...]` when they can be fetched
  before construction.
- Use `await breathe()` between construction batches. Progressive mounting should add roughly 1–2 heavy
  meshes per frame where the adapter controls mounting order.
- Use GPU-compressed KTX2/Basis textures through `KTX2Loader` for new texture-heavy worlds. PNG/JPEG is
  acceptable for small assets but costs CPU decode and more upload bandwidth.
- Use `renderer.compileAsync` or rely on the host warm-up after background streaming and before the
  impostor is replaced.
- Let the host stage texture upload. `renderer.initTexture(texture)` is applied gradually during warm-up;
  adapters with private late-loaded textures should expose them before the first live frame.
- Implement `dispose()` completely: `geometry.dispose()`, `material.dispose()`, `texture.dispose()`,
  private render targets, workers, and iframe/page resources.
- Provide `coverageExclude` for skies/backdrops and `coverageScene` when the full scene is expensive.
- Read `ctx.quality` at construction time and `frame.qualityTier` when dynamic quality changes are cheap.
  Use them for shadow-map size, reflection resolution, volumetrics, density, post-processing, and
  private render-target resolution. When a frame supplies `renderScale`, private post-processing should
  not exceed the world output it feeds.
- Keep immutable upstream source in `upstream/`; make these adaptations in `world.js` or adapter-owned
  helper files.

## Practical 44 fps checklist

A world is in good shape when, on a recent high-end phone:

- it is ready before the fade band when approaching at sprint speed;
- its first live frame does not produce a visible compile/upload hitch;
- steady-state colour rendering is comfortably below 22.7 ms at the tier it triggers;
- coverage-proxy depth cost is a small fraction of colour cost;
- peak memory leaves room for two rasterized worlds plus one preloading world;
- quality `critical` remains visually coherent even if shadows, reflections, density, or neighbour update rate drop.
