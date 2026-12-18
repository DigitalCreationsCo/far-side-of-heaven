import { WATER_RIPPLE_GLSL } from '../../src/water-visuals.js';

// The original walker clamps the central island to x ±3.433, z ±53.34.
// Its initial eye is at (2.36, 10.26). Openings correspond to passages in
// the end fences made by the adapter's scene build; the tracks stay off limits.
export const boundary = {
  floor: 0,
  requiresPhysics: true,
  plot: { center: [2.36, 10.26], yaw: 0 },
  shape: { type: 'rect', center: [0, 0], width: 6.866, depth: 106.68 },
  materialShape: 'unbounded',
  impostorClip: true,
  openings: [{ side: 'north', span: [-.88, .76] }, { side: 'south', span: [-.88, .76] }],
};

const surfaceNames = [
  'asphalt_02', 'asphalt_02-normal', 'concrete_floor', 'concrete_floor-normal',
  'concrete_floor_worn_001', 'concrete_floor_worn_001-normal', 'corrugated_iron',
  'corrugated_iron-normal', 'ballast', 'ballast-normal', 'concrete_moss', 'forest_floor', 'rusty_metal_04',
];
export const preload = [
  ...surfaceNames.map(name => `assets/${name}.jpg`),
  'assets/sunrise.jpg', 'assets/summer.jpg',
  'upstream/public/station/train.webp', 'upstream/public/station/ramen.webp',
];

// The original batching stores BRDF and light gain in mesh attributes, which
// its node materials read. Decode the same attributes in the WebGL PBR shader.
function adaptBatchedMaterials(scene) {
  const seen = new Set();
  scene.traverse(mesh => {
    const material = mesh.material;
    if (!material?.isMeshStandardMaterial || seen.has(material)) return;
    const paint = material.userData.finish === 'paint';
    const emission = !!mesh.geometry?.attributes.emissiveGain;
    if (!paint && !emission) return;
    seen.add(material);
    material.onBeforeCompile = shader => {
      if (paint) {
        shader.vertexShader = 'varying vec2 stationFinish;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nstationFinish = uv;');
        shader.fragmentShader = 'varying vec2 stationFinish;\n' + shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = stationFinish.x;')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = stationFinish.y;');
      }
      if (emission) {
        shader.vertexShader = 'attribute float emissiveGain; varying float stationGain;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nstationGain = emissiveGain;');
        shader.fragmentShader = 'varying float stationGain;\n' + shader.fragmentShader.replace(
          '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= stationGain;' +
          (material.userData.paintEmissive ? '\ntotalEmissiveRadiance *= diffuseColor.rgb;' : ''));
      }
    };
    material.customProgramCacheKey = () => `station:${paint}:${emission}:${material.userData.paintEmissive === true}`;
  });
}

