// The source survey includes both land and open sea. The traversal rectangle
// and portal settings below are the tuned atlas footprint. The original
// city and ocean retain their authored material extent.
export const boundary = {
  floor: 0,
  requiresPhysics: true,
  plot: { center: [1089.5, 0], yaw: 0 },
  shape: { type: 'rect', center: [-145, 0], width: 2880, depth: 3100 },
  portal: {
    // minNeighborRangeMeters: 2980,
    edgeFadeFraction: 0.7,
    // circleClipSegments: 32,
    // boundaryEpsilon: 1e-9,
    // bandMeters: 24,
    // bandMaxFraction: 0.45,
  },
  materialShape: 'unbounded',
  // hardClip: true,
  impostorClip: false,
  // edgeHeights: { east: -.925, north: -.15, south: -.15, west: -.15 },
   edgeHeights: {...Object.fromEntries(['west', 'east', 'north', 'south'].map(side =>
      [side, { default: 0, neighbors: { lanternfall: 300, 'tokyo-platform': -1.95 } }]))},
};

// The source game generates all textures, districts, structures and vegetation.
export const preload = [];

function qualityName(tier) {
  return tier === 'high' ? 'medium' : 'low';
}

function makeUniforms(THREE) {
  const sun = new THREE.Vector3(-.9, .33, .19).normalize();
  const values = {
    uMeridianPulse: new THREE.Vector4(108, 0, 583, 0),
    uMeridianAttention: new THREE.Vector3(),
    uTime: 0, uDitherPhase: 0, uCameraPos: new THREE.Vector3(),
    uResolution: new THREE.Vector2(1, 1), uSunDir: sun, uMoonDir: sun.clone().negate(),
    uSunColor: new THREE.Color(3.8, 2.86, 2.1), uSkyAmbient: new THREE.Color(.36, .45, .55),
    uNight: 0, uWetness: 0, uRain: 0, uPuddles: 0, uWind: new THREE.Vector2(2, .4),
    uFogColor: new THREE.Color(0xc7d5dc), uFogDensity: .0006, uHazeHeight: 230, uExposure: 1,
  };
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
}

