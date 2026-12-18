import { describe, it, expect } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { createWorldHost } from '../src/worlds.js';
import { createCelestialCoverage } from '../src/celestial-coverage.js';
import { CONFIG } from '../src/config.js';

function fakeRenderer(calls) {
  const renderer = {
    shadowMap: {}, autoClear: true, clippingPlanes: [],
    setClearColor(color, alpha = 1) { this.clearColorValue = color; this.clearAlphaValue = alpha; },
    getClearColor: color => color.set(renderer.clearColorValue ?? 0),
    getClearAlpha() { return renderer.clearAlphaValue ?? 1; },
    clear(...args) { calls.push({ type: 'clear', args }); },
    render(scene, camera) {
      if (renderer.throwOnCoverage && scene.overrideMaterial) throw new Error('synthetic coverage failure');
      calls.push({
        type: 'render', scene, camera, override: scene.overrideMaterial ?? null, fog: scene.fog,
        planes: [...(renderer.clippingPlanes ?? [])], target: renderer.target,
        visibility: new Map((renderer.visibilityProbe ?? []).map(object => [object, object.visible])),
        depthInput: scene.children[0]?.material?.uniforms?.sourceDepth?.value,
        cameraNear: scene.children[0]?.material?.uniforms?.cameraNear?.value,
        cameraFar: scene.children[0]?.material?.uniforms?.cameraFar?.value,
        planeCount: scene.children[0]?.material?.uniforms?.planeCount?.value,
        depthPlanes: scene.children[0]?.material?.uniforms?.planes?.value.map(p => p.toArray()),
        coverageClass: scene.children[0]?.material?.uniforms?.coverageClass?.value,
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

  it('classifies outside and inside geometry in one nearest-depth pass', async () => {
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
    expect(coverageRenders).toHaveLength(1);
    expect(coverageRenders[0].override.depthFunc).toBe(THREE.LessEqualDepth);
    expect(coverageRenders[0].planes).toHaveLength(4);
    const shader = { fragmentShader: THREE.ShaderLib.depth.fragmentShader };
    coverageRenders[0].override.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('coverageClass = 0.5');
    expect(shader.fragmentShader).toContain('dot(vClipPosition, plane.xyz) > plane.w');
    expect(shader.fragmentShader).toContain('/ 48.0 ), coverageClass');
    expect(shader.fragmentShader).not.toContain('#include <clipping_planes_fragment>');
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
    expect(coverageRenders).toHaveLength(1);
    expect(coverageRenders[0].planes).toHaveLength(32);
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
    expect(coverageRenders).toHaveLength(1);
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

  it('omits custom attribute-driven instances and non-depth-writing overlays from material masks', async () => {
    const scene = new THREE.Scene();
    const proceduralGeometry = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry());
    proceduralGeometry.setAttribute('aPosition', new THREE.InstancedBufferAttribute(new Float32Array([800, 0, 0]), 3));
    const procedural = new THREE.Mesh(proceduralGeometry, new THREE.MeshBasicMaterial());
    const regular = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ depthWrite: false }));
    scene.add(procedural, regular, overlay);
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 220 } }, {});
    const { host, renderer, calls, world } = await hostWithScene({ scene, plot, instanceExtra: { coverageClip: false } });
    renderer.visibilityProbe = [procedural, regular, overlay];
    host.draw(world, pose, frame);
    const captured = calls.find(call => call.override?.isMeshDepthMaterial);
    expect(captured.visibility.get(procedural)).toBe(false);
    expect(captured.visibility.get(overlay)).toBe(false);
    expect(captured.visibility.get(regular)).toBe(true);
    expect(procedural.visible).toBe(true);
    expect(overlay.visible).toBe(true);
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
    expect(coverageRenders).toHaveLength(1);
    for (const call of coverageRenders) {
      expect(call.visibility.get(small)).toBe(false);
      expect(call.visibility.get(large)).toBe(true);
    }
    expect(small.visible).toBe(true);
    expect(large.visible).toBe(true);
    host.dispose();
  });

  it('classifies exterior separately even when the adapter allows unbounded scenery', async () => {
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
    expect(coverageRenders[0].planes).toHaveLength(4);
    const shader = { fragmentShader: THREE.ShaderLib.depth.fragmentShader };
    coverageRenders[0].override.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('coverageClass = 0.5');
    expect(shader.fragmentShader).not.toContain('#include <clipping_planes_fragment>');
    expect(scene.overrideMaterial).toBeNull();
    expect(host.coverageMask(world)).toBeTruthy();
    host.dispose();
  });

  it.each(['unbounded', { type: 'rect', center: [0, 0], width: 400, depth: 200 }])(
    'keeps material closure %j independent of the smaller walking plot', async materialShape => {
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      const plot = createBoundaryPlot({
        shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 }, materialShape,
      }, {});
      const { host, world, calls } = await hostWithScene({ scene, plot });
      host.draw(world, pose, frame);
      const draw = calls.find(call => call.override?.isMeshDepthMaterial);
      expect(world.traversalPlanes).toHaveLength(4);
      expect(draw.planes).toHaveLength(materialShape === 'unbounded' ? 0 : 4);
      if (materialShape !== 'unbounded') expect(draw.planes).not.toEqual(world.traversalPlanes);
      expect(host.coverageMask(world)).toBeTruthy();
      host.dispose();
    },
  );

  it('captures the real color depth for shader-displaced or alpha-cutout material, without a second scene traversal', async () => {
    const scene = new THREE.Scene();
    const forest = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ alphaTest: 0.4 }), 1);
    scene.add(forest);
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 90, depth: 650 }, materialShape: 'unbounded' }, {});
    const { host, world, calls, renderer } = await hostWithScene({ scene, plot, instanceExtra: { coverageFromDepth: true } });
    renderer.visibilityProbe = [forest];
    world.camera.near = 0.18;
    world.camera.far = 6600;
    host.draw(world, pose, { ...frame, coverageRadiusMeters: 0.75 });
    const captures = calls.filter(call => call.depthInput?.isDepthTexture);
    expect(captures).toHaveLength(1);
    const output = world.outputs[0];
    expect(captures[0].depthInput).toBe(output.depthTexture);
    expect(captures[0].cameraNear).toBe(0.18);
    expect(captures[0].cameraFar).toBe(6600);
    expect(captures[0].target).toBe(world.coverageMasks[0]);
    expect(captures[0].target.width).toBe(output.width);
    expect(captures[0].target.height).toBe(output.height);
    expect(captures[0].scene.children[0].material.fragmentShader).toContain('if (z >= 1.0)');
    expect(captures[0].scene.children[0].material.fragmentShader).toContain('perspectiveDepthToViewZ');
    expect(calls.filter(call => call.override?.isMeshDepthMaterial)).toHaveLength(0);
    expect(forest.visible).toBe(true);
    expect(host.coverageMask(world)).toBeTruthy();
    // Repeated world IDs in separate ordinals must not sample one another's attachment.
    host.draw(world, { ...pose, z: 20 }, frame, 1);
    expect(calls.filter(call => call.depthInput?.isDepthTexture).at(-1).depthInput).toBe(world.outputs[1].depthTexture);
    expect(world.outputs[1].depthTexture).not.toBe(output.depthTexture);
    expect(host.coverageMask(world, 1)).toBeTruthy();
    host.dispose();
  });

  it.each([true, false])('restricts only neighbour coverage to traversal planes (color depth: %s)', async coverageFromDepth => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({
      shape: { type: 'rect', center: [12, -735], width: 90, depth: 650, rotation: -0.161 },
      plot: { center: [12, -735], yaw: 0.161 },
      materialShape: 'unbounded', impostorClip: true,
    }, {});
    const { host, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageFromDepth, staticCoverage: true },
    });
    const capture = () => calls.filter(call => coverageFromDepth ? call.depthInput : call.override).at(-1);
    const count = () => calls.filter(call => coverageFromDepth ? call.depthInput : call.override).length;
    host.draw(world, pose, { ...frame, isNeighbor: true });
    const first = capture();
    if (coverageFromDepth) {
      expect(first.planeCount).toBe(4);
      expect(first.depthPlanes.slice(0, 4)).toEqual(world.traversalPlanes.map(plane => [...plane.normal.toArray(), plane.constant]));
      expect(first.scene.children[0].material.fragmentShader).toContain('dot(world, planes[i]) < 0.0');
    } else {
      expect(first.planes).toEqual(world.traversalPlanes);
      const shader = { fragmentShader: THREE.ShaderLib.depth.fragmentShader };
      first.override.onBeforeCompile(shader);
      expect(shader.fragmentShader).toContain('coverageClass = 0.5');
    }
    const firstCount = count();
    host.draw(world, pose, { ...frame, isNeighbor: true });
    expect(count()).toBe(firstCount); // Identical static neighbour uses the cached mask.
    host.draw(world, pose, { ...frame, isNeighbor: false });
    expect(count()).toBe(firstCount + 1); // Promotion must refresh even at exactly the same pose.
    expect(coverageFromDepth ? capture().planeCount : capture().planes.length).toBe(0);
    host.draw(world, pose, { ...frame, isNeighbor: true });
    expect(coverageFromDepth ? capture().planeCount : capture().planes.length).toBe(4);
    expect(world.coveragePlanes).toEqual([]);
    expect(calls.filter(call => call.scene === scene && !call.override).every(call => !call.planes.length)).toBe(true);
    host.dispose();
  });

  it('marks planets and their rings as exterior only for neighbouring cells, keeping the foreground unbounded', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const backdrop = createCelestialCoverage({ center: new THREE.Vector3(0, 0, -1000), radius: 80 });
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 }, materialShape: 'unbounded' }, {});
    const { host, world, calls } = await hostWithScene({
      scene, plot, instanceExtra: { coverageBackdrops: [backdrop], staticCoverage: true },
    });
    for (const [isNeighbor, expected] of [[true, CONFIG.host.outsideCoverageClass], [false, 1], [true, CONFIG.host.outsideCoverageClass]]) {
      host.draw(world, pose, { ...frame, isNeighbor });
      const renders = calls.filter(call => call.type === 'render');
      expect(renders.at(-2).scene).toBe(backdrop.scene);
      expect(renders.at(-2).coverageClass).toBe(expected);
      expect(renders.at(-1).override.isMeshDepthMaterial).toBe(true);
      expect(renders.at(-1).planes).toEqual([]);
    }
    host.dispose();
  });

  it('keeps the generic classifier for finite material envelopes', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 } }, {});
    const { host, world, calls } = await hostWithScene({ scene, plot, instanceExtra: { coverageFromDepth: true } });
    host.draw(world, pose, frame);
    expect(world.outputs[0].depthTexture).toBeNull();
    expect(calls.some(call => call.override?.isMeshDepthMaterial)).toBe(true);
    host.dispose();
  });

  it('renders camera-relative celestial coverage before foreground without clearing its color', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const backdrop = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    let synced = false;
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 }, materialShape: 'unbounded' }, {});
    const { host, world, calls } = await hostWithScene({ scene, plot, instanceExtra: {
      coverageBackdrops: [{ scene: backdrop, camera, sync() { synced = true; } }],
    } });
    host.draw(world, pose, frame);
    const index = calls.findIndex(call => call.scene === backdrop);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(synced).toBe(true);
    expect(calls[index].camera).toBe(camera);
    expect(calls[index].planes).toEqual([]);
    expect(calls[index + 1]).toEqual({ type: 'clear', args: [false, true, false] });
    expect(calls[index + 2].override?.isMeshDepthMaterial).toBe(true);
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
    expect(coverageRenders).toHaveLength(2);
    expect(coverageRenders.map(call => call.scene)).toEqual([scene, proxyScene]);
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
    expect(coverageRenders).toHaveLength(1);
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
    expect(coverageRenders).toHaveLength(1);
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

