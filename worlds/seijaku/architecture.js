import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The garden creates a separate physical material for each beam, screen and fitting.
// Compare actual parameters (including texture identity and unrounded linear colours).
// Only plain opaque materials participate. Lamps, water and custom shaders stay live.
function sameFinish(a, b) {
  if (a === b) return true;
  if (a.type !== b.type || a.map !== b.map) return false;
  for (const key of Object.keys(a)) {
    if (key === 'color' || key === 'uuid' || key === 'name' || key === 'version' || key === 'userData' || key === '_listeners') continue;
    const x = a[key], y = b[key];
    if (x === y) continue;
    if (key === 'defines' && JSON.stringify(x) === JSON.stringify(y)) continue;
    if (x?.isTexture || !x?.equals || !y || !x.equals(y)) return false;
  }
  return true;
}

export async function batchArchitecture(scene, breathe) {
  scene.updateMatrixWorld(true);
  const groups = new Map(), batches = [];
  scene.traverseVisible(mesh => {
    const m = mesh.material, g = mesh.geometry;
    if (!mesh.isMesh || mesh.children.length || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.isBatchedMesh
      || !mesh.frustumCulled || mesh.userData.noAO || mesh.morphTargetInfluences || mesh.customDepthMaterial
      || mesh.layers.mask !== 1 || mesh.matrixWorld.determinant() <= 0 || mesh.renderOrder
      || mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender
      || !m.isMeshStandardMaterial || !m.visible || m.transparent || m.alphaTest || m.transmission || m.wireframe
      || m.clippingPlanes || m.displacementMap || m.emissive.r || m.emissive.g || m.emissive.b
      || m.vertexColors || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || Object.keys(m.userData).length
      || g.isInstancedBufferGeometry || g.drawRange.start || g.drawRange.count !== Infinity
      || !g.attributes.position || g.attributes.position.count > 12000) return;
    const attrs = Object.keys(g.attributes).sort();
    if (attrs.some(key => !['position', 'normal', 'uv', 'uv1'].includes(key)
      || !g.attributes[key].isBufferAttribute || !(g.attributes[key].array instanceof Float32Array))) return;
    const key = [mesh.castShadow, mesh.receiveShadow, !!g.index, attrs, m.type, m.map?.id, m.roughness].join('/');
    if (!groups.has(key)) groups.set(key, []);
    const candidates = groups.get(key);
    let batch = candidates.find(list => list.length < 32 && sameFinish(list[0].material, m));
    if (!batch) candidates.push(batch = []);
    batch.push(mesh);
  });
  let start = performance.now();
  for (const candidates of groups.values()) for (const list of candidates) {
    if (list.length < 2) continue;
    // Move constant linear tints to a float vertex attribute. Do not quantize
    // the wood colours or combine different maps, surface parameters or shaders.
    const first = list[0];
    const tinted = list.some(mesh => !mesh.material.color.equals(first.material.color));
    const geometries = list.map(mesh => {
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (tinted) {
        const colors = new Float32Array(3 * g.attributes.position.count);
        for (let i = 0; i < colors.length; i += 3) mesh.material.color.toArray(colors, i);
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      return g;
    });
    const geometry = mergeGeometries(geometries, false);
    if (!geometry) continue;
    const material = tinted ? first.material.clone() : first.material;
    if (tinted) {
      material.color.setRGB(1, 1, 1);
      material.vertexColors = true;
    }
    const merged = new THREE.Mesh(geometry, material);
    merged.name = 'Garden architecture';
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    scene.add(merged);
    const originals = list.map(mesh => {
      mesh.layers.disableAll();
      return { mesh, tint: mesh.material.color.clone(), matrix: mesh.matrixWorld.clone(), version: mesh.geometry.attributes.position.version };
    });
    batches.push({ merged, originals });
    if (performance.now() - start > 4) {
      await breathe();
      start = performance.now();
    }
  }
  // Source groups remain attached so sliding doors and chapter visibility changes
  // can return the entire affected batch to the original draw path in the same frame.
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function(...args) {
    previous.apply(this, args);
    for (const { merged, originals } of batches) {
      if (!merged.visible) continue;
      for (const { mesh, tint, matrix, version } of originals) {
        let parent = mesh;
        while (parent !== scene && parent?.visible) parent = parent.parent;
        if (parent === scene && mesh.material.visible && tint.equals(mesh.material.color) && matrix.equals(mesh.matrixWorld)
          && version === mesh.geometry.attributes.position.version) continue;
        merged.visible = false;
        for (const original of originals) original.mesh.layers.set(0);
        break;
      }
    }
  };
}
