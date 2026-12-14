// Loads worlds on demand, gives each one its view of the shared renderer and draws it into an
// offscreen target that the compositor blends.
import * as THREE from '../vendor/three/three.module.js';
import { createRendererView, createWorldRendererState, beginWorldFrame, suspendWorldFrame, endWorldFrame } from './shared-renderer.js';
import { setCurrentWorld } from './host-context.js';
import { validateWorldManifest } from './atlas.js';
import { clippingPlaneSpecs, createBoundaryPlot, validateWorldBoundary } from './boundaries.js';
import { bakeGround } from './ground.js';
import { loadPage } from './page-world.js';
import { disposeResources } from './resources.js';
import { warmPasses } from './warmup.js';
import { fetchAsset } from './assets.js';
export { disposeScene } from './resources.js';

const SNAPSHOT_LIMIT = 4;
const REVEAL_SECONDS = 0.18;       // a finished world fades out of the mist over this long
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

/**
 * Imports world.js modules once, before any world is constructed, and attaches their cheap
 * boundary metadata to the manifests. Adapters keep heavy upstream imports inside create(), so
 * this pass only evaluates constants and small helper definitions. Invalid worlds are skipped.
 */
export async function fetchBoundaryMetadata(urlWorlds, manifests, importWorld = url => import(url)) {
  const enriched = await Promise.all(manifests.map(async manifest => {
    try {
      const module = await importWorld(new URL(`${manifest.id}/world.js`, urlWorlds).href);
      const problems = validateWorldBoundary(module.boundary);
      if (problems.length) throw new Error(problems.join('; '));
      const plot = createBoundaryPlot(module.boundary, manifest);
      const preload = Array.isArray(module.preload)
        ? module.preload.filter(asset => typeof asset === 'string' && asset.trim())
        : [];
      if (module.preload !== undefined && (!Array.isArray(module.preload) || preload.length !== module.preload.length)) {
        log('warn', `"${manifest.id}" preload must be an array of asset paths; invalid entries were ignored`);
      }
      log('debug', `"${manifest.id}" boundary plot:`, {
        frame: plot.frame, edges: plot.edges, bands: plot.bands, shape: plot.shape,
      });
      return { ...manifest, boundary: module.boundary, plot, preload };
    } catch (error) {
      log('error', `skipping world "${manifest.id}" because its boundary is invalid:`, error);
      return null;
    }
  }));
  return enriched.filter(Boolean);
}

