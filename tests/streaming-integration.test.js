import { describe, it, expect } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { blendAt, advance } from '../src/atlas.js';
import { createStreamingPlan, TRANSITION_OUTER_FRACTION } from '../src/streaming.js';
import { warmPasses } from '../src/warmup.js';
import { createWorldHost } from '../src/worlds.js';
import { createCompositor } from '../src/compositor.js';

function map(halfSize) {
  const atlas = { worldAt: (i, j) => ({ id: `${i},${j}`, halfSize: i ? 60 : halfSize }) };
  const radius = (i, j) => atlas.worldAt(i, j).halfSize;
  const plan = createStreamingPlan(atlas);
  function visit(position) {
    const blend = blendAt(position, radius, radius(position.i, position.j) * TRANSITION_OUTER_FRACTION);
    return { ids: plan(position, blend), visible: blend.slots.filter(slot => slot.visible) };
  }
  return { radius, visit };
}

function weightOf(blend, i, j) {
  return blend.slots.find(slot => slot.i === i && slot.j === j)?.weight ?? 0;
}

describe('streaming integration', () => {
  it('uses positional preload outside the visual fade band without a fixed size clamp', () => {
    for (const size of [0.5, 10, 28, 52, 60, 300, 470, 10000]) {
      const preload = Math.max(size * TRANSITION_OUTER_FRACTION, Math.min(120 + Math.max(30, size * 0.2), size * 0.8));
      const centre = { i: 0, j: 0, u: 0, v: 0 };
      for (const sign of [-1, 1]) for (const axis of ['u', 'v']) {
        const { radius, visit } = map(size);
        const atDistance = distance => visit({ ...centre, [axis]: sign * (size - distance) / radius(0, 0) });
        expect(visit(centre).ids).toEqual(['0,0']);
        expect(atDistance(preload + Math.min(0.05, preload * 0.05)).ids.length).toBe(1);
        expect(atDistance(preload - Math.min(0.05, preload * 0.05)).ids.length).toBe(2);
        expect(visit({ ...centre, [axis]: sign }).visible.length).toBe(2);
      }
    }
  });

  it('completes destination arrival before departure begins', () => {
    const radius = () => 100, band = 20;
    const approaching = blendAt({ i: 0, j: 0, u: 0.9, v: 0 }, radius, band, undefined, true);
    expect(weightOf(approaching, 0, 0)).toBe(1);
    expect(weightOf(approaching, 1, 0)).toBeGreaterThan(0);
    expect(weightOf(approaching, 1, 0)).toBeLessThan(1);

    const boundary = blendAt({ i: 0, j: 0, u: 1, v: 0 }, radius, band, undefined, true);
    expect(weightOf(boundary, 0, 0)).toBe(1);
    expect(weightOf(boundary, 1, 0)).toBe(1);

    const entered = blendAt({ i: 1, j: 0, u: -1, v: 0 }, radius, band, { i: 0, j: 0 }, true);
    expect(weightOf(entered, 0, 0)).toBe(1);
    expect(weightOf(entered, 1, 0)).toBe(1);

    const beyondOuterEdge = blendAt({ i: 1, j: 0, u: -0.8, v: 0 }, radius, band, { i: 0, j: 0 }, true);
    expect(weightOf(beyondOuterEdge, 0, 0)).toBe(0);
    expect(weightOf(beyondOuterEdge, 1, 0)).toBe(1);
  });

  it('carries overshoot in metres and keeps the old world through the entered edge area', () => {
    const { radius, visit } = map(10);
    let position = { i: 0, j: 0, u: 1, v: 0 };
    expect(visit(position).visible[0].weight).toBe(0.5);
    const walk = dx => visit(position = advance(position, dx, 0, radius));
    expect(walk(0.3).ids).toEqual(['1,0', '0,0']);
    expect(walk(1).ids).toEqual(['1,0', '0,0']);
    expect(walk(2).ids).toEqual(['1,0', '0,0']);
    expect(walk(10).ids).toEqual(['1,0']);
    expect(walk(-2).ids).toEqual(['1,0', '0,0']);
  });

  it('caps corner residency at three while retaining all four visible blend contributors', () => {
    const { visit } = map(52);
    expect(visit({ i: 0, j: 0, u: 0.87, v: -0.92 }).ids).toEqual(['0,0', '0,-1', '1,0']);
    const { ids, visible } = visit({ i: 0, j: 0, u: 1, v: -1 });
    expect(ids.length).toBeLessThanOrEqual(3);
    expect(visible.length).toBe(4);
    expect(visible.reduce((sum, slot) => sum + slot.weight, 0)).toBeCloseTo(1);
  });
});

function fakeRenderer() {
  return {
    shadowMap: {}, setClearColor() {}, render() {},
    getDrawingBufferSize: vector => vector.set(1920, 1080),
    setRenderTarget(target) { this.target = target; }, getRenderTarget() { return this.target; },
  };
}

