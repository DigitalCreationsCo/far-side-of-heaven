import * as THREE from 'three';

// The film keeps all formation slots alive, parking inactive hulls far outside
// the shot. Cull after the film animates and the host adopts the player camera.
// Keep hulls, running lights and lens glows on the same instance indices.
export function cullFormations(scene) {
  const batches = [];
  for (const hull of scene.children) {
    if (!hull.isInstancedMesh || !hull.name.startsWith('Formation / ')) continue;
    const parts = [hull, ...hull.children];
    if (parts.some(m => m.instanceMatrix !== hull.instanceMatrix || m.count !== hull.count
      || m.castShadow || (m !== hull && m.instanceColor))) continue;
    let radius = 0;
    for (const { geometry } of parts) {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere;
      let padding = 0;
      const spill = geometry.attributes.spill;
      // The aperture shader expands the quad in view space and adds axial drift.
      if (spill) for (let i = 0; i < spill.count; i++) {
        padding = Math.max(padding, Math.abs(spill.getZ(i)) * (5 + Math.abs(spill.getW(i))));
      }
      radius = Math.max(radius, sphere.center.length() + sphere.radius + padding);
    }
    batches.push({ hull, parts, radius, matrices: hull.instanceMatrix.array.slice(),
      colors: hull.instanceColor?.array.slice(), count: hull.count, active: false });
  }
  if (!batches.length) return;
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function(renderer, targetScene, camera, ...args) {
    before.call(this, renderer, targetScene, camera, ...args);
    if (!camera.isPerspectiveCamera || scene.overrideMaterial) return;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const batch of batches) {
      const { hull, parts, radius, matrices, colors, count } = batch;
      if (!hull.visible) continue;
      const transforms = hull.instanceMatrix.array, tint = hull.instanceColor?.array;
      matrices.set(transforms);
      colors?.set(tint);
      let n = 0;
      for (let i = 0; i < count; ++i) {
        matrix.fromArray(matrices, i * 16).premultiply(hull.matrixWorld);
        sphere.center.setFromMatrixPosition(matrix);
        sphere.radius = radius * matrix.getMaxScaleOnAxis() + 0.01;
        if (!frustum.intersectsSphere(sphere)) continue;
        if (n !== i) {
          transforms.copyWithin(n * 16, i * 16, i * 16 + 16);
          tint?.copyWithin(n * 3, i * 3, i * 3 + 3);
        }
        n++;
      }
      if (n === count) continue;
      batch.active = true;
      for (const part of parts) part.count = n;
      hull.instanceMatrix.needsUpdate = true;
      if (colors) hull.instanceColor.needsUpdate = true;
    }
  };
  scene.onAfterRender = function(...args) {
    for (const batch of batches) {
      if (!batch.active) continue;
      batch.active = false;
      const { hull, parts, count, matrices, colors } = batch;
      for (const part of parts) part.count = count;
      hull.instanceMatrix.array.set(matrices);
      hull.instanceMatrix.needsUpdate = true;
      if (colors) {
        hull.instanceColor.array.set(colors);
        hull.instanceColor.needsUpdate = true;
      }
    }
    after.apply(this, args);
  };
}
