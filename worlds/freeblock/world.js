// FreeBlock by ZeshenTian / FreeBlock contributors, MIT. upstream/ preserves the original source
// and the three MIT walk-in shop modules. The upstream application renderer is WebGPU/TSL-based;
// this adapter assembles the same Mercer Street GLB district with the host's shared WebGL renderer
// and an adapter-owned dusk neon atmosphere instead of porting the game UI, agents, audio or input.
import * as THREE from 'three';

const PLOT_CENTER = [-0.25, -17.0];
const SHAPE_CENTER = [-0.25, -17.0];

// Mercer Street's walkable district is only about 45 m long. The rectangle also includes the three
// walk-in interiors (x to ±18.3 m) and the overpass at the northern end. The plot centre is the
// rectangle centre rather than the upstream hero camera: spawning at the southern camera preset would
// leave only about 1.7 m of streaming and fade lead before the portal. The far skyline remains
// exterior scenery rather than part of the walking plot.
export const boundary = {
  floor: 0,
  plot: { center: PLOT_CENTER, yaw: 0 },
  shape: { type: 'rect', center: SHAPE_CENTER, width: 48, depth: 99, rotation: 0 },
  // Match the street datum to the Narrows lake on whichever edge the atlas joins.
  edgeHeights: Object.fromEntries(['north', 'south', 'east', 'west'].map(side =>
    [side, { neighbors: { 'the-narrows': 0 } }])),
  hardClip: true,
  imposterClip: true,
  portal: { 
    edgeFadeFraction: 0.5,
  },
  requiresPhysics: true,
};

export const preload = [
  'upstream/public/worlds/assets/mercer/mod_base_street.glb',
  'upstream/public/worlds/assets/mercer/mod_convenience_store.glb',
  'upstream/public/worlds/assets/mercer/mod_bank_lobby.glb',
  'upstream/public/worlds/assets/mercer/mod_afterglow_bar.glb',
  'upstream/public/worlds/assets/mercer/street-slots.json',
];

function tierName(quality) {
  return typeof quality === 'string' ? quality : quality?.name ?? 'high';
}