export function createWorldHost({ renderer, canvas, urlWorlds, manifests, snapshot, onStatus = () => {}, importWorld = url => import(url), quality }) {
  const hostState = createWorldRendererState();
  const sizeBuffer = new THREE.Vector2();
  const worlds = new Map();
  const queue = [], previews = new Set();
  let msaaSamples = MSAA_SAMPLES;
  // Basic depth packing uses the colour alpha channel for material opacity. The first pass renders
  // all coverage geometry unclipped at alpha 0.5, establishing the nearest surface. The second pass
  // renders only inside-boundary geometry with EqualDepth: it rewrites a pixel to 1 exactly when that
  // nearest surface is inside the boundary. If outside geometry won the first depth test, farther
  // inside geometry cannot replace it, so the pixel correctly remains an outside-material hole.
  const coverageNearestMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, blending: THREE.NoBlending, opacity: 0.5,
  });
  const coverageInsideMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, blending: THREE.NoBlending, opacity: 1,
  });
  // Adapters may declare coverageClip:false when their visible material intentionally continues
  // beyond the walkable plot (open water, orbital scenery, storm terrain). That geometry still needs
  // material coverage so it occludes skies and moons, but clipping it to the walking boundary would
  // cut holes in the image. A single ordinary depth pass is enough in that mode.
  const coverageUnclippedMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, blending: THREE.NoBlending, opacity: 1,
  });
  coverageNearestMaterial.depthFunc = THREE.LessEqualDepth;
  coverageInsideMaterial.depthFunc = THREE.EqualDepth;
  coverageUnclippedMaterial.depthFunc = THREE.LessEqualDepth;
  // Keep the coverage class in alpha and write view-space depth to RGB. Unlike device depth,
  // reciprocal clip W in a perspective pass doesn't depend on its near/far planes.
  const packCoverageDepth = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3( 1.0 - fragCoordZ ), opacity',
      'packDepthToRGB( log2( 1.0 + 1.0 / gl_FragCoord.w ) / 32.0 ), opacity',
    );
  };
  for (const material of [coverageNearestMaterial, coverageInsideMaterial, coverageUnclippedMaterial]) {
    material.onBeforeCompile = packCoverageDepth;
  }
  const positionA = new THREE.Vector3(), positionB = new THREE.Vector3();
  let activeId;
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  let owner = null, loading = false, disposed = false;

  function clampTargetScale(scale) {
    return Number.isFinite(scale) ? Math.min(1, Math.max(0.05, scale)) : 1;
  }

  function scaledBufferSize(scale = 1) {
    renderer.getDrawingBufferSize(sizeBuffer);
    const targetScale = clampTargetScale(scale);
    return {
      scale: targetScale,
      width: Math.max(1, Math.round(sizeBuffer.x * targetScale)),
      height: Math.max(1, Math.round(sizeBuffer.y * targetScale)),
    };
  }

  function createOutput(world, scale = 1) {
    const size = scaledBufferSize(scale);
    const antialias = world.state.parameters.antialias === true;
    const output = new THREE.WebGLRenderTarget(size.width, size.height, {
      // The final image is already display-encoded. Explicit RGBA8 prevents
      // hardware sRGB conversion and halves colour storage versus RGBA16F.
      type: THREE.UnsignedByteType, internalFormat: 'RGBA8', depthBuffer: true, stencilBuffer: world.state.parameters.stencil === true,
      samples: antialias ? msaaSamples : 0,
    });
    // Flag the target the way three.js flags WebXR targets: materials then tone-map and encode to the
    // output colour space inline, exactly as they do when a world draws to a canvas of its own.
    output.isXRRenderTarget = true;
    output.texture.colorSpace = THREE.SRGBColorSpace;
    output.texture.name = `output:${world.id}`;
    output.userData = { renderScale: size.scale };
    return output;
  }

  function createCoverageMask(scale = 1) {
    const size = scaledBufferSize(scale);
    const target = new THREE.WebGLRenderTarget(size.width, size.height, {
      type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false,
    });
    target.texture.colorSpace = THREE.NoColorSpace;
    target.texture.generateMipmaps = false;
    target.texture.minFilter = THREE.NearestFilter;
    target.texture.magFilter = THREE.NearestFilter;
    target.userData = { renderScale: size.scale };
    return target;
  }

  function fitTargetScale(target, scale) {
    const size = scaledBufferSize(scale);
    if (target.width !== size.width || target.height !== size.height) target.setSize(size.width, size.height);
    target.userData = { ...(target.userData ?? {}), renderScale: size.scale };
    return target;
  }

  function outputOf(world, ordinal, scale = 1) {
    while (world.outputs.length <= ordinal) world.outputs.push(createOutput(world, scale));
    return fitTargetScale(world.outputs[ordinal], scale);
  }

  function coverageMaskOf(world, ordinal, scale = 1) {
    while (world.coverageMasks.length <= ordinal) world.coverageMasks.push(createCoverageMask(scale));
    return fitTargetScale(world.coverageMasks[ordinal], scale);
  }

  const quaternionBuffer = new THREE.Quaternion(), eulerBuffer = new THREE.Euler();

  function cameraUsesPlayerPose(world, camera) {
    if (!camera?.isPerspectiveCamera || camera.fov === 90) return false;
    if (camera === world.camera) return true;
    camera.updateMatrixWorld(true); world.camera.updateMatrixWorld(true);
    return camera.getWorldPosition(positionA).distanceToSquared(world.camera.getWorldPosition(positionB)) < 1e-6;
  }

  function recordCoveragePass(world, scene, camera) {
    if (world.drawing && cameraUsesPlayerPose(world, camera)) world.coveragePasses.set(scene, camera);
  }

  function hideCoverageExclusions(world, scene, coverageRadiusMeters = 0) {
    // Replacement/proxy coverage scenes are not necessarily part of the colour render that just ran.
    // Their transforms can therefore still be at identity when radius-based detail culling reads them.
    scene.updateMatrixWorld(true);
    const hidden = new Set();
    const unitsPerMeter = world.manifest.plot?.frame?.unitsPerMeter ?? world.manifest.unitsPerMeter ?? 1;
    const hide = object => {
      if (object?.visible && !hidden.has(object)) {
        hidden.add(object);
        object.visible = false;
      }
    };
    scene.traverse(object => {
      if (!object.visible) return;
      if (object.userData?.coverageExclude) hide(object);
      // Particles, lines, sprites and ordinary transparent decorative surfaces cannot be represented
      // truthfully by a binary depth mask. Treating them as opaque makes rain or spray punch
      // neighbour-shaped holes into the composite; omitting them is the smaller semantic error.
      if (object.isPoints || object.isLine || object.isSprite) hide(object);
      if (!object.isMesh) return;
      const materials = [].concat(object.material ?? []).filter(Boolean);
      if (materials.length && materials.every(material => material.side === THREE.BackSide)) hide(object);
      if (materials.length && materials.every(material => (material.transmission ?? 0) <= 0 && material.transparent === true)) hide(object);
      // Alpha-tested foliage and decals are holes in the colour pass but solid triangles in a plain
      // depth override. At close range one leaf card can otherwise erase an entire neighbouring city
      // behind a sky-coloured triangular cutout. Sparse alpha-cutout geometry is therefore treated
      // as non-material by default; adapters can supply coarse coverage proxies for major canopies.
      if (materials.length && materials.every(material => (material.alphaTest ?? 0) > 0)) hide(object);
      if (coverageRadiusMeters > 0 && object.geometry?.attributes?.position) {
        // computeBoundingSphere() deliberately recomputes even when geometry.boundingSphere already
        // exists. Cache the radius by geometry version instead; repeating that computation for every
        // mesh in every depth capture is far more expensive than the depth traversal itself.
        const geometry = object.geometry;
        const cachedRadius = geometry.userData.worldCoverageRadius;
        if (!cachedRadius || cachedRadius.version !== geometry.version) {
          geometry.computeBoundingSphere?.();
          geometry.userData.worldCoverageRadius = {
            version: geometry.version, radius: geometry.boundingSphere?.radius ?? 0,
          };
        }
        const elements = object.matrixWorld.elements;
        const scale = Math.max(
          Math.hypot(elements[0], elements[1], elements[2]),
          Math.hypot(elements[4], elements[5], elements[6]),
          Math.hypot(elements[8], elements[9], elements[10]),
        );
        const radiusMeters = (geometry.userData.worldCoverageRadius.radius ?? 0) * scale / unitsPerMeter;
        const threshold = coverageRadiusMeters * (object.isInstancedMesh ? 1.5 : 1);
        if (radiusMeters < threshold) hide(object);
      }
    });
    const exclusions = world.instance?.coverageExclude ?? [];
    for (const object of [exclusions].flat(Infinity)) if (object?.isObject3D) hide(object);
    return [...hidden];
  }

  function coverageEntries(world) {
    // Optional adapter contracts: coverageScene replaces expensive colour geometry with lightweight
    // occluders, while coverageProxies are additive. Additive proxies are required for worlds whose
    // colour surface exists only inside a custom vertex shader (for example a lake generated from a
    // tiny plane); a depth override cannot reproduce that vertex transformation by itself.
    const replacements = [world.instance?.coverageScene ?? []].flat(Infinity).filter(scene => scene?.isScene);
    const additions = [world.instance?.coverageProxies ?? []].flat(Infinity).filter(scene => scene?.isScene);
    const camera = world.coveragePasses.values().next().value ?? world.camera;
    const entries = replacements.length ? replacements.map(scene => [scene, camera]) : [...world.coveragePasses];
    return entries.concat(additions.map(scene => [scene, camera]));
  }

  function includeTransmissiveCoverage(scene, transmissionCache) {
    scene.traverse(object => {
      if (!object.isMesh) return;
      for (const material of [].concat(object.material ?? []).filter(Boolean)) {
        if (material.transmission > 0 && !transmissionCache.has(material)) {
          transmissionCache.set(material, material.transmission);
          // three.js skips its entire transmissive render list when scene.overrideMaterial is set.
          // Reclassify these meshes as opaque only during depth capture so glass walls, hulls and
          // other substantial architecture still occlude correctly. The override material is what
          // actually renders, so this neither compiles nor draws their transparent colour shader.
          material.transmission = 0;
        }
      }
    });
  }

  function renderCoveragePass(world, material, clippingPlanes, hiddenCache, transmissionCache, coverageRadiusMeters = 0) {
    const clippingPrevious = renderer.clippingPlanes;
    renderer.clippingPlanes = clippingPlanes;
    try {
      for (const [scene, camera] of coverageEntries(world)) {
        const materialPrevious = scene.overrideMaterial, backgroundPrevious = scene.background;
        let hidden = hiddenCache.get(scene);
        if (!hidden) {
          hidden = hideCoverageExclusions(world, scene, coverageRadiusMeters);
          hiddenCache.set(scene, hidden);
        }
        includeTransmissiveCoverage(scene, transmissionCache);
        try {
          scene.background = null;
          scene.overrideMaterial = material;
          renderer.render(scene, camera);
        } finally {
          scene.overrideMaterial = materialPrevious;
          scene.background = backgroundPrevious;
        }
      }
    } finally {
      renderer.clippingPlanes = clippingPrevious;
    }
  }

  function captureCoverage(world, ordinal, scale = 1, coverageRadiusMeters = 0) {
    const previous = world.coverageMasks[ordinal];
    if (previous) previous.userData.valid = false;
    if (!coverageEntries(world).length) return null;
    const target = coverageMaskOf(world, ordinal, scale);
    const targetPrevious = renderer.getRenderTarget(), autoClearPrevious = renderer.autoClear;
    const colorPrevious = renderer.getClearColor(new THREE.Color()), alphaPrevious = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      renderer.autoClear = false;
      const hiddenCache = new Map(), transmissionCache = new Map();
      try {
        if (world.manifest.plot?.hardClip) {
          renderCoveragePass(world, coverageUnclippedMaterial, world.coveragePlanes, hiddenCache, transmissionCache, coverageRadiusMeters);
        } else if (world.instance?.coverageClip === false) {
          renderCoveragePass(world, coverageUnclippedMaterial, [], hiddenCache, transmissionCache, coverageRadiusMeters);
        } else {
          renderCoveragePass(world, coverageNearestMaterial, [], hiddenCache, transmissionCache, coverageRadiusMeters);
          renderCoveragePass(world, coverageInsideMaterial, world.coveragePlanes ?? [], hiddenCache, transmissionCache, coverageRadiusMeters);
        }
      } finally {
        for (const hidden of hiddenCache.values()) for (const object of hidden) object.visible = true;
        for (const [material, transmission] of transmissionCache) material.transmission = transmission;
      }
    } catch (error) {
      log('warn', `"${world.id}" coverage mask skipped:`, error);
      // A partially rasterized mask is worse than no mask: alpha zero reads as valid sky and can
      // ghost neighbours through solid architecture. Keep the allocation invalid, rather than
      // shifting a different cell's mask into this ordinal, so the next frame can retry.
      return null;
    } finally {
      renderer.autoClear = autoClearPrevious;
      renderer.setClearColor(colorPrevious, alphaPrevious);
      renderer.setRenderTarget(targetPrevious);
    }
    target.userData.valid = true;
    return target.texture;
  }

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
    if (world.manifest?.plot?.hardClip) world.state.properties.clippingPlanes = world.coveragePlanes;
    beginWorldFrame(renderer, world.state, world.outputCurrent ?? outputOf(world, 0));
  }

  function createView(target, adopt, world = target) {
    return createRendererView(renderer, target.state, {
      getOutput: () => target.outputCurrent ?? outputOf(target, 0),
      isOwner: () => owner === target,
      takeOwnership: () => takeOwnership(target),
      adoptCamera: adopt,
      onTarget: output => {
        if (world.targets.has(output) || target.outputs.includes(output)) return;
        world.targets.add(output);
        // Post pipelines replace targets on resize.
        function forget() {
          world.targets.delete(output);
          output.removeEventListener('dispose', forget);
        }
        output.addEventListener('dispose', forget);
      },
      onRender: (scene, camera) => {
        if (world.controller?.signal.aborted) return true;
        world.roots.add(scene);
        recordCoveragePass(world, scene, camera);
        if (!world.collecting) return false;
        world.passes.push({ scene, camera, target: renderer.getRenderTarget() });
        return true;
      },
      log: (level, message) => log(level, `${target.id}: ${message}`),
    });
  }

  function stopAssetPrefetch(world) {
    if (!world.assetPrefetch) return;
    world.assetPrefetch.controller.abort();
    world.assetPrefetch = null;
  }

  /** Starts adapter-declared byte prefetch without constructing or mounting the world. */
  function prefetch(ids) {
    const wanted = new Set(ids);
    for (const world of worlds.values()) {
      if (!wanted.has(world.id)) stopAssetPrefetch(world);
    }
    for (const id of ids) {
      const world = worlds.get(id);
      const assets = world?.manifest.preload ?? [];
      if (!world || !assets.length || world.status !== 'idle' || world.assetPrefetch) continue;
      const controller = new AbortController();
      const state = {
        controller, total: assets.length, pending: 0, completed: 0, failed: 0,
        startedAt: performance.now(), finishedAt: null,
      };
      world.assetPrefetch = state;
      log('debug', `prefetching ${assets.length} asset(s) for "${world.id}"`);
      for (const asset of assets) {
        const url = new URL(asset, new URL(`${world.id}/`, urlWorlds)).href;
        state.pending++;
        fetchAsset(url, controller.signal).then(response => {
          if (!response?.ok) throw new Error(`${response?.status ?? 'no response'} for ${asset}`);
          state.completed++;
        }).catch(error => {
          if (!controller.signal.aborted) {
            state.failed++;
            log('debug', `"${world.id}" asset prefetch skipped ${asset}:`, error);
          }
        }).finally(() => {
          state.pending--;
          if (!state.pending) {
            state.finishedAt = performance.now();
            log('debug', `"${world.id}" asset prefetch finished: ${state.completed}/${state.total}`
              + ` in ${Math.round(state.finishedAt - state.startedAt)}ms`);
          }
        });
      }
    }
  }

  function record(manifest) {
    const coveragePlanes = (manifest.plot ? clippingPlaneSpecs(manifest.plot.shape) : [])
      .map(spec => new THREE.Plane(new THREE.Vector3(...spec.normal), spec.constant));
    const world = {
      id: manifest.id, manifest, status: 'idle', error: null, instance: null, reveal: 0, loadMs: 0,
      roots: new Set(), targets: new Set(), passes: [], preview: null,
      coveragePasses: new Map(), coverageMasks: [], coveragePlanes, assetPrefetch: null,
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
      extra.renderer = createView(extra, () => {}, world);
      world.viewsExtra.push(extra);
      log('debug', `"${world.id}" opened renderer ${extra.id}; it draws off screen`);
      return extra.renderer;
    };
    return world;
  }
  for (const manifest of manifests) worlds.set(manifest.id, record(manifest));

  async function load(world) {
    // Asset-only prefetch remains active when construction begins. Those bytes are now needed, not
    // speculative; aborting them here would discard partial downloads only for the adapter to start
    // the same requests again. release() still cancels them if the player turns away.
    world.controller = new AbortController();
    const { signal } = world.controller;
    const speculative = () => !signal.aborted && world.id !== activeId && !world.visible;
    world.status = 'loading'; onStatus(world);
    const started = performance.now();
    log('debug', `loading "${world.id}"`);
    try {
      const module = await importWorld(new URL(`${world.id}/world.js`, urlWorlds).href);
      signal.throwIfAborted();
      if (typeof module.create !== 'function') throw new Error('world.js must export an async function create(ctx)');
      setCurrentWorld(world);
      const instance = await module.create({
        THREE, renderer: world.renderer, camera: world.camera, canvas, manifest: world.manifest,
        // Static construction-time quality hint. Frame objects additionally carry qualityTier so
        // adapters with dynamic LODs can react after construction without owning host policy.
        quality: quality?.(),
        baseUrl: new URL(`${world.id}/`, urlWorlds).href,
        // Worker-backed byte fetching for adapters that stream their own GLTFs or textures.
        fetchAsset: url => fetchAsset(url, signal),
        // Merge adapter cleanup with resources seen only by the renderer.
        disposeScene: scene => world.roots.add(scene),
        bakeGround: (root, options) => bakeGround(world.renderer, root, options),
        // Steer cameras the world positions itself. The first one seen becomes the plot's centre.
        followCameras: () => {
          world.adoption = { anchor: null };
          // Films pose their camera with an opening shot. Record its passes
          // for batched warm-up instead of submitting the whole shot at once.
          world.collecting = !signal.aborted;
        },
        loadPage: (path, options) => {
          world.adoption = { anchor: null };
          // Page opening renders are warm-up work too. Defer and record them exactly like film
          // opening shots; otherwise a monolithic page compiles synchronously while invisible.
          world.collecting = !signal.aborted;
          return loadPage(world, urlWorlds, path, options);
        },
        // Long synchronous construction freezes every other world. Await this between batches.
        breathe: async () => {
          if (speculative()) await nextFrame();
          else await new Promise(resolve => setTimeout(resolve, 0));
          signal.throwIfAborted();
        },
      });
      if (!instance || (typeof instance.frame !== 'function' && !instance.scene && !world.state.animationLoop)) {
        throw new Error('create(ctx) must resolve to { frame(f) } or { scene }, or call renderer.setAnimationLoop()');
      }
      world.instance = instance;
      world.collecting = false;
      if (instance.scene) world.roots.add(instance.scene);
      // Coverage-only scenes never pass through the renderer view, so onRender cannot register them
      // for disposal. They are adapter-owned GPU resources exactly like colour scenes.
      for (const coverageRoot of [instance.coverageScene, instance.coverageProxies].flat(Infinity)) {
        if (coverageRoot?.isScene) world.roots.add(coverageRoot);
      }
      signal.throwIfAborted();
      if (world.adoption) log('info', `"${world.id}" plot centred on its own camera at`, world.adoption.anchor);
      renderer.getDrawingBufferSize(sizeBuffer);
      instance.resize?.(sizeBuffer.x, sizeBuffer.y);
      world.renderWidth = sizeBuffer.x; world.renderHeight = sizeBuffer.y;
      // Compile and upload before the first visible frame for every world, not only speculative
      // neighbours. Otherwise the same GPU cost is merely deferred into the first live frame as a
      // multi-second hitch. warmPasses time-slices the work, so even the initial world can keep the
      // browser responsive while its loading state is visible.
      try {
        // For frame-only adapters, collect their passes once at zero delta. Films/pages already
        // recorded their opening passes while constructing; they may perform GPU readbacks or own
        // their camera state, so do not synthesize an extra frame for them here.
        if (!world.adoption) {
          world.collecting = true;
          takeOwnership(world);
          if (instance.scene) world.renderer.render(instance.scene, world.camera);
          else instance.frame?.({ time: 0, dt: 0, weight: 0, camera: world.camera, renderer: world.renderer });
          world.collecting = false;
        }
        await warmPasses(world.renderer, world.passes, () => !signal.aborted, nextFrame);
      } catch (error) {
        log('warn', `"${world.id}" warm-up skipped:`, error);
      } finally { world.collecting = false; }
      signal.throwIfAborted();
      world.status = 'ready'; world.reveal = 0;
      world.loadMs = performance.now() - started;
      log('info', `"${world.id}" ready in ${Math.round(world.loadMs)} ms`);
    } catch (error) {
      if (signal.aborted) return;
      world.status = 'failed'; world.error = error;
      log('error', `"${world.id}" failed to load:`, error);
    } finally {
      setCurrentWorld(null);
      world.collecting = false;
      world.passes.length = 0;
      if (signal.aborted || world.status === 'failed') unload(world);
      else onStatus(world);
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
    activeId = ids[0];
    for (const id of ids) {
      const world = worlds.get(id);
      if (world && (world.status === 'idle' || (world.status === 'loading' && world.controller.signal.aborted))
        && !queue.includes(world)) queue.push(world);
    }
    queue.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    pump();
  }

  function dropPreview(world) {
    previews.delete(world);
    world.preview?.dispose();
    world.preview = null;
  }

  function unload(world) {
    world.controller?.abort();
    if (owner) releaseRenderer();
    if (!disposed && snapshot && world.drawn && world.outputs.length) {
      dropPreview(world);
      world.preview = snapshot(world.outputs[0]);
      previews.add(world);
      if (previews.size > SNAPSHOT_LIMIT) dropPreview(previews.values().next().value);
    }
    try { world.instance?.dispose?.(); } catch (error) { log('error', `"${world.id}" failed to dispose:`, error); }
    if (owner) releaseRenderer();
    try { disposeResources(world.roots, world.targets); }
    catch (error) { log('error', `"${world.id}" failed to release GPU resources:`, error); }
    world.roots.clear(); world.targets.clear();
    for (const view of [world, ...world.viewsExtra]) {
      for (const output of view.outputs) output.dispose();
      view.outputs.length = 0;
    }
    for (const mask of world.coverageMasks) mask.dispose();
    world.coverageMasks.length = 0; world.coveragePasses.clear();
    world.outputCurrent = null; world.instance = null; world.drawn = false;
    world.renderWidth = null; world.renderHeight = null;
    world.lastColorMsByOrdinal = []; world.lastCoverageMsByOrdinal = [];
    world.viewsExtra.length = 0; world.rendererTaken = false;
    world.status = world.error ? 'failed' : 'idle';
    world.reveal = 0; world.adoption = null;
    Object.assign(world.state, createWorldRendererState());
    onStatus(world);
  }

  /**
   * Adaptive quality control for worlds whose adapters requested antialiasing. Changing sample
   * count requires reallocating only host output targets; coverage masks and adapter resources do
   * not depend on it. Returns whether anything changed.
   */
  function setMsaaSamples(samples) {
    const next = Math.max(0, Math.min(MSAA_SAMPLES, Math.floor(samples)));
    if (!Number.isFinite(next) || next === msaaSamples) return false;
    msaaSamples = next;
    for (const world of worlds.values()) {
      for (const view of [world, ...world.viewsExtra]) {
        if (!view.state?.parameters?.antialias || !view.outputs?.length) continue;
        for (const output of view.outputs) output.dispose();
        view.outputs.length = 0;
        view.outputCurrent = null;
        if (view === world) world.drawn = false;
      }
    }
    return true;
  }

  function release(idsKept, prefetchIdsKept = idsKept) {
    const keep = new Set(idsKept);
    const keepPrefetch = new Set([...idsKept, ...prefetchIdsKept]);
    for (let i = queue.length - 1; i >= 0; i--) if (!keep.has(queue[i].id)) queue.splice(i, 1);
    for (const world of worlds.values()) {
      if (!keepPrefetch.has(world.id)) stopAssetPrefetch(world);
      if (keep.has(world.id)) continue;
      if (world.status === 'loading') world.controller.abort();
      else if (world.instance) unload(world);
    }
  }

  /**
   * Draws one world from the given pose into one of its targets and returns the texture, or null
   * when the world is not ready. `ordinal` separates draws of the same world for different cells.
   * frame.renderScale and frame.coverageScale are host-controlled resolution multipliers.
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
    const renderScale = frame.renderScale ?? 1;
    world.outputCurrent = outputOf(world, ordinal, renderScale);
    world.coveragePasses.clear();
    world.drawing = true;
    const colorStarted = performance.now();
    takeOwnership(world);
    try {
      const output = world.outputCurrent;
      if (world.renderWidth !== output.width || world.renderHeight !== output.height) {
        instance.resize?.(output.width, output.height);
        world.renderWidth = output.width; world.renderHeight = output.height;
      }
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
    world.drawn = true;
    world.lastColorMsByOrdinal ??= [];
    world.lastCoverageMsByOrdinal ??= [];
    world.lastColorMsByOrdinal[ordinal] = performance.now() - colorStarted;
    if (frame.captureCoverage ?? frame.captureForeground) {
      const coverageStarted = performance.now();
      captureCoverage(world, ordinal, frame.coverageScale ?? renderScale, frame.coverageRadiusMeters ?? 0);
      world.lastCoverageMsByOrdinal[ordinal] = performance.now() - coverageStarted;
    } else {
      world.lastCoverageMsByOrdinal[ordinal] = 0;
    }
    return world.outputs[ordinal].texture;
  }

  function coverageMask(world, ordinal = 0) {
    const target = world.coverageMasks[ordinal];
    return target?.userData.valid ? target.texture : null;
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
      world.drawn = false;
      for (const output of world.outputs) fitTargetScale(output, output.userData?.renderScale ?? 1);
      for (const mask of world.coverageMasks) {
        fitTargetScale(mask, mask.userData.renderScale);
        mask.userData.valid = false;
      }
      const width = world.outputs[0]?.width ?? Math.max(1, sizeBuffer.x);
      const height = world.outputs[0]?.height ?? Math.max(1, sizeBuffer.y);
      try {
        world.instance?.resize?.(width, height);
        world.renderWidth = width; world.renderHeight = height;
      } catch (error) { log('error', `"${world.id}" failed to resize:`, error); }
    }
  }

  function tick(dt, visible = []) {
    for (const world of worlds.values()) {
      world.visible = visible.includes(world.id);
      if (world.status === 'ready' && world.reveal < 1) {
        world.reveal = Math.min(1, world.reveal + dt / REVEAL_SECONDS);
        if (world.reveal === 1 && world.preview) dropPreview(world);
      }
    }
  }

  function dispose() {
    disposed = true; queue.length = 0;
    release([]);
    for (const world of previews) dropPreview(world);
    coverageNearestMaterial.dispose();
    coverageInsideMaterial.dispose();
    coverageUnclippedMaterial.dispose();
  }

  return {
    worlds, request, release, prefetch, draw, coverageMask, releaseRenderer, resize, tick, dispose, setMsaaSamples,
    // Deprecated compatibility alias for the first portal-mask implementation.
    foregroundMask: coverageMask,
  };
}
