---
name: porting
description: Use when adding, porting, validating, debugging, or performance-optimizing a three.js world in The Geography of Heaven, editing worlds/<id>/world.js, declaring world boundaries, wiring preload assets, diagnosing portal transitions, or preparing a world pull request.
metadata:
  category: technique
  triggers: port world, add world, world.js, world boundary, preload, portal transition, coverageScene, coverageExclude, upstream adapter
---

# Porting a world in The Geography of Heaven

## Mandatory reading

Before changing a world adapter, read all three project documents:

1. `PORTING.md` — adapter contract and contributor rules
2. `WORLD-BOUNDARIES.md` — authoritative boundary/coverage specification
3. `PERFORMANCE.md` — positional lifecycle, scheduler, quality tiers, and profiling model

Do not rely on this summary when the documents contain more detail.

## Non-negotiable rules

- Never edit files under `worlds/*/upstream/`; adapt in `worlds/<id>/world.js` or adapter-owned helpers.
- Keep `world.js` cheap at module top level. Export `boundary` and `preload` without importing upstream
  scenes. Heavy imports belong inside `create()`.
- A world PR touches only `worlds/<id>/` and `worlds/registry.json`.
- Preserve authorship, source commit, license text, and credits.
- Do not create private renderers, private animation loops, unbounded caches, storage, tracking, or
  network calls beyond the world's own assets.
- For single-file pages, use `loadPage(path, { transform })` to strip DOM-only scripts/images that
  cannot contribute composited pixels; never pay for hidden private canvases or embedded marketing DOM.

## Required porting sequence

1. Inspect the upstream project and identify its type:
   - explicit scene adapter (preferred);
   - self-driven camera/film adapter (`ctx.followCameras()`);
   - single-file page (`ctx.loadPage()`).
2. Pin source metadata in `world.json`: authors, repo, commit, license, biome, unitsPerMeter.
3. Measure and export `boundary` in `world.js` before working on visual polish.
4. Declare large deterministic assets in `export const preload = [...]`.
5. Build inside `create(ctx)`, yielding with `await breathe()` between heavy batches.
6. Return a complete adapter object: `frame`, `resize`, `dispose`, optional `groundAt`,
   `coverageExclude`, `coverageScene`/`coverageProxies`, and `coverageClip` when appropriate.
7. Implement quality behavior with `ctx.quality` for static choices and `frame.qualityTier` for cheap
   dynamic choices.
8. Verify before finishing:

   ```sh
   npm run check:worlds
   npm test
   npm run coverage
   npm run dev
   ```

## Boundary checklist

- `boundary.plot.center` and `yaw` describe the plot frame in scene units.
- `boundary.shape` is the material portal shape: finite rect or circle, positive dimensions, plot centre
  inside.
- Rect/circle coordinates are scene units, not normalized atlas coordinates.
- Rotation uses the project convention; do not infer a different yaw sign from upstream camera code.
- Include all material geometry that should remain visible up to the edge. Exclude skies/backdrops from
  coverage rather than stretching the boundary to fit atmosphere.
- Test all four edges and at least one corner in a multi-world map.

## Performance checklist

The target is 44 fps on desktop and recent high-end mobile (22.7 ms whole-frame budget).

- Treat fetch, build, rasterization, and residency as separate costs.
- Do not confuse residency with rasterization: the host may preload a world without drawing it.
- At most two cell layers are rasterized; do not try to defeat the cap.
- Low-weight neighbours may be cached low-resolution impostors. Make first-live shader/texture upload
  cheap rather than forcing immediate live rendering.
- Use KTX2/Basis textures for new texture-heavy worlds when feasible.
- Progressive mounting should add about 1–2 heavy meshes per frame.
- Use `renderer.compileAsync` and host texture warm-up before the impostor disappears.
- `dispose()` must release geometry, materials, textures, private render targets, workers, and page
  resources.
- Use simplified replacement `coverageScene` proxies for expensive worlds and additive `coverageProxies` for shader-generated water/terrain; include only large material occluders.
- Use `coverageExclude` for sky, scene backgrounds, particles, clouds, and decorative transparency.

## Browser validation

Use `npm run dev`, then inspect:

```text
/?worlds=<id>&debug=1
/?start=<id>&debug=1
/?start=<id>&u=0.9&debug=1
/?worlds=<id>&quality=critical&debug=1
```

Press `P` to toggle the performance HUD. Verify in order:

1. world loads before the visual fade when approaching at sprint speed;
2. no first-live compile/upload hitch;
3. impostor-to-live swap is not visually offensive;
4. current-world geometry always occludes neighbours;
5. coverage does not go stale while moving/rotating;
6. memory falls after leaving the world;
7. quality `critical` remains visually coherent.

## Root-cause expectations

When reporting or fixing a porting problem, identify the layer before changing code:

- boundary geometry / yaw / units;
- movement or fade computation;
- residency/preload scheduler;
- representation scheduler (impostor versus live);
- colour raster cost;
- coverage-mask cost;
- shader compile/texture upload;
- adapter CPU cost;
- memory pressure.

Include the relevant HUD metrics or console snapshot rather than only describing symptoms.
