// Loads worlds on demand, gives each one its view of the shared renderer and draws it into an
// offscreen target that the compositor blends.
import * as THREE from '../vendor/three/three.module.js';
import { createRendererView, createWorldRendererState, beginWorldFrame, suspendWorldFrame, endWorldFrame } from './shared-renderer.js';
import { setCurrentWorld } from './host-context.js';
import { validateWorldManifest } from './atlas.js';
import { bakeGround } from './ground.js';
import { loadPage } from './page-world.js';

const REVEAL_SECONDS = 1.6;       // a finished world fades out of the mist over this long
const MSAA_SAMPLES = 4;           // for worlds that asked their renderer for antialiasing
const log = (level, ...args) => console[level]('[worlds]', ...args);

/** Fetches worlds/registry.json and every listed world.json. Invalid manifests are skipped and reported. */
export async function fetchManifests(urlWorlds) {
  const response = await fetch(new URL('registry.json', urlWorlds));
  if (!response.ok) throw new Error(`[worlds] could not load the registry: ${response.status} ${response.statusText}`);
  const ids = await response.json();
  if (!Array.isArray(ids)) throw new Error('[worlds] registry.json must be an array of world folder names');
  const manifests = await Promise.all(ids.map(async id => {
    try {
      const responseManifest = await fetch(new URL(`${id}/world.json`, urlWorlds));
      if (!responseManifest.ok) throw new Error(`${responseManifest.status} ${responseManifest.statusText}`);
      const manifest = await responseManifest.json();
      const problems = validateWorldManifest(manifest, id);
      if (problems.length) throw new Error(problems.join('; '));
      return { ...manifest, id };
    } catch (error) {
      log('error', `skipping world "${id}":`, error);
      return null;
    }
  }));
  return manifests.filter(Boolean);
}

