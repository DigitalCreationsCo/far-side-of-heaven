// Curb-tolerant dual-world Rapier3D walking collider & floor sampler (zero UI coupling).
// Supports either { root, modules } (Mercer modular street) or any arbitrary Three.js Object3D scene root.
import RAPIER from '@dimforge/rapier3d-compat';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { openDoors } from './open-doors.js';

const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };

// Curb step-up clearance lets players and NPCs smoothly cross the 16cm sidewalk curb
// while keeping full body collision against walls, props, pillars, and interiors.
export const CURB_STEP_CLEARANCE = 0.21;
const WALK_SURFACE_PATTERN = /^(road_asphalt|sidewalk_concrete)$/;

const collidable = {
  mod_base_street: /^(road_asphalt|sidewalk_concrete|elevated_steel_overpass|static_buildings_(east|west)|static_street_props|prop_(?:ped|traffic|mailbox|trash_bin|nyc_subway_entrance|bus_shelter_west)|proxy_|tree_west_\d+(?:_north)?_trunk)/,
  mod_convenience_store: /^(shell_walls_floor|storefront_curtain_wall|beverage_chiller_3door|fresh_food_chiller|wall_snack_shelves|center_gondola|checkout_island|coffee_bar_counter)/,
  mod_bank_lobby: /^(bank_(floor_and_shell|marble_floor)|front_facade_wall|glass_storefront|left_wall_front_upper|glass_teller_barrier|teller_counters|colonnade_props|queue_stanchions|emissive_kiosk|emissive_security_red)/,
  mod_afterglow_bar: /^(bar_shell_interior|exterior_facade|exterior_bistro_sets|interior_(bar_counter|booths|jukebox|backbar))/,
};

function hasAncestor(mesh, assembly, pattern) {
  for (let part = mesh; part && part !== assembly; part = part.parent) {
    if (pattern.test(part.name)) return true;
  }
  return false;
}

function isExcluded(mesh, stopAt) {
  for (let part = mesh; part && part !== stopAt; part = part.parent) {
    if (part.userData?.ciwNavigationExcluded) return true;
  }
  return false;
}

