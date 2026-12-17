import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { freezeStaticMeshes } from '../worlds/frozen-battle/static-batch.js';

function translatedInstance(x) {
  return new THREE.Matrix4().makeTranslation(x, 0, 0);
}

describe('freezeStaticMeshes', () => {
  it('collapses instanced buckets with matching geometry and material into baked world transforms', async () => {
    const scene = new THREE.Scene();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial();
    const firstParent = new THREE.Group();
    const secondParent = new THREE.Group();
    firstParent.position.set(10, 0, 0);
    secondParent.position.set(-20, 0, 0);
    scene.add(firstParent, secondParent);

    const first = new THREE.InstancedMesh(geometry, material, 2);
    first.setMatrixAt(0, translatedInstance(1));
    first.setMatrixAt(1, translatedInstance(2));
    const second = new THREE.InstancedMesh(geometry, material, 2);
    second.setMatrixAt(0, translatedInstance(3));
    second.setMatrixAt(1, translatedInstance(4));
    firstParent.add(first);
    secondParent.add(second);

    const result = await freezeStaticMeshes(scene, { cellSize: Infinity });

    expect(result.stats.instancedSources).toBe(2);
    expect(result.stats.mergedInstancedMeshes).toBe(1);
    expect(result.group.children).toHaveLength(1);
    expect(first.parent).toBeNull();
    expect(second.parent).toBeNull();

    const merged = result.group.children[0];
    expect(merged.count).toBe(4);
    const positions = [];
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < merged.count; index++) {
      merged.getMatrixAt(index, matrix);
      positions.push(Math.round(matrix.elements[12]));
    }
    expect(positions.sort((a, b) => a - b)).toEqual([-17, -16, 11, 12]);
  });

  it('merges regular meshes in world space by material and attribute signature', async () => {
    const scene = new THREE.Scene();
    const material = new THREE.MeshBasicMaterial();
    const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    first.position.x = 2;
    second.position.x = -2;
    scene.add(first, second);

    const result = await freezeStaticMeshes(scene, { cellSize: Infinity });

    expect(result.stats.regularSources).toBe(2);
    expect(result.stats.mergedRegularMeshes).toBe(1);
    expect(result.group.children).toHaveLength(1);
    expect(first.parent).toBeNull();
    expect(second.parent).toBeNull();

    const merged = result.group.children[0];
    merged.geometry.computeBoundingBox();
    expect(merged.geometry.boundingBox.min.x).toBeCloseTo(-2.5);
    expect(merged.geometry.boundingBox.max.x).toBeCloseTo(2.5);
    expect(merged.geometry.attributes.position.count).toBe(48);
    expect(merged.geometry.index.count).toBe(72);
    expect(new Set(merged.geometry.index.array).size).toBe(48);
  });

  it('retains the triangle stream when merging indexed and unindexed parts', async () => {
    const scene = new THREE.Scene(), material = new THREE.MeshBasicMaterial();
    const box = new THREE.BoxGeometry();
    const other = box.toNonIndexed().translate(2, 1, 0);
    scene.add(new THREE.Mesh(box, material), new THREE.Mesh(other, material));
    const { group } = await freezeStaticMeshes(scene, { cellSize: Infinity });
    expect(group.children).toHaveLength(1);
    const merged = group.children[0].geometry.toNonIndexed();
    const expanded = box.toNonIndexed();
    for (const [name, attr] of Object.entries(merged.attributes)) {
      expect([...attr.array]).toEqual([...expanded.attributes[name].array, ...other.attributes[name].array]);
    }
  });

  it('keeps spatially separated small meshes in separate culling buckets', async () => {
    const scene = new THREE.Scene();
    const material = new THREE.MeshBasicMaterial();
    const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    first.position.x = -100;
    second.position.x = 100;
    scene.add(first, second);

    const result = await freezeStaticMeshes(scene, { cellSize: 10 });

    expect(result.stats.mergedRegularMeshes).toBe(2);
    expect(result.group.children).toHaveLength(2);
  });

  it('leaves excluded, invisible, skinned and multi-material sources untouched', async () => {
    const scene = new THREE.Scene();
    const material = new THREE.MeshBasicMaterial();
    const excluded = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const invisible = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const multiMaterial = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [material]);
    const instancedGeometry = new THREE.InstancedBufferGeometry();
    instancedGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    const gpuInstanced = new THREE.Mesh(instancedGeometry, material);
    invisible.visible = false;
    scene.add(excluded, invisible, multiMaterial, gpuInstanced);

    const result = await freezeStaticMeshes(scene, {
      cellSize: Infinity,
      include: object => object !== excluded,
    });

    expect(result.stats.sourceMeshes).toBe(0);
    expect(result.group.children).toHaveLength(0);
    expect(excluded.parent).toBe(scene);
    expect(invisible.parent).toBe(scene);
    expect(multiMaterial.parent).toBe(scene);
    expect(gpuInstanced.parent).toBe(scene);
  });

  it('orders instances by cumulative detail class and applies quality detail levels', async () => {
    const scene = new THREE.Scene();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial();
    const mesh = new THREE.InstancedMesh(geometry, material, 8);
    for (let index = 0; index < 8; index++) mesh.setMatrixAt(index, translatedInstance(index + 1));
    scene.add(mesh);

    const result = await freezeStaticMeshes(scene, {
      cellSize: Infinity,
      lod: { center: [0, 0], radius: 0, focalPixels: 700 },
    });
    const merged = result.group.children[0];
    expect(merged.userData.detailCounts[3]).toBe(8);
    expect(merged.userData.detailClassCounts[0]).toBeGreaterThan(0);

    const { applyStaticDetailLevel } = await import('../worlds/frozen-battle/static-batch.js');
    applyStaticDetailLevel(result.group, 'critical');
    expect(merged.count).toBe(merged.userData.detailCounts[0]);
    applyStaticDetailLevel(result.group, 'high');
    expect(merged.count).toBe(8);
  });
});
