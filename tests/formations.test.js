import { it, expect } from 'vitest';
import * as THREE from 'three';
import { cullFormations } from '../worlds/lanternfall/formations.js';

it('retains a formation’s clipped wing, lights and slot colours and restores data for other views', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
  const hull = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
  const light = new THREE.InstancedMesh(new THREE.BoxGeometry(), hull.material, 4);
  light.instanceMatrix = hull.instanceMatrix;
  hull.name = 'Formation / warden';
  hull.add(light);
  scene.add(hull);
  for (const [i, x] of [120, 0, -50, 10.2].entries()) {
    hull.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, -10));
    hull.setColorAt(i, new THREE.Color(i, 0, 0));
  }
  const original = hull.instanceMatrix.array.slice(), colors = hull.instanceColor.array.slice();
  scene.updateMatrixWorld();
  cullFormations(scene);
  scene.onBeforeRender(null, scene, camera);
  expect([hull.count, light.count]).toEqual([2, 2]);
  expect([hull.instanceColor.getX(0), hull.instanceColor.getX(1)]).toEqual([1, 3]);
  expect(hull.instanceMatrix.array[28]).toBeCloseTo(10.2);
  scene.onAfterRender();
  expect([hull.count, light.count]).toEqual([4, 4]);
  expect(hull.instanceMatrix.array).toEqual(original);
  expect(hull.instanceColor.array).toEqual(colors);
});
