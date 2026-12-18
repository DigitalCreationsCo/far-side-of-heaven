import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBattleVisibility } from '../worlds/frozen-battle/visibility.js';
import { specializeFire } from '../worlds/frozen-battle/fire-sampling.js';
import { createFrozenPipeline } from '../worlds/frozen-battle/pipeline-local.js';

describe('held battle visibility', () => {
  it('keeps partial intersections, colours and tier prefixes across opposing views and shadow renders', () => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial(), 12);
    for (let i = 0; i < 12; i++) {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i === 1 ? 10.5 : 0, 0, i % 2 ? -10 : 10));
      mesh.setColorAt(i, new THREE.Color(i, 0, 0));
    }
    const original = mesh.instanceMatrix.array.slice();
    const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
    const visibility = createBattleVisibility(new THREE.Group().add(mesh), new THREE.Group(), 0);
    const ids = () => Array.from({ length: mesh.count }, (_, i) => mesh.instanceColor.getX(i));
    visibility.select(camera);
    expect(ids()).toEqual([1,3,5,7,9,11]);
    visibility.restoreCounts();
    expect(mesh.count).toBe(12);
    const version = mesh.instanceMatrix.version;
    visibility.select(camera);
    expect(mesh.instanceMatrix.version).toBe(version);
    visibility.restoreCounts();
    mesh.count = 4;
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld();
    visibility.select(camera);
    expect(ids()).toEqual([0,2]);
    expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 96 }]);
    visibility.restoreCounts();
    expect(mesh.count).toBe(4);
    mesh.count = 12;
    visibility.select(camera, true);
    expect(mesh.instanceMatrix.array).toEqual(original);
    expect(ids()).toEqual(Array.from({ length: 12 }, (_, i) => i));
  });

  it('bounds ballistic movement at the held instant and keeps spin attached to each fragment', () => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3000 * 3), 3));
    const attr = (name, size) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(10 * size), size));
    attr('aBirth', 1); attr('aSpin', 4); attr('aP0', 3); attr('aV', 3); attr('aScale', 3);
    for (let i = 0; i < 10; i++) {
      g.attributes.aP0.setXYZ(i, 0, 0, 10);
      g.attributes.aV.setXYZ(i, 0, 0, i % 2 ? -10 : 10);
      g.attributes.aSpin.setX(i, i);
      g.attributes.aScale.setXYZ(i, 1, 1, 1);
    }
    g.userData.bornCounts = { high: 10 };
    g.instanceCount = 6;
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
    const vis = createBattleVisibility(new THREE.Group(), new THREE.Group().add(mesh), 2);
    vis.select(new THREE.PerspectiveCamera());
    expect(g.instanceCount).toBe(3);
    expect(g.attributes.aSpin.getX(2)).toBe(5);
    expect(g.attributes.aV.getZ(2)).toBe(-10);
    vis.restoreCounts();
    expect(g.instanceCount).toBe(6);
  });
});

it('retains the exact base-level density texels, repeat addressing and original warp texture', () => {
  const tex = new THREE.Data3DTexture(new Uint8Array([1,2,3,4,5,6,7,8]), 1, 1, 2);
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  const material = new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: tex } }, fragmentShader: 'return textureLod(uNoise, p, 0.0).g;',
  });
  const storage = specializeFire([{ mesh: { material, visible: true } }]);
  expect(storage.image.data).toEqual(new Uint8Array([2,6]));
  expect(storage.wrapR).toBe(THREE.RepeatWrapping);
  expect(storage.format).toBe(THREE.RedFormat);
  expect(material.uniforms.uNoise.value).toBe(tex);
  expect(material.fragmentShader).toContain('textureLod(uBillow, p, 0.0).r');
});

it('skips single-sample accumulation but supports multi-sample film, resize, and cached presentation', () => {
  let target;
  const writes = [];
  const renderer = {
    setRenderTarget(next) { target = next; },
    setClearColor() {}, clear() {},
    render(object) {
      if (object.material?.uniforms?.w) writes.push(target);
    },
  };
  const pipeline = createFrozenPipeline(renderer, 640, 360);
  const world = { prepare() {}, scene: new THREE.Scene(), fx: new THREE.Scene() };
  const view = () => ({ pos: new THREE.Vector3(), aim: new THREE.Vector3(0,0,-1), fov: 60 });
  pipeline.render(world, view);
  expect(writes).toHaveLength(0);
  pipeline.render(world, view, { samples: 2 });
  expect(writes).toHaveLength(2);
  expect(writes[0]).toBe(writes[1]);
  pipeline.resize(800, 450);
  pipeline.render(world, view);
  pipeline.present(1);
  expect(writes).toHaveLength(2);
  pipeline.dispose();
});
