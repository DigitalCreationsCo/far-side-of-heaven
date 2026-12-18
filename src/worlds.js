import { createPlayerShadow } from './player-shadow.js';
// Loads worlds on demand, gives each one its view of the shared renderer and draws it into an
// offscreen target that the compositor blends.
import * as THREE from '../vendor/three/three.module.js';
import { createRendererView, createWorldRendererState, beginWorldFrame, suspendWorldFrame, endWorldFrame } from './shared-renderer.js';
import { setCurrentWorld } from './host-context.js';
import { validateWorldManifest, toWorldFrame } from './atlas.js';
import { clippingPlaneSpecs, createBoundaryPlot, validateWorldBoundary } from './boundaries.js';
import { bakeGround } from './ground.js';
import { loadPage } from './page-world.js';
import { disposeResources } from './resources.js';
import { warmPasses } from './warmup.js';
import { fetchAsset } from './assets.js';
import { miniatureView } from './snapshot.js';
import { COVERAGE_LOG_RANGE } from './celestial-coverage.js';
import { createDepthCoverage, MAX_DEPTH_PLANES } from './depth-coverage.js';
import { CONFIG } from './config.js';
export { disposeScene } from './resources.js';

export const SNAPSHOT_LIMIT = CONFIG.host.snapshotLimit;
export const REVEAL_SECONDS = CONFIG.portal.revealSeconds;       // a finished world fades out of the mist over this long
export const MSAA_SAMPLES = CONFIG.host.msaaSamples;           // for worlds that asked their renderer for antialiasing
export const MIN_TARGET_SCALE = CONFIG.host.minTargetScale;
export const MAX_TARGET_SCALE = CONFIG.host.maxTargetScale;
export const DEFAULT_CAMERA_FOV = CONFIG.host.defaultCameraFov;
export const DEFAULT_CAMERA_NEAR = CONFIG.host.defaultCameraNear;
export const DEFAULT_CAMERA_FAR = CONFIG.host.defaultCameraFar;
export const CAMERA_MATCH_EPSILON_SQ = CONFIG.host.cameraMatchEpsilonSq;
export const COVERAGE_CLIP_ALPHA = CONFIG.host.outsideCoverageClass;
export const CAPTURE_MINIATURE_SIZE = CONFIG.host.captureMiniatureSize;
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
export async function fetchBoundaryMetadata(urlWorlds, manifests, importWorld = url => import(/* @vite-ignore */ url)) {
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

export function createWorldHost({ renderer, canvas, urlWorlds, manifests, snapshot, onStatus = () => {}, importWorld = url => import(/* @vite-ignore */ url), quality, config = CONFIG }) {
  const hostState = createWorldRendererState();
  const sizeBuffer = new THREE.Vector2();
  const worlds = new Map();
  const queue = [], previews = new Set();
  const hostConfig = config?.host ?? CONFIG.host;
  const portalConfig = config?.portal ?? CONFIG.portal;
  const compositorConfig = config?.compositor ?? CONFIG.compositor;
  let msaaSamples = hostConfig.msaaSamples ?? MSAA_SAMPLES;
  // Classify each fragment in the depth pass itself. Outside geometry still
  // writes depth, so a farther inside surface cannot leak through it.
  const coverageNearestMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, blending: THREE.NoBlending,
  });
  // Hard-clipped scenes already discard outside geometry; unbounded material closures have
  // no artificial clipping plane. Finite closures classify against their material envelope.
  const coverageUnclippedMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, blending: THREE.NoBlending, opacity: 1,
  });
  coverageNearestMaterial.depthFunc = THREE.LessEqualDepth;
  coverageUnclippedMaterial.depthFunc = THREE.LessEqualDepth;
  // Keep the coverage class in alpha and write view-space depth to RGB. Unlike device depth,
  // reciprocal clip W in a perspective pass doesn't depend on its near/far planes.
  const glslFloat = value => {
    const s = String(value);
    return /[eE.]/.test(s) ? s : `${s}.0`;
  };
  let activeCoverageKey = '';
  function configureCoverageMaterials() {
    const logRange = compositorConfig.coverageLogRange ?? COVERAGE_LOG_RANGE;
    const outsideClass = hostConfig.outsideCoverageClass ?? COVERAGE_CLIP_ALPHA;
    const nextKey = `${logRange}|${outsideClass}`;
    if (nextKey === activeCoverageKey) return false;
    activeCoverageKey = nextKey;
    const rangeExpr = glslFloat(logRange);
    const outsideExpr = glslFloat(outsideClass);
    const packCoverageDepth = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        'vec3( 1.0 - fragCoordZ ), opacity',
        `packDepthToRGB( log2( 1.0 + 1.0 / gl_FragCoord.w ) / ${rangeExpr} ), opacity`,
      );
    };
    coverageUnclippedMaterial.onBeforeCompile = packCoverageDepth;
    coverageNearestMaterial.onBeforeCompile = shader => {
      packCoverageDepth(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      float coverageClass = 1.0;
      #if NUM_CLIPPING_PLANES > 0
        for (int i = 0; i < NUM_CLIPPING_PLANES; ++i) {
          vec4 plane = clippingPlanes[i];
          if (dot(vClipPosition, plane.xyz) > plane.w) {
            coverageClass = ${outsideExpr};
            break;
          }
        }
      #endif
    `).replace(`/ ${rangeExpr} ), opacity`, `/ ${rangeExpr} ), coverageClass`);
    };
    coverageUnclippedMaterial.needsUpdate = true;
    coverageNearestMaterial.needsUpdate = true;
    return true;
  }
  configureCoverageMaterials();
  const depthCoverage = createDepthCoverage(renderer);
  const positionA = new THREE.Vector3(), positionB = new THREE.Vector3();
  let activeId;
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  let owner = null, loading = false, disposed = false;

  function clampTargetScale(scale) {
    const min = hostConfig.minTargetScale ?? MIN_TARGET_SCALE;
    const max = hostConfig.maxTargetScale ?? MAX_TARGET_SCALE;
    return Number.isFinite(scale) ? Math.min(max, Math.max(min, scale)) : max;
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

  // Opt in only when a single perspective camera writes the final colour's material depth
  // and the adapter's visual envelope allows all authored solid surfaces.
  function usesColorDepth(world) {
    return world.instance?.coverageFromDepth === true
      && world.manifest.plot?.materialShape === null && !world.manifest.plot?.hardClip;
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

  function createCoverageMask(scale = 1, depthBuffer = true) {
    const size = scaledBufferSize(scale);
    const target = new THREE.WebGLRenderTarget(size.width, size.height, {
      type: THREE.UnsignedByteType, depthBuffer, stencilBuffer: false,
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
    target.userData.renderScale = size.scale;
    return target;
  }

  function outputOf(world, ordinal, scale = 1) {
    while (world.outputs.length <= ordinal) world.outputs.push(createOutput(world, scale));
    const output = fitTargetScale(world.outputs[ordinal], scale);
    // Film adapters already depth-test geometry in their private scene pass.
    // The final fullscreen grade only writes colour. Drop the redundant attachment
    // once the adapter declares this, including on an output allocated at startup.
    if (world.instance?.colorOnlyOutput && output.depthBuffer && !output.stencilBuffer
      && !output.depthTexture && !usesColorDepth(world)) {
      output.dispose();
      output.depthBuffer = false;
    }
    // The initial output may already have been allocated during adapter warm-up,
    // before the instance could declare its coverage contract.
    if (usesColorDepth(world) && !output.depthTexture) {
      output.dispose();
      output.depthTexture = new THREE.DepthTexture(output.width, output.height,
        output.stencilBuffer ? THREE.UnsignedInt248Type : THREE.UnsignedIntType);
      output.depthTexture.format = output.stencilBuffer ? THREE.DepthStencilFormat : THREE.DepthFormat;
      output.depthTexture.name = `material-depth:${world.id}`;
    }
    return output;
  }

  function coverageMaskOf(world, ordinal, scale, needsDepth) {
    while (world.coverageMasks.length <= ordinal) world.coverageMasks.push(createCoverageMask(scale, needsDepth));
    const target = world.coverageMasks[ordinal];
    // A fullscreen encoder only needs colour. Promote once if a later fallback needs depth.
    if (needsDepth && !target.depthBuffer) {
      target.dispose();
      target.depthBuffer = true;
    }
    return fitTargetScale(target, scale);
  }

  const quaternionBuffer = new THREE.Quaternion(), eulerBuffer = new THREE.Euler();

  function cameraUsesPlayerPose(world, camera) {
    if (!camera?.isPerspectiveCamera || camera.fov === 90 || world.adoption?.relativeCameras?.has(camera)) return false;
    if (camera === world.camera) return true;
    camera.updateMatrixWorld(true); world.camera.updateMatrixWorld(true);
    const epsSq = hostConfig.cameraMatchEpsilonSq ?? CAMERA_MATCH_EPSILON_SQ;
    return camera.getWorldPosition(positionA).distanceToSquared(world.camera.getWorldPosition(positionB)) < epsSq;
  }

  function matchesDepthView(camera, player) {
    if (camera === player) return true;
    // Position alone admits mirrors and off-axis passes. Compare the two cameras'
    // bases and screen rays, allowing the film to choose its own near/far range.
    const a = camera.matrixWorld.elements, b = player.matrixWorld.elements;
    for (let i = 0; i < 11; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false;
    const p = camera.projectionMatrix.elements, q = player.projectionMatrix.elements;
    return Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[5] - q[5]) < 1e-6
      && Math.abs(p[8] - q[8]) < 1e-6 && Math.abs(p[9] - q[9]) < 1e-6;
  }

  function recordCoveragePass(world, scene, camera) {
    if (!world.drawing || !cameraUsesPlayerPose(world, camera)) return;
    world.coveragePasses.set(scene, camera);
    // Opt-in only. A post-processing adapter identifies its actual perspective pass, whose
    // depth survives until the end of this draw. Never borrow a mirror, shadow or AO target.
    const pass = world.instance.coverageDepthPass;
    if ((pass === scene || pass === true) && !scene.overrideMaterial) {
      world.depthSource = null;
      const target = renderer.getRenderTarget();
      if (target?.depthTexture && target.width >= world.outputCurrent.width && target.height >= world.outputCurrent.height
        && !target.scissorTest && target.viewport.x === 0 && target.viewport.y === 0
        && target.viewport.z === target.width && target.viewport.w === target.height
        && matchesDepthView(camera, world.camera) && world.coveragePlanes.length <= MAX_DEPTH_PLANES) {
        world.depthSource = { texture: target.depthTexture, camera };
      }
    }
  }

  function hideCoverageExclusions(world, scene, transmissionCache, coverageRadiusMeters = 0) {
    // Replacement/proxy coverage scenes are not necessarily part of the colour render that just ran.
    // Their transforms can therefore still be at identity when radius-based detail culling reads them.
    if (coverageRadiusMeters > 0 && !world.coveragePasses.has(scene)) scene.updateMatrixWorld(true);
    const hidden = [];
    const unitsPerMeter = world.manifest.plot?.frame?.unitsPerMeter ?? world.manifest.unitsPerMeter ?? 1;
    const hide = object => {
      if (object?.visible) {
        hidden.push(object);
        object.visible = false;
      }
    };
    const excludeMaterial = material => material.side === THREE.BackSide
      || (material.alphaTest ?? 0) > 0 || isDecorative(material);
    const isDecorative = material => !(material.transmission > 0 || transmissionCache.has(material))
      && (material.transparent || material.depthWrite === false || material.depthTest === false);
    const includeGlass = material => {
      // three.js omits its transmission list under an override. Restore after all passes.
      if (material?.transmission > 0 && !transmissionCache.has(material)) {
        transmissionCache.set(material, material.transmission);
        material.transmission = 0;
      }
    };
    scene.traverseVisible(object => {
      if (object.userData?.coverageExclude) hide(object);
      // Particles, lines, sprites and ordinary transparent decorative surfaces cannot be represented
      // truthfully by a binary depth mask. Treating them as opaque makes rain or spray punch
      // neighbour-shaped holes into the composite; omitting them is the smaller semantic error.
      if (object.isPoints || object.isLine || object.isSprite) hide(object);
      if (!object.isMesh) return;
      // Attribute-driven GPU instances (e.g. ballistic debris) have no instanceMatrix.
      // The generic override draws every instance at its untransformed position, generating
      // fictitious occluders. Such geometry requires an adapter coverage proxy.
      if (object.geometry?.isInstancedBufferGeometry && !object.isInstancedMesh) return hide(object);
      const material = object.material;
      if (Array.isArray(material)) {
        const materials = material.filter(Boolean);
        if (materials.length && (materials.every(m => m.side === THREE.BackSide)
          || materials.every(isDecorative) || materials.every(m => m.alphaTest > 0))) hide(object);
        for (const m of materials) includeGlass(m);
      } else if (material) {
        if (excludeMaterial(material)) hide(object);
        includeGlass(material);
      }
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
        // An instance's base geometry does not bound its transformed copies.
        if (!object.isInstancedMesh && radiusMeters < coverageRadiusMeters) hide(object);
      }
    });
    const exclusions = world.instance?.coverageExclude ?? [];
    for (const object of [exclusions].flat(Infinity)) if (object?.isObject3D) hide(object);
    return hidden;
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

  function renderCoveragePass(world, entries, material, clippingPlanes, hiddenCache, transmissionCache, coverageRadiusMeters = 0) {
    const clippingPrevious = renderer.clippingPlanes;
    renderer.clippingPlanes = clippingPlanes;
    try {
      for (const [scene, camera] of entries) {
        const materialPrevious = scene.overrideMaterial, backgroundPrevious = scene.background;
        let hidden = hiddenCache.get(scene);
        if (!hidden) {
          hidden = hideCoverageExclusions(world, scene, transmissionCache, coverageRadiusMeters);
          hiddenCache.set(scene, hidden);
        }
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

  function coverageBackdrops(world) {
    return (world.instance?.coverageBackdrops ?? []).filter(layer => layer?.scene?.isScene);
  }

  /** Analytic or displaced celestial coverage, authored in the same camera frame as colour. */
  function renderCoverageBackdrops(world, coverageClass) {
    const previous = renderer.clippingPlanes;
    const layers = coverageBackdrops(world);
    renderer.clippingPlanes = [];
    try {
      for (const layer of layers) {
        // An empty pixel would leak the planet's colour into the sky fade after crossing.
        // Use the existing exterior class for a neighbour, retaining the real depth.
        if (layer.coverageClass) layer.coverageClass.value = coverageClass;
        layer.sync?.();
        renderer.render(layer.scene, layer.camera ?? world.camera);
      }
      // Background materials encode actual distance but may use a different device-depth
      // projection. The original film draws all ordinary foreground after its backdrop.
      if (layers.length) renderer.clear(false, true, false);
    } finally {
      renderer.clippingPlanes = previous;
    }
  }

  function captureCoverage(world, ordinal, scale, coverageRadiusMeters, isNeighbor) {
    const previous = world.coverageMasks[ordinal];
    if (previous) previous.userData.valid = false;
    // A tighter neighbour mask never clips the colour pass or changes the occupied closure.
    const { hardClip, impostorClip } = world.manifest.plot ?? {};
    const planes = isNeighbor && impostorClip ? world.traversalPlanes : world.coveragePlanes;
    const outsideClass = hostConfig.outsideCoverageClass ?? COVERAGE_CLIP_ALPHA;
    const source = planes.length > MAX_DEPTH_PLANES ? null : usesColorDepth(world)
      ? { texture: world.outputs[ordinal].depthTexture, camera: world.camera } : world.depthSource;
    const entries = source ? null : coverageEntries(world);
    const hasBackdrop = coverageBackdrops(world).length > 0;
    if (!source && !entries.length && !hasBackdrop) return null;
    const target = coverageMaskOf(world, ordinal, scale, !source || hasBackdrop);
    const targetPrevious = renderer.getRenderTarget(), autoClearPrevious = renderer.autoClear;
    const colorPrevious = renderer.getClearColor(new THREE.Color()), alphaPrevious = renderer.getClearAlpha();
    const shadows = renderer.shadowMap;
    const autoShadow = shadows.autoUpdate, shadowDirty = shadows.needsUpdate;
    try {
      shadows.autoUpdate = shadows.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      renderer.autoClear = false;
      if (hasBackdrop) renderCoverageBackdrops(world, isNeighbor ? outsideClass : 1);
      if (source) {
        depthCoverage.draw(source.texture, source.camera, compositorConfig.coverageLogRange ?? COVERAGE_LOG_RANGE,
          hardClip ? [] : planes, outsideClass);
      } else {
        const hiddenCache = new Map(), transmissionCache = new Map();
        try {
          const material = hardClip || !planes.length ? coverageUnclippedMaterial : coverageNearestMaterial;
          renderCoveragePass(world, entries, material, hardClip ? world.traversalPlanes : planes,
            hiddenCache, transmissionCache, coverageRadiusMeters);
        } finally {
          for (const hidden of hiddenCache.values()) for (const object of hidden) object.visible = true;
          for (const [material, transmission] of transmissionCache) material.transmission = transmission;
        }
      }
    } catch (error) {
      log('warn', `"${world.id}" coverage mask skipped:`, error);
      // A partially rasterized mask is worse than no mask: alpha zero reads as valid sky and can
      // ghost neighbours through solid architecture. Keep the allocation invalid, rather than
      // shifting a different cell's mask into this ordinal, so the next frame can retry.
      return null;
    } finally {
      shadows.autoUpdate = autoShadow; shadows.needsUpdate = shadowDirty;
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
    const relative = adoption.relativeCameras?.has(camera);
    if (!relative && (!adoption.anchor || (!world.drawing && world.status !== 'ready'))) {
      camera.updateMatrixWorld(true);
      const position = camera.getWorldPosition(new THREE.Vector3());
      eulerBuffer.setFromQuaternion(camera.getWorldQuaternion(quaternionBuffer), 'YXZ');
      adoption.anchor = { x: position.x, y: position.y, z: position.z, heading: eulerBuffer.y };
    }
    if (!world.drawing) return;
    const source = world.camera;
    if (!relative) camera.position.copy(source.position);
    camera.quaternion.copy(source.quaternion);
    if (camera.parent) {
      camera.parent.updateMatrixWorld(true);
      if (!relative) camera.parent.worldToLocal(camera.position);
      camera.quaternion.premultiply(camera.parent.getWorldQuaternion(quaternionBuffer).invert());
    }
    camera.fov = source.fov; camera.aspect = source.aspect;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }

  function takeOwnership(world) {
    if (owner) suspendWorldFrame(renderer, owner.state);
    owner = world;
    if (world.manifest?.plot?.hardClip) world.state.properties.clippingPlanes = world.traversalPlanes;
    beginWorldFrame(renderer, world.state, world.outputCurrent ?? outputOf(world, 0));
  }

  let playerShadow;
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
      renderScene: (scene, camera) => {
        if (target !== world || !world.drawing || !world.playerShadow || !scene.isScene
          || scene.overrideMaterial || !cameraUsesPlayerPose(world, camera)) return renderer.render(scene, camera);
        const shadow = playerShadow ??= createPlayerShadow();
        if (!shadow.configure(world.playerShadow, world.instance)) return renderer.render(scene, camera);
        scene.add(shadow.mesh);
        try { return renderer.render(scene, camera); }
        finally { shadow.mesh.removeFromParent(); }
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
    const planesFor = shape => (shape ? clippingPlaneSpecs(shape) : [])
      .map(spec => new THREE.Plane(new THREE.Vector3(...spec.normal), spec.constant));
    const traversalPlanes = planesFor(manifest.plot?.shape);
    const coveragePlanes = manifest.plot?.materialShape === null ? []
      : planesFor(manifest.plot?.materialShape ?? manifest.plot?.shape);
    const world = {
      id: manifest.id, manifest, status: 'idle', error: null, instance: null, reveal: 0, loadMs: 0,
      roots: new Set(), targets: new Set(), passes: [], preview: null,
      coveragePasses: new Map(), coverageMasks: [], coveragePlanes, traversalPlanes, assetPrefetch: null,
      state: createWorldRendererState(), outputs: [], outputCurrent: null,
      camera: new THREE.PerspectiveCamera(
        hostConfig.defaultCameraFov ?? DEFAULT_CAMERA_FOV,
        1,
        hostConfig.defaultCameraNear ?? DEFAULT_CAMERA_NEAR,
        hostConfig.defaultCameraFar ?? DEFAULT_CAMERA_FAR,
      ),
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
        followCameras: ({ relativeCameras = [] } = {}) => {
          world.adoption = { anchor: null, relativeCameras: new Set(relativeCameras) };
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
      for (const layer of coverageBackdrops(world)) world.roots.add(layer.scene);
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
        world.warmProgress = 0;
        await warmPasses(world.renderer, world.passes, () => !signal.aborted, nextFrame,
          progress => { world.warmProgress = progress; });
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
      world.warmProgress = undefined;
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
      const limit = hostConfig.snapshotLimit ?? SNAPSHOT_LIMIT;
      if (limit > 0) {
        world.preview = snapshot(world.outputs[0]);
        previews.add(world);
        while (previews.size > limit) dropPreview(previews.values().next().value);
      }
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
    world.depthSource = null;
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
    const maxSamples = hostConfig.msaaSamples ?? MSAA_SAMPLES;
    const next = Math.max(0, Math.min(maxSamples, Math.floor(samples)));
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
    world.depthSource = null;
    world.coveragePasses.clear();
    world.drawing = true;
    world.playerShadow = frame.playerShadow;
    const colorStarted = performance.now();
    takeOwnership(world);
    try {
      const output = world.outputCurrent;
      if (world.renderWidth !== output.width || world.renderHeight !== output.height) {
        instance.resize?.(output.width, output.height);
        world.renderWidth = output.width; world.renderHeight = output.height;
      }
      if (instance.frame) instance.frame({ ...frame, ordinal, camera, renderer: world.renderer });
      else if (world.state.animationLoop) world.state.animationLoop(frame.time * 1000);
      else world.renderer.render(instance.scene, camera);
    } catch (error) {
      world.status = 'failed'; world.error = error;
      log('error', `"${world.id}" threw while drawing and was switched off:`, error);
      onStatus(world);
      return null;
    } finally {
      world.outputCurrent = null; world.drawing = false; world.playerShadow = null;
    }
    world.drawn = true;
    world.lastColorMsByOrdinal ??= [];
    world.lastCoverageMsByOrdinal ??= [];
    world.lastColorMsByOrdinal[ordinal] = performance.now() - colorStarted;
    if (frame.captureCoverage ?? frame.captureForeground) {
      const coverageStarted = performance.now();
      const scale = frame.coverageScale ?? renderScale, radius = frame.coverageRadiusMeters ?? 0;
      // Only adapters with immutable occluders may reuse a mask at an identical pose.
      const mask = world.coverageMasks[ordinal];
      const key = instance.staticCoverage ? [pose.x, pose.y, pose.z, pose.pitch, pose.heading, pose.fov,
        camera.aspect, sizeBuffer.x, sizeBuffer.y, scale, radius, frame.qualityTier, !!frame.isNeighbor, activeCoverageKey].join('|') : null;
      if (!key || !mask?.userData.valid || mask.userData.poseKey !== key) {
        if (captureCoverage(world, ordinal, scale, radius, frame.isNeighbor)) world.coverageMasks[ordinal].userData.poseKey = key;
      }
      world.lastCoverageMsByOrdinal[ordinal] = performance.now() - coverageStarted;
    } else {
      world.lastCoverageMsByOrdinal[ordinal] = 0;
    }
    return world.outputs[ordinal].texture;
  }

  // Snapshot the occupied view before a repeated atlas tile can replace its camera.
  // The compositor overwrites the drawing buffer later in this same frame.
  function captureWireframe(world, canvas, pose) {
    let entries = world.coveragePasses;
    if (pose) {
      // Opening shots can use a completely different pose. Keep the adapter's
      // camera untouched while shaders compile and project from the spawn point.
      entries = new Map();
      for (const { scene, camera } of world.passes) {
        if (!scene.isScene || !camera.isPerspectiveCamera || camera.fov === 90
          || world.adoption?.relativeCameras?.has(camera) || entries.has(scene)) continue;
        const view = new THREE.PerspectiveCamera(pose.fov,
          renderer.domElement.width / renderer.domElement.height, camera.near, camera.far);
        view.position.set(pose.x, pose.y, pose.z);
        view.rotation.set(pose.pitch, pose.heading, 0, 'YXZ');
        view.layers.mask = camera.layers.mask;
        entries.set(scene, view);
      }
    }
    if (!entries.size) return false;
    const depth = new THREE.MeshBasicMaterial({
      colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    const lines = new THREE.MeshBasicMaterial({ wireframe: true, fog: false, toneMapped: false });
    const hidden = new Map(), transmissions = new Map();
    const target = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    const shadows = renderer.shadowMap;
    const autoShadow = shadows.autoUpdate, dirty = shadows.needsUpdate;
    try {
      shadows.autoUpdate = shadows.needsUpdate = false;
      renderer.setRenderTarget(null);
      renderer.autoClear = false;
      renderer.setClearColor(0, 1);
      renderer.clear();
      for (const material of [depth, lines]) {
        renderCoveragePass(world, entries, material, world.traversalPlanes, hidden, transmissions);
      }
      const source = renderer.domElement;
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.getContext('2d').drawImage(source, 0, 0);
      return true;
    } finally {
      for (const objects of hidden.values()) for (const object of objects) object.visible = true;
      for (const [material, value] of transmissions) material.transmission = value;
      shadows.autoUpdate = autoShadow;
      shadows.needsUpdate = dirty;
      renderer.autoClear = autoClear;
      renderer.setClearColor(color, alpha);
      renderer.setRenderTarget(target);
      depth.dispose();
      lines.dispose();
    }
  }

  function coverageMask(world, ordinal = 0) {
    const target = world.coverageMasks[ordinal];
    return target?.userData.valid ? target.texture : null;
  }

  // Reuse the scenes observed in the live colour pass, including adopted film
  // cameras. Never advance a world's animation or overwrite its live target.
  async function captureMiniature(world, size = hostConfig.captureMiniatureSize ?? CAPTURE_MINIATURE_SIZE) {
    const scenes = [...world.coveragePasses.keys()];
    if (!scenes.length && world.instance?.scene) scenes.push(world.instance.scene);
    if (!scenes.length) return null;
    const { plot } = world.manifest;
    const { span, pose } = miniatureView(plot);
    const { center: origin, unitsPerMeter, yaw } = plot.frame;
    const center = toWorldFrame({ origin, unitsPerMeter, yaw }, pose, 0);
    const extent = span * unitsPerMeter;
    const half = extent / 2;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, extent * 4);
    camera.rotation.set(pose.pitch, center.heading, 0, 'YXZ');
    const datum = world.instance?.groundDatum ?? world.adoption?.anchor?.y ?? 0;
    camera.position.set(center.x, datum, center.z);
    camera.translateZ(extent * 2);
    const target = new THREE.WebGLRenderTarget(size, size, { internalFormat: 'RGBA8' });
    target.isXRRenderTarget = true;
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const pixels = new Uint8Array(size * size * 4);
    try {
      let read;
      try {
        beginWorldFrame(renderer, world.state, target);
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
        renderer.clippingPlanes = world.traversalPlanes;
        renderer.autoClear = false;
        renderer.setClearColor(0, 0);
        renderer.clear();
        // Sky meshes and distance fog are authored for a ground-level camera.
        // From overhead they can hide the entire map. Use the same exclusions
        // as the architectural wireframe pass and restore every authored value.
        const hidden = new Map(), transmissions = new Map();
        const fogs = new Map(scenes.map(scene => [scene, scene.fog]));
        try {
          for (const scene of scenes) scene.fog = null;
          renderCoveragePass(world, scenes.map(scene => [scene, camera]), null,
            world.traversalPlanes, hidden, transmissions);
        } finally {
          for (const [scene, fog] of fogs) scene.fog = fog;
          for (const objects of hidden.values()) for (const object of objects) object.visible = true;
          for (const [material, value] of transmissions) material.transmission = value;
        }
        read = renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels);
      } finally { releaseRenderer(); }
      await read;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const image = new ImageData(size, size);
      for (let y = 0; y < size; y++) {
        const start = (size - y - 1) * size * 4;
        image.data.set(pixels.subarray(start, start + size * 4), y * size * 4);
      }
      canvas.getContext('2d').putImageData(image, 0, 0);
      return canvas;
    } finally { target.dispose(); }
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
        const plotPortal = world.manifest.plot?.portal ?? {};
        const revealSeconds = plotPortal.revealSeconds ?? portalConfig.revealSeconds ?? REVEAL_SECONDS;
        world.reveal = Math.min(1, world.reveal + dt / revealSeconds);
        if (world.reveal === 1 && world.preview) dropPreview(world);
      }
    }
  }

  function dispose() {
    disposed = true; queue.length = 0;
    release([]);
    for (const world of previews) dropPreview(world);
    coverageNearestMaterial.dispose();
    coverageUnclippedMaterial.dispose();
    depthCoverage.dispose();
    playerShadow?.dispose();
  }

  return {
    worlds, request, release, prefetch, draw, captureWireframe, coverageMask, captureMiniature, releaseRenderer, resize, tick, dispose, setMsaaSamples,
    reconfigureCoverage: configureCoverageMaterials,
    // Deprecated compatibility alias for the first portal-mask implementation.
    foregroundMask: coverageMask,
  };
}
