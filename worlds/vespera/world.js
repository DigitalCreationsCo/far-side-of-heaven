// Vespera, the Floating City by Zach Miller (millZach), MIT.
// https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city
// upstream/film is the original second-cut scene, unmodified apart from vendor/three.module.js, which
// now forwards to the host's three.js (the same r187). This file replaces upstream/film/main.js:
// the scripted flight is gone and the host's camera walks the city instead.
import * as T from 'three';
import { clusterStaticInstances } from '../../src/instance-clusters.js';
import { WATER_RIPPLE_GLSL } from '../../src/water-visuals.js';

const SHORE = { minX: -121, maxX: 125, minZ: -110, maxZ: 106 };
const PROMENADE = 1.14;

// The normal boundary follows the shoreline. Selected neighbours approach the central east bank.
export const boundary = {
  floor: 0,
  requiresPhysics: true,
  plot: { center: [24, -8] },
  shape: {
    type: 'rect',
    center: [(SHORE.minX + SHORE.maxX) / 2, (SHORE.minZ + SHORE.maxZ) / 2],
    width: SHORE.maxX - SHORE.minX,
    depth: SHORE.maxZ - SHORE.minZ,
  },
  imposterClip: false,
  entryShapes: [{
    shape: { type: 'rect', center: [22.8, -8], width: 21.6, depth: 30 },
    neighbors: { freeblock: 'both', 'canopy-passage': 'in' },
  }],
  // The outer shoreline is at harbor level, below the promenade datum used for inner entries.
  edgeHeights: Object.fromEntries(['west', 'east', 'north', 'south'].map(side =>
    [side, { default: -PROMENADE / 0.24, neighbors: { freeblock: 0, 'canopy-passage': 0 } }])),
};

// Large byte assets used by the top-level film modules. The host may fetch these in its worker
// ring before scene construction begins; decoding and GPU upload still happen inside create().
export const preload = [
  'upstream/film/assets/sky.jpg',
  'upstream/film/assets/Diffuse.jpg',
  'upstream/film/assets/nor_gl.jpg',
  'upstream/film/assets/Displacement.jpg',
];

// upstream shadows(renderer, blocks, quality) only offers 4096/2048 or 2048/1024 shadow-atlas
// pairs. Those textures dominate GPU memory on mobile. Keep the same bake and shader contract in
// the adapter, but use graduated sizes for the host's low/critical tiers. Upstream remains untouched.
function bakeShadows(renderer, blocks, highQuality, hostQuality, sunDirection, uniforms) {
  const tier = hostQuality?.name ?? 'high';
  const baseSize = highQuality ? 4096 : 2048;
  const tierScale = tier === 'critical' ? 0.5 : tier === 'low' ? 0.75 : 1;
  const shadowSize = Math.max(1024, Math.round(baseSize * tierScale));
  const target = new T.WebGLRenderTarget(shadowSize, shadowSize, {
    depthTexture: new T.DepthTexture(shadowSize, shadowSize),
  });
  const light = new T.OrthographicCamera(-121, 121, 121, -121, 1, 480);
  light.position.copy(sunDirection).multiplyScalar(218);
  light.lookAt(0, 0, 0); light.updateMatrixWorld();
  const depth = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const shadowScene = new T.Scene();
  shadowScene.overrideMaterial = depth; shadowScene.add(blocks);
  renderer.setRenderTarget(target); renderer.render(shadowScene, light); renderer.setRenderTarget(null);
  uniforms.lightCam.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
  uniforms.shade.value = target.depthTexture;

  const aerial = new T.OrthographicCamera(-108, 108, 108, -108, 1, 257);
  aerial.position.set(0, 125, 0); aerial.up.set(0, 0, -1); aerial.lookAt(0, 0, 0);
  const atlasSize = shadowSize / 2;
  const atlas = new T.WebGLRenderTarget(atlasSize, atlasSize, {
    depthTexture: new T.DepthTexture(atlasSize, atlasSize),
  });
  renderer.setRenderTarget(atlas); renderer.render(shadowScene, aerial); renderer.setRenderTarget(null);
  uniforms.heights.value = atlas.depthTexture;
  depth.dispose();
}

