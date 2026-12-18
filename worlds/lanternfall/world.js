import { cullFormations } from './formations.js';
import { indexRepeatedVertices } from '../../src/index-instances.js';
// Lanternfall by RezAIT00. upstream/src is the original source, unmodified. This file replaces
// upstream/src/main.js: same assembly, but with the host's renderer, and the battle held at the
// moment the carrier crosses so the player can walk (or float) among the ships at true scale.
import * as THREE from 'three';
import { createCelestialCoverage, createDisplacedCoverageProxy } from '../../src/celestial-coverage.js';

const HELD_TIME = 29, DRIFT_SECONDS = 1.2;   // the carrier pass; a slow back-and-forth keeps it alive
const PLOT_CENTER = [69.4998256160668, -16712.568837328407], PLOT_YAW = 2.347872851341367, PLOT_RADIUS = 300;

// Measured from the opening camera at HELD_TIME. Space is unbounded upstream; this circle is the
// adapter's intended human-scale plot around the carrier crossing.
export const boundary = {
  floor: 1,
  plot: { center: PLOT_CENTER, yaw: PLOT_YAW },
  shape: { type: 'circle', center: PLOT_CENTER, radius: PLOT_RADIUS },
  materialShape: 'unbounded',
};


// The port holds the film at 27.8–30.2 s, entirely inside the orbital fleet shot. At that camera
// altitude the upstream surface atmosphere, ring ice fields, and volcano terrain are all explicitly
// invisible, but constructing them costs hundreds of megabytes and many seconds. These adapter-owned
// factories preserve the objects and update contract used by film/index.js while omitting geometry
// that can never become visible in the held shot. Upstream remains untouched.
function createOrbitalAtmosphere() {
  const near = new THREE.Group();
  near.name = 'Orbital atmosphere (surface layers omitted)';
  return { near, setState: () => {}, skyColor: () => new THREE.Color(0x608adb) };
}

// The fleet shot never reintroduces the sister dreadnought: squadron(t) has no sister pose from
// 24.25–41 s. Substitute a lightweight semantic proxy before createFilm() wires events, then drop the
// original update closure so the multi-megabyte procedural hull is eligible for GC. The proxy retains
// anchor vectors because munitions metadata is built even for events outside the held time window.
function omitInvisibleSister(hollow) {
  const omitted = hollow.ships.sister;
  const proxy = new THREE.Group();
  proxy.name = 'Hollow · Cinder omitted outside the held orbital shot';
  const noop = () => {};
  proxy.userData = {
    anchors: omitted?.userData?.anchors ?? { engines: [] },
    partCount: 0,
    set: {
      radiatorHeat: noop, damage: noop, throttle: noop, breakup: noop,
      spin: noop, launch: noop,
    },
  };
  hollow.ships.sister = proxy;
  hollow.update = () => {};
}

async function createOrbitalPlanets({ seed = 73193, quality = 'preview' } = {}) {
  const [{ radius }, { makeOcean }, { makeSatellites }] = await Promise.all([
    import('./upstream/src/planets/layout.js'),
    import('./upstream/src/planets/ocean/index.js'),
    import('./upstream/src/planets/satellites/index.js'),
  ]);
  const sun = new THREE.Vector3(.68, .46, -.57).normalize();
  const ctx = { THREE, seed, quality, sun };
  const far = new THREE.Group();
  const ocean = makeOcean({ ...ctx, radius: radius.ocean });
  const satellites = makeSatellites(ctx);
  far.add(ocean.object, ...satellites);

  const ringsOmitted = new THREE.Group(), volcanoTerrainOmitted = new THREE.Group();
  ringsOmitted.name = 'Ring ice field omitted outside the held orbital shot';
  volcanoTerrainOmitted.name = 'Volcano terrain omitted outside the held orbital shot';
  const bodies = {
    giant: new THREE.Group(), volcano: new THREE.Group(), ocean: ocean.object,
    rings: new THREE.Group(), satellites, umbrella: new THREE.Group(),
  };
  bodies.ocean.name = 'ocean';
  bodies.ocean.userData.radius = radius.ocean;

  const origin = new THREE.Vector3();
  const sea = new THREE.Vector3(0, -radius.ocean, 0);
  const satellitePositions = [[-.24, .006, -1, 35], [.22, .075, -1, 26], [.29, -.1, -1, 57]]
    .map(([x, y, z, distance]) => new THREE.Vector3(x, y, z).setLength(distance * 1e6));
  function update(time, cameraPos = origin, location = 'ocean') {
    const water = location === 'ocean';
    satellites.forEach((moon, index) => {
      moon.position.copy(satellitePositions[index]).sub(cameraPos);
      moon.visible = water && cameraPos.y > 40000;
    });
    ocean.object.visible = water && cameraPos.distanceTo(sea) > radius.ocean + 4000;
    ocean.object.position.copy(sea).sub(cameraPos);
    if (ocean.object.visible) ocean.update(time, cameraPos);
  }
  update(0);
  return {
    far,
    near: { rings: () => ringsOmitted, volcanoTerrain: () => volcanoTerrainOmitted },
    bodies, update, sun,
  };
}