describe('warm-up and world host lifecycle', () => {
  it('stages two geometries, two shader representatives and one image per frame without reparenting', async () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    for (let i = 0; i < 5; i++) {
      const map = new THREE.DataTexture(new Uint8Array(4), 1, 1);
      map.needsUpdate = true;
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map })));
    }
    const renderer = fakeRenderer(), counts = [];
    renderer.initTexture = () => counts.at(-1).images++;
    renderer.compileAsync = async batch => { counts.at(-1).materials += batch.children.length; };
    renderer.render = stage => { counts.at(-1).meshes += stage.children.length; };
    const pass = { scene, camera, target: null };
    const progress = [];
    await warmPasses(renderer, [pass, pass], () => true,
      () => counts.push({ images: 0, materials: 0, meshes: 0 }), value => progress.push(value));
    expect(progress).toEqual([.2, .4, .6, .8, 1]);
    expect(counts.map(count => count.images)).toEqual([1, 1, 1, 1, 1]);
    expect(counts.map(count => count.meshes)).toEqual([2, 2, 1, 0, 0]);
    expect(counts.map(count => count.materials)).toEqual([2, 2, 1, 0, 0]);
    expect(scene.children.every(child => child.parent === scene)).toBe(true);
  });

  it('warms shared material variants and the largest instance buffer without detaching the real mesh', async () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const material = new THREE.MeshBasicMaterial(), geometry = new THREE.BoxGeometry();
    const large = new THREE.InstancedMesh(geometry, material, 64);
    large.setColorAt(0, new THREE.Color('red'));
    scene.add(new THREE.Mesh(geometry, material), large, new THREE.InstancedMesh(geometry, material, 2));
    const renderer = fakeRenderer(), variants = [];
    renderer.compileAsync = async batch => variants.push(...batch.children);
    renderer.render = stage => {
      expect(stage.children[0]).toBe(large);
      expect(large.material.visible).toBe(false);
      expect(large.parent).toBe(scene);
    };
    const passes = [{ scene, camera, target: null }];
    await warmPasses(renderer, passes, () => true, async () => {});
    expect(variants).toEqual(scene.children);
    renderer.render = () => { throw new Error('cancel upload'); };
    await expect(warmPasses(renderer, passes, () => true, async () => {})).rejects.toThrow('cancel upload');
    expect(large.material).toBe(material);
    expect(large.frustumCulled).toBe(true);
    expect(large.parent).toBe(scene);
  });

  function hostWith(create) {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    return createWorldHost({ renderer, manifests: ['a', 'b', 'c'].map(id => ({ id })),
      urlWorlds: new URL('https://example.test/worlds/'), snapshot: compositor.snapshot, importWorld: async () => ({ create }) });
  }
  const flush = () => new Promise(resolve => setImmediate(resolve));

  it('discards stale queued and in-flight loads, including a fast re-request', async () => {
    const loaded = [], disposed = [];
    let resume;
    const host = hostWith(async ({ manifest: { id } }) => {
      loaded.push(id);
      if (loaded.length === 1) await new Promise(resolve => { resume = resolve; });
      return { frame() {}, dispose() { disposed.push(id); } };
    });
    host.request(['a', 'b', 'c']);
    await flush();
    host.release([]);
    host.request(['a']);
    resume();
    await flush();
    expect(loaded).toEqual(['a', 'a']);
    expect(disposed).toEqual(['a']);
    expect(host.worlds.get('a').status).toBe('ready');
    host.dispose();
  });

  it('releases a private film pass and keeps just a bounded image for the return trip', async () => {
    const disposed = [];
    const host = hostWith(({ renderer, camera }) => {
      const target = new THREE.WebGLRenderTarget(16, 16);
      const scene = new THREE.Scene(), geometry = new THREE.BoxGeometry(), map = new THREE.Texture();
      const material = new THREE.MeshBasicMaterial({ map });
      for (const item of [geometry, material, map, target]) item.addEventListener('dispose', () => disposed.push(item));
      scene.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material));
      return { frame() {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      } };
    });
    host.request(['a']);
    await flush();
    const a = host.worlds.get('a');
    host.draw(a, { x: 0, y: 1, z: 0, pitch: 0, heading: 0, fov: 60 }, { dt: 0, time: 0 });
    host.releaseRenderer();
    host.release([]);
    expect(a.status).toBe('idle');
    expect(disposed.length).toBe(4);
    expect(a.outputs.length).toBe(0);
    expect(a.preview.width).toBe(512);
    expect(a.preview.depthBuffer).toBe(false);
    host.request(['a']);
    await flush();
    host.tick(0.05);
    expect(a.preview).toBeTruthy();
    expect(a.reveal).toBeGreaterThan(0);
    expect(a.reveal).toBeLessThan(1);
    host.tick(0.14);
    expect(a.preview).toBeNull();
    host.dispose();
  });
});