// Adapter-owned WebGL version of the neon dusk IBL idea in upstream/client/world/atmosphere-controller.js.
// It is deliberately small: the environment supplies colour and wet-street speculars, not detail.
function buildNeonDuskEnvironment(renderer) {
  const width = 256, height = 128;
  const pixels = new Uint16Array(width * height * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const hash = n => {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width;
    const angle = u * Math.PI * 2;
    const block = Math.floor(u * 24);
    const f = u * 24 - block;
    const sunBand = Math.pow(Math.max(0, Math.cos(angle - 0.6)), 4);
    const signTint = [[1.0, 0.16, 0.58], [0.10, 0.92, 1.0], [1.0, 0.66, 0.22]][block % 3];
    for (let y = 0; y < height; y++) {
      const elev = (y + 0.5) / height - 0.5;
      const above = Math.abs(elev);
      const cornice = 0.16 + hash(block + 19) * 0.16;
      let r, g, b;
      if (above > cornice) {
        const horizon = Math.exp(-5.0 * above);
        r = 0.08 + 0.65 * sunBand * horizon;
        g = 0.13 + 0.32 * sunBand * horizon;
        b = 0.42 + 0.30 * horizon;
      } else {
        const base = 0.04 + 0.035 * hash(block + 7);
        r = base * 0.85; g = base; b = base * 1.32;
        if (above < 0.095 && f > 0.10 && f < 0.90) {
          r += signTint[0] * 1.65;
          g += signTint[1] * 1.65;
          b += signTint[2] * 1.65;
        }
      }
      if (elev < 0) {
        const road = 0.10 + 0.24 * Math.exp(elev * 14);
        r *= road; g *= road; b *= road;
      }
      const index = (y * width + x) * 4;
      pixels[index] = half(r);
      pixels[index + 1] = half(g);
      pixels[index + 2] = half(b);
      pixels[index + 3] = half(1);
    }
  }
  const equi = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  equi.mapping = THREE.EquirectangularReflectionMapping;
  equi.colorSpace = THREE.LinearSRGBColorSpace;
  equi.minFilter = equi.magFilter = THREE.LinearFilter;
  equi.wrapS = THREE.RepeatWrapping;
  equi.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(equi);
  target.texture.name = 'FreeBlock neon dusk IBL';
  pmrem.dispose();
  equi.dispose();
  return target.texture;
}

function createDuskSky() {
  const geometry = new THREE.SphereGeometry(170, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      top: { value: new THREE.Color(0x071122) },
      horizonBlue: { value: new THREE.Color(0x182d55) },
      horizonWarm: { value: new THREE.Color(0x5a2c35) },
      neonCyan: { value: new THREE.Color(0x0b5d78) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vDirection;
      uniform vec3 top, horizonBlue, horizonWarm, neonCyan;
      void main() {
        float up = smoothstep(-0.12, 0.72, vDirection.y);
        float horizon = exp(-abs(vDirection.y) * 7.5);
        float warmSide = pow(max(dot(normalize(vDirection.xz), normalize(vec2(-0.65, 0.76))), 0.0), 2.0);
        float cyanSide = pow(max(dot(normalize(vDirection.xz), normalize(vec2(0.72, -0.69))), 0.0), 2.0);
        vec3 low = mix(horizonBlue, horizonWarm, warmSide * 0.78);
        low += neonCyan * cyanSide * 0.35;
        vec3 color = mix(low, top, up) + horizon * vec3(0.035, 0.018, 0.045);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'FreeBlock dusk sky (coverage excluded)';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return mesh;
}

function configurePbrAndShadows(root, quality) {
  const wetMaterials = [];
  root.traverse(object => {
    if (!object.isMesh) return;
    object.receiveShadow = true;
    const materials = [].concat(object.material ?? []).filter(Boolean);
    const transparent = materials.every(material => material.transparent || material.transmission > 0);
    object.castShadow = !transparent && quality !== 'critical';
    for (const material of materials) {
      if ('envMapIntensity' in material) material.envMapIntensity = 1.15;
      if (/asphalt|road|sidewalk|concrete/i.test(material.name || object.name)) {
        if ('roughness' in material && /asphalt|road/i.test(material.name || object.name)) {
          material.roughness = Math.min(material.roughness, quality === 'critical' ? 0.34 : 0.24);
          material.envMapIntensity = 1.75;
          wetMaterials.push(material);
        }
      }
    }
  });
  return wetMaterials;
}

export async function create({ renderer, scene: hostScene, camera, breathe, disposeScene, quality: hostQuality, baseUrl, fetchAsset }) {
  const quality = tierName(hostQuality);
  const debug = (message, detail) => console.debug('[freeblock]', message, detail ?? '');
  const assetUrl = file => new URL(`upstream/public/worlds/assets/mercer/${file}`, baseUrl).href;
  const [
    { GLTFLoader },
    { MeshoptDecoder },
    { cityStreetSigns },
    { createWalking },
  ] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('../../vendor/meshoptimizer/meshopt_decoder.mjs'),
    import('./upstream/client/world/street-signs.js'),
    import('../../src/freeblock-walking.js'),
  ]);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(cityStreetSigns);
  const manifestResponse = await fetchAsset(assetUrl('street-slots.json'));
  if (!manifestResponse.ok) throw new Error(`street-slots.json failed: ${manifestResponse.status}`);
  const manifest = await manifestResponse.json();
  debug('loaded street slot manifest', { slots: manifest.slots?.length ?? 0 });

  async function loadGlb(file) {
    const started = performance.now();
    const response = await fetchAsset(assetUrl(file));
    if (!response.ok) throw new Error(`${file} failed: ${response.status}`);
    const bytes = await response.arrayBuffer();
    await breathe();
    const gltf = await loader.parseAsync(bytes.slice(0), '');
    debug('parsed GLB', { file, bytes: bytes.byteLength, ms: Math.round(performance.now() - started) });
    await breathe();
    return gltf.scene;
  }

  const scene = new THREE.Scene();
  scene.name = 'FreeBlock Mercer Street';
  scene.fog = new THREE.FogExp2(new THREE.Color(0x101827), quality === 'critical' ? 0.006 : 0.009);
  scene.environment = buildNeonDuskEnvironment(renderer);
  scene.environmentIntensity = quality === 'critical' ? 0.72 : 0.9;
  const sky = createDuskSky();
  scene.add(sky);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = quality === 'critical' ? 0.96 : 1.08;
  renderer.shadowMap.enabled = quality !== 'critical';
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const baseStreet = await loadGlb('mod_base_street.glb');
  baseStreet.name = 'FreeBlock base street';
  const hiddenProxyNames = new Set(['proxy_afterglow_bar', 'proxy_afterglow_patio_1', 'proxy_afterglow_patio_2', 'proxy_bank_lobby', 'proxy_convenience_store']);
  const exteriorGround = [];
  baseStreet.traverse(node => {
    if (hiddenProxyNames.has(node.name)) node.visible = false;
    if (node.name === 'far_city_ground_plane') exteriorGround.push(node);
  });
  scene.add(baseStreet);
  await breathe();

  const modules = [{ id: manifest.moduleId, root: baseStreet }];
  for (const spec of manifest.slots ?? []) {
    const file = spec.moduleUrl?.split('/').pop();
    if (!file) continue;
    const moduleRoot = await loadGlb(file);
    moduleRoot.name = spec.moduleId;
    moduleRoot.position.fromArray(spec.position);
    moduleRoot.rotation.set(spec.rotationEulerRad[0], spec.rotationEulerRad[1], spec.rotationEulerRad[2], 'XYZ');
    scene.add(moduleRoot);
    modules.push({ id: spec.moduleId, root: moduleRoot });
    debug('mounted shop module', { id: spec.moduleId, position: spec.position });
    await breathe();
  }

  const physics = await createWalking({ root: scene, modules }, { thresholdClearance: 0.08 });
  const wetMaterials = configurePbrAndShadows(scene, quality);

  const hemisphere = new THREE.HemisphereLight(new THREE.Color(0x33466f), new THREE.Color(0x1c1110), quality === 'critical' ? 0.42 : 0.58);
  scene.add(hemisphere);
  const duskSun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.58, 0.34), quality === 'critical' ? 0.55 : 1.05);
  duskSun.position.set(-18, 24, 16);
  duskSun.target.position.set(0, 0, -15);
  duskSun.castShadow = quality !== 'critical';
  const shadowSize = quality === 'high' ? 2048 : 1024;
  duskSun.shadow.mapSize.set(shadowSize, shadowSize);
  duskSun.shadow.camera.left = duskSun.shadow.camera.bottom = -34;
  duskSun.shadow.camera.right = duskSun.shadow.camera.top = 34;
  duskSun.shadow.camera.near = 1;
  duskSun.shadow.camera.far = 80;
  duskSun.shadow.bias = -0.00035;
  duskSun.shadow.normalBias = 0.025;
  scene.add(duskSun, duskSun.target);

  const lightSpecs = [
    ['store cooler', 0x9fd8ff, [-11.4, 2.55, -2.5], 15, 8.5],
    ['bank chandelier', 0xffd9a5, [-12.1, 3.6, -12.0], 19, 10],
    ['afterglow magenta', 0xff4faf, [11.3, 2.4, -2.8], 17, 9],
    ['afterglow sign', 0xff2f92, [7.1, 3.1, -2.7], 11, 7],
    ['subway cyan', 0x3edfff, [6.7, 2.4, -10.0], 9, 6.5],
    ['overpass sodium', 0xff9a3c, [0.0, 5.2, -32.8], 14, 13],
  ];
  const neonLights = [];
  const lightLimit = quality === 'critical' ? 3 : lightSpecs.length;
  for (const [name, color, position, intensity, distance] of lightSpecs.slice(0, lightLimit)) {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.name = `FreeBlock ${name}`;
    light.position.fromArray(position);
    scene.add(light);
    neonLights.push({ light, baseIntensity: intensity, phase: neonLights.length * 1.73 });
  }

  const emissiveMaterials = [];
  const seenMaterials = new Set();
  scene.traverse(object => {
    for (const material of [].concat(object.material ?? []).filter(Boolean)) {
      if (seenMaterials.has(material)) continue;
      seenMaterials.add(material);
      if ((material.emissiveIntensity ?? 0) > 0.01 && material.emissive?.getHex?.() !== 0) {
        emissiveMaterials.push({ material, base: material.emissiveIntensity, phase: emissiveMaterials.length * 2.19 });
      }
    }
  });
  debug('scene assembled', {
    modules: modules.length,
    emissiveMaterials: emissiveMaterials.length,
    wetMaterials: wetMaterials.length,
    quality,
  });

  let shadowsFrozen = quality === 'critical';
  if (quality === 'critical') renderer.shadowMap.autoUpdate = false;

  return {
    physics,
    groundAt(x, z) {
      const floor = physics.floorAt(x, z);
      return Number.isFinite(floor) ? floor : Math.abs(x) < 5.2 ? -0.16 : 0;
    },
    staticCoverage: true,
    coverageClip: false,
    coverageExclude: [
      sky,
      // ...exteriorGround,
    ],
    impostorEyeHeight: (worldId, ni, nj, neighborGroundDatum) => {
      if (worldId !== 'canopy-passage') return null;
      return 10;
    },
    frame({ time }) {
      for (const { material, base, phase } of emissiveMaterials) {
        material.emissiveIntensity = base * (0.92 + 0.06 * Math.sin(time * 2.1 + phase) + 0.02 * Math.sin(time * 8.7 + phase * 1.9));
      }
      for (const entry of neonLights) {
        entry.light.intensity = entry.baseIntensity * (0.9 + 0.08 * Math.sin(time * 1.8 + entry.phase) + 0.025 * Math.sin(time * 7.9 + entry.phase * 2.1));
      }
      renderer.render(scene, camera);
      if (!shadowsFrozen) {
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
        shadowsFrozen = true;
      }
    },
    dispose() { physics.dispose(); disposeScene(scene); },
  };
}
