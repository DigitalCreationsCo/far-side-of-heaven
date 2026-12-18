# Far Side Of Heaven performance model

The host targets **60 fps on low-end PCs and recent high-end mobile devices**. That is a 16.67 ms
whole-frame budget. The compositor is responsible for enforcing that budget because contributors cannot
know which other worlds, devices, or transition states their world will share the frame with.

The model is deliberately first-principles: a world can cost time or memory in four different phases,
and each phase needs a different treatment.

| Phase | Cost | Host policy |
|---|---|---|
| **Fetch** | Network/byte cache memory | Fetch declared bytes in a worker in the outer positional ring. |
| **Build** | CPU construction, shader compile, texture upload | Instantiate one world at a time in the inner positional ring; time-slice with `breathe()` and warm up gradually. |
| **Rasterize** | GPU draw calls, vertices, fragments, post-processing | Rasterize at most two cell layers: the live current cell and one view-dependent neighbour impostor. |
| **Reside** | geometries, textures, render targets, JS heap | Keep at most three worlds resident and dispose a world after it is no longer visible or being approached. |

## Positional lifecycle

Distances are measured against the authoritative boundary edges in `world.js`; they are not fixed
screen-space or cell-size constants.

1. **Outer asset ring** — up to 180 m ahead of the reveal threshold, capped at 95% of the centre-to-edge distance.
   The host fetches paths listed in `export const preload`
   through `src/asset-worker.js`. The worker retains compressed bytes in a bounded 64 MB LRU cache.
   No scene is constructed in this ring.
2. **Scene-build ring** — speculative construction starts up to 120 m ahead of the reveal threshold,
   capped at 80% of the centre-to-edge distance. A selected neighbour in visual range is requested even
   if it's outside this ring or the player is stationary.
3. **Visible/fade ring** — the outer 20% of the occupied plot's centre-to-edge distance or 30 m,
   whichever is greater. Entering the ring triggers a 250 ms impostor reveal, gated by its first
   usable raster. Leaving the ring triggers a 250 ms fade-out; the old world is retained until
   the fade and any sky shift finish.
4. **Sky shift** — a separate 1.9-second crossfade starts at the exact traversal seam. It runs
   independently of motion and retains the departed sky even if its material is out of range.

The prefetch and build rings are direction-aware. Visible worlds remain resident until their
timed fades finish; behind-the-player speculative worlds can be released.

## Layer scheduler

Each frame chooses at most two cell ordinals:

1. the current cell, always;
2. the sky-transition partner during its timed shift, otherwise the neighbour whose portal seam
   is closest to the player. Cells within their positional reveal range take priority over retreating
   fades. Equal distances are resolved by fade weight, then by cardinal adjacency and stable slot order.

Impostor selection and residency depend on the player's atlas position and portal transition state.
Camera heading, pitch, and the view frustum never select or cull whole impostor layers. The distance
is measured in metres from the current plot's seam, independent of the destination plot's size.
Camera pose still determines the contents and refresh timing of the selected impostor raster.

Repeated uses of the same world in different cells are **not** collapsed visually: they are different
poses of one shared instance and may both be required at a diagonal corner. They share geometry/textures
but use separate output ordinals. Only the current pose is live. Neighbours use cached,
view-dependent impostors at 42–52% of the adaptive frame's width and height. The movement/turn
refresh interval near the seam is 43–81 ms across tiers, subject to actual frame rate and pose
change. Stationary views redraw less often. An impostor includes a 20% tangent-space guard band and correspondingly larger raster
(50–62% of adaptive frame dimensions). Color and coverage share the same pixel grid.
When two ordinals share one adapter, the impostor uses the current world's colour scale to avoid
resizing the shared post-processing pipeline back and forth.

## Adaptive quality tiers

The controller maintains a rolling sum over up to 90 frames. It caps each interval at
two frame budgets for tier decisions and requires repeated late frames before reducing
quality. Full intervals remain in the measurements. Downgrades begin after at least
30 observations at more than 103% of budget on average. Recovery requires an average
below 90% of budget and observes an eight-second cooldown after a tier change.

