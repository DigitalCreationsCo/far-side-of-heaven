// Vespera, the Floating City by Zach Miller (millZach), MIT.
// https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city
// upstream/film is the original second-cut scene, unmodified apart from vendor/three.module.js, which
// now forwards to the host's three.js (the same r187). This file replaces upstream/film/main.js:
// the scripted flight is gone and the host's camera walks the city instead.
import * as T from 'three';
import { clusterStaticInstances } from '../../src/instance-clusters.js';

const SHORE = { minX: -121, maxX: 125, minZ: -110, maxZ: 106 };
const HIGHEST_ROOF = 130, HARBOR_LEVEL = 0;

// Measured from the film's water fan and rock apron. Use the shoreline envelope for grid seams
// and start on the east promenade instead of the elevated geometry over the canal at (0, 0).
export const boundary = {
  floor: 0,
  plot: { center: [11, -8] },
  shape: {
    type: 'rect',
    center: [(SHORE.minX + SHORE.maxX) / 2, (SHORE.minZ + SHORE.maxZ) / 2],
    width: SHORE.maxX - SHORE.minX,
    depth: SHORE.maxZ - SHORE.minZ,
  },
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

export async function create({ renderer, camera, breathe, bakeGround, disposeScene, quality: hostQuality }) {
  const [
    { u, sun, sky, reflections }, { foundation, cascades, ocean }, { city }, { Lens },
    { duration }, { illuminate }, { plant }, { traffic },
  ] = await Promise.all([
    import('./upstream/film/light.js'),
    import('./upstream/film/tide.js'),
    import('./upstream/film/city.js'),
    import('./upstream/film/lens.js'),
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
  ocean(surface); cascades(surface);
  await breathe();

  // Bake static architecture only; water, cascades and moving traffic are not walking surfaces.
  const sampleGround = await bakeGround(blocks, {
    asyncReadback: true,
    bounds: SHORE, top: HIGHEST_ROOF, bottom: HARBOR_LEVEL, resolution: 1024, fallback: HARBOR_LEVEL,
  });
  camera.far = 1450;

  return {
    groundAt: (x, z) => Math.max(HARBOR_LEVEL, sampleGround(x, z)),
    shadowGroundAt: (x, z) => { const y = sampleGround(x, z); return y > HARBOR_LEVEL ? y : null; },
    coverageDepthPass: world,
    coverageExclude: [dome],
    resize: (width, height) => lens.resize(width, height),
    frame({ time }) {
      const clock = time % duration;
      u.clock.value = clock;
      animate(clock);
      // Upstream pushes the near plane out as the camera leaves the island, to keep depth precision.
      camera.near = Math.min(3.5, 0.095 + Math.max(0, camera.position.length() - 119) * 0.015);
      camera.updateProjectionMatrix();
      lens.draw(world, camera, surface);
    },
    dispose() {
      disposeScene(world);
      [lens.main, lens.ref, ...lens.chain.flat()].forEach(target => target.dispose());
    },
  };
}
