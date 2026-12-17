// Adapter-owned static batching for the frozen cinematic scene. The source film builds thousands of
// tiny InstancedMesh buckets because it was authored for offline quality, not a realtime walk. At the
// canonical frozen instant every transform is constant, so world-space baking can collapse those
// buckets by geometry/material while preserving the exact visible pose.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function visibleInTree(object) {
  for (let current = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

function attributeSignature(geometry) {
  return Object.keys(geometry.attributes)
    .sort()
    .map(name => {
      const attribute = geometry.attributes[name];
      return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}:${attribute.array.constructor.name}`;
    })
    .join('|');
}

function cellKey(position, cellSize) {
  if (!Number.isFinite(cellSize)) return 'global';
  return `${Math.floor(position.x / cellSize)},${Math.floor(position.y / cellSize)},${Math.floor(position.z / cellSize)}`;
}

function transformedRadius(geometry, matrix) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const scale = new THREE.Vector3().setFromMatrixScale(matrix);
  return geometry.boundingSphere.radius * Math.max(scale.x, scale.y, scale.z, 1e-6);
}

function stableHash(x, z, index) {
  const value = Math.sin(x * 12.9898 + z * 78.233 + index * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

function detailClass(matrix, radius, index, lod) {
  if (!lod) return 0;
  const x = matrix.elements[12], z = matrix.elements[14];
  const plotDistance = Math.max(0, Math.hypot(x - lod.center[0], z - lod.center[1]) - lod.radius);
  const pixelRadius = radius * lod.focalPixels / Math.max(1, plotDistance);
  // Effectively invisible fragments are the first detail sacrificed, but remain available to high.
  if (pixelRadius < 0.22) return 3;
  // Large fittings, hull-scale plates and anything genuinely close to the walking volume are hero detail.
  if (radius >= 3 || (plotDistance > 0 && pixelRadius >= 12)) return 0;
  const hash = stableHash(x, z, index);
  // Medium fittings retain more instances than small repetitive greebles at every reduced tier.
  if (radius >= 1.5) {
    if (hash < 0.2) return 0;
    if (hash < 0.5) return 1;
    if (hash < 0.8) return 2;
    return 3;
  }
  if (hash < 0.08) return 0;
  if (hash < 0.28) return 1;
  if (hash < 0.6) return 2;
  return 3;
}

/** Sets the cumulative detail classes drawn by freezeStaticMeshes: 4 high, 3 balanced, 2 low, 1 critical. */
export function applyStaticDetailLevel(group, level) {
  const classes = typeof level === 'number' ? level : { critical: 1, low: 2, balanced: 3, high: 4 }[level] ?? 4;
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh || !mesh.userData.detailCounts) continue;
    mesh.count = mesh.userData.detailCounts[Math.max(1, Math.min(4, classes)) - 1];
  }
}

/**
 * Bake visible static meshes under root into a small set of world-space meshes.
 *
 * `include(object)` selects the static subtrees (ships/debris) while leaving animated shader effects
 * alone. Returns the group added to root plus counts used by adapter diagnostics and tests.
 */
export async function freezeStaticMeshes(root, {
  include = () => true,
  cellSize = 192,
  breathe = async () => {},
  lod = null,
} = {}) {
  root.updateMatrixWorld(true);
  const instanced = [];
  const regular = [];
  root.traverse(object => {
    if (!object.isMesh || object.children.length || !visibleInTree(object) || !include(object)) return;
    // Ballistic debris uses Mesh with InstancedBufferGeometry: its aP0/aV/aScale attributes are
    // per-instance by design, so cloning it as ordinary vertex data would produce invalid draws.
    if (!object.geometry?.attributes?.position || object.geometry.isInstancedBufferGeometry
      || Array.isArray(object.material) || object.isSkinnedMesh) return;
    if (object.isInstancedMesh && object.count > 0) instanced.push(object);
    else if (!object.isInstancedMesh) regular.push(object);
  });

  const output = new THREE.Group();
  output.name = 'Frozen Battle baked static geometry';
  const matrix = new THREE.Matrix4();
  const instanceMatrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const instancedBuckets = new Map();
  const regularBuckets = new Map();

  for (const mesh of instanced) {
    matrix.copy(mesh.matrixWorld);
    const centre = new THREE.Vector3().setFromMatrixPosition(matrix);
    const key = [
      mesh.geometry.uuid, mesh.material.uuid, cellKey(centre, cellSize), mesh.layers.mask,
      mesh.renderOrder, mesh.castShadow ? 1 : 0, mesh.receiveShadow ? 1 : 0,
    ].join('|');
    let bucket = instancedBuckets.get(key);
    if (!bucket) instancedBuckets.set(key, bucket = { mesh, items: [] });
    bucket.items.push(mesh);
  }

  let instancedTotal = 0;
  for (const [bucketIndex, bucket] of [...instancedBuckets.values()].entries()) {
    if (!bucket.mesh.geometry.boundingSphere) bucket.mesh.geometry.computeBoundingSphere();
    const geometryRadius = bucket.mesh.geometry.boundingSphere.radius;
    const classLists = new Map();
    const classCounts = [0, 0, 0, 0];
    let total = 0, colors = false;

    // Classify once, then fill the merged instance buffer in cumulative detail order. This avoids
    // extra draw calls for LOD: lowering quality merely reduces `count` within each existing bucket.
    for (const mesh of bucket.items) {
      const classes = new Uint8Array(mesh.count);
      for (let index = 0; index < mesh.count; index++) {
        mesh.getMatrixAt(index, instanceMatrix);
        matrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix);
        const scaleX = Math.hypot(matrix.elements[0], matrix.elements[1], matrix.elements[2]);
        const scaleY = Math.hypot(matrix.elements[4], matrix.elements[5], matrix.elements[6]);
        const scaleZ = Math.hypot(matrix.elements[8], matrix.elements[9], matrix.elements[10]);
        const radius = geometryRadius * Math.max(scaleX, scaleY, scaleZ, 1e-6);
        const detail = detailClass(matrix, radius, index, lod);
        classes[index] = detail;
        classCounts[detail]++;
        total++;
      }
      classLists.set(mesh, classes);
      colors ||= !!mesh.instanceColor;
    }

    const merged = new THREE.InstancedMesh(bucket.mesh.geometry, bucket.mesh.material, total);
    merged.name = `Frozen static instances ${bucketIndex}`;
    merged.castShadow = bucket.mesh.castShadow;
    merged.receiveShadow = bucket.mesh.receiveShadow;
    merged.layers.mask = bucket.mesh.layers.mask;
    merged.renderOrder = bucket.mesh.renderOrder;
    const detailOffsets = [0, classCounts[0], classCounts[0] + classCounts[1], classCounts[0] + classCounts[1] + classCounts[2]];
    const detailCounts = [
      classCounts[0],
      classCounts[0] + classCounts[1],
      classCounts[0] + classCounts[1] + classCounts[2],
      total,
    ];
    for (let detail = 0; detail < 4; detail++) {
      for (const mesh of bucket.items) {
        const classes = classLists.get(mesh);
        for (let index = 0; index < mesh.count; index++) {
          if (classes[index] !== detail) continue;
          const at = detailOffsets[detail]++;
          mesh.getMatrixAt(index, instanceMatrix);
          matrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix);
          merged.setMatrixAt(at, matrix);
          if (colors) {
            if (mesh.instanceColor) color.fromArray(mesh.instanceColor.array, index * 3);
            else color.setRGB(1, 1, 1);
            merged.setColorAt(at, color);
          }
        }
      }
    }
    merged.count = total;
    merged.userData.detailCounts = detailCounts;
    merged.userData.detailClassCounts = [...classCounts];
    merged.instanceMatrix.needsUpdate = true;
    if (merged.instanceColor) merged.instanceColor.needsUpdate = true;
    merged.computeBoundingSphere();
    output.add(merged);
    instancedTotal += total;
    if (bucketIndex % 12 === 11) await breathe();
  }

  for (const mesh of regular) {
    const signature = attributeSignature(mesh.geometry);
    const centre = new THREE.Vector3();
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    centre.copy(mesh.geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    const radius = transformedRadius(mesh.geometry, mesh.matrixWorld);
    // Large hull pieces already span several cells. Putting them in a global bucket avoids
    // duplicating their vertices while small fittings still retain useful frustum culling.
    const spatial = radius > cellSize * 0.75 ? 'large' : cellKey(centre, cellSize);
    const key = [
      mesh.material.uuid, signature, spatial, mesh.layers.mask, mesh.renderOrder,
      mesh.castShadow ? 1 : 0, mesh.receiveShadow ? 1 : 0,
    ].join('|');
    let bucket = regularBuckets.get(key);
    if (!bucket) regularBuckets.set(key, bucket = { mesh, items: [] });
    bucket.items.push(mesh);
  }

  let bakedMeshes = 0, bakedVertices = 0;
  for (const [bucketIndex, bucket] of [...regularBuckets.values()].entries()) {
    const geometries = [];
    // Keep authored indices through the world-space bake. Mixed buckets need a
    // sequential index on triangle soup so mergeGeometries can combine them.
    const indexed = bucket.items.some(({ geometry }) => geometry.index);
    for (const mesh of bucket.items) {
      const baked = mesh.geometry.clone();
      if (indexed && !baked.index) {
        const count = baked.attributes.position.count;
        const index = count >= 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i < count; i++) index[i] = i;
        baked.setIndex(new THREE.BufferAttribute(index, 1));
      }
      baked.clearGroups();
      baked.applyMatrix4(mesh.matrixWorld);
      geometries.push(baked);
      bakedVertices += baked.attributes.position.count;
    }
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!geometry) continue;
    const merged = new THREE.Mesh(geometry, bucket.mesh.material);
    merged.name = `Frozen static mesh ${bucketIndex}`;
    merged.castShadow = bucket.mesh.castShadow;
    merged.receiveShadow = bucket.mesh.receiveShadow;
    merged.layers.mask = bucket.mesh.layers.mask;
    merged.renderOrder = bucket.mesh.renderOrder;
    geometry.computeBoundingSphere();
    output.add(merged);
    bakedMeshes += bucket.items.length;
    if (bucketIndex % 6 === 5) await breathe();
  }

  // Detach only leaves selected for baking. Updaters may still hold their parent groups, but the
  // source meshes are no longer traversed, culled, uploaded or drawn. Shared instanced geometry stays
  // alive through the merged meshes; cloned regular geometry becomes collectible after merging.
  let removed = 0;
  for (const mesh of [...instanced, ...regular]) {
    if (mesh.parent) {
      mesh.parent.remove(mesh);
      removed++;
    }
    // Break references to source per-instance/vertex arrays. Baked output owns the copies now; many
    // upstream updater closures otherwise keep the cinematic scene graph alive unnecessarily.
    if (mesh.isInstancedMesh) {
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(0), 16);
      mesh.instanceColor = null;
    } else {
      mesh.geometry = null;
    }
  }

  root.add(output);
  return {
    group: output,
    stats: {
      sourceMeshes: instanced.length + regular.length,
      instancedSources: instanced.length,
      instancedTotal,
      regularSources: regular.length,
      mergedMeshes: output.children.length,
      mergedInstancedMeshes: instancedBuckets.size,
      mergedRegularMeshes: regularBuckets.size,
      bakedMeshes,
      bakedVertices,
      removed,
    },
  };
}
