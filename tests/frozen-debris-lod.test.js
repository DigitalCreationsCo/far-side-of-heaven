import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyBallisticDebrisDensity, prepareBallisticDebrisLod } from '../worlds/frozen-battle/debris-lod.js';

function debrisMesh() {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(new Float32Array([
    1, 1, 1,
    4, 4, 4,
    2, 2, 2,
  ]), 3));
  geometry.setAttribute('aP0', new THREE.InstancedBufferAttribute(new Float32Array([
    10, 0, 0,
    20, 0, 0,
    30, 0, 0,
  ]), 3));
  geometry.instanceCount = 3;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
}

describe('frozen battle ballistic debris LOD', () => {
  it('sorts ballistic instances largest first without changing their payload association', () => {
    const root = new THREE.Group();
    const mesh = debrisMesh();
    root.add(mesh);

    prepareBallisticDebrisLod(root);

    expect(Array.from(mesh.geometry.attributes.aScale.array.slice(0, 3))).toEqual([4, 4, 4]);
    expect(Array.from(mesh.geometry.attributes.aP0.array.slice(0, 3))).toEqual([20, 0, 0]);
    expect(Array.from(mesh.geometry.attributes.aP0.array.slice(6, 9))).toEqual([10, 0, 0]);
    expect(mesh.geometry.userData.fullInstanceCount).toBe(3);
  });

  it('truncates density by quality tier while preserving the sorted largest fragments', () => {
    const root = new THREE.Group();
    const mesh = debrisMesh();
    root.add(mesh);
    prepareBallisticDebrisLod(root);

    applyBallisticDebrisDensity(root, 'critical');
    expect(mesh.geometry.instanceCount).toBe(1);
    applyBallisticDebrisDensity(root, 'low');
    expect(mesh.geometry.instanceCount).toBe(2);
    applyBallisticDebrisDensity(root, 'high');
    expect(mesh.geometry.instanceCount).toBe(3);
  });
});