it('isolates the miniature camera, readback and target from the live view', async () => {
  const scene = new THREE.Scene();
  const background = scene.background = new THREE.Color(0xff0000);
  const fog = scene.fog = new THREE.FogExp2(0x101827, .01);
  const sky = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  scene.add(sky);
  const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 10 } }, {});
  const { host, renderer, world, calls } = await hostWithScene({ scene, plot });
  renderer.visibilityProbe = [sky];
  host.draw(world, pose, frame);
  host.releaseRenderer();
  const live = world.outputs[0];
  let disposed = false;
  renderer.readRenderTargetPixelsAsync = async target => {
    expect(target).not.toBe(live);
    target.addEventListener('dispose', () => { disposed = true; });
    throw new Error('read failed');
  };
  await expect(host.captureMiniature(world)).rejects.toThrow('read failed');
  expect(disposed).toBe(true);
  expect(renderer.target).toBeNull();
  expect(scene.background).toBe(background);
  expect(scene.fog).toBe(fog);
  expect(sky.visible).toBe(true);
  expect(calls.at(-1).fog).toBeNull();
  expect(calls.at(-1).visibility.get(sky)).toBe(false);
  expect(calls.at(-1).camera.isOrthographicCamera).toBe(true);
  expect(world.outputs[0]).toBe(live);
  expect(world.camera.position.y).toBe(pose.y);
  host.dispose();
});