| Tier | Pixel scale | MSAA | Live cadence |
|---|---:|---:|---:|
| high | 1.00 | 4x | every frame |
| balanced | 0.85 | 2x | every frame |
| low | 0.70 | off | every frame |
| critical | 0.55 | off | every frame |

During multi-layer compositing, masks are captured alongside every fresh color raster at its
resolution; cached impostors reuse the matched color and depth together. Small solid occluders
are not discarded by adaptive coverage detail filtering in this path.

Use `?quality=high`, `?quality=balanced`, `?quality=low`, or `?quality=critical` to lock a tier for
profiling. Without the parameter the tier is adaptive; coarse-pointer/mobile devices start at balanced.

## Coverage-mask economics

Portal-correct compositing needs coverage information. The host contains the depth-mask cost by:

- storing depth in the existing coverage texture's RGB channels to compare worlds without an extra target;
- classifying inside/exterior material in one depth pass (a clipped pass for hard-clipped colour scenes);
- matching coverage and color at the same pixel resolution and updating them together;
- rejecting reprojections outside the source raster instead of duplicating opaque edge texels;
- encoding logarithmic eye-space depth across 48 binary orders of magnitude, independent of camera far planes;
- preserving the two-layer raster budget and using cached color/depth pairs between impostor refreshes;
- supporting optional replacement `coverageScene`, additive `coverageProxies`, and analytic
  `coverageBackdrops` for large distant surfaces that only exist in a color shader.

For direct, single-camera color passes with unbounded material envelopes, `coverageFromDepth`
uses the existing output's sampleable depth attachment and one full-screen encoding pass.
This avoids duplicating complex vegetation and terrain draw calls while preserving their shader
silhouettes.

A `coverageScene` should contain only terrain, large buildings, walls, major tree trunks, ships, and
other meaningful occluders. It must use the same coordinate system and camera pose as the colour scene.
Do not include skies, backdrops, particles, transparent decorative surfaces, alpha-tested cutout cards,
small plants, or small props. The host omits those non-material/degenerate coverage cases automatically;
use additive proxies for large water or terrain surfaces generated inside custom vertex shaders.

The two-layer compositor reuses the final reprojected mask sample and resolves depth ties
in favour of the occupied cell. An adapter can set `coverageDepthPass` to the scene that
wrote its private depth attachment. The host verifies the perspective view, target size
and viewport, reconstructs positions for up to 32 clipping planes and retains analytic
sky coverage underneath. Unsupported passes fall back to geometry. Set `colorOnlyOutput`
only when the last pass draws a fullscreen image and depth testing is finished.

Lanternfall uses `fullSizeImpostor` to keep the film's existing sensor detail through the
colour and mask copies. At the high preset this raises each output dimension from 62.4%
to 100% of the host buffer. The extra pixels cost memory and bandwidth. Offscreen formation
slots are removed per camera, including their matching lights. Tokyo batches the larger
sets of opaque meshes in sections so the camera can reject geometry behind the player.

## Measuring the 60 FPS target

The frame budget is 1000 / 60 ms. The benchmark counts every interval over this value,
including spikes. The HUD shows the same count for its rolling window. On 60 Hz displays
timestamp rounding alone can put a frame just over budget. Check the worst interval and
p95/p99 alongside the count to distinguish rounding from a skipped refresh.

