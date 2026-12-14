// Adapter-owned debris LOD. Upstream emits ballistic debris in random order inside each shape bin;
// sorting those instance records once by authored scale lets lower quality tiers truncate the smallest
// fragments first while preserving the large hull sections that carry the frozen tableau.
export function prepareBallisticDebrisLod(root) {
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
    for (const attribute of Object.values(geometry.attributes)) {
      if (!attribute.isInstancedBufferAttribute) continue;
      const itemSize = attribute.itemSize;
      const source = attribute.array.slice();
      for (let target = 0; target < count; target++) {
        const from = order[target] * itemSize;
        attribute.array.set(source.subarray(from, from + itemSize), target * itemSize);
      }
      attribute.needsUpdate = true;
    }
    geometry.userData.fullInstanceCount = count;
    meshes.push(object);
  });
  return meshes;
}

export function applyBallisticDebrisDensity(root, qualityTier) {
  const fraction = { critical: 0.22, low: 0.5, balanced: 0.75, high: 1 }[qualityTier] ?? 1;
  root.traverse((object) => {
    const geometry = object.geometry;
    const fullCount = geometry?.userData?.fullInstanceCount;
    if (!object.isMesh || !fullCount) return;
    geometry.instanceCount = Math.max(1, Math.round(fullCount * fraction));
  });
}
