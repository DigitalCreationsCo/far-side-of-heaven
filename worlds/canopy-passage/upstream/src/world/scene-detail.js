import { Box3, BufferAttribute, Vector3 } from 'three';

// Indices share the original positions, normals, wind weights and UVs. The
// pool reflection can clone a mesh without cloning its detail buffers.
const geometryLevels = new WeakMap();
const stepLists = new Map();

export function sampleSteps(last, segments, closed = false) {
  segments = Math.min(last, segments);
  const key = last + '/' + segments + '/' + closed;
  if (!stepLists.has(key)) {
    const steps = Array.from({length:segments + 1}, (_, i) => Math.round(i * last / segments));
    if (closed) steps[segments] = 0;
    stepLists.set(key, steps);
  }
  return stepLists.get(key);
}

export function addCoarseGrid(index, first, stride, rows, columns, reverse = false) {
  for (let j = 1; j < rows.length; j++) {
    const low = first + rows[j - 1] * stride, high = first + rows[j] * stride;
    for (let i = 1; i < columns.length; i++) {
      const a = low + columns[i - 1], b = low + columns[i];
      const c = high + columns[i - 1], d = high + columns[i];
      if (reverse) index.push(a, c, b, b, c, d);
      else index.push(a, b, c, b, d, c);
    }
  }
}

export function setDistantIndex(geometry, indices) {
  const IndexArray = geometry.index.array.constructor;
  geometryLevels.set(geometry, {
    near:geometry.index, far:new BufferAttribute(new IndexArray(indices), 1),
  });
}

// Canopy openings are cut after the forest is built. Only sprays whose
// vertices still belong to the lit scene should appear in its distant canopy.
function levelsFor(geometry) {
  const levels = geometryLevels.get(geometry);
  if (levels && geometry.index !== levels.near && geometry.index !== levels.far) {
    const retained = new Uint8Array(geometry.attributes.position.count);
    for (const v of geometry.index.array) retained[v] = 1;
    const original = levels.far.array;
    const pruned = new original.constructor(original.length);
    let count = 0;
    for (let i = 0; i < original.length; i += 3) {
      const a = original[i], b = original[i + 1], c = original[i + 2];
      if (retained[a] && retained[b] && retained[c]) {
        pruned[count++] = a; pruned[count++] = b; pruned[count++] = c;
      }
    }
    levels.near = geometry.index;
    levels.far = new BufferAttribute(pruned.subarray(0, count), 1);
  }
  return levels;
}

// Distances are measured to the nearest point of a world-space batch. An
// active level stays on two metres longer on the return crossing.
const profiles = {
  'Forest loam': { full:23 },
  'Basal ginger flowers': { visible:15,shadow:8 },
  'Beaded rainwater on living leaves': { visible:15 },
  'Curled leaf litter': { full:12, visible:41, shadow:10, shadowFull:4 },
  'Embedded stones': { full:13, visible:45, shadow:12, shadowFull:5 },
  'Root flares and fallen branches': { full:16, visible:52, shadow:16, shadowFull:6 },
  'Ground contact': { visible:26 },
  'Understory': { full:12.5, visible:47, shadow:27, shadowFull:9 },
  'Broadleaf crown sprays': { full:18, shadowFull:11 },
  'Fine outer boughs': { full:17 },
  'Pale and exfoliating bark': { full:19, shadowFull:10 },
  'Fissured bark, roots and lianas': { full:19, shadowFull:10 },
  'Surviving lotus scroll relief': { visible:42, shadow:19 },
  'Litter caught against the flagstones': { visible:32 },
  'Moss cushions in stone joints': { visible:39, shadow:23 },
  'Ledge ferns and trailing blades': { visible:54, shadow:35 },
  'Water-rounded cobbles along the seasonal high-water mark': { visible:47 },
  'Detached veils and falling filaments': { visible:70 },
  'Disintegrating chutes below the lip': { visible:65 },
  'Spindrift at the projecting bed and sheared edges': { visible:53 },
  'Detached drifting foam rafts': { visible:54 },
};
const masonry = { full:31, visible:70, shadow:48, shadowFull:15 };

// On a software rasterizer most of the cost is processing geometry. The distant
// leaf meshes carry the same botanical atlas and the same canopy openings.
const software = {
  'Forest loam': { full:7,visible:71 },
  'Curled leaf litter': { full:3.5,visible:23,shadow:6,shadowFull:2 },
  'Embedded stones': { full:4,visible:29,shadow:7,shadowFull:2 },
  'Root flares and fallen branches': { full:5,visible:34,shadow:10,shadowFull:3 },
  'Ground contact': { visible:17 },
  'Understory': { full:4.5,visible:33,shadow:17,shadowFull:3 },
  'Broadleaf crown sprays': { full:4,visible:59,shadow:37,shadowFull:3.5 },
  'Fine outer boughs': { full:3.5,visible:34 },
  'Pale and exfoliating bark': { full:7,visible:64,shadow:40,shadowFull:4 },
  'Fissured bark, roots and lianas': { full:7,visible:64,shadow:40,shadowFull:4 },
  'Nurse log': { visible:24,shadow:13 },
  'Bird’s-nest ferns and climbing aroids': { visible:29,shadow:15 },
  'Clasping roots and petioles': { visible:25,shadow:10 },
  'Fluted fig roots and clinging stems': { visible:44,shadow:27 },
  'Turned sandstone door colonnettes': { visible:47,shadow:28 },
};
const softwareMasonry={ full:13,visible:53,shadow:28,shadowFull:7 };

