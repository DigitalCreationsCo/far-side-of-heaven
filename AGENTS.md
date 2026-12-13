# Colonies

- Serve locally: `npm run dev` (http://127.0.0.1:5173). The server disables caching; if the browser still
  serves an old module, `fetch(url, { cache: 'reload' })` the file once.
- Verify: `npm run check:worlds && npm test`. Visual checks: open `/?worlds=<id>` for one world,
  `/?start=<id>&u=0.95` to stand next to a border. `window.colonies` exposes the atlas, host and player.
- Never edit files under `worlds/*/upstream/`; adapt in `worlds/<id>/world.js` instead (one exception:
  `worlds/vespera/upstream/film/vendor/three.module.js` forwards to the host's three.js).
- Do not load many heavy worlds at once in the preview browser; the GPU process can run out of memory.
- How to add a world: PORTING.md.