export async function create({ THREE, renderer, camera, quality, breathe, disposeScene }) {
  const [{ createPortScene }, geometryUtils, passModule, roundedBoxModule] = await Promise.all([
    import('./scene-builders.js'),
    import('three/addons/utils/BufferGeometryUtils.js'),
    import('three/addons/postprocessing/Pass.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
  ]);
  const source = createPortScene(THREE, geometryUtils, passModule, roundedBoxModule);
  const callbacks = new Set(), channels = new Map(), prepared = new Set(), shaderTextures = new Set();
  const scene = new THREE.Scene();
  disposeScene(scene);
  const query = new URLSearchParams(location.search);
  const hours = Number(query.get('portTime') ?? 17.8);
  const initialQuality = qualityName(quality?.name ?? quality);
  const startTime = Number.isFinite(hours) ? hours : 17.8;
  const game = {
    THREE, scene, camera, renderer, state: 'playing',
    params: { seed: 1, quality: initialQuality, time: startTime, weather: query.get('portWeather') ?? 'clear',
      bench: true, look: '0', reflections: '0', has: name => name === 'weather' },
    time: { hours: startTime, day: 0, scale: 1, paused: false },
    uniforms: makeUniforms(THREE),
    physics: source.createPhysics(),
    input: { pressed: () => false, isDown: () => false },
    debug: { fixed: true, addShot() {}, addToggle: () => () => {}, panel: {} },
    player: { position: new THREE.Vector3(1089.5, 1.95, 0), character: null, vehicle: null },
    loading: { progress() {} },
    rng: name => source.rng(name, 1),
    yieldFrame: breathe,
    onBeforeRender(callback) { callbacks.add(callback); return () => callbacks.delete(callback); },
    events: {
      on(name, callback) {
        if (!channels.has(name)) channels.set(name, new Set());
        channels.get(name).add(callback);
        return () => channels.get(name)?.delete(callback);
      },
      emit(name, payload) { for (const callback of channels.get(name) ?? []) callback(payload); },
    },
  };
  const lights = source.createLights(game);
  const materialTools = source.materialTools(game, lights);
  game.render = {
    ...materialTools,
    prepareMaterial(material, options) {
      const result = materialTools.prepareMaterial(material, options);
      if (!material || prepared.has(material)) return result;
      prepared.add(material);
      const compile = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        compile.call(this, shader, renderer);
        for (const uniform of Object.values(shader.uniforms)) {
          if (uniform?.value?.isTexture && !uniform.value.isRenderTargetTexture) {
            shaderTextures.add(uniform.value);
          }
        }
      };
      return result;
    },
    quality: initialQuality,
    envMap: null, lights,
    setEnvironment(texture) { game.render.envMap = scene.environment = texture; },
    setExposure(exposure) { game.uniforms.uExposure.value = exposure; },
    // The host renders one perspective depth attachment. The city's holograms
    // use additive shells in that pass and need no separate full-frame depth copy.
    holo(material) {
      material.transparent = true;
      material.depthWrite = false;
      material.blending = THREE.AdditiveBlending;
      material.forceSinglePass = true;
      material.side = THREE.DoubleSide;
      return material;
    },
  };
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  camera.near = .1;
  camera.far = 24000;
  camera.position.set(1089.5, 3.65, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);

  const modules = [
    source.env, source.materials, source.city, source.buildings, source.nature,
    source.vehicles, source.characters,
  ];
  try {
    for (const module of modules) {
      await module.init(game);
      await breathe();
    }
    // Reuse the original instanced air lanes and their authored route graph.
    // The atlas player stays on foot and shares the city with autonomous traffic.
    game.vehicles.types = ['hover_pod', 'family_pod'];
    game.gameplay = { aviation: source.aviation(game), vfx: { spawn() {} }, weapons: {} };
    game.gameplay.traffic = source.createTraffic(game);
    game.gameplay.peds = source.createPeds(game);
    game.gameplay.air = source.createAir(game, game.gameplay);
    game.events.emit('ready', game);
    materialTools.takeDormant();
    lights.update();
    source.buildings.lateUpdate(0, game);
    for (const callback of callbacks) callback(0, game);
    game.gameplay.aviation.begin();
    game.gameplay.air.update(0);
    source.vehicles.lateUpdate(0, game);
    source.characters.lateUpdate(0, game);
    await breathe();
  } catch (error) {
    dispose();
    throw error;
  }

  const city = game.city;
  // The native ocean already has bathymetry, surface slopes, caustics, foam and reflections.
  // Share its existing ripple/caustic atlas with the submerged visual environment.
  const oceanMaterial = scene.getObjectByName('Atlantic / Lumen Bay')?.material;
  const oceanRipple = oceanMaterial?.uniforms?.ripple?.value;
  const groundDatum = city.spawns.player.y;
  const baseline = (x, z) => Math.max(city.seaLevel, city.groundHeight(x, z));
  const stepClearance = .23;
  function supportAt(x, z, feet = baseline(x, z), step = stepClearance) {
    const surface = game.physics.groundAt(x, z, feet + step)?.y;
    return Math.max(baseline(x, z), surface ?? -Infinity);
  }

  function dispose() {
    // LOD groups outside the color scene are still owned by the adapter.
    for (const tile of game.buildings?.tiles ?? []) {
      for (const level of tile.levels.filter(Boolean)) disposeScene(level);
    }
    for (const material of prepared) material.dispose();
    for (const texture of shaderTextures) texture.dispose();
    lights.uniforms.psFixtures.value?.dispose();
    game.materials?.dispose();
    channels.clear();
    callbacks.clear();
    prepared.clear();
    shaderTextures.clear();
    disposeScene(scene);
  }
  let lastTime, environmentTime = 0, ambientTime = 0;
  const lastEnvironmentEye = new THREE.Vector3(Infinity, 0, 0);
  return {
    scene,
    // groundDatum: null,
    // groundAt: null,
    // shadowGroundAt(x, z) { return city.isWater(x, z) ? null : supportAt(x, z); },

    groundDatum,
    groundAt: baseline,
    waterSurfaceAt: (x, z) => city.isWater(x, z) ? city.seaLevel : null,
    underwaterOptics: () => ({
      surfaceMap: oceanRipple, causticMap: true, sunDirection: game.uniforms.uSunDir.value,
      illumination: (1 - .72 * game.uniforms.uRain.value) * (1 - .69 * game.uniforms.uNight.value),
    }),
    shadowGroundAt(x, z) { return city.isWater(x, z) ? null : supportAt(x, z); },
    physics: {
      curbStepClearance: stepClearance,
      supportAt,
      floorAt(x, z, fromY, maxDistance) {
        const height = supportAt(x, z, fromY, 0);
        return height <= fromY && height >= fromY - maxDistance ? height : NaN;
      },
      blocks({ x, y, z }, radius, height) {
        const displaced = game.physics.collideCircle(x, z, y + .025, y + height, radius);
        return Math.hypot(displaced.x - x, displaced.z - z) > .001;
      },
    },
    // staticCoverage: true,
    coverageClip: false,
    coverageFromDepth: true,
    frame({ time, dt = 0, qualityTier, isNeighbor }) {
      // Keep the time, weather and traffic clock stable when a repeated cell
      // is drawn from a second pose in the same host frame.
      const elapsed = time === lastTime || isNeighbor ? 0 : Math.min(.1, dt);
      lastTime = isNeighbor ? lastTime : time;
      const tier = qualityName(qualityTier ?? quality?.name ?? quality);
      if (tier !== game.render.quality) {
        game.render.quality = tier;
        game.events.emit('quality:changed', tier);
      }
      const u = game.uniforms;
      u.uTime.value += elapsed;
      u.uMeridianPulse.value.w = (u.uTime.value % 8) / 8;
      u.uMeridianAttention.value.copy(camera.position);
      u.uCameraPos.value.copy(camera.position);
      if (!isNeighbor) {
        game.player.position.copy(camera.position);
        game.player.position.y -= 1.7;
      }
      environmentTime += elapsed;
      ambientTime += elapsed;
      const environmentInterval = tier === 'low' ? 1 / 14 : 1 / 24;
      const ambientInterval = tier === 'low' ? 1 / 22 : 1 / 40;
      if (isNeighbor || lastEnvironmentEye.distanceToSquared(camera.position) > 16
        || environmentTime >= environmentInterval) {
        source.env.update(isNeighbor ? 0 : environmentTime, game);
        if (!isNeighbor) environmentTime = 0;
        lastEnvironmentEye.copy(camera.position);
      }
      if (isNeighbor) game.buildings.live = false;
      source.buildings.lateUpdate(elapsed, game);
      for (const callback of callbacks) callback(elapsed, game);
      if (isNeighbor || ambientTime >= ambientInterval) {
        const step = isNeighbor ? 0 : ambientTime;
        if (step > 0) {
          game.physics.update();
          game.gameplay.traffic.update(step);
          game.gameplay.peds.update(step);
          source.vehicles.update(step, game);
          source.city.update(step, game);
          ambientTime = 0;
        }
        source.materials.lateUpdate(step, game);
        source.nature.lateUpdate(step, game);
        game.gameplay.aviation.begin();
        game.gameplay.air.update(step);
        source.vehicles.lateUpdate(step, game);
        source.characters.lateUpdate(step, game);
        lights.update();
      }
      renderer.render(scene, camera);
    },
    resize(width, height) { game.uniforms.uResolution.value.set(width, height); },
    dispose,
  };
}
