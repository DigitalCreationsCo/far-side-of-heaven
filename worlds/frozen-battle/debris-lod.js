import * as THREE from 'three';

// The vertex shader translates and spins fragments. Bound their entire rotation at
// the held time, including all lower-tier prefixes and both visible and shadow passes.
function boundDebris(mesh, tau) {
  const g = mesh.geometry;
  const { aP0, aV, aBirth, aScale, position } = g.attributes;
  if (!position || !aP0 || !aV || !g.instanceCount) return;
  const point = new THREE.Vector3(), velocity = new THREE.Vector3(), bounds = new THREE.Box3();
  let radius = 0;
  for (let i = 0; i < position.count; i++) radius = Math.max(radius, point.fromBufferAttribute(position, i).length());
  for (let i = 0; i < g.instanceCount; i++) {
    point.fromBufferAttribute(aP0, i).addScaledVector(velocity.fromBufferAttribute(aV, i), tau - aBirth.getX(i));
    const r = radius * Math.max(Math.abs(aScale.getX(i)), Math.abs(aScale.getY(i)), Math.abs(aScale.getZ(i))) + 0.01;
    bounds.expandByPoint(point.addScalar(-r));
    bounds.expandByPoint(point.addScalar(2 * r));
  }
  g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  mesh.frustumCulled = true;
}

// Adapter-owned debris LOD. Upstream emits ballistic debris in random order inside each shape bin;
// sorting those instance records once by authored scale lets lower quality tiers truncate the smallest
// fragments first while preserving the large hull sections that carry the frozen tableau.
const fractions = { critical: 0.22, low: 0.5, balanced: 0.75, high: 1 };

export function prepareBallisticDebrisLod(root, time = Infinity) {
  const meshes = [];
  root.traverse((object) => {
    const geometry = object.geometry;
    const scales = geometry?.attributes?.aScale;
    if (!object.isMesh || !geometry?.isInstancedBufferGeometry || !scales?.isInstancedBufferAttribute) return;
    const count = geometry.instanceCount ?? scales.count;
    const order = Array.from({ length: count }, (_, index) => index);
    order.sort((a, b) => {
      const sa = Math.max(Math.abs(scales.getX(a)), Math.abs(scales.getY(a)), Math.abs(scales.getZ(a)));
      const sb = Math.max(Math.abs(scales.getX(b)), Math.abs(scales.getY(b)), Math.abs(scales.getZ(b)));
      return sb - sa;
    });
    // The film collapses every pre-birth fragment to a single point. Keep each
    // tier's original sorted prefix, without promoting smaller fragments into it.
    const birth = geometry.attributes.aBirth;
    if (birth && Number.isFinite(time)) {
      const tau = Math.fround(time);
      const prefix = new Uint32Array(count + 1);
      let live = 0;
      for (let i = 0; i < count; i++) {
        if (birth.getX(order[i]) < tau) order[live++] = order[i];
        prefix[i + 1] = live;
      }
      order.length = live;
      geometry.userData.bornCounts = Object.fromEntries(Object.entries(fractions).map(([tier, fraction]) =>
        [tier, prefix[Math.max(1, Math.round(count * fraction))]]));
      geometry.instanceCount = live;
    }
    for (const attribute of Object.values(geometry.attributes)) {
      if (!attribute.isInstancedBufferAttribute) continue;
      const itemSize = attribute.itemSize;
      const source = attribute.array.slice();
      for (let target = 0; target < order.length; target++) {
        const from = order[target] * itemSize;
        attribute.array.set(source.subarray(from, from + itemSize), target * itemSize);
      }
      attribute.needsUpdate = true;
    }
    if (birth && Number.isFinite(time)) boundDebris(object, Math.fround(time));
    geometry.userData.fullInstanceCount = count;
    meshes.push(object);
  });
  return meshes;
}

export function applyBallisticDebrisDensity(root, qualityTier) {
  const fraction = fractions[qualityTier] ?? 1;
  root.traverse((object) => {
    const geometry = object.geometry;
    const fullCount = geometry?.userData?.fullInstanceCount;
    if (!object.isMesh || !fullCount) return;
    const born = geometry.userData.bornCounts;
    geometry.instanceCount = born ? (born[qualityTier] ?? born.high) : Math.max(1, Math.round(fullCount * fraction));
  });
}
