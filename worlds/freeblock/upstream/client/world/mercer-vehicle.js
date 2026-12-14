import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function vehicleModel(group, wheels, headMat, tailMat, length, width, resources) {
  let disposed = false;
  return {
    group, wheels, headMat, tailMat, length, width,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const resource of resources) resource.dispose();
    },
  };
}

function makeFallback(name, length, width) {
  const group = new T.Group();
  group.name = name || 'FreeBlock coupe';
  group.userData.ciwCharacterLayer = true;
  const body = new T.Group();
  body.scale.set(width / 1.842, length / 3.61, length / 3.61);
  group.add(body);
  const paintColor = name?.includes('taxi') ? 0xe2a51f : name?.includes('sedan') ? 0x374151 : 0xaa2033;
  const paint = new T.MeshStandardMaterial({ color: paintColor, roughness: .34, metalness: .33 });
  const glass = new T.MeshStandardMaterial({ color: 0x344655, roughness: .18, metalness: .2 });
  const trim = new T.MeshStandardMaterial({ color: 0x262b31, roughness: .62 });
  const silver = new T.MeshStandardMaterial({ color: 0xadb3b7, roughness: .3, metalness: .55 });
  const head = new T.MeshStandardMaterial({ color: 0xffe8c3, emissive: 0xffd198, emissiveIntensity: .35 });
  const tail = new T.MeshStandardMaterial({ color: 0xb22930, emissive: 0xf24d51, emissiveIntensity: .26 });
  function mesh(geometry, material, x, y, z) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = true;
    part.receiveShadow = true;
    body.add(part);
    return part;
  }
  const box = (material, x, y, z, w, h, d) => mesh(new T.BoxGeometry(w, h, d), material, x, y, z);
  box(paint, 0, .54, 0, 1.63, .51, 3.45);
  box(paint, 0, .81, 1.06, 1.56, .143, 1.03);
  box(glass, 0, 1.024, -.32, 1.49, .58, 1.75);
  box(paint, 0, 1.325, -.35, 1.52, .065, 1.68);
  box(trim, 0, .37, 1.75, 1.62, .155, .11);
  box(trim, 0, .38, -1.75, 1.62, .155, .11);
  box(silver, 0, .51, 1.744, .57, .17, .02);
  for (const side of [-1, 1]) {
    box(trim, side * .85, .94, .41, .19, .11, .15);
    box(silver, side * .826, .69, -.12, .013, .038, .21);
    box(head, side * .56, .652, 1.727, .32, .113, .05);
    box(tail, side * .59, .672, -1.727, .31, .11, .05);
  }
  // The body panels never move relative to each other. Merge before adding
  // the rotating wheels, keeping the front and rear light materials independent.
  for (const material of [paint, trim, silver, head, tail]) {
    const parts = body.children.filter(part => part.material === material);
    for (const part of parts) {
      part.updateMatrix();
      part.geometry.applyMatrix4(part.matrix);
      part.removeFromParent();
    }
    const combined = mergeGeometries(parts.map(part => part.geometry));
    mesh(combined, material, 0, 0, 0);
    for (const part of parts) part.geometry.dispose();
  }
  const tire = new T.CylinderGeometry(.282, .282, .22, 16);
  const hub = new T.CylinderGeometry(.16, .16, .024, 12);
  tire.rotateZ(Math.PI / 2);
  hub.rotateZ(Math.PI / 2);
  // Each axle rotates as a unit. Sharing a mesh for the left and right
  // tires preserves both silhouettes while reducing shadow and color draws.
  const wheels = [];
  for (const [part, material, spacing] of [[tire, trim, .8], [hub, silver, .921]]) {
    const left = part.clone().translate(-spacing, 0, 0);
    const right = part.translate(spacing, 0, 0);
    const pair = mergeGeometries([left, right]);
    left.dispose();
    right.dispose();
    for (const z of [-1.05, 1.08]) wheels.push(mesh(pair, material, 0, .28, z));
  }
  const resources = new Set();
  body.traverse(node => {
    if (!node.isMesh) return;
    resources.add(node.geometry);
    resources.add(node.material);
  });
  return vehicleModel(group, wheels, head, tail, length, width, resources);
}

export function mercerVehicle(scene, name = 'veh_coupe_crimson_east', length = 3.6, width = 1.8) {
  const source = scene?.getObjectByName(name);
  if (!source) return makeFallback(name, length, width);

  const model = source.clone(true);
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);

  const headMeshes = [];
  const tailMeshes = [];
  model.traverse(node => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    if (materials.some(material => material?.name === 'emissive_car_headlight')) headMeshes.push(node);
    if (materials.some(material => material?.name === 'emissive_car_taillight')) tailMeshes.push(node);
  });
  if (!headMeshes.length || !tailMeshes.length) return makeFallback(name, length, width);

  const bounds = new T.Box3().setFromObject(model, true);
  const size = bounds.getSize(new T.Vector3());
  if (!(size.x > 0 && size.y > 0 && size.z > 0)) return makeFallback(name, length, width);
  const headBounds = new T.Box3();
  for (const node of headMeshes) headBounds.expandByObject(node, true);
  const center = bounds.getCenter(new T.Vector3());
  if (headBounds.getCenter(new T.Vector3()).z < center.z) model.rotation.y = Math.PI;

  model.scale.x *= width / size.x;
  model.scale.y *= length / size.z;
  model.scale.z *= length / size.z;
  bounds.setFromObject(model, true).getCenter(center);
  model.position.set(-center.x, -bounds.min.y, -center.z);

  const lampMaterials = new Map();
  model.traverse(node => {
    if (!node.isMesh) return;
    const cloneLamp = material => {
      if (material?.name !== 'emissive_car_headlight' && material?.name !== 'emissive_car_taillight') return material;
      if (!lampMaterials.has(material.name)) lampMaterials.set(material.name, material.clone());
      return lampMaterials.get(material.name);
    };
    node.material = Array.isArray(node.material) ? node.material.map(cloneLamp) : cloneLamp(node.material);
  });

  const group = new T.Group();
  group.name = name;
  group.userData.ciwCharacterLayer = true;
  group.add(model);

  // The loaded district owns the original mesh buffers, textures, and body materials.
  return vehicleModel(group, [], lampMaterials.get('emissive_car_headlight'),
    lampMaterials.get('emissive_car_taillight'), length, width, lampMaterials.values());
}
