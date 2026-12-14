import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Object3D } from 'three';

// Transforming packed GLB coordinates in place would clamp meter-space positions
// back into the normalized integer range. Decode before applying a world matrix.
export function bakeStaticGeometry(mesh, matrix) {
  const source = mesh.geometry;
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const values = new Float32Array(attribute.count * attribute.itemSize);
    for (let i = 0; i < attribute.count; i++) {
      for (let channel = 0; channel < attribute.itemSize; channel++) {
        values[i * attribute.itemSize + channel] = attribute.getComponent(i, channel);
      }
    }
    geometry.setAttribute(name, new Float32BufferAttribute(values, attribute.itemSize));
  }
  if (source.index) geometry.setIndex(source.index.clone());
  geometry.applyMatrix4(matrix);
  return geometry;
}

export function createStaticInstances(geometry, material, instances) {
  const transform = new Object3D();
  const color = new Color();
  // Three r180 uses a uniform-backed instance buffer on WebGL2 for short batches.
  const mesh = new InstancedMesh(geometry, material, Math.max(instances.length, 1001));
  mesh.count = instances.length;
  instances.forEach(({ x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0, tint }, index) => {
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, yaw, roll, 'YXZ');
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    if (tint !== undefined) mesh.setColorAt(index, color.set(tint));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
