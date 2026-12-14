import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { createWorldHost, fetchManifests } from '../src/worlds.js';
import { acquireRendererView, assetSignal, setCurrentWorld } from '../src/host-context.js';

function fakeRenderer({ width = 64, height = 32 } = {}) {
  const size = { x: width, y: height };
  const renderer = {
    shadowMap: {}, autoClear: true, clippingPlanes: [], calls: [],
    setClearColor(color, alpha = 1) { renderer.clearColorValue = color; renderer.clearAlphaValue = alpha; },
    setClearAlpha(alpha) { renderer.clearAlphaValue = alpha; },
    getClearColor: color => color.set(renderer.clearColorValue ?? 0),
    getClearAlpha: () => renderer.clearAlphaValue ?? 1,
    clear() {}, render(scene, camera) { renderer.calls.push({ scene, camera }); },
    getDrawingBufferSize: vector => vector.set(size.x, size.y),
    setRenderTarget(target) { renderer.target = target; },
    getRenderTarget() { return renderer.target ?? null; },
    setSize(x, y) { size.x = x; size.y = y; },
  };
  return { renderer, size };
}

async function flushLoading() {
  for (let index = 0; index < 10; index++) await new Promise(resolve => setTimeout(resolve, 0));
}

function hostWith(create, { renderer, manifest, quality } = {}) {
  const actualRenderer = renderer ?? fakeRenderer().renderer;
  const host = createWorldHost({
    renderer: actualRenderer, manifests: [manifest ?? { id: 'a' }], urlWorlds: new URL('https://example.test/worlds/'),
    importWorld: async () => ({ create }), quality,
  });
  return { host, renderer: actualRenderer };
}

const pose = { x: 10, y: 2, z: -4, pitch: 0.2, heading: -0.7, fov: 55 };
const frame = { time: 1.25, dt: 1 / 60, weight: 1 };

afterEach(() => {
  setCurrentWorld(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchManifests', () => {
  it('loads valid manifests and reports invalid entries without failing the registry', async () => {
    const valid = {
      name: 'Valid', authors: [{ name: 'Builder' }], biome: ['forest'], halfSize: 10,
    };
    vi.stubGlobal('fetch', vi.fn(async url => {
      const href = String(url);
      if (href.endsWith('registry.json')) return { ok: true, json: async () => ['valid', 'broken'] };
      if (href.includes('/valid/')) return { ok: true, json: async () => valid };
      return { ok: true, json: async () => ({ name: 'Broken' }) };
    }));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const manifests = await fetchManifests(new URL('https://example.test/worlds/'));
    expect(manifests).toEqual([{ ...valid, id: 'valid' }]);
    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects a malformed registry response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ not: 'an array' }) })));
    await expect(fetchManifests(new URL('https://example.test/worlds/'))).rejects.toThrow(/array/);
  });
});