/** Frees the GPU resources of everything under a scene. Handed to worlds as ctx.disposeScene. */
export function disposeScene(scene) {
  const textures = new Set(), materials = new Set();
  scene.traverse(object => {
    object.geometry?.dispose?.();
    for (const material of [].concat(object.material ?? [])) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    for (const uniform of Object.values(material.uniforms ?? {})) if (uniform?.value?.isTexture) textures.add(uniform.value);
    material.dispose();
  }
  for (const value of [scene.environment, scene.background]) if (value?.isTexture) textures.add(value);
  for (const texture of textures) texture.dispose();
}

export function createWorldHost({ renderer, canvas, urlWorlds, manifests, onStatus = () => {} }) {
  const hostState = createWorldRendererState();
  const sizeBuffer = new THREE.Vector2();
  const worlds = new Map();
  const queue = [];
  let owner = null, loading = false, disposed = false;

  function createOutput(world) {
    renderer.getDrawingBufferSize(sizeBuffer);
    const antialias = world.state.parameters.antialias === true;
    const output = new THREE.WebGLRenderTarget(Math.max(1, sizeBuffer.x), Math.max(1, sizeBuffer.y), {
      type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: world.state.parameters.stencil === true,
      samples: antialias ? MSAA_SAMPLES : 0,
    });
    // Flag the target the way three.js flags WebXR targets: materials then tone-map and encode to the
    // output colour space inline, exactly as they do when a world draws to a canvas of its own.
    output.isXRRenderTarget = true;
    output.texture.colorSpace = THREE.SRGBColorSpace;
    output.texture.name = `output:${world.id}`;
    return output;
  }

  function outputOf(world, ordinal) {
    while (world.outputs.length <= ordinal) world.outputs.push(createOutput(world));
    return world.outputs[ordinal];
  }

  const quaternionBuffer = new THREE.Quaternion(), eulerBuffer = new THREE.Euler();

  /** Puts a camera the world drives itself at the host's pose (see createRendererView). */
  function adoptCamera(world, camera) {
    const adoption = world.adoption;
    if (!adoption) return;
    // Until the world is ready, track the camera it uses for its own opening shot.
    if (!adoption.anchor || (!world.drawing && world.status !== 'ready')) {
      camera.updateMatrixWorld(true);
      const position = camera.getWorldPosition(new THREE.Vector3());
      eulerBuffer.setFromQuaternion(camera.getWorldQuaternion(quaternionBuffer), 'YXZ');
      adoption.anchor = { x: position.x, y: position.y, z: position.z, heading: eulerBuffer.y };
    }
    if (!world.drawing) return;
    const source = world.camera;
    camera.position.copy(source.position); camera.quaternion.copy(source.quaternion);
    if (camera.parent) {
      camera.parent.updateMatrixWorld(true);
      camera.parent.worldToLocal(camera.position);
      camera.quaternion.premultiply(camera.parent.getWorldQuaternion(quaternionBuffer).invert());
    }
    camera.fov = source.fov; camera.aspect = source.aspect;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }

  function takeOwnership(world) {
    if (owner) suspendWorldFrame(renderer, owner.state);
    owner = world;
    beginWorldFrame(renderer, world.state, world.outputCurrent ?? outputOf(world, 0));
  }

  function createView(target, adopt) {
    return createRendererView(renderer, target.state, {
      getOutput: () => target.outputCurrent ?? outputOf(target, 0),
      isOwner: () => owner === target,
      takeOwnership: () => takeOwnership(target),
      adoptCamera: adopt,
      log: (level, message) => log(level, `${target.id}: ${message}`),
    });
  }

  function record(manifest) {
    const world = {
      id: manifest.id, manifest, status: 'idle', error: null, instance: null, reveal: 0,
      state: createWorldRendererState(), outputs: [], outputCurrent: null,
      camera: new THREE.PerspectiveCamera(60, 1, 0.05, 2000),
      adoptRendererParameters(parameters) {
        const changed = (parameters.antialias === true) !== (world.state.parameters.antialias === true);
        world.state.parameters = { ...parameters };
        if (parameters.logarithmicDepthBuffer || parameters.reversedDepthBuffer) {
          log('warn', `"${world.id}" asked for a logarithmic or reversed depth buffer. That is fixed when a`
            + ' WebGL renderer is constructed, so the shared renderer cannot switch it per world.');
        }
        if (changed && world.outputs.length) {
          for (const output of world.outputs) output.dispose();
          world.outputs.length = 0; world.outputCurrent = null;
          if (owner === world) takeOwnership(world);
        }
      },
    };
    world.camera.rotation.order = 'YXZ';
    world.renderer = createView(world, camera => adoptCamera(world, camera));
    world.viewsExtra = [];
    world.rendererTaken = false;
    /**
     * Answers `new THREE.WebGLRenderer()`. The first one is the world's own view. Pages that open a
     * second renderer (for a thumbnail or a separate canvas) get a view with independent state that
     * draws into a private target, as their extra canvas would never be on screen here anyway.
     */
    world.acquireRenderer = parameters => {
      if (!world.rendererTaken) { world.rendererTaken = true; world.adoptRendererParameters(parameters); return world.renderer; }
      const extra = { id: `${world.id}#${world.viewsExtra.length + 2}`, state: createWorldRendererState(), outputs: [], outputCurrent: null };
      extra.state.parameters = { ...parameters };
      extra.renderer = createView(extra, () => {});
      world.viewsExtra.push(extra);
      log('debug', `"${world.id}" opened renderer ${extra.id}; it draws off screen`);
      return extra.renderer;
    };
    return world;
  }
  for (const manifest of manifests) worlds.set(manifest.id, record(manifest));

  async function load(world) {
    world.status = 'loading'; onStatus(world);
    const started = performance.now();
    log('debug', `loading "${world.id}"`);
    try {
      const module = await import(new URL(`${world.id}/world.js`, urlWorlds).href);
      if (typeof module.create !== 'function') throw new Error('world.js must export an async function create(ctx)');
      setCurrentWorld(world);
      const instance = await module.create({
        THREE, renderer: world.renderer, camera: world.camera, canvas, manifest: world.manifest,
        baseUrl: new URL(`${world.id}/`, urlWorlds).href,
        disposeScene,
        bakeGround: (root, options) => bakeGround(world.renderer, root, options),
        // Steer cameras the world positions itself. The first one seen becomes the plot's centre.
        followCameras: () => { world.adoption = { anchor: null }; },
        loadPage: (path, options) => { world.adoption = { anchor: null }; return loadPage(world, urlWorlds, path, options); },
        // Long synchronous construction freezes every other world. Await this between batches.
        breathe: () => new Promise(resolve => setTimeout(resolve, 0)),
      });
      if (!instance || (typeof instance.frame !== 'function' && !instance.scene && !world.state.animationLoop)) {
        throw new Error('create(ctx) must resolve to { frame(f) } or { scene }, or call renderer.setAnimationLoop()');
      }
      if (disposed) { instance.dispose?.(); return; }
      world.instance = instance; world.status = 'ready'; world.reveal = 0;
      if (world.adoption) log('info', `"${world.id}" plot centred on its own camera at`, world.adoption.anchor);
      renderer.getDrawingBufferSize(sizeBuffer);
      instance.resize?.(sizeBuffer.x, sizeBuffer.y);
      log('info', `"${world.id}" ready in ${Math.round(performance.now() - started)} ms`);
    } catch (error) {
      world.status = 'failed'; world.error = error;
      log('error', `"${world.id}" failed to load:`, error);
    } finally {
      setCurrentWorld(null);
      onStatus(world);
    }
  }

  async function pump() {
    if (loading) return;
    loading = true;
    try {
      while (queue.length && !disposed) await load(queue.shift());
    } finally { loading = false; }
  }

  /** Asks for worlds in priority order; already loaded or queued ones are left alone. */
  function request(ids) {
    for (const id of ids) {
      const world = worlds.get(id);
      if (world && world.status === 'idle' && !queue.includes(world)) queue.push(world);
    }
    queue.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    pump();
  }

  /** Frees worlds that are loaded but no longer near the player. */
  function release(idsKept) {
    for (const world of worlds.values()) {
      if (world.status !== 'ready' || idsKept.includes(world.id)) continue;
      log('debug', `unloading "${world.id}"`);
      try { world.instance.dispose?.(); } catch (error) { log('error', `"${world.id}" failed to dispose:`, error); }
      for (const output of world.outputs) output.dispose();
      world.outputs.length = 0; world.outputCurrent = null; world.instance = null;
      for (const extra of world.viewsExtra) for (const output of extra.outputs) output.dispose();
      world.viewsExtra.length = 0; world.rendererTaken = false;
      world.status = 'idle'; world.reveal = 0; world.state.animationLoop = null; world.adoption = null;
      onStatus(world);
    }
  }

  /**
   * Draws one world from the given pose into one of its targets and returns the texture, or null
   * when the world is not ready. `ordinal` separates draws of the same world for different cells.
   */
  function draw(world, pose, frame, ordinal = 0) {
    if (world.status !== 'ready') return null;
    const { camera, instance } = world;
    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(pose.pitch, pose.heading, 0, 'YXZ');
    camera.fov = pose.fov;
    renderer.getDrawingBufferSize(sizeBuffer);
    camera.aspect = sizeBuffer.x / Math.max(1, sizeBuffer.y);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    world.outputCurrent = outputOf(world, ordinal);
    world.drawing = true;
    takeOwnership(world);
    try {
      if (instance.frame) instance.frame({ ...frame, camera, renderer: world.renderer });
      else if (world.state.animationLoop) world.state.animationLoop(frame.time * 1000);
      else world.renderer.render(instance.scene, camera);
    } catch (error) {
      world.status = 'failed'; world.error = error;
      log('error', `"${world.id}" threw while drawing and was switched off:`, error);
      onStatus(world);
      return null;
    } finally {
      world.outputCurrent = null; world.drawing = false;
    }
    return world.outputs[ordinal].texture;
  }

  /** Hands the renderer back to the host; call before the host draws to the canvas. */
  function releaseRenderer() {
    if (owner) suspendWorldFrame(renderer, owner.state);
    owner = null;
    endWorldFrame(renderer, hostState);
  }

  function resize() {
    renderer.getDrawingBufferSize(sizeBuffer);
    for (const world of worlds.values()) {
      for (const output of world.outputs) output.setSize(Math.max(1, sizeBuffer.x), Math.max(1, sizeBuffer.y));
      try { world.instance?.resize?.(sizeBuffer.x, sizeBuffer.y); }
      catch (error) { log('error', `"${world.id}" failed to resize:`, error); }
    }
  }

  function tick(dt) {
    for (const world of worlds.values()) {
      if (world.status === 'ready') world.reveal = Math.min(1, world.reveal + dt / REVEAL_SECONDS);
    }
  }

  function dispose() {
    disposed = true; queue.length = 0;
    release([]);
  }

  return { worlds, request, release, draw, releaseRenderer, resize, tick, dispose };
}
