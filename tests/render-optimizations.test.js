import { batchArchitecture } from '../worlds/seijaku/architecture.js';
import { batchGardenShadows } from '../worlds/seijaku/shadow-batches.js';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { footprintInView } from '../src/performance.js';
import { indexRepeatedVertices } from '../src/index-instances.js';
import { clusterStaticInstances } from '../src/instance-clusters.js';
import { optimizeLocalLights } from '../src/local-lights.js';
import { createCompositor } from '../src/compositor.js';

describe('conservative neighbour visibility', () => {
  const pose = { x: 0, z: 0, heading: 0 };
  it('rejects a finite footprint wholly behind the camera and keeps unbounded and overhead views', () => {
    const circle = { type: 'circle', center: [0, 10], radius: 3 };
    expect(footprintInView(circle, pose, 0, 70, 1.5)).toBe(false);
    expect(footprintInView(circle, { ...pose, heading: Math.PI }, 0, 70, 1.5)).toBe(true);
    expect(footprintInView(circle, pose, 1.3, 70, 1.5)).toBe(true);
    expect(footprintInView(null, pose, 0, 70, 1.5)).toBe(true);
    expect(footprintInView({ ...circle, radius: 12 }, pose, 0, 70, 1.5)).toBe(true);
  });

  it('retains a rotated corner and all projected points at different aspect ratios and pitches', () => {
    const rect = { type: 'rect', center: [10, -3], width: 2, depth: 13, rotation: -Math.PI / 4 };
    expect(footprintInView(rect, pose, 0, 90, 1)).toBe(true);
    expect(footprintInView({ ...rect, rotation: 0 }, pose, 0, 55, 1)).toBe(false);
    for (const aspect of [0.6, 1, 2]) for (const pitch of [-1, 0, 0.6]) {
      const camera = new THREE.PerspectiveCamera(68, aspect, 0.1, 100);
      camera.rotation.set(pitch, 0.8, 0, 'YXZ');
      camera.updateMatrixWorld();
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
        const point = new THREE.Vector3(x, y, 0.94).unproject(camera);
        const circle = { type: 'circle', radius: 1e-5, center: [point.x, point.z] };
        expect(footprintInView(circle, { ...pose, heading: 0.8 }, pitch, 68, aspect)).toBe(true);
      }
    }
  });
});

it('indexes only equal vertices and preserves normal seams and per-instance attributes', () => {
  const g = new THREE.BoxGeometry().toNonIndexed();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 2);
  const extra = new THREE.InstancedBufferAttribute(new Float32Array([7, 9]), 1);
  g.setAttribute('custom', extra);
  const attrs = Object.values(g.attributes).filter(a => a !== extra);
  indexRepeatedVertices(mesh);
  expect(new Set(g.index.array).size).toBe(24);
  expect(g.attributes.custom).toBe(extra);
  for (const attr of attrs) {
    const data = new Uint32Array(attr.array.buffer);
    for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) {
      expect(data[i * attr.itemSize + k]).toBe(data[g.index.getX(i) * attr.itemSize + k]);
    }
  }
});

it('partitions rigid geometry without losing colours, transforms, custom attributes, or shadow coverage', () => {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  const info = new THREE.InstancedBufferAttribute(new Float32Array(64), 1);
  geometry.setAttribute('info', info);
  const source = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 64);
  source.position.y = 7;
  source.castShadow = true;
  group.add(source);
  for (let i = 0; i < 64; i++) {
    source.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i % 2 ? -i : i, 0, 0));
    source.setColorAt(i, new THREE.Color(i / 64, 0, 0));
    info.setX(i, i);
  }
  clusterStaticInstances(group, 192);
  expect(group.children).toHaveLength(4);
  const ids = new Set();
  for (const mesh of group.children) {
    expect(mesh.position.y).toBe(7);
    expect(mesh.castShadow).toBe(true);
    expect(mesh.geometry.index).toBe(geometry.index);
    for (let j = 0; j < mesh.count; j++) {
      const i = mesh.geometry.attributes.info.getX(j);
      const p = new THREE.Vector3().fromArray(mesh.instanceMatrix.array, j * 16 + 12);
      expect(p.x).toBe(i % 2 ? -i : i);
      expect(mesh.instanceColor.getX(j)).toBe(i / 64);
      expect(mesh.boundingSphere.containsPoint(p)).toBe(true);
      ids.add(i);
    }
  }
  expect(ids.size).toBe(64);
});

