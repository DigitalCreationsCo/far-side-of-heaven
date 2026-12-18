import { specializeFire } from './fire-sampling.js';
import { createBattleVisibility } from './visibility.js';
import { indexRepeatedVertices } from '../../src/index-instances.js';
// Frozen Battle by Zach Miller (millZach), MIT. upstream/film/src is the original procedural film
// source, unmodified. This adapter keeps the battle clock essentially frozen and lets the player
// drift through the wreck at first-person scale. pipeline-local.js and world-local.js are
// adapter-owned derivatives that add resize/dispose contracts and time-sliced construction.
import * as THREE from 'three';
import { createCelestialCoverage } from '../../src/celestial-coverage.js';

const OPENING_FILM_TIME = 16.5;
const PLOT_CENTER = [0, 0], PLOT_YAW = 0.6837093116343711, PLOT_RADIUS = 420;

// Space is unbounded upstream. This circle is the adapter's human-scale plot around the opening
// camera inside the frozen wreck; ships and fire intentionally continue far beyond it.
export const boundary = {
  floor: 1,
  plot: { center: PLOT_CENTER, yaw: PLOT_YAW },
  shape: { type: 'circle', center: PLOT_CENTER, radius: PLOT_RADIUS },
  materialShape: 'unbounded',
};

// Frozen Battle is entirely procedural: there are no byte assets for the outer preload ring.
export const preload = [];

// Keep the authored eight-pixel rounding for capped film buffers. Otherwise the
// geometry pass and the compositor share the exact pixel grid, even at odd sizes.
function filmSize(value, scale) {
  return scale === 1 ? value : Math.round(value * scale / 8) * 8;
}

function qualityTierName(tier) {
  return typeof tier === 'string' ? tier : tier?.name ?? 'high';
}

