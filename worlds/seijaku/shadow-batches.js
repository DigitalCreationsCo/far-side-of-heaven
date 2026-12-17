import * as THREE from 'three';

// The daylight map has to update every frame for swaying leaves. Merge only the
// rigid opaque casters, retaining their exact triangles and shadow-side convention.
// Layer 30 is visible to the garden's shadow cameras alone.
const SHADOW_LAYER = 30;

function visible(mesh, root) {
  for (let node = mesh; node !== root; node = node.parent) if (!node?.visible) return false;
  return mesh.material.visible;
}

export function batchGardenShadows(scene) {
  const groups = new Map(), lights = [];
  scene.updateMatrixWorld(true);
  scene.traverseVisible(mesh => {
    if (!mesh.castShadow) return;
    if (mesh.isLight && mesh.shadow) lights.push(mesh);
    const m = mesh.material, g = mesh.geometry;
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.customDepthMaterial
      || mesh.isBatchedMesh || mesh.morphTargetInfluences || g.isInstancedBufferGeometry
      || mesh.layers.mask !== 1 || mesh.matrixWorld.determinant() <= 0
      || !m.isMeshStandardMaterial || !m.visible || m.transparent || m.alphaTest || m.alphaToCoverage
      || m.displacementMap || m.wireframe || m.clipShadows || m.shadowSide !== null
      || g.drawRange.start || g.drawRange.count !== Infinity || !g.attributes.position
      || g.attributes.position.count > 12000) return;
    if (!groups.has(m.side)) groups.set(m.side, []);
    groups.get(m.side).push(mesh);
  });
  if (!lights.length) return;
  const batches = [];
  for (const [side, meshes] of groups) {
    for (let start = 0; start < meshes.length; start += 64) {
      const group = meshes.slice(start, start + 64);
      if (group.length < 4) continue;
      let vertices = 0, elements = 0;
      for (const { geometry: g } of group) {
        vertices += g.attributes.position.count;
        elements += (g.index ?? g.attributes.position).count;
      }
      const points = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
      const indices = new (vertices >= 65535 ? Uint32Array : Uint16Array)(elements);
      const point = new THREE.Vector3(), records = [];
      let vertex = 0, element = 0;
      for (const mesh of group) {
        const { attributes: { position }, index } = mesh.geometry;
        for (let i = 0; i < (index ?? position).count; i++) indices[element++] = vertex + (index ? index.getX(i) : i);
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
          points.setXYZ(vertex++, point.x, point.y, point.z);
        }
        records.push({ mesh, matrix: mesh.matrixWorld.clone(), version: position.version });
        mesh.castShadow = false;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', points);
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      const proxy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side }));
      proxy.name = 'Garden shadow casters';
      proxy.castShadow = true;
      proxy.layers.set(SHADOW_LAYER);
      scene.add(proxy);
      batches.push({ proxy, records });
    }
  }
  for (const light of lights) light.shadow.camera.layers.enable(SHADOW_LAYER);
  // If a chapter changes a door, asset or visibility, immediately return the
  // affected batch to ordinary shadow rendering. No stale silhouettes.
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function(...args) {
    previous.apply(this, args);
    for (const { proxy, records } of batches) {
      if (!proxy.visible) continue;
      for (const { mesh, matrix, version } of records) {
        if (matrix.equals(mesh.matrixWorld) && visible(mesh, scene)
          && version === mesh.geometry.attributes.position.version) continue;
        proxy.visible = false;
        for (const record of records) record.mesh.castShadow = true;
        break;
      }
    }
  };
}
