// One WebGLRenderer for every world.
//
// Each world receives a "view" of the host renderer. To the world it behaves like a renderer of its
// own, but:
//   - "the screen" (render target null) is a per-world offscreen target the host composites later;
//   - renderer state a world sets (tone mapping, exposure, shadow map type, clear colour, ...) is
//     recorded and re-applied only while that world draws, so worlds cannot disturb each other;
//   - canvas size, pixel ratio and the animation loop belong to the host and are ignored or captured.
//
// No three.js import: the host passes the real renderer in, which keeps this file unit-testable.

const NO_TONE_MAPPING = 0, PCF_SHADOW_MAP = 1, SRGB_COLOR_SPACE = 'srgb';

/** State a freshly constructed WebGLRenderer starts with; every world starts from the same. */
export const createWorldRendererState = () => ({
  properties: {
    toneMapping: NO_TONE_MAPPING, toneMappingExposure: 1, outputColorSpace: SRGB_COLOR_SPACE,
    autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true,
    sortObjects: true, localClippingEnabled: false, clippingPlanes: [], transmissionResolutionScale: 1,
  },
  shadowMap: { enabled: false, type: PCF_SHADOW_MAP, autoUpdate: true, needsUpdate: false },
  clearColor: 0x000000, clearAlpha: 1,
  animationLoop: null, parameters: {},
});

const IGNORED_METHODS = new Set(['setSize', 'setPixelRatio', 'setDrawingBufferSize', 'dispose', 'forceContextLoss',
  'forceContextRestore', 'setOpaqueSort', 'setTransparentSort']);

/**
 * @param renderer the single real WebGLRenderer
 * @param hooks.getOutput () => the offscreen target standing in for the screen while this world draws
 * @param hooks.isOwner () => true while the real renderer currently carries this world's state
 * @param hooks.takeOwnership () => void, applies this world's state to the real renderer. A world can
 *        draw outside its frame (bakes during an async create()); the first renderer call after such
 *        a gap takes the renderer back so the draw never lands on the canvas or in another world.
 * @param hooks.adoptCamera (camera) => void, called for the main view camera of every top-level
 *        render() (a perspective camera that is not a 90° cube-map face) so the host can steer
 *        worlds that position their own camera, such as scripted films and single-page sites.
 * @param hooks.onRender optional observer, returns true to defer a warm-up pass
 * @param hooks.onTarget optional observer for private render targets
 * @param hooks.log (level, message) => void
 */
export function createRendererView(renderer, state, { getOutput, isOwner = () => true, takeOwnership = () => {}, adoptCamera = () => {}, onRender, renderScene, onTarget, log = () => {} }) {
  let renderDepth = 0;
  if (!renderer) throw new Error('[shared-renderer] the host renderer is required');
  const warned = new Set();
  const warnOnce = (key, message) => { if (!warned.has(key)) { warned.add(key); log('debug', message); } };
  const screen = () => {
    const output = getOutput();
    if (!output) throw new Error('[shared-renderer] a world drew outside its frame; draw only inside frame() or create()');
    return output;
  };

  const own = () => { if (!isOwner()) takeOwnership(); };

  const shadowMapView = new Proxy(renderer.shadowMap, {
    get: (shadowMap, key) => (key in state.shadowMap && !isOwner() ? state.shadowMap[key] : Reflect.get(shadowMap, key)),
    set(shadowMap, key, value) {
      if (key in state.shadowMap) { state.shadowMap[key] = value; if (!isOwner()) return true; }
      else own();
      return Reflect.set(shadowMap, key, value);
    },
  });

  const overrides = {
    shadowMap: shadowMapView,
    setRenderTarget: (target = null, ...rest) => { own(); if (target) onTarget?.(target); return renderer.setRenderTarget(target ?? screen(), ...rest); },
    getRenderTarget: () => { own(); const target = renderer.getRenderTarget(); return target === getOutput() ? null : target; },
    setAnimationLoop: callback => { state.animationLoop = callback; },
    render: (scene, camera) => {
      own(); renderDepth++;
      try {
        if (renderDepth === 1 && camera?.isPerspectiveCamera && camera.fov !== 90) adoptCamera(camera);
        if (renderDepth === 1 && onRender?.(scene, camera)) return;
        return renderDepth === 1 && renderScene ? renderScene(scene, camera) : renderer.render(scene, camera);
      } finally { renderDepth--; }
    },
    setClearColor: (color, alpha = 1) => {
      state.clearColor = color?.isColor ? color.getHex() : color; state.clearAlpha = alpha;
      if (isOwner()) renderer.setClearColor(color, alpha);
    },
    setClearAlpha: alpha => { state.clearAlpha = alpha; if (isOwner()) renderer.setClearAlpha(alpha); },
    getDrawingBufferSize: target => { const output = screen(); return target.set(output.width, output.height); },
    getPixelRatio: () => 1,
    getSize: target => { const output = screen(); return target.set(output.width, output.height); },
    setViewport: (x, y, width, height) => (x?.isVector4 ? screen().viewport.copy(x) : screen().viewport.set(x, y, width, height)),
    setScissor: (x, y, width, height) => (x?.isVector4 ? screen().scissor.copy(x) : screen().scissor.set(x, y, width, height)),
    setScissorTest: enabled => { screen().scissorTest = enabled; },
  };

  const methods = new Map();
  return new Proxy(renderer, {
    get(target, key) {
      if (key in overrides) return overrides[key];
      if (key in state.properties) return state.properties[key];
      if (IGNORED_METHODS.has(key)) {
        return (...args) => warnOnce(key, `[shared-renderer] ignored renderer.${String(key)}(${args.length} args): the host owns it`);
      }
      const value = Reflect.get(target, key);
      if (typeof value !== 'function') return value;
      if (!methods.has(key)) methods.set(key, (...args) => { own(); return value.apply(target, args); });
      return methods.get(key);
    },
    set(target, key, value) {
      if (key in state.properties) { state.properties[key] = value; if (!isOwner()) return true; }
      else own();
      return Reflect.set(target, key, value);
    },
  });
}

/** Applies a world's recorded state to the real renderer and points "the screen" at its target. */
export function beginWorldFrame(renderer, state, output) {
  for (const key in state.properties) {
    if (renderer[key] !== state.properties[key]) renderer[key] = state.properties[key];
  }
  renderer.shadowMap.enabled = state.shadowMap.enabled;
  renderer.shadowMap.type = state.shadowMap.type;
  renderer.shadowMap.autoUpdate = state.shadowMap.autoUpdate;
  renderer.shadowMap.needsUpdate = state.shadowMap.needsUpdate;
  renderer.setClearColor(state.clearColor, state.clearAlpha);
  renderer.setRenderTarget(output);
}

/** Keeps what the renderer did with a world's state (a requested shadow update is consumed by a draw). */
export function suspendWorldFrame(renderer, state) {
  state.shadowMap.needsUpdate = renderer.shadowMap.needsUpdate;
}

/** Returns the real renderer to the host's own state after a world has drawn. */
export function endWorldFrame(renderer, hostState) {
  beginWorldFrame(renderer, hostState, null);
}