function addModuleColliders(groundWorld, obstacleWorld, module) {
  const pattern = collidable[module.id];
  const point = new Vector3();
  module.root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    if (isExcluded(mesh, module.root)) return;
    if (pattern && !hasAncestor(mesh, module.root, pattern)) return;
    const positions = mesh.geometry?.getAttribute('position');
    const index = mesh.geometry?.index;
    if (!positions || (index?.count ?? positions.count) < 3) return;
    const vertices = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).toArray(vertices, i * 3);
    }
    const triangles = index ? Uint32Array.from(index.array) : Uint32Array.from({ length: positions.count }, (_, i) => i);
    groundWorld.createCollider(RAPIER.ColliderDesc.trimesh(vertices, triangles, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    const isStreetGround =
      (module.id === 'mod_base_street' && hasAncestor(mesh, module.root, WALK_SURFACE_PATTERN)) ||
      Boolean(mesh.userData?.ciwStreetGround);
    if (!isStreetGround) {
      obstacleWorld.createCollider(RAPIER.ColliderDesc.trimesh(vertices, triangles, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
    }
  });
}

function normalizeLoadedInput(loaded) {
  if (!loaded) throw new TypeError('createWalking expects a Three.js Object3D or { root, modules }.');
  if (loaded.isObject3D) {
    return {
      root: loaded,
      modules: [{ id: loaded.name || 'scene_root', root: loaded }],
    };
  }
  const modules = Array.isArray(loaded.modules) ? loaded.modules.filter(m => m?.root) : [];
  const root = loaded.root || modules[0]?.root;
  if (!root) throw new TypeError('createWalking requires a valid root Object3D or non-empty modules list.');
  return { root, modules: modules.length ? modules : [{ id: root.name || 'scene_root', root }] };
}

let init;
export async function createWalking(loaded, { thresholdClearance = 0 } = {}) {
  const { root, modules } = normalizeLoadedInput(loaded);
  await (init ??= RAPIER.init());
  const groundWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const obstacleWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  try {
    root.updateWorldMatrix(true, true);
    openDoors(modules);
    root.updateWorldMatrix(true, true);
    for (const module of modules) addModuleColliders(groundWorld, obstacleWorld, module);
    groundWorld.step();
    obstacleWorld.step();
    const shapes = new Map();
    function getCapsule(radius, height) {
      const key = radius + ':' + height;
      let capsule = shapes.get(key);
      if (!capsule) {
        const halfHeight = Math.max(.01, height / 2 - radius);
        capsule = new RAPIER.Capsule(halfHeight, radius);
        shapes.set(key, capsule);
      }
      return capsule;
    }
    function floorAt(x, z, fromY = 0.24, maxToi = 0.68) {
      const hit = groundWorld.castRay(new RAPIER.Ray({ x, y: fromY, z }, DOWN), maxToi, false);
      return hit ? fromY - hit.timeOfImpact : NaN;
    }
    function blocks({ x, y, z }, radius = .28, height = 1.68) {
      const capsule = getCapsule(radius, height - thresholdClearance);
      // Full body collision against all walls, door jambs, counters, pillars, and street props.
      if (obstacleWorld.intersectionWithShape({ x, y: y + (height + thresholdClearance) / 2 + .023, z }, IDENTITY, capsule)) {
        return true;
      }
      // Step-tolerant check against road/sidewalk surfaces so 16cm curbs never snag feet.
      const stepHeight = Math.max(radius * 2 + .02, height - CURB_STEP_CLEARANCE);
      const stepCapsule = getCapsule(radius, stepHeight);
      return Boolean(groundWorld.intersectionWithShape({ x, y: y + CURB_STEP_CLEARANCE + stepHeight / 2, z }, IDENTITY, stepCapsule));
    }
    return {
      floorAt,
      blocks,
      curbStepClearance: CURB_STEP_CLEARANCE,
      dispose() {
        groundWorld.free();
        obstacleWorld.free();
      },
    };
  } catch (error) {
    groundWorld.free();
    obstacleWorld.free();
    throw error;
  }
}

export function navigationSurface(walking, { minX, maxX, minZ, maxZ }, size = .2) {
  minX = Math.floor(minX / size) * size;
  minZ = Math.floor(minZ / size) * size;
  const width = Math.ceil((maxX - minX) / size);
  const depth = Math.ceil((maxZ - minZ) / size);
  const cells = new Int16Array(width * depth).fill(-32768);
  const empty = -32768;
  for (let row = 0; row < depth; row++) for (let col = 0; col < width; col++) {
    const x = minX + (col + .5) * size;
    const z = minZ + (row + .5) * size;
    const y = walking.floorAt(x, z);
    if (Number.isFinite(y) && !walking.blocks({ x, y, z }, .32, 1.85)) {
      cells[row * width + col] = Math.round(y * 100);
    }
  }
  // Ease the 16cm curb step over 8 cells (2cm/cell) on the invisible SDK nav surface
  // so NPC body-clearance boxes (minY = foot + 9cm) cross between sidewalk and road freely.
  const neighborDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let pass = 0; pass < 8; pass++) {
    const prev = cells.slice();
    for (let row = 0; row < depth; row++) for (let col = 0; col < width; col++) {
      const idx = row * width + col;
      const cur = prev[idx];
      if (cur === empty) continue;
      let highest = cur;
      for (const [dx, dz] of neighborDirs) {
        const nr = row + dz, nc = col + dx;
        if (nr < 0 || nr >= depth || nc < 0 || nc >= width) continue;
        const nv = prev[nr * width + nc];
        if (nv !== empty && nv > highest) highest = nv;
      }
      if (highest - cur > 2) cells[idx] = highest - 2;
    }
  }
  // Coalesce adjoining cells at the same height to avoid uploading the street model to the SDK grid.
  const positions = [];
  for (let row = 0; row < depth; row++) for (let col = 0; col < width; col++) {
    const value = cells[row * width + col];
    if (value === empty) continue;
    let endX = col + 1, endZ = row + 1;
    while (endX < width && cells[row * width + endX] === value) endX++;
    strip: while (endZ < depth) {
      for (let x = col; x < endX; x++) if (cells[endZ * width + x] !== value) break strip;
      endZ++;
    }
    for (let z = row; z < endZ; z++) cells.fill(empty, z * width + col, z * width + endX);
    const left = minX + col * size, right = minX + endX * size;
    const front = minZ + row * size, back = minZ + endZ * size;
    const y = value / 100;
    positions.push(left,y,front, left,y,back, right,y,front, right,y,front, left,y,back, right,y,back);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  mesh.name = 'mercer_navigation_surface';
  mesh.updateMatrixWorld();
  return mesh;
}
