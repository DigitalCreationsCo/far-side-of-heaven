# The Geography of Heaven

- Serve locally: `npm run dev` (http://127.0.0.1:5173). The server disables caching; if the browser still
  serves an old module, `fetch(url, { cache: 'reload' })` the file once.
- Verify: `npm run check:worlds && npm test`; run `npm run coverage` before finalizing substantial work.
  Visual checks: open `/?worlds=<id>&debug=1` for one world, `/?start=<id>&u=0.9&debug=1` to stand near
  a border. Press `P` to toggle the performance HUD. `window.geographyOfHeaven` exposes the atlas, host, player,
  metrics, and quality controller.
- Lock adaptive quality while profiling with `?quality=high|balanced|low|critical`; otherwise short
  startup spikes can contaminate adaptive measurements.
- Never edit files under `worlds/*/upstream/`; adapt in `worlds/<id>/world.js` instead (one exception:
  `worlds/vespera/upstream/film/vendor/three.module.js` forwards to the host's three.js).
- Do not load many heavy worlds at once in the preview browser; the GPU process can run out of memory.
  Use the layer/quality controls and inspect `memory.renderTargetBytes` before adding more.
- How to add a world: PORTING.md. Boundary specification: WORLD-BOUNDARIES.md. Performance model:
  PERFORMANCE.md. Repository porting skill: `.devin/skills/porting/SKILL.md`.