function worldBounds(mesh) {
  const g = mesh.geometry;
  const bounds = new Box3();
  if (mesh.isInstancedMesh) {
    if (!mesh.boundingBox) mesh.computeBoundingBox();
    bounds.copy(mesh.boundingBox);
  } else if (g.isInstancedBufferGeometry && g.boundingSphere) {
    // The base quad is at the origin. The water simulation supplies a sphere
    // around the full travel of its shader-positioned particles.
    g.boundingSphere.getBoundingBox(bounds);
  } else {
    if (!g.boundingBox) g.computeBoundingBox();
    bounds.copy(g.boundingBox);
  }
  return bounds.applyMatrix4(mesh.matrixWorld);
}

function inRange(distanceSq, limit, active) {
  const edge = limit + (active ? 2 : 0);
  return distanceSq <= edge * edge;
}

function shadowFootprint(bounds, dx, dz) {
  const footprint = bounds.clone();
  footprint.min.x += Math.min(dx * bounds.min.y, dx * bounds.max.y);
  footprint.max.x += Math.max(dx * bounds.min.y, dx * bounds.max.y);
  footprint.min.z += Math.min(dz * bounds.min.y, dz * bounds.max.y);
  footprint.max.z += Math.max(dz * bounds.min.y, dz * bounds.max.y);
  footprint.min.y = footprint.max.y = 0;
  return footprint;
}

function useShadowLevel(batch) {
  const {mesh, levels} = batch, g = mesh.geometry;
  const before = mesh.onBeforeShadow, after = mesh.onAfterShadow;
  let surfaceIndex;
  mesh.onBeforeShadow = function () {
    before.apply(this, arguments);
    surfaceIndex = g.index;
    const index = batch.fullShadow ? levels.near : levels.far;
    if (index !== surfaceIndex) g.setIndex(index);
  };
  mesh.onAfterShadow = function () {
    if (g.index !== surfaceIndex) g.setIndex(surfaceIndex);
    after.apply(this, arguments);
  };
}

export function createSceneDetail(scene,economy=false) {
  const batches = [];
  scene.updateMatrixWorld();
  const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  const direction = new Vector3(0,1,0);
  if (sun) direction.subVectors(sun.getWorldPosition(new Vector3()),sun.target.getWorldPosition(new Vector3()));
  const dx = -direction.x / direction.y, dz = -direction.z / direction.y;
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const profile = mesh.userData.ruinMasonry ? (economy ? softwareMasonry : masonry)
      : (economy && software[mesh.name]) || profiles[mesh.name];
    if (!profile) return;
    const bounds = worldBounds(mesh), levels = levelsFor(mesh.geometry);
    const casts = mesh.castShadow && (profile.shadow !== undefined || profile.shadowFull !== undefined);
    const batch = {mesh, profile, bounds, levels, fullShadow:true,
      footprint:casts ? shadowFootprint(bounds,dx,dz) : null};
    if (levels && profile.shadowFull !== undefined && casts) useShadowLevel(batch);
    batches.push(batch);
  });
  const last = new Vector3(Infinity, Infinity, Infinity);
  const position = new Vector3(), closest = new Vector3(), receiver = new Vector3();
  return {
    update(camera) {
      camera.getWorldPosition(position);
      if (last.distanceToSquared(position) < .2 * .2) return;
      last.copy(position);
      // Project both the walker and the casters along the actual sun rays.
      // A tall tree up-sun can cast full leaf shadows beside the walker
      // even when its own surface already uses the distant level.
      receiver.set(position.x + dx * position.y, 0, position.z + dz * position.y);
      for (const batch of batches) {
        const {mesh, profile, bounds, levels, footprint} = batch;
        const distanceSq = bounds.clampPoint(position, closest).distanceToSquared(position);
        if (profile.visible !== undefined) mesh.visible = inRange(distanceSq, profile.visible, mesh.visible);
        if (levels) {
          const full = inRange(distanceSq, profile.full, mesh.geometry.index === levels.near);
          const index = full ? levels.near : levels.far;
          if (mesh.geometry.index !== index) mesh.geometry.setIndex(index);
        }
        if (footprint) {
          const shadowDistanceSq = footprint.clampPoint(receiver, closest).distanceToSquared(receiver);
          if (profile.shadow !== undefined) mesh.castShadow = inRange(shadowDistanceSq, profile.shadow, mesh.castShadow);
          if (profile.shadowFull !== undefined) batch.fullShadow = inRange(shadowDistanceSq, profile.shadowFull, batch.fullShadow);
        }
      }
    },
  };
}
