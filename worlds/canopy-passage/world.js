// Canopy Passage by shubhu121 (MIT), https://github.com/shubhu121/canopy-passage
// upstream/src is the original source, unmodified. This file replaces upstream/src/main.js: it
// assembles the same scene with the host's renderer and camera instead of creating its own.
import * as THREE from 'three';

const TRAIL_LENGTH = 96;

// Terrain and trail extents in upstream scene units. The plot centre comes from world.json.
export const boundary = {
  floor: 0,
  shape: { type: 'rect', center: [0.5, -64], width: 145, depth: 184, rotation: 0 },
  edgeFadeFraction: 0.1,
  hardClip: true,
};

export async function create({ renderer, camera, breathe, disposeScene, quality: hostQuality }) {
  const [
    { buildTerrain }, { buildFloorDetail, buildFloatingLeaves }, { buildCliff }, { buildTrees },
    { buildCrowns }, { buildEpiphytes }, { buildFauna }, { buildUnderstory }, { buildDeadwood },
    { createAtmosphere }, { buildRuins }, { buildRuinPlants }, { buildReliefs }, { shadeMasonry },
    { buildWaterfall }, { buildPool }, { buildSpray }, { buildRavinePlants }, { createSceneDetail },
  ] = await Promise.all([
    import('./upstream/src/world/terrain.js'),
    import('./upstream/src/world/floor-detail.js'),
    import('./upstream/src/world/cliff.js'),
    import('./upstream/src/world/trees.js'),
    import('./upstream/src/world/crowns.js'),
    import('./upstream/src/world/epiphytes.js'),
    import('./upstream/src/world/fauna.js'),
    import('./upstream/src/world/understory.js'),
    import('./upstream/src/world/deadwood.js'),
    import('./upstream/src/atmosphere/pipeline.js'),
    import('./upstream/src/world/ruins.js'),
    import('./upstream/src/world/ruin-plants.js'),
    import('./upstream/src/world/reliefs.js'),
    import('./upstream/src/world/stone-occlusion.js'),
    import('./upstream/src/world/waterfall.js'),
    import('./upstream/src/world/pool.js'),
    import('./upstream/src/world/spray.js'),
    import('./upstream/src/world/ravine-plants.js'),
    import('./upstream/src/world/scene-detail.js'),
  ]);
  const qualityTier = typeof hostQuality === 'string' ? hostQuality : hostQuality?.name ?? 'high';
  const economy = matchMedia('(pointer: coarse)').matches || ['low', 'critical'].includes(qualityTier);
  const nightAmount = { value: 0 };
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  camera.near = 0.055; camera.far = 180;

  const scene = new THREE.Scene();
  buildTerrain(scene);
  const floor = buildFloorDetail(scene);
  floor.traverse(object => { if (object.isMesh && !object.material.transparent) object.castShadow = true; });
  await breathe();
  const cliff = buildCliff(scene);
  await breathe();
  const forest = buildTrees(scene, economy);
  await breathe();
  const moveCrowns = buildCrowns(scene, forest, economy);
  // Fix white outline on alpha-tested leaves by raising the threshold. The upstream atlas
  // has soft alpha edges that bleed white; a higher alphaTest clips them earlier.
  scene.getObjectByName('Evergreen canopy')?.traverse(object => {
    if (object.isMesh && object.material?.alphaTest) {
      object.material.alphaTest = 0.7;
      if (object.customDepthMaterial) object.customDepthMaterial.alphaTest = 0.7;
    }
  });
  // The crown sprays are cutout cards kept alive by their alpha test, so the host leaves them out of
  // its coverage masks; without a proxy the canopy is "empty sky" and neighbours ghost through it at
  // a portal seam. Each spray is a small volumetric patch rather than a billboard, so mirroring their
  // geometry into an opaque proxy tracks the real canopy closely. Geometry is shared, not copied.
  const coverageProxyScene = new THREE.Scene();
  coverageProxyScene.name = 'Canopy Passage coverage canopy proxies';
  const coverageProxyMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  scene.getObjectByName('Evergreen canopy')?.traverse(object => {
    if (object.isMesh && (object.material?.alphaTest ?? 0) > 0) {
      coverageProxyScene.add(new THREE.Mesh(object.geometry, coverageProxyMaterial));
    }
  });
  await breathe();
  buildEpiphytes(scene, forest);
  buildDeadwood(scene);
  await breathe();
  const understory = buildUnderstory(scene, economy);
  const ravinePlants = buildRavinePlants(scene, cliff, understory);
  await breathe();
  const wildlife = buildFauna(scene, forest);
  const ruins = buildRuins(scene);
  buildReliefs(scene, ruins.reliefSites, ruins.material);
  shadeMasonry(scene, ruins.material);
  buildRuinPlants(scene, ruins.plantSites);
  await breathe();
  const atmosphere = createAtmosphere(renderer, scene, camera, forest, { economy, nightAmount });
  const waterfall = buildWaterfall(scene, atmosphere.daylight.openLight);
  atmosphere.daylight.visibility?.include(waterfall.group);
  atmosphere.setImpact(waterfall.impact);
  await breathe();
  const pool = buildPool(scene, renderer, camera, atmosphere.daylight);
  pool.setImpact(waterfall.impact.x, waterfall.impact.z, waterfall.impactHalfWidth);
  const moveDrift = buildFloatingLeaves(scene, floor);
  const spray = buildSpray(scene, waterfall.impact, understory, atmosphere.daylight);
  const detail = createSceneDetail(scene, economy);
  const sizeBuffer = new THREE.Vector2();
  atmosphere.resize();

  return {
    coverageDepthPass: scene,
    coverageProxies: coverageProxyScene.children.length ? [coverageProxyScene] : undefined,
    groundAt: (x, z) => ruins.floorAt(x, z),
    resize: () => atmosphere.resize(),
    frame({ time, dt }) {
      // Upstream measures progress along the trail as distance toward -z.
      const distanceAlongTrail = THREE.MathUtils.clamp(-camera.position.z, 0, TRAIL_LENGTH);
      const heightPixels = renderer.getDrawingBufferSize(sizeBuffer).y;
      moveCrowns(time);
      understory.update(time, camera);
      wildlife.update(time, dt, camera, nightAmount.value, heightPixels);
      detail.update(camera);
      ravinePlants.visible = distanceAlongTrail > 43;
      waterfall.update(time, camera);
      pool.update(time, camera);
      moveDrift(time, distanceAlongTrail);
      spray.update(time, camera, heightPixels);
      atmosphere.render(time);
    },
    dispose: () => disposeScene(scene),
  };
}