// Cinematic close-up assets use thousands of instanced fasteners, rods and hull chips. At orbital
// distances most are far below a pixel even before the host's critical resolution scale. Measure each
// instanced mesh once, then hide it only while its representative instance is visually subpixel.
// This is dynamic distance-based LOD rather than deletion: walking or flying closer restores detail.
function registerInstancedLod(roots) {
  const entries = [];
  const matrixScale = (mesh, limit = 32) => {
    const array = mesh.instanceMatrix?.array;
    if (!array) return { average: 1, maximum: 1 };
    let total = 0, maximum = 0, samples = 0;
    for (let index = 0; index < Math.min(mesh.count, limit); index++) {
      const offset = index * 16;
      const x = Math.hypot(array[offset], array[offset + 1], array[offset + 2]);
      const y = Math.hypot(array[offset + 4], array[offset + 5], array[offset + 6]);
      const z = Math.hypot(array[offset + 8], array[offset + 9], array[offset + 10]);
      const scale = (x + y + z) / 3;
      total += scale; maximum = Math.max(maximum, scale); samples++;
    }
    return { average: total / Math.max(1, samples), maximum: Math.max(maximum, 1e-6) };
  };
  for (const root of roots) {
    root.traverse(object => {
      if (!object.isInstancedMesh || !object.geometry?.attributes?.position) return;
      object.geometry.computeBoundingSphere?.();
      const elements = object.matrixWorld.elements;
      const objectScale = Math.max(
        Math.hypot(elements[0], elements[1], elements[2]),
        Math.hypot(elements[4], elements[5], elements[6]),
        Math.hypot(elements[8], elements[9], elements[10]),
      );
      const instanced = matrixScale(object);
      entries.push({
        mesh: object,
        radius: (object.geometry.boundingSphere?.radius ?? 0) * objectScale * instanced.maximum,
        position: new THREE.Vector3(), upstreamVisible: object.visible, lodHidden: false,
      });
    });
  }
  return entries;
}

function updateInstancedLod(entries, camera, heightPixels) {
  // 1.2 px is intentionally below the point where aliased one-pixel noise can contribute a stable
  // shape. The radius uses the largest sampled instance, so smaller instances are not hidden early.
  const focalPixels = heightPixels / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5));
  for (const entry of entries) {
    if (!entry.lodHidden) entry.upstreamVisible = entry.mesh.visible;
    entry.mesh.getWorldPosition(entry.position);
    const distance = Math.max(1, entry.position.distanceTo(camera.position));
    const pixels = entry.radius / distance * focalPixels;
    const hide = entry.upstreamVisible && pixels < 1.2;
    entry.mesh.visible = entry.upstreamVisible && !hide;
    entry.lodHidden = hide;
  }
}