// The future scene's original water is a WebGPU screen-space pass. The
// walking view uses material surfaces at its authored track and puddle levels.
function futureWater(THREE, scene, waterMargin) {
  const water = new THREE.MeshStandardMaterial({
    color: 0x446a5e, roughness: 0.14, metalness: 0.05, envMapIntensity: 1.5,
    transparent: true, opacity: 0.8,
  });
  // Retain the authored pond boundaries and visible fish. Animate only the optical normal.
  const waterTime = { value: 0 };
  water.onBeforeCompile = shader => {
    shader.uniforms.stationWaterTime = waterTime;
    shader.vertexShader = 'varying vec2 stationWaterXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nstationWaterXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = 'varying vec2 stationWaterXZ; uniform float stationWaterTime;\n' + WATER_RIPPLE_GLSL
      + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec2 stationSlope = waterFineSlope(stationWaterXZ, stationWaterTime);
        normal = normalize(normal + mat3(viewMatrix) * vec3(-stationSlope.x, 0.0, -stationSlope.y));`);
  };
  water.customProgramCacheKey = () => 'station-water-ripples';
  for (const x of [-9.05, -5.99, 5.99]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 170), water);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, -0.5, 0);
    scene.add(mesh);
  }
  const vertices = [], indices = [];
  const step = 0.12;
  for (let z = -53.5; z < 53.5; z += step) {
    for (let x = -3.98; x < 3.98; x += step) {
      if (waterMargin(x + step / 2, z + step / 2) <= 0) continue;
      const i = vertices.length / 3;
      vertices.push(x, .008, z, x, .008, z + step, x + step, .008, z + step, x + step, .008, z);
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, water));
  return time => { waterTime.value = time; };
}

export async function create({ THREE, renderer, camera, baseUrl, quality, breathe, disposeScene }) {
  const [{ createStationBuilders }, roundedBoxModule] = await Promise.all([
    import('./station-builders.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
  ]);
  const builders = createStationBuilders(THREE, roundedBoxModule, new URL('upstream/public/', baseUrl).href, breathe);
  const tier = quality?.name ?? quality ?? 'balanced';
  const future = new URLSearchParams(location.search).get('year') === '2126';
  const scene = new THREE.Scene();
  disposeScene(scene);
  camera.near = .045;
  camera.far = 420;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const { TextureLoader } = await import('three');
  const loader = new TextureLoader();
  async function load(name) {
    const texture = await loader.loadAsync(new URL(`assets/${name}.jpg`, baseUrl).href);
    texture.colorSpace = name.endsWith('-normal') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = tier === 'high' ? 8 : 4;
    return texture;
  }
  const [sky] = await Promise.all([load(future ? 'summer' : 'sunrise'), builders.loadSurfaces(load)]);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = future ? 0.75 : 0.65;
  scene.backgroundIntensity = future ? 2.05 : 1;
  scene.backgroundRotation.y = future ? 0.5 : -0.85;
  scene.environmentRotation.y = scene.backgroundRotation.y;
  scene.fog = new THREE.FogExp2(future ? 0x91b9d1 : 0xbaaa92, 0.0058);
  const sun = new THREE.DirectionalLight(future ? 0xfff2d7 : 0xffc084, future ? 3.0 : 3.4);
  sun.position.set(...(future ? [0.729, 1, 0.534] : [.55, .245, -.8])).normalize().multiplyScalar(128);
  sun.castShadow = tier !== 'critical';
  const shadow = sun.shadow;
  shadow.mapSize.set(tier === 'high' ? 2048 : 1024, tier === 'high' ? 2048 : 1024);
  Object.assign(shadow.camera, { left: -63, right: 63, bottom: -42, top: 42, near: 2, far: 223 });
  shadow.normalBias = .025;
  shadow.bias = -.0001;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  renderer.shadowMap.enabled = sun.castShadow;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe3ff, 0x8b795d, future ? 1.25 : 1.1));
  builders.setMaxAtlasSize(Math.min(renderer.capabilities.maxTextureSize, tier === 'critical' ? 2048 : 4096));
  const raw = await builders.buildModel();
  const model = future ? await builders.futureModel(raw) : await builders.batchScene(raw);
  scene.add(model);
  await breathe();
  const animations = [];
  if (future) {
    builders.pondPlants(scene);
    if (tier !== 'critical') await builders.riverGrass(scene);
    animations.push(futureWater(THREE, scene, builders.waterMargin), builders.shoals(scene), builders.windfall(scene));
  } else {
    animations.push(await builders.passingTrain(scene));
  }
  for (const animate of animations) animate(0);
  adaptBatchedMaterials(scene);
  const obstacles = builders.obstacles.slice();
  let lastTime = null, elapsed = 0;
  return {
    scene,
    groundDatum: 0,
    groundAt: () => 0,
    physics: {
      curbStepClearance: .02,
      blocks({ x, y, z }, radius, height) {
        return obstacles.some(obstacle => {
          if (y >= obstacle.height || y + height <= 0) return false;
          const dx = Math.max(0, Math.abs(x - obstacle.x) - obstacle.w);
          const dz = Math.max(0, Math.abs(z - obstacle.z) - obstacle.d);
          return dx * dx + dz * dz < radius * radius;
        });
      },
    },
    coverageFromDepth: true,
    frame({ time, dt, qualityTier }) {
      // Duplicate-cell impostors share one animation clock.
      if (time !== lastTime) { elapsed += dt ?? 0; lastTime = time; }
      for (const animate of animations) animate(elapsed);
      renderer.shadowMap.enabled = sun.castShadow && qualityTier !== 'critical';
      renderer.render(scene, camera);
    },
    resize() {},
    dispose() { disposeScene(scene); },
  };
}
