import * as THREE from 'three';

// Large fleet buckets overlap the frustum even when most of their fittings are
// behind the viewer. Cache one conservative sphere per rigid or ballistic item.
// The blast shader can shrink a fragment toward its centre, never expand it.
function instanceBounds(mesh, count, time) {
  const g = mesh.geometry;
  const bounds = new Float32Array(4 * count);
  const centre = new THREE.Vector3(), velocity = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), box = new THREE.Box3(), sphere = new THREE.Sphere();
  const { position, aP0, aV, aBirth, aScale } = g.attributes;
  let radius = 0;
  if (mesh.isInstancedMesh) {
    if (!g.boundingBox) g.computeBoundingBox();
  } else {
    for (let i = 0; i < position.count; i++) radius = Math.max(radius, centre.fromBufferAttribute(position, i).length());
  }
  for (let i = 0; i < count; i++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(i, matrix);
      box.copy(g.boundingBox).applyMatrix4(matrix).getBoundingSphere(sphere);
    } else {
      sphere.center.fromBufferAttribute(aP0, i).addScaledVector(velocity.fromBufferAttribute(aV, i), time - aBirth.getX(i));
      sphere.radius = radius * Math.max(Math.abs(aScale.getX(i)), Math.abs(aScale.getY(i)), Math.abs(aScale.getZ(i)));
    }
    sphere.center.toArray(bounds, i * 4);
    bounds[i * 4 + 3] = sphere.radius + 0.02; // guard GPU arithmetic at the plane
  }
  return bounds;
}

// Retain every tier's original prefix and order. Source records stay immutable,
// including instance colours, spin and birth times. Only upload changed runs.
export function createBattleVisibility(group, debris, time) {
  const batches = [];
  for (const mesh of [...group.children, ...debris.children]) {
    const g = mesh.geometry;
    if (!g || mesh.material.transparent || mesh.material.displacementMap) continue;
    const rigid = mesh.isInstancedMesh;
    const count = rigid ? mesh.instanceMatrix.count : g.userData.bornCounts?.high;
    if (!count || count < 8 || count * (g.index ?? g.attributes.position).count < 24000) continue;
    const attributes = rigid ? [mesh.instanceMatrix, mesh.instanceColor].filter(Boolean)
      : Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute);
    const sources = attributes.map(a => a.array.slice());
    const bounds = instanceBounds(mesh, count, Math.fround(time));
    const indices = Uint32Array.from({ length: count }, (_, i) => i);
    batches.push({ mesh, bounds, indices, attributes, sources, target: rigid ? mesh : g,
      key: rigid ? 'count' : 'instanceCount' });
  }

  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), local = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  // The adapter only compacts after baking shadows. Restore counts after each
  // draw so a subsequent level change never uses last frame's visible count.
  return {
    select(camera, includeAll = false) {
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      for (const batch of batches) {
        const { mesh, bounds, indices, attributes, sources, target, key } = batch;
        const count = batch.count = target[key];
        frustum.setFromProjectionMatrix(local.multiplyMatrices(view, mesh.matrixWorld));
        let n = 0, first = count, last = -1;
        for (let i = 0; i < count; i++) {
          sphere.center.fromArray(bounds, 4 * i);
          sphere.radius = bounds[4 * i + 3];
          if (!includeAll && !frustum.intersectsSphere(sphere)) continue;
          if (indices[n] !== i) {
            indices[n] = i;
            first = Math.min(first, n);
            last = n;
          }
          n++;
        }
        target[key] = n;
        if (last < first) continue;
        for (let a = 0; a < attributes.length; a++) {
          const attr = attributes[a], size = attr.itemSize, source = sources[a];
          for (let i = first; i <= last; i++) {
            const offset = indices[i] * size;
            for (let k = 0; k < size; k++) attr.array[i * size + k] = source[offset + k];
          }
          // A rejected batch may still have pending writes from an earlier view.
          // Coalesce them, even when the next frame uses a shorter prefix.
          const pending = attr.updateRanges[0];
          if (pending) {
            const end = Math.max(pending.start + pending.count, (last + 1) * size);
            pending.start = Math.min(pending.start, first * size);
            pending.count = end - pending.start;
          } else attr.addUpdateRange(first * size, (last - first + 1) * size);
          attr.needsUpdate = true;
        }
      }
    },
    restoreCounts() {
      for (const batch of batches) batch.target[batch.key] = batch.count;
    },
  };
}
