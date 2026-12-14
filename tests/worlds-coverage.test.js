import { describe, it, expect } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { createWorldHost } from '../src/worlds.js';

function fakeRenderer(calls) {
  const renderer = {
    shadowMap: {}, autoClear: true, clippingPlanes: [],
    setClearColor(color, alpha = 1) { this.clearColorValue = color; this.clearAlphaValue = alpha; },
    getClearColor: color => color.set(renderer.clearColorValue ?? 0),
    getClearAlpha() { return renderer.clearAlphaValue ?? 1; },
    clear() { calls.push({ type: 'clear' }); },
    render(scene, camera) {
      if (renderer.throwOnCoverage && scene.overrideMaterial) throw new Error('synthetic coverage failure');
      calls.push({
        type: 'render', scene, camera, override: scene.overrideMaterial ?? null,
        planes: [...(renderer.clippingPlanes ?? [])], target: renderer.target,
        visibility: new Map((renderer.visibilityProbe ?? []).map(object => [object, object.visible])),
        transmission: new Map((renderer.transmissionProbe ?? []).map(material => [material, material.transmission])),
      });
    },
    getDrawingBufferSize: vector => vector.set(64, 32),
    setRenderTarget(target) { renderer.target = target; },
    getRenderTarget() { return renderer.target ?? null; },
  };
  return renderer;
}

async function flushLoading() {
  for (let index = 0; index < 8; index++) await new Promise(resolve => setTimeout(resolve, 0));
}

async function hostWithScene({ scene, instanceExtra = {}, plot }) {
  const calls = [];
  const renderer = fakeRenderer(calls);
  const host = createWorldHost({
    renderer, manifests: [{ id: 'coverage-test', plot }], urlWorlds: new URL('https://example.test/worlds/'),
    importWorld: async () => ({ create: async () => ({ scene, ...instanceExtra }) }),
  });
  host.request(['coverage-test']);
  await flushLoading();
  const world = host.worlds.get('coverage-test');
  return { host, renderer, calls, world };
}

const pose = { x: 0, y: 1, z: 0, pitch: 0, heading: 0, fov: 60 };
const frame = { time: 0, dt: 0, weight: 1, captureCoverage: true };