export async function create({ renderer, camera, breathe, disposeScene, followCameras, quality: hostQuality }) {
  const [
    { createFrozenPipeline },
    { makeFrozenWorld },
    { cameraAt, T_FREEZE },
    { freezeStaticMeshes, applyStaticDetailLevel },
    { prepareBallisticDebrisLod, applyBallisticDebrisDensity },
  ] = await Promise.all([
    import('./pipeline-local.js'),
    import('./world-local.js'),
    import('./upstream/film/src/timeline.js'),
    import('./static-batch.js'),
    import('./debris-lod.js'),
  ]);

  const constructionTier = qualityTierName(hostQuality);
  const mobile = matchMedia('(pointer: coarse)').matches;
  const economy = mobile || constructionTier === 'low' || constructionTier === 'critical';
  const critical = constructionTier === 'critical';

  renderer.autoClear = false;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // The film pipeline is intentionally a resolution-critical effect chain. Cap its intermediate
  // buffers rather than following very large desktop windows; the host's output scaling still
  // controls the final composite cost independently.
  const outputSize = renderer.getDrawingBufferSize(new THREE.Vector2());
  const internalCap = critical ? 560 : economy ? 820 : mobile ? 1120 : 1440;
  const internalScale = Math.min(1, internalCap / Math.max(1, outputSize.x));
  const internalWidth = Math.max(320, filmSize(outputSize.x, internalScale));
  const internalHeight = Math.max(180, filmSize(outputSize.y, internalScale));
  const pipeline = createFrozenPipeline(renderer, internalWidth, internalHeight, {
    msaa: critical || economy ? 0 : 2,
  });

  const world = await makeFrozenWorld(renderer, {
    shared: pipeline.shared,
    shadowSize: critical ? 768 : economy ? 1024 : 2048,
    planetSize: critical ? 512 : economy ? 768 : 1024,
    breathe,
  });
  world.focus.center.set(0, 0, 0);
  world.focus.radius = 170;
  world.update(T_FREEZE);
  // The held instant never activates unused gun lamps. Keep every light with nonzero energy.
  for (const light of world.scene.children) {
    if (light.isPointLight && light.intensity === 0) light.visible = false;
  }
  // Keep the upstream sky pass: drawn first with no depth test or writes so every hull
  // overdraws it. A late EqualDepth pass at clip.w flickers where far-field depth rounds
  // to the cleared value (near 0.5 / far 30000 leaves almost no precision at distance).
  const skyMesh = world.sky.mesh;
  skyMesh.renderOrder = -1000;
  skyMesh.frustumCulled = false;
  skyMesh.material.depthTest = false;
  skyMesh.material.depthWrite = false;
  skyMesh.material.depthFunc = THREE.LessEqualDepth;
  skyMesh.material.vertexShader = `
    varying vec3 vD;
    void main() {
      vD = position;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    }`;
  skyMesh.material.needsUpdate = true;
  specializeFire(world.fire.booms);
  for (const boom of world.fire.booms) boom.mesh.frustumCulled = true;

  // Offline film construction emits thousands of small mesh/instanced buckets. The held instant is
  // static, so bake ordinary ship/fleet transforms once and collapse exact geometry/material matches.
  // Ballistic debris remains GPU-instanced because its positions are shader-generated; its density is
  // quality-scaled separately. This is the difference between a cinematic scene graph and realtime.
  prepareBallisticDebrisLod(world.debris.group, T_FREEZE);
  applyBallisticDebrisDensity(world.debris.group, constructionTier);

  const staticRoots = new Set(world.staticRoots);
  const staticBatch = await freezeStaticMeshes(world.scene, {
    include: object => {
      for (let current = object; current; current = current.parent) {
        if (staticRoots.has(current)) return true;
      }
      return false;
    },
    breathe,
    cellSize: 384,
    lod: { center: PLOT_CENTER, radius: PLOT_RADIUS, focalPixels: 700 },
  });
  indexRepeatedVertices(staticBatch.group);
  indexRepeatedVertices(world.debris.group);
  await breathe();
  applyStaticDetailLevel(staticBatch.group, constructionTier);
  console.debug('[frozen-battle] static scene baked', staticBatch.stats);

  // Record the authored opening camera as the plot anchor and warm the real pass sequence. During
  // regular frames the view callback below is host-camera based, so the shared depth/volume uniforms
  // are already correct before the host's camera adoption runs.
  followCameras();
  const opening = cameraAt(OPENING_FILM_TIME);
  pipeline.render(world, () => ({ ...opening, aperture: 0, exposure: 1, bloom: 0.6 }), {
    samples: 1,
    time: OPENING_FILM_TIME,
  });

  const forward = new THREE.Vector3(), aim = new THREE.Vector3();
  let liveTier = constructionTier;
  let shadowsFrozen = false;
  let cachedView;
  const visibility = createBattleVisibility(staticBatch.group, world.debris.group, T_FREEZE);
  world.scene.onBeforeRender = (r, scene, drawCamera) => {
    // Offscreen casters still matter whenever the sun map is rebuilt.
    visibility.select(drawCamera, r.shadowMap.autoUpdate || r.shadowMap.needsUpdate);
  };
  world.scene.onAfterRender = visibility.restoreCounts;

  function hostView() {
    camera.getWorldDirection(forward);
    aim.copy(camera.position).addScaledVector(forward, 90);
    return {
      pos: camera.position,
      aim,
      fov: camera.fov,
      roll: 0,
      aperture: 0,
      exposure: 1,
      bloom: 0.6,
    };
  }

  // The ringed planet is ray-traced in the sky shader, not a mesh. Give its actual
  // sphere and ring intersections a coverage layer rather than marking the sky box solid.
  const sky = world.sky.uniforms;
  const celestial = createCelestialCoverage({
    center: sky.uCenter.value, radius: sky.uRadius.value,
    ring: { axis: sky.uAxis.value, inner: 1.24, outer: 2.36,
      texture: sky.uRing.value, pixelAngle: sky.uPixel },
  });
  return {
    scene: world.scene,
    colorOnlyOutput: true,
    coverageDepthPass: world.scene,
    coverageScene: world.scene,
    staticCoverage: true,
    staticImpostor: false,
    coverageBackdrops: [{ scene: celestial.scene, camera: pipeline.camera, coverageClass: celestial.coverageClass }],
    coverageExclude: [world.sky.mesh],
    resize(width, height) {
      const cap = liveTier === 'critical' ? 560 : liveTier === 'low' ? 820 : liveTier === 'balanced' ? 1120 : 1440;
      const scale = Math.min(1, cap / Math.max(1, width));
      const nextWidth = Math.max(320, filmSize(width, scale));
      const nextHeight = Math.max(180, filmSize(height, scale));
      // At full scale match the output grid exactly so an unaligned width cannot
      // force a second geometry pass. Retain the resize deadband above the cap.
      if ((scale === 1 && (pipeline.width !== nextWidth || pipeline.height !== nextHeight))
        || Math.abs(nextWidth - pipeline.width) / pipeline.width > 0.08
        || Math.abs(nextHeight - pipeline.height) / pipeline.height > 0.08) {
        cachedView = null;
        pipeline.resize(nextWidth, nextHeight);
      }
    },
    frame({ time, qualityTier, ordinal, captureCoverage, isNeighbor, playerShadow }) {
      const tier = qualityTierName(qualityTier ?? liveTier);
      // Every pass up to grading is deterministic for this held instant. The pipeline
      // is shared between cells, so only its most recent view can be reused.
      const view = [ordinal, tier, camera.fov, camera.aspect, ...camera.matrixWorld.elements,
        !!captureCoverage, !!isNeighbor, playerShadow?.clearance, playerShadow?.floor].join('|');
      if (view === cachedView) {
        pipeline.present(time);
        return;
      }
      cachedView = null;
      // The battle is intentionally held at one exact instant. Camera-dependent fire sorting and
      // depth uniforms are refreshed in prepare(); ship positions and battle events do not advance.
      if (liveTier !== tier) {
        liveTier = tier;
        applyStaticDetailLevel(staticBatch.group, liveTier);
        applyBallisticDebrisDensity(world.debris.group, liveTier);
      }
      const rasterQuality = {
        critical: { aoSamples: 0, volumeSteps: 16 },
        low: { aoSamples: 6, volumeSteps: 24 },
        balanced: { aoSamples: 10, volumeSteps: 32 },
        high: { aoSamples: 14, volumeSteps: 40 },
      }[liveTier] ?? { aoSamples: 14, volumeSteps: 40 };
      pipeline.render(world, hostView, { samples: 1, time, ...rasterQuality });
      cachedView = view;
      if (!shadowsFrozen) {
        // Upstream re-renders a full shadow pass every film sample because the sun is jittered for
        // soft shadows. Interactive samples=1 does not use that jitter, and the held battle pose is
        // static within centimetres. Keep the first baked map instead of doubling every fleet draw.
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
        shadowsFrozen = true;
      }
    },
    dispose() {
      pipeline.dispose();
      world.planetTarget?.dispose();
      world.environmentTarget?.dispose();
      disposeScene(world.scene);
      disposeScene(world.volumes);
      disposeScene(world.fx);
    },
  };
}