export async function create({ renderer, camera: hostCamera, followCameras, breathe, quality: hostQuality }) {
  const [
    { createFighters }, { createWarden }, { createHollow },
    { createSky }, { createVFX }, { createFilm }, { reserves },
  ] = await Promise.all([
    import('./upstream/src/fighters/index.js'),
    import('./upstream/src/warden/index.js'),
    import('./upstream/src/hollow/index.js'),
    import('./upstream/src/sky/index.js'),
    import('./upstream/src/vfx/index.js'),
    import('./upstream/src/film/index.js'),
    import('./upstream/src/stubs/reserves.js'),
  ]);
  const [planets, atmosphere] = await Promise.all([
    createOrbitalPlanets({ seed: 73193, quality: 'preview' }),
    createOrbitalAtmosphere(),
  ]);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x080f21);
  const ctx = { renderer, seed: 73193, quality: 'preview', width: size.x, height: size.y };
  const scenes = { near: new THREE.Scene(), far: new THREE.Scene() };
  const cameras = { near: new THREE.PerspectiveCamera(45, size.x / size.y, 0.04, 2e7),
    far: new THREE.PerspectiveCamera(45, size.x / size.y, 50, 1e10) };
  const modules = {};
  for (const [name, factory] of Object.entries({ fighters: createFighters, warden: createWarden, hollow: createHollow,
    sky: createSky, vfx: createVFX })) {
    modules[name] = await factory(ctx);
    await breathe();
  }
  omitInvisibleSister(modules.hollow);
  modules.planets = planets;
  modules.atmosphere = atmosphere;
  scenes.far.add(modules.sky.far, modules.planets.far);
  scenes.near.add(modules.atmosphere.near, modules.vfx.near);
  const drawPasses = (target = null) => {
    renderer.setRenderTarget(target); renderer.clear(true, true, true);
    renderer.render(scenes.far, cameras.far); renderer.clearDepth(); renderer.render(scenes.near, cameras.near);
  };
  const cfg = { samples: 1, reserves: 'on' };
  const params = { ...ctx, scenes, cameras, modules, drawPasses, role: '', camera: '', object: '', cfg };
  // Lanternfall has a camera-relative far scene. Its planet positions are already
  // translated by the eye, so moving that camera again double-counts translation.
  // During play use the host eye for planet placement rather than the film's scripted eye.
  let useHostEye = false;
  const updatePlanets = planets.update;
  planets.update = (time, position, location) => updatePlanets(time,
    useHostEye ? hostCamera.position : position, location);
  const film = await createFilm(params);
  reserves(params, film);
  followCameras({ relativeCameras: [cameras.far] });
  await film.render(HELD_TIME);

  indexRepeatedVertices(scenes.near);
  cullFormations(scenes.near);
  const qualityTier = typeof hostQuality === 'string' ? hostQuality : hostQuality?.name ?? 'high';
  const economy = matchMedia('(pointer: coarse)').matches || ['low', 'critical'].includes(qualityTier);
  const lodEntries = economy
    ? registerInstancedLod(scenes.near.children.filter(child => /^(Warden|Hollow|Kestrel flight)/.test(child.name)))
    : [];

  // The ocean shader ray-traces its near surface inside a transparent atmosphere shell.
  // Its shell must not be a depth proxy. Use the actual sphere and preserve displaced
  // moon silhouettes with their original vertex shaders, all in the camera-relative frame.
  const ocean = planets.bodies.ocean;
  const celestial = createCelestialCoverage({ center: ocean.position, radius: ocean.userData.radius });
  const moonProxies = planets.bodies.satellites.map(moon => createDisplacedCoverageProxy(moon, {
    coverageClass: celestial.coverageClass,
  }));
  celestial.scene.add(...moonProxies.map(proxy => proxy.mesh));
  const atmosphericBackdrop = scenes.near.children.filter(child => child.name === 'LANTERNFALL • transients'
    || child.name.startsWith('Dart / foreground'));
  const coverageExclude = [modules.sky.far, modules.planets.far, ...atmosphericBackdrop];

  const sizeBuffer = new THREE.Vector2();
  return {
    ground: 0,
    // The film already shades a full-size sensor. Preserve the hulls and their
    // matching depth samples through the final grade and the compositor.
    fullSizeImpostor: true,
    colorOnlyOutput: true,
    coverageDepthPass: scenes.near,
    coverageBackdrops: [{
      scene: celestial.scene,
      coverageClass: celestial.coverageClass,
      camera: cameras.far,
      sync() {
        celestial.mesh.visible = ocean.visible;
        for (const proxy of moonProxies) proxy.sync();
      },
    }],
    coverageExclude,
    dispose: film.dispose,
    frame: ({ time, camera }) => {
      if (lodEntries.length) {
        updateInstancedLod(lodEntries, camera, renderer.getDrawingBufferSize(sizeBuffer).y);
      }
      useHostEye = true;
      film.render(HELD_TIME + DRIFT_SECONDS * Math.sin(time * 0.2));
    },
  };
}