it('retains custom shader hooks and the original point shadow path', () => {
  const mat = new THREE.MeshStandardMaterial();
  mat.onBeforeCompile = shader => { shader.custom = true; };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat);
  optimizeLocalLights(mesh);
  optimizeLocalLights(mesh);
  const shader = { fragmentShader: '#include <lights_fragment_begin>' };
  mat.onBeforeCompile(shader);
  expect(shader.custom).toBe(true);
  expect(shader.fragmentShader).toContain('pointLight.distance > 0.0');
  expect(shader.fragmentShader).toContain('getPointShadow(');
  expect(shader.fragmentShader).toContain('if (directLight.visible)');
});

it('uses the two-layer shader for normal borders and the full path for three layers and diagnostics', () => {
  const materials = [];
  const renderer = { setRenderTarget() {}, render(scene) { materials.push(scene.children[0].material); } };
  const settings = { maxSlots: 4 };
  const compositor = createCompositor(renderer, settings);
  const slots = [0, 1, 2].map(i => ({ i, j: 0, weight: 1, opacity: 1, reveal: 1, texture: new THREE.Texture() }));
  compositor.draw(slots.slice(0, 2), slots[0]);
  compositor.draw(slots, slots[0]);
  settings.debugMode = 1;
  compositor.draw(slots.slice(0, 2), slots[0]);
  expect(materials.map(m => m.defines.TWO_LAYERS)).toEqual([1, undefined, undefined]);
  expect(materials[0].uniforms).toBe(materials[1].uniforms);
  compositor.dispose();
});

it('keeps animated foliage separate and restores original shadow casters when a group moves', () => {
  const scene = new THREE.Scene(), group = new THREE.Group(), sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  scene.add(group, sun);
  const g = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  for (let i = 0; i < 5; i++) {
    const obj = new THREE.Mesh(g, material);
    obj.position.set(i, 0, i);
    obj.castShadow = true;
    group.add(obj);
  }
  group.children[4].customDepthMaterial = new THREE.MeshDepthMaterial();
  batchGardenShadows(scene);
  const proxy = scene.getObjectByName('Garden shadow casters');
  expect(proxy.layers.test(new THREE.PerspectiveCamera().layers)).toBe(false);
  expect(proxy.layers.test(sun.shadow.camera.layers)).toBe(true);
  expect(proxy.geometry.index.count).toBe(4 * g.index.count);
  scene.onBeforeRender();
  expect(group.children.map(m => m.castShadow)).toEqual([false, false, false, false, true]);
  group.position.x += 1;
  scene.updateMatrixWorld(true);
  scene.onBeforeRender();
  expect(group.children.every(m => m.castShadow)).toBe(true);
  expect(proxy.visible).toBe(false);
});

it('merges only matching garden finishes and restores moving doors and their shadows', async () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), door = new THREE.Group();
  sun.castShadow = true;
  scene.add(sun, door);
  const wood = new THREE.MeshPhysicalMaterial({ map: new THREE.Texture() });
  const original = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), wood.clone());
    mesh.castShadow = true;
    mesh.position.set(i, 0, 0);
    if (i === 2) mesh.material.map = new THREE.Texture();
    if (i === 3) mesh.material.normalScale.x += 0.001;
    if (i === 4) mesh.material.transparent = true;
    if (i === 5) mesh.material.onBeforeCompile = () => {};
    (i === 0 ? door : scene).add(mesh);
    original.push(mesh);
  }
  await batchArchitecture(scene, async () => {});
  batchGardenShadows(scene);
  const proxy = scene.getObjectByName('Garden architecture');
  expect(proxy.geometry.index.count).toBe(72);
  expect(proxy.geometry.attributes.position.count).toBe(48);
  scene.updateMatrixWorld(true);
  scene.onBeforeRender();
  expect(original.map(m => m.layers.mask)).toEqual([0, 0, 1, 1, 1, 1]);
  door.position.x = 2;
  scene.updateMatrixWorld(true);
  scene.onBeforeRender();
  expect(proxy.visible).toBe(false);
  expect(original.every(mesh => mesh.layers.mask === 1 && mesh.castShadow)).toBe(true);
});

it('preserves varying linear wood tints and restores independent meshes if a tint changes', async () => {
  const scene = new THREE.Scene();
  const make = r => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(r, 0.5, 0.75) }));
  const a = make(0.175), b = make(0.225);
  scene.add(a, b);
  await batchArchitecture(scene, async () => {});
  const merged = scene.getObjectByName('Garden architecture');
  expect(merged.material.vertexColors).toBe(true);
  expect(merged.material.color.getHex()).toBe(0xffffff);
  expect(merged.geometry.attributes.color.getX(0)).toBeCloseTo(0.175);
  expect(merged.geometry.attributes.color.getX(24)).toBeCloseTo(0.225);
  b.material.color.r = 0.5;
  scene.onBeforeRender();
  expect(merged.visible).toBe(false);
  expect(a.layers.mask).toBe(1);
  expect(b.layers.mask).toBe(1);
});
