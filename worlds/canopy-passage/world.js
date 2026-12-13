// Canopy Passage by shubhu121 (MIT), https://github.com/shubhu121/canopy-passage
// upstream/src is the original source, unmodified. This file replaces upstream/src/main.js: it
// assembles the same scene with the host's renderer and camera instead of creating its own.
import * as THREE from 'three';
import { buildTerrain } from './upstream/src/world/terrain.js';
import { buildFloorDetail, buildFloatingLeaves } from './upstream/src/world/floor-detail.js';
import { buildCliff } from './upstream/src/world/cliff.js';
import { buildTrees } from './upstream/src/world/trees.js';
import { buildCrowns } from './upstream/src/world/crowns.js';
import { buildEpiphytes } from './upstream/src/world/epiphytes.js';
import { buildFauna } from './upstream/src/world/fauna.js';
import { buildUnderstory } from './upstream/src/world/understory.js';
import { buildDeadwood } from './upstream/src/world/deadwood.js';
import { createAtmosphere } from './upstream/src/atmosphere/pipeline.js';
import { buildRuins } from './upstream/src/world/ruins.js';
import { buildRuinPlants } from './upstream/src/world/ruin-plants.js';
import { buildReliefs } from './upstream/src/world/reliefs.js';
import { shadeMasonry } from './upstream/src/world/stone-occlusion.js';
import { buildWaterfall } from './upstream/src/world/waterfall.js';
import { buildPool } from './upstream/src/world/pool.js';
import { buildSpray } from './upstream/src/world/spray.js';
import { buildRavinePlants } from './upstream/src/world/ravine-plants.js';
import { createSceneDetail } from './upstream/src/world/scene-detail.js';

const TRAIL_LENGTH = 96;

export async function create({ renderer, camera, breathe, disposeScene }) {
  const economy = false, nightAmount = { value: 0 };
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