export async function create({ renderer, camera, breathe, manifest, disposeScene, quality: hostQuality }) {
  const [
    { u, sun, sky, reflections }, { foundation, cascades, ocean }, { city }, { Lens },
    { createCityPhysics }, { duration }, { illuminate }, { plant }, { traffic },
  ] = await Promise.all([
    import('./upstream/film/light.js'),
    import('./upstream/film/tide.js'),
    import('./upstream/film/city.js'),
    import('./upstream/film/lens.js'),
    import('../../src/vespera-physics.js'),
    import('./upstream/film/flight.js'),
    import('./upstream/film/district.js'),
    import('./upstream/film/canopy.js'),
    import('./upstream/film/traffic.js'),
  ]);
  const quality = !matchMedia('(pointer: coarse)').matches && (hostQuality?.name ?? 'high') === 'high';
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const lens = new Lens(renderer, size.x, size.y, quality);
  const world = new T.Scene(), blocks = new T.Group(), surface = new T.Group();
  foundation(blocks);
  await breathe();
  city(blocks);
  await breathe();
  // Partition the rigid city before traffic introduces animated instance records.
  const physics = await createCityPhysics(blocks, boundary.shape, manifest.unitsPerMeter, PROMENADE);
  clusterStaticInstances(blocks, 32000);
  await breathe();
  const animate = traffic(blocks, world);
  bakeShadows(renderer, blocks, quality, hostQuality, sun, u);
  const dome = sky();
  world.add(blocks, dome, surface);
  plant(world); illuminate(world);
  animate(0);
  await breathe();
  reflections(renderer, world, quality);
  const harbor = ocean(surface);
  // Retain the film's mirror and harbor geometry, and resolve finer ripples in walking-scale metres.
  harbor.material.fragmentShader = harbor.material.fragmentShader
    .replace('vec2 ripple(vec2 p){', WATER_RIPPLE_GLSL + '\nvec2 ripple(vec2 p){')
    .replace('float far=1.-smoothstep(52.,370.,dist);',
      `vec2 fine=waterFineSlope(p / ${manifest.unitsPerMeter.toFixed(6)}, clock);\n            float far=1.-smoothstep(52.,370.,dist);`)
    .replace('vec2 uv=coord+d*vec2(.008,.058)*(.22+.78*far);',
      'vec2 uv=coord+d*vec2(.008,.058)*(.22+.78*far)+fine*vec2(.006,.014);')
    .replace('vec3 N=normalize(vec3(d.x*.19,1.,d.y*.21));',
      'vec3 N=normalize(vec3(d.x*.19+fine.x,1.,d.y*.21+fine.y));');
  const coast = harbor.geometry.getAttribute('position');
  function waterSurfaceAt(x, z) {
    // The authored water fan is uneven. Use its actual shoreline rather than the rectangular plot.
    let inside = false;
    for (let a = 1, b = coast.count - 1; a < coast.count; b = a++) {
      const ax = coast.getX(a), az = -coast.getY(a);
      const bx = coast.getX(b), bz = -coast.getY(b);
      if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
    }
    return inside ? 0 : null;
  }
  cascades(surface);
  await breathe();

  camera.far = 1450;

  return {
    groundDatum: PROMENADE,
    physics,
    groundAt: (x, z) => physics.supportAt(x, z),
    waterSurfaceAt,
    underwaterOptics: () => ({ sunDirection: sun, illumination: .75 }),
    shadowGroundAt(x, z, floor) {
      const y = physics.supportAt(x, z, floor);
      return y > 0 ? y : null;
    },
    colorOnlyOutput: true,
    coverageDepthPass: world,
    coverageClip: true,
    coverageExclude: [dome],
    staticCoverage: true,
    resize: (width, height) => lens.resize(width, height),
    frame({ time, isNeighbor }) {
      const clock = time % duration;
      u.clock.value = clock;
      animate(clock);
      // Upstream pushes the near plane out as the camera leaves the island, to keep depth precision.
      camera.near = isNeighbor ? Math.min(3.5, 0.095 + Math.max(0, camera.position.length() - 119) * 0.015)
        : 0.15 * manifest.unitsPerMeter;
      camera.updateProjectionMatrix();
      lens.draw(world, camera, surface);
    },
    dispose() {
      physics.dispose();
      disposeScene(world);
      [lens.main, lens.ref, ...lens.chain.flat()].forEach(target => target.dispose());
    },
  };
}