Run `npm run dev` and open the [benchmark](http://127.0.0.1:5173/dev/performance.html?quality=low&seconds=2&seed=4400).
It loads one world at a time at 1280 × 720 CSS pixels, waits for visible layers and allows
900 ms to settle before each phase. It measures the normal frame loop during stationary
views, turns and edge sweeps. This excludes initial loading. Some edges only show one
layer. Check the layer names before treating a sample as a composite.

- [Tokyo looking north toward Lanternfall](http://127.0.0.1:5173/dev/performance.html?seconds=3&quality=high&worlds=tokyo-platform&neighbor=lanternfall&side=north&edge) tests the end of the platform.
- [Freeblock to Canopy Passage](http://127.0.0.1:5173/dev/performance.html?worlds=freeblock&neighbor=canopy-passage&seed=4400&quality=low&cross&seconds=3) starts close to the edge and holds W. The harness checks the destination cell and reports a missing requested neighbour.
- Add `&draws` to inspect the largest triangle submissions in a separate frame before measurement.
- Use `seconds=10` for longer runs. Qualification requires testing on the intended PC at its actual resolution and refresh rate, including cold loads and continuous travel.

### Development samples

Apple M1, in-app browser, 75 Hz, seed 4400. The two-second low-preset sweep covered all
11 worlds. Of 33 samples, 28 had no interval over budget. These are short development
measurements. They cannot establish minimum PC performance.

| World | Still FPS | Turn FPS | Edge FPS | Over-budget frames across phases | Worst ms |
|---|---:|---:|---:|---:|---:|
| Canopy Passage | 75.0 | 75.0 | 75.0 | 0 | 14.4 |
| Lanternfall | 75.0 | 75.0 | 75.0 | 0 | 16.0 |
| Seijaku | 42.3 | 45.7 | 75.0 | 121 | 40.6 |
| Sublevel Studio | 75.0 | 75.0 | 75.0 | 0 | 14.3 |
| The Narrows | 75.0 | 75.0 | 75.0 | 0 | 14.4 |
| Vespera | 75.0 | 75.0 | 75.0 | 0 | 14.4 |
| Frozen Battle | 75.0 | 62.0 | 75.0 | 26 | 27.5 |
| Freeblock | 75.0 | 71.5 | 75.0 | 1 | 106.6 |
| Strada | 75.0 | 75.0 | 75.0 | 0 | 14.4 |
| Tokyo Platform | 75.0 | 75.0 | 75.0 | 0 | 14.3 |
| Port Solana | 75.0 | 74.5 | 75.0 | 1 | 26.6 |

This sweep preceded the final shader warm-up changes. Afterwards, three-second tests of
the Tokyo–Lanternfall high-preset edge and the Freeblock–Canopy Passage low-preset
crossing both measured 75 FPS with zero late frames out of 225 each. Worst intervals
were 14.6 and 14.4 ms respectively.

In a follow-up run with the original garden ray shader, Seijaku turning improved from
728.6 to 635.8 draws per frame. It averaged 50.2 FPS with 50 of 101 frames over budget.
Frozen Battle turning went from 3.15 million to 1.78 million triangles per frame. The
single-channel density texture kept the film's original green bytes, coordinates and
filtering. A trial packing the remaining channels separately measured 61 FPS and was
removed to save memory. The 62 FPS result above uses the retained density path.

## Metrics and profiling

Press **P** to toggle the performance HUD. `?debug=1` or `?metrics=1` opens it initially.

The HUD shows:

- fps, late frame counts, worst interval and average/p50/p95/p99 frame times;
- CPU and compositor timing;
- draw calls and triangles for the entire multi-pass frame;
- rendered layer count, representation modes, and raster updates;
- render-target count and estimated bytes, texture/geometry/program counts, page-wide JS heap;
- drawing-buffer resolution, pixel ratio, quality tier;
- per-cell/per-world status, representation, cached/live state, and draw time.

```js
const { host, renderer, metrics, qualityController } = window.farSideOfHeaven;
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

## Historical validation snapshot for the cinematic ports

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
adapter's static batching, detail classes, debris density, resolution caps, and frozen shadow pass reduced
frame time, though these earlier measurements also missed the current target. Locked `high`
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

## Practical 60 fps checklist

A world is in good shape when, on a recent high-end phone:

- it is ready before the fade band when approaching at sprint speed;
- its first live frame does not produce a visible compile/upload hitch;
- steady-state colour rendering is comfortably below 16.67 ms at the tier it triggers;
- coverage-proxy depth cost is a small fraction of colour cost;
- peak memory leaves room for two rasterized worlds plus one preloading world;
- quality `critical` remains visually coherent even if shadows, reflections, density, or neighbour update rate drop.