describe('private colour depth reuse', () => {
  it('encodes the selected full-size perspective pass over its backdrop, ignoring other targets', async () => {
    const scene = new THREE.Scene(), reflection = new THREE.Scene();
    const target = new THREE.WebGLRenderTarget(64, 32, { depthTexture: new THREE.DepthTexture(64, 32) });
    const other = target.clone();
    const backdrop = new THREE.Scene();
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 30, depth: 80 } }, {});
    const { host, world, calls } = await hostWithScene({ scene, plot, instanceExtra: {
      colorOnlyOutput: true,
      coverageDepthPass: scene,
      coverageBackdrops: [{ scene: backdrop }],
      frame({ renderer, camera }) {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(other);
        renderer.render(reflection, camera);
        renderer.setRenderTarget(null);
      },
    } });
    calls.length = 0;
    host.draw(world, pose, frame);
    const renders = calls.filter(c => c.type === 'render');
    expect(world.outputs[0].depthBuffer).toBe(false);
    expect(target.depthBuffer).toBe(true);
    expect(renders.at(-2).scene).toBe(backdrop);
    expect(renders.at(-1).depthInput).toBe(target.depthTexture);
    expect(renders.at(-1).planeCount).toBe(4);
    expect(renders.some(c => c.override)).toBe(false);
    // An undersized depth attachment cannot silently shrink the silhouette.
    target.setSize(32, 16);
    calls.length = 0;
    host.draw(world, pose, frame);
    expect(calls.some(c => c.depthInput)).toBe(false);
    expect(calls.some(c => c.override && c.scene === scene)).toBe(true);
    host.dispose();
  });

  it('keeps static coverage local to an ordinal and invalidates on movement, scale and quality', async () => {
    const scene = new THREE.Scene();
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 20 } }, {});
    const { host, world, calls } = await hostWithScene({ scene, plot, instanceExtra: { staticCoverage: true } });
    calls.length = 0;
    const captures = () => calls.filter(c => c.override).length;
    host.draw(world, pose, frame);
    host.draw(world, pose, frame);
    expect(captures()).toBe(1);
    host.draw(world, pose, frame, 1);
    expect(captures()).toBe(2);
    host.draw(world, { ...pose, x: 1 }, frame);
    host.draw(world, { ...pose, x: 1 }, { ...frame, coverageScale: 0.75 });
    host.draw(world, { ...pose, x: 1 }, { ...frame, coverageScale: 0.75, qualityTier: 'balanced' });
    expect(captures()).toBe(5);
    host.resize();
    host.draw(world, { ...pose, x: 1 }, { ...frame, coverageScale: 0.75, qualityTier: 'balanced' });
    expect(captures()).toBe(6);
    host.dispose();
  });
});

it('rejects depth from a rotated, cropped or off-axis view at the same eye position', async () => {
  const scene = new THREE.Scene();
  const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 20, depth: 20 } }, {});
  const target = new THREE.WebGLRenderTarget(64, 32, { depthTexture: new THREE.DepthTexture(64, 32) });
  let mode;
  const { host, world, calls } = await hostWithScene({ scene, plot, instanceExtra: {
    coverageDepthPass: scene,
    frame({ renderer, camera }) {
      const other = camera.clone();
      other.near = 0.25;
      other.updateProjectionMatrix();
      if (mode === 'rotate') other.rotateY(0.5);
      if (mode === 'offset') other.setViewOffset(64, 32, 1, 0, 64, 32);
      target.viewport.z = mode === 'crop' ? 32 : 64;
      renderer.setRenderTarget(target);
      renderer.render(scene, other);
      renderer.setRenderTarget(null);
    },
  } });
  for (mode of ['rotate', 'offset', 'crop', 'full']) {
    calls.length = 0;
    host.draw(world, pose, frame);
    expect(calls.some(c => c.depthInput)).toBe(mode === 'full');
  }
  host.dispose();
});