describe('world host lifecycle and camera adoption', () => {
  it('records a self-driven camera opening pose, then steers that camera to the player pose', async () => {
    const scene = new THREE.Scene();
    const cameraDriven = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    cameraDriven.position.set(2, 3, 4);
    cameraDriven.rotation.set(0, 0.5, 0, 'YXZ');
    const qualitySeen = [];
    const { host } = hostWith(({ renderer, followCameras, quality }) => {
      qualitySeen.push(quality);
      followCameras();
      renderer.render(scene, cameraDriven);
      return { frame() { renderer.render(scene, cameraDriven); } };
    }, { quality: () => ({ name: 'test-tier' }) });
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');
    expect(world.status).toBe('ready');
    expect(world.adoption.anchor).toMatchObject({ x: 2, y: 3, z: 4 });
    expect(world.adoption.anchor.heading).toBeCloseTo(0.5);
    expect(qualitySeen).toEqual([{ name: 'test-tier' }]);

    expect(host.draw(world, pose, frame)).toBeTruthy();
    expect(cameraDriven.position.x).toBeCloseTo(pose.x);
    expect(cameraDriven.position.y).toBeCloseTo(pose.y);
    expect(cameraDriven.position.z).toBeCloseTo(pose.z);
    expect(cameraDriven.fov).toBeCloseTo(pose.fov);
    expect(world.coveragePasses.size).toBe(1);
    host.dispose();
  });

  it('runs an adapter animation loop when the adapter does not return frame()', async () => {
    const times = [];
    const { host } = hostWith(({ renderer }) => {
      renderer.setAnimationLoop(time => times.push(time));
      return {};
    });
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');
    host.draw(world, pose, frame);
    expect(times).toEqual([frame.time * 1000]);
    host.dispose();
  });

  it('fails invalid create results and switches off adapters that throw while drawing', async () => {
    const invalid = hostWith(() => ({}));
    invalid.host.request(['a']);
    await flushLoading();
    expect(invalid.host.worlds.get('a').status).toBe('failed');
    expect(String(invalid.host.worlds.get('a').error)).toMatch(/create\(ctx\)/);
    invalid.host.dispose();

    const throwing = hostWith(() => ({ frame() { throw new Error('draw exploded'); } }));
    throwing.host.request(['a']);
    await flushLoading();
    const world = throwing.host.worlds.get('a');
    expect(throwing.host.draw(world, pose, frame)).toBeNull();
    expect(world.status).toBe('failed');
    expect(String(world.error)).toMatch(/draw exploded/);
    throwing.host.dispose();
  });

  it('creates extra renderer views and recreates output targets when antialiasing changes', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const { host, renderer } = hostWith(() => ({ scene }));
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');

    world.acquireRenderer({ antialias: true });
    host.draw(world, pose, frame);
    expect(world.outputs[0].samples).toBe(4);
    host.releaseRenderer();
    world.adoptRendererParameters({ antialias: false });
    expect(world.outputs).toHaveLength(0);
    host.draw(world, pose, frame);
    expect(world.outputs[0].samples).toBe(0);

    const extra = world.acquireRenderer({ stencil: true });
    expect(extra).not.toBe(world.renderer);
    extra.render(scene, world.camera);
    expect(world.viewsExtra).toHaveLength(1);
    expect(world.viewsExtra[0].outputs[0]).toBeTruthy();
    expect(renderer.calls.length).toBeGreaterThan(0);
    host.dispose();
  });

  it('resizes live outputs and coverage masks and reports adapter resize failures', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const { renderer, size } = fakeRenderer();
    const resizeError = new Error('resize exploded');
    let resizeCalls = 0;
    const { host } = hostWith(() => ({ scene, resize() { resizeCalls++; if (resizeCalls > 1) throw resizeError; } }), { renderer });
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');
    host.draw(world, pose, { ...frame, captureCoverage: true });
    expect(world.outputs[0].width).toBe(64);
    expect(world.coverageMasks[0].width).toBe(64);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    size.x = 100; size.y = 50;
    host.resize();
    expect(world.outputs[0].width).toBe(100);
    expect(world.coverageMasks[0].width).toBe(100);
    expect(error).toHaveBeenCalledWith('[worlds]', '"a" failed to resize:', resizeError);
    host.dispose();
  });


  it('renders neighbours into quantized scaled targets and preserves that scale across host resize', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const { renderer, size } = fakeRenderer();
    const resizeSizes = [];
    const { host } = hostWith(() => ({ scene, resize(width, height) { resizeSizes.push([width, height]); } }), { renderer });
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');

    host.draw(world, pose, { ...frame, captureCoverage: true, renderScale: 0.5, coverageScale: 0.25 });
    expect(world.outputs[0].width).toBe(32);
    expect(world.outputs[0].height).toBe(16);
    expect(world.coverageMasks[0].width).toBe(16);
    expect(world.coverageMasks[0].height).toBe(8);
    expect(resizeSizes.at(-1)).toEqual([32, 16]);

    size.x = 100; size.y = 50;
    host.resize();
    expect(world.outputs[0].width).toBe(50);
    expect(world.outputs[0].height).toBe(25);
    expect(world.coverageMasks[0].width).toBe(25);
    expect(world.coverageMasks[0].height).toBe(13);
    host.dispose();
  });

  it('reallocates antialiased outputs when adaptive MSAA quality changes', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const { host } = hostWith(() => ({ scene }));
    host.request(['a']);
    await flushLoading();
    const world = host.worlds.get('a');
    world.adoptRendererParameters({ antialias: true });
    host.draw(world, pose, frame);
    expect(world.outputs[0].samples).toBe(4);

    expect(host.setMsaaSamples(2)).toBe(true);
    expect(world.outputs).toHaveLength(0);
    host.draw(world, pose, frame);
    expect(world.outputs[0].samples).toBe(2);
    expect(host.setMsaaSamples(2)).toBe(false);
    expect(host.setMsaaSamples(0)).toBe(true);
    host.draw(world, pose, frame);
    expect(world.outputs[0].samples).toBe(0);
    host.dispose();
  });
  it('prefetches declared bytes without construction and keeps needed downloads alive when construction starts', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const create = vi.fn(() => ({ frame() {} }));
    const { host } = hostWith(create, { manifest: { id: 'a', preload: ['upstream/model.glb', 'upstream/albedo.ktx2'] } });

    host.prefetch(['a']);
    const world = host.worlds.get('a');
    expect(world.assetPrefetch).toMatchObject({ total: 2, pending: 2, completed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://example.test/worlds/a/upstream/model.glb');
    expect(create).not.toHaveBeenCalled();
    await flushLoading();
    expect(world.assetPrefetch).toMatchObject({ pending: 0, completed: 2, failed: 0 });

    host.request(['a']);
    await flushLoading();
    expect(world.assetPrefetch).toMatchObject({ pending: 0, completed: 2, failed: 0 });
    expect(create).toHaveBeenCalledOnce();
    expect(world.status).toBe('ready');
    host.dispose();
  });
});

describe('host renderer acquisition and asset abort scoping', () => {
  it('rejects renderer construction outside create() and scopes asset aborts to the active world', () => {
    expect(() => acquireRendererView({})).toThrow(/inside create/);
    const controller = new AbortController();
    const world = { id: 'a', controller, acquireRenderer: () => 'renderer-view' };
    setCurrentWorld(world);
    expect(acquireRendererView({ antialias: true })).toBe('renderer-view');
    expect(assetSignal(new URL('https://example.test/worlds/a/texture.png'))).toBe(controller.signal);
    expect(assetSignal(new URL('https://example.test/worlds/b/texture.png'))).toBeUndefined();
    setCurrentWorld(null);
    expect(assetSignal(new URL('https://example.test/worlds/a/texture.png'))).toBeUndefined();
  });
});
