import * as THREE from '../vendor/three/three.module.js';

// Split only immutable instance records. Parents can still move, and Three can independently
// reject whole clusters for the main camera, mirrors, shadows, and the orthographic minimap.
export function clusterStaticInstances(root, triangleBudget = 24000) {
  const candidates = [];
  root.traverse(mesh => {
    if (!mesh.isInstancedMesh || mesh.count < 32 || mesh.children.length || !mesh.frustumCulled
      || mesh.morphTexture || mesh.material.transparent || Array.isArray(mesh.material)
      || mesh.instanceMatrix.usage !== THREE.StaticDrawUsage
      || mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender
      || mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return;
    const geometry = mesh.geometry;
    if (Object.values(geometry.attributes).some(a => a.isInstancedBufferAttribute && a.meshPerAttribute !== 1)) return;
    const triangles = (geometry.index ?? geometry.attributes.position).count / 3;
    const limit = Math.max(16, Math.floor(triangleBudget / triangles));
    if (mesh.count > limit * 1.5) candidates.push([mesh, limit]);
  });
  for (const [source, limit] of candidates) {
    const matrices = source.instanceMatrix.array;
    const base = source.geometry;
    const perInstance = Object.entries(base.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
    const parent = source.parent;
    function subset(attribute, indices) {
      const { array, itemSize, normalized } = attribute;
      const data = new array.constructor(indices.length * itemSize);
      for (let i = 0; i < indices.length; i++) {
        const start = indices[i] * itemSize;
        for (let k = 0; k < itemSize; k++) data[i * itemSize + k] = array[start + k];
      }
      const result = new THREE.InstancedBufferAttribute(data, itemSize, normalized);
      result.gpuType = attribute.gpuType;
      return result;
    }
    function split(indices) {
      if (indices.length > limit) {
        // Median split on the longest axis keeps sparse fleets and dense streets balanced.
        let axis = 0, extent = 0;
        for (let k = 12; k < 15; k++) {
          let min = Infinity, max = -Infinity;
          for (const i of indices) {
            const v = matrices[i * 16 + k];
            min = Math.min(min, v);
            max = Math.max(max, v);
          }
          if (max - min > extent) { extent = max - min; axis = k; }
        }
        if (extent > 0) {
          indices.sort((a, b) => matrices[a * 16 + axis] - matrices[b * 16 + axis]);
          const half = indices.length >> 1;
          split(indices.slice(0, half));
          split(indices.slice(half));
          return;
        }
      }
      indices.sort((a, b) => a - b);
      let geometry = base;
      if (perInstance.length) {
        geometry = new THREE.BufferGeometry();
        geometry.setIndex(base.index);
        geometry.setDrawRange(base.drawRange.start, base.drawRange.count);
        for (const [key, attribute] of Object.entries(base.attributes)) {
          geometry.setAttribute(key, attribute.isInstancedBufferAttribute ? subset(attribute, indices) : attribute);
        }
      }
      const part = new THREE.InstancedMesh(geometry, source.material, indices.length);
      THREE.Object3D.prototype.copy.call(part, source, false);
      part.customDepthMaterial = source.customDepthMaterial;
      part.customDistanceMaterial = source.customDistanceMaterial;
      part.instanceMatrix = subset(source.instanceMatrix, indices);
      if (source.instanceColor) part.instanceColor = subset(source.instanceColor, indices);
      // Bound the actual transformed boxes. The sphere built from the longest
      // matrix column is excessively large for thin, rotated pipes.
      if (!base.boundingBox) base.computeBoundingBox();
      const bounds = new THREE.Box3(), box = new THREE.Box3(), matrix = new THREE.Matrix4();
      for (const i of indices) {
        source.getMatrixAt(i, matrix);
        bounds.union(box.copy(base.boundingBox).applyMatrix4(matrix));
      }
      part.boundingBox = bounds;
      part.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
      parent.add(part);
    }
    split(Array.from({ length: source.count }, (_, i) => i));
    source.removeFromParent();
    source.dispose();
  }
}
