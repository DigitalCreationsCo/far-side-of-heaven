// Pure Three.js doorway opening utilities for Mercer walk-in modules (L1, zero Rapier dependency).
import { Float32BufferAttribute, Matrix4, Vector3 } from 'three';

function hasAncestor(mesh, assembly, pattern) {
  for (let part = mesh; part && part !== assembly; part = part.parent) {
    if (pattern.test(part.name)) return true;
  }
  return false;
}

function hingeMatrix(x, z, yaw) {
  return new Matrix4()
    .makeTranslation(x, 0, z)
    .multiply(new Matrix4().makeRotationY(yaw))
    .multiply(new Matrix4().makeTranslation(-x, 0, -z));
}

function isAlreadyOpened(root) {
  return Boolean(root?.userData?.__freeblockDoorsOpened || root?.userData?.__doorsOpened);
}

function markOpened(root) {
  if (!root) return;
  root.userData.__freeblockDoorsOpened = true;
  root.userData.__doorsOpened = true;
}

export function openBankDoors(assembly) {
  if (!assembly || isAlreadyOpened(assembly)) return false;
  assembly.updateWorldMatrix(true, true);
  // The bank exported both leaves into the facade and glazing primitives. Isolate
  // the leaf volume in module coordinates and rotate it around each jamb.
  const hingeZ = -0.42;
  const swing = [hingeMatrix(-0.99, hingeZ, Math.PI / 2), hingeMatrix(0.99, hingeZ, -Math.PI / 2)];
  const moduleInverse = assembly.matrixWorld.clone().invert();
  const point = new Vector3();
  const axis = new Vector3();
  let anyMoved = false;
  assembly.traverse(node => {
    if (!node.isMesh || !hasAncestor(node, assembly, /^(front_facade_wall|glass_storefront_front)$/)) return;
    const geometry = node.geometry;
    const positions = geometry.getAttribute('position');
    if (!positions) return;
    const normals = geometry.getAttribute('normal');
    const tangents = geometry.getAttribute('tangent');
    const toModule = moduleInverse.clone().multiply(node.matrixWorld);
    const fromModule = toModule.clone().invert();
    const transforms = swing.map(matrix => fromModule.clone().multiply(matrix).multiply(toModule));
    const replacement = new Float32BufferAttribute(new Float32Array(positions.count * 3), 3);
    const newNormals = normals && new Float32BufferAttribute(new Float32Array(normals.count * 3), 3);
    const newTangents = tangents && new Float32BufferAttribute(new Float32Array(tangents.count * 4), 4);
    let moved = false;
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(toModule);
      const belongsToLeaf =
        Math.abs(point.x) <= 0.995 &&
        point.y >= 0.011 &&
        point.y <= 2.734 &&
        Math.abs(point.z - hingeZ) < 0.108;
      const transform = belongsToLeaf && transforms[point.x < 0 ? 0 : 1];
      point.fromBufferAttribute(positions, i);
      if (transform) {
        point.applyMatrix4(transform);
        moved = true;
      }
      replacement.setXYZ(i, point.x, point.y, point.z);
      if (normals) {
        axis.fromBufferAttribute(normals, i);
        if (transform) axis.transformDirection(transform);
        newNormals.setXYZ(i, axis.x, axis.y, axis.z);
      }
      if (tangents) {
        axis.fromBufferAttribute(tangents, i);
        if (transform) axis.transformDirection(transform);
        newTangents.setXYZW(i, axis.x, axis.y, axis.z, tangents.getW(i));
      }
    }
    if (!moved) return;
    anyMoved = true;
    geometry.setAttribute('position', replacement);
    if (normals) geometry.setAttribute('normal', newNormals);
    if (tangents) geometry.setAttribute('tangent', newTangents);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
  markOpened(assembly);
  return anyMoved;
}

export function openModuleDoors(id, root) {
  if (!root) return false;
  if (id === 'mod_base_street') {
    // Hide static vehicle templates while keeping child templates visible for dynamic vehicles.
    const templates = root.getObjectByName('veh_templates');
    if (templates) templates.visible = false;
    return false;
  }
  if (isAlreadyOpened(root)) return false;
  if (id === 'mod_bank_lobby') {
    return openBankDoors(root);
  }
  let anyOpened = false;
  for (const [name, yaw] of Object.entries({
    door_left: Math.PI / 2,
    door_right: -Math.PI / 2,
    bar_entrance_door: Math.PI / 2,
  })) {
    const door = root.getObjectByName(name);
    if (door) {
      door.rotateY(yaw);
      anyOpened = true;
    }
  }
  markOpened(root);
  return anyOpened;
}

export function openDoors(modules) {
  for (const { id, root } of modules || []) {
    openModuleDoors(id, root);
  }
}