describe('coverage mask capture', () => {
  it('clips both the color raster and nearest-surface coverage for hard plots', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ hardClip: true, shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 } }, {});
    const { host, world, calls } = await hostWithScene({ scene, plot });
    host.draw(world, pose, frame);
    const draws = calls.filter(call => call.type === 'render');
    expect(draws.at(-2).planes).toHaveLength(4);
    expect(draws.filter(call => call.override)).toHaveLength(1);
    expect(draws.at(-1).planes).toEqual(draws.at(-2).planes);
    const shader = { fragmentShader: 'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );' };
    draws.at(-1).override.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('packDepthToRGB');
    host.dispose();
  });

  it('renders an unclipped outside pass followed by an EqualDepth boundary-clipped pass', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot(
      { shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 } },
      { unitsPerMeter: 1 },
    );
    const { host, world, calls } = await hostWithScene({ scene, plot });
    expect(world.status).toBe('ready');

    const texture = host.draw(world, pose, frame);
    expect(texture).toBeTruthy();
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    expect(coverageRenders[0].override.opacity).toBeCloseTo(0.5);
    expect(coverageRenders[0].planes).toEqual([]);
    expect(coverageRenders[1].override.opacity).toBe(1);
    expect(coverageRenders[1].override.depthFunc).toBe(THREE.EqualDepth);
    expect(coverageRenders[1].planes).toHaveLength(4);
    expect(scene.overrideMaterial).toBeNull();
    expect(host.coverageMask(world)).toBeTruthy();
    expect(host.coverageMask(world)).toBe(world.coverageMasks[0].texture);
    host.dispose();
  });

  it('hides BackSide sky shells and adapter exclusions only during capture', async () => {
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
    const excluded = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    scene.add(sky, excluded, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 } }, { unitsPerMeter: 1 });
    const { host, renderer, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageExclude: [excluded] },
    });
    renderer.visibilityProbe = [sky, excluded];

    host.draw(world, pose, frame);
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    expect(coverageRenders[1].planes).toHaveLength(32);
    for (const call of coverageRenders) {
      expect(call.visibility.get(sky)).toBe(false);
      expect(call.visibility.get(excluded)).toBe(false);
    }
    expect(sky.visible).toBe(true);
    expect(excluded.visible).toBe(true);
    host.dispose();
  });

  it('omits particles and decorative transparency but reclassifies transmission only during capture', async () => {
    const scene = new THREE.Scene();
    const transparent = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
    const alphaTested = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ alphaTest: 0.45 }));
    const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    const glassMaterial = new THREE.MeshPhysicalMaterial({ transmission: 0.7 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), glassMaterial);
    scene.add(transparent, alphaTested, points, glass);
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, renderer, world, calls } = await hostWithScene({ scene, plot });
    renderer.visibilityProbe = [transparent, alphaTested, points, glass];
    renderer.transmissionProbe = [glassMaterial];

    host.draw(world, pose, frame);
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    for (const call of coverageRenders) {
      expect(call.visibility.get(transparent)).toBe(false);
      expect(call.visibility.get(alphaTested)).toBe(false);
      expect(call.visibility.get(points)).toBe(false);
      expect(call.visibility.get(glass)).toBe(true);
      expect(call.transmission.get(glassMaterial)).toBe(0);
    }
    expect(transparent.visible).toBe(true);
    expect(alphaTested.visible).toBe(true);
    expect(points.visible).toBe(true);
    expect(glass.visible).toBe(true);
    expect(glassMaterial.transmission).toBe(0.7);
    host.dispose();
  });

  it('adaptively omits only small occluders when coverageRadiusMeters is enabled', async () => {
    const scene = new THREE.Scene();
    const small = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 4), new THREE.MeshBasicMaterial());
    const large = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    scene.add(small, large);
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, renderer, world, calls } = await hostWithScene({ scene, plot });
    renderer.visibilityProbe = [small, large];

    host.draw(world, pose, { ...frame, coverageRadiusMeters: 0.35 });
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    for (const call of coverageRenders) {
      expect(call.visibility.get(small)).toBe(false);
      expect(call.visibility.get(large)).toBe(true);
    }
    expect(small.visible).toBe(true);
    expect(large.visible).toBe(true);
    host.dispose();
  });

  it('uses one unclipped material pass when the adapter disables boundary clipping', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot(
      { shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 } },
      { unitsPerMeter: 1 },
    );
    const { host, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageClip: false },
    });

    host.draw(world, pose, frame);
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(1);
    expect(coverageRenders[0].override.opacity).toBe(1);
    expect(coverageRenders[0].override.depthFunc).toBe(THREE.LessEqualDepth);
    expect(coverageRenders[0].planes).toEqual([]);
    expect(scene.overrideMaterial).toBeNull();
    expect(host.coverageMask(world)).toBeTruthy();
    host.dispose();
  });

  it('renders additive coverageProxies in addition to recorded color scenes', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const proxyScene = new THREE.Scene();
    proxyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageProxies: [proxyScene] },
    });

    host.draw(world, pose, frame);
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(4);
    expect(coverageRenders.map(call => call.scene)).toEqual([scene, proxyScene, scene, proxyScene]);
    host.dispose();
  });

  it('updates replacement coverage scene transforms before radius-based culling', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const coverageScene = new THREE.Scene();
    const scaled = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 4), new THREE.MeshBasicMaterial());
    scaled.scale.setScalar(5);
    coverageScene.add(scaled);
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, renderer, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageScene },
    });
    renderer.visibilityProbe = [scaled];

    host.draw(world, pose, { ...frame, coverageRadiusMeters: 0.35 });
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    for (const call of coverageRenders) expect(call.visibility.get(scaled)).toBe(true);
    host.dispose();
  });

  it('disposes additive and replacement coverage scenes when the world unloads', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const proxyScene = new THREE.Scene();
    const proxyGeometry = new THREE.PlaneGeometry(20, 20);
    proxyScene.add(new THREE.Mesh(proxyGeometry, new THREE.MeshBasicMaterial()));
    const replacementScene = new THREE.Scene();
    const replacementGeometry = new THREE.BoxGeometry();
    replacementScene.add(new THREE.Mesh(replacementGeometry, new THREE.MeshBasicMaterial()));
    let proxyDisposed = false, replacementDisposed = false;
    proxyGeometry.addEventListener('dispose', () => { proxyDisposed = true; });
    replacementGeometry.addEventListener('dispose', () => { replacementDisposed = true; });
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, world } = await hostWithScene({
      scene, plot, instanceExtra: { coverageProxies: [proxyScene], coverageScene: replacementScene },
    });

    host.release([]);
    expect(world.status).toBe('idle');
    expect(proxyDisposed).toBe(true);
    expect(replacementDisposed).toBe(true);
    host.dispose();
  });

  it('uses an adapter-supplied lightweight coverageScene instead of the full color scene', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const coverageScene = new THREE.Scene();
    coverageScene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageScene },
    });

    host.draw(world, pose, frame);
    const coverageRenders = calls.filter(call => call.type === 'render' && call.override?.isMeshDepthMaterial);
    expect(coverageRenders).toHaveLength(2);
    expect(coverageRenders.every(call => call.scene === coverageScene)).toBe(true);
    expect(host.coverageMask(world)).toBeTruthy();
    host.dispose();
  });

  it('invalidates a partially captured mask without shifting a different cell into its ordinal', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, { unitsPerMeter: 1 });
    const { host, renderer, world } = await hostWithScene({ scene, plot });
    host.draw(world, pose, frame, 1);
    const otherMask = host.coverageMask(world, 1);
    expect(otherMask).toBeTruthy();
    renderer.throwOnCoverage = true;
    host.draw(world, pose, frame);
    expect(host.coverageMask(world)).toBeNull();
    expect(host.coverageMask(world, 1)).toBe(otherMask);
    renderer.throwOnCoverage = false;
    host.draw(world, pose, frame);
    expect(host.coverageMask(world)).toBeTruthy();
    expect(host.coverageMask(world, 1)).toBe(otherMask);
    host.dispose();
  });

  it('returns no mask when the world never rendered a player-perspective scene', async () => {
    const scene = new THREE.Scene();
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 } }, { unitsPerMeter: 1 });
    const { host, world } = await hostWithScene({
      scene, plot, instanceExtra: { frame() {} },
    });
    // The custom frame does not call renderer.render(scene, camera), so there is no usable coverage pass.
    expect(host.draw(world, pose, frame)).toBeTruthy();
    expect(host.coverageMask(world)).toBeNull();
    host.dispose();
  });
});
