// Tracks which world is being created so that `new THREE.WebGLRenderer()` inside world code can be
// answered with that world's renderer view. Worlds are created one at a time.
let worldCurrent = null;

export function setCurrentWorld(world) { worldCurrent = world; }

export function acquireRendererView(parameters) {
  if (!worldCurrent) {
    throw new Error('[host] THREE.WebGLRenderer can only be constructed while a world is being created. '
      + 'Use ctx.renderer, or construct it inside create().');
  }
  return worldCurrent.acquireRenderer(parameters);
}

// Only cancel requests belonging to the adapter currently being constructed.
// A top-level module import must be allowed to complete: rejected imports
// would otherwise remain poisoned in the browser's module cache.
export function assetSignal(url) {
  if (worldCurrent && url.pathname.startsWith(`/worlds/${worldCurrent.id}/`)) return worldCurrent.controller.signal;
}
