// FreeBlock Day 3 — Focused 4-Axis Real-Time Drag-to-Light & Weather Engine (WebGPU / WebGL2 TSL).
// Four crystal-clear, independently draggable real-time dimensions:
//   1. `daylight`     (0..1): Heavy overcast gloomy day <-> Radiant blue-sky sunny day + sharp shadows
//   2. `nightlight`   (0..1): Pitch-dark clouded night <-> Luminous silver full-moon night + moon shadows
//   3. `night_lights` (0..1): Faint flickering sparks in dark night <-> Full street & flickering cyberpunk neon blaze
//   4. `weather`      (0..1): Dry -> Damp wet sheen -> Heavy rain & puddle ripples -> Heavy snowfall & snow accumulation
// Plus 5 curated presets, 24h continuous clock, and live JSON recipe export.

import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  DataUtils,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  FogExp2,
  Group,
  HalfFloatType,
  HemisphereLight,
  InstancedMesh,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  RenderTarget,
  RepeatWrapping,
  RGBAFormat,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PMREMGenerator,
} from 'three/webgpu';
import {
  Fn,
  cameraPosition,
  color,
  float,
  mix,
  normalMap,
  normalWorld,
  output,
  pmremTexture,
  positionWorld,
  screenSize,
  screenUV,
  texture,
  time,
  transformNormalToView,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

export const REFLECTION_LAYER = 2;
const REFLECTION_SCALE = 0.5;

const DEFAULT_DRY_SHELTERS = [
  { id: 'overpass_main_deck', minX: -14.0, maxX: 14.0, minZ: -38.8, maxZ: -30.8 },
  { id: 'awning_afterglow', minX: 6.8, maxX: 9.2, minZ: -7.0, maxZ: 1.6 },
  { id: 'awning_grocer_west', minX: -9.2, maxX: -6.7, minZ: -31.5, maxZ: -17.6 },
  { id: 'awning_laundry_east', minX: 6.8, maxX: 9.2, minZ: -31.5, maxZ: -12.0 },
  { id: 'bus_shelter_west', minX: -7.3, maxX: -5.3, minZ: -18.2, maxZ: -13.6 },
];

export const ATMOSPHERE_PRESETS = {
  overcast_day: {
    id: 'overcast_day',
    labelEn: 'Overcast Day',
    labelZh: '阴天昼景',
    focusMode: 'daylight',
    daylightLevel: 0.08,
    nightlightLevel: 0.5,
    nightLightsLevel: 0.1,
    weatherLevel: 0.0,
  },
  sunny_day: {
    id: 'sunny_day',
    labelEn: 'Sunny Day',
    labelZh: '晴朗正午',
    focusMode: 'daylight',
    daylightLevel: 0.96,
    nightlightLevel: 0.5,
    nightLightsLevel: 0.05,
    weatherLevel: 0.0,
  },
  full_moon: {
    id: 'full_moon',
    labelEn: 'Full Moon',
    labelZh: '皎洁明月',
    focusMode: 'nightlight',
    daylightLevel: 0.7,
    nightlightLevel: 0.96,
    nightLightsLevel: 0.12,
    weatherLevel: 0.25,
  },
  neon_blaze: {
    id: 'neon_blaze',
    labelEn: 'Neon Blaze',
    labelZh: '霓虹闪烁',
    focusMode: 'night_lights',
    daylightLevel: 0.7,
    nightlightLevel: 0.35,
    nightLightsLevel: 0.98,
    weatherLevel: 0.42,
  },
  winter_snow: {
    id: 'winter_snow',
    labelEn: 'Winter Snow',
    labelZh: '漫天大雪',
    focusMode: 'weather',
    daylightLevel: 0.35,
    nightlightLevel: 0.45,
    nightLightsLevel: 0.72,
    weatherLevel: 0.96,
  },
};

// Procedural 2D smooth value noise in TSL for dynamic overcast <-> clear sky clouds.
const tslHash2 = Fn(([p]) => {
  return p.dot(vec2(127.1, 311.7)).sin().mul(43758.5453123).fract();
});

const tslValueNoise2 = Fn(([p]) => {
  const i = p.floor();
  const f = p.fract();
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  const a = tslHash2(i);
  const b = tslHash2(i.add(vec2(1.0, 0.0)));
  const c = tslHash2(i.add(vec2(0.0, 1.0)));
  const d = tslHash2(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
});

const tslCloudFbm = Fn(([p]) => {
  const n1 = tslValueNoise2(p).mul(0.54);
  const n2 = tslValueNoise2(p.mul(2.08).add(vec2(13.4, -7.1))).mul(0.30);
  const n3 = tslValueNoise2(p.mul(4.35).add(vec2(-5.2, 21.8))).mul(0.16);
  return n1.add(n2).add(n3);
});

function hashN(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildHdrEnv(renderer, mood) {
  const width = 512;
  const height = 256;
  const pixels = new Uint16Array(width * height * 4);
  const half = DataUtils.toHalfFloat;
  const halfOne = half(1);

  for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width;
    const angle = u * Math.PI * 2;
    const block = Math.floor(u * 24);
    const f = u * 24 - block;
    const sunBand = Math.pow(Math.max(0, Math.cos(angle - 0.6)), 4);
    const signTint = [
      [1.0, 0.16, 0.58],
      [0.10, 0.92, 1.0],
      [1.0, 0.66, 0.22],
    ][block % 3];

    for (let y = 0; y < height; y++) {
      const elev = (y + 0.5) / height - 0.5;
      const above = Math.abs(elev);
      let r; let g; let b;

      if (mood === 'day') {
        if (elev >= 0) {
          const horizon = Math.exp(-4.6 * elev);
          r = 0.42 + 0.56 * horizon + 0.96 * sunBand * horizon;
          g = 0.60 + 0.38 * horizon + 0.68 * sunBand * horizon;
          b = 0.96 + 0.10 * horizon + 0.28 * sunBand * horizon;
        } else {
          r = 0.25; g = 0.23; b = 0.22;
        }
      } else {
        const cornice = 0.16 + hashN(block + 19) * 0.16;
        if (above > cornice) {
          const horizon = Math.exp(-5.0 * above);
          r = 0.08 + 0.65 * sunBand * horizon;
          g = 0.13 + 0.32 * sunBand * horizon;
          b = 0.42 + 0.30 * horizon;
        } else {
          const base = 0.04 + 0.035 * hashN(block + 7);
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
      }
      const idx = (y * width + x) * 4;
      pixels[idx] = half(r);
      pixels[idx + 1] = half(g);
      pixels[idx + 2] = half(b);
      pixels[idx + 3] = halfOne;
    }
  }

  const eq = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  eq.mapping = EquirectangularReflectionMapping;
  eq.colorSpace = LinearSRGBColorSpace;
  eq.minFilter = eq.magFilter = LinearFilter;
  eq.wrapS = RepeatWrapping;
  eq.needsUpdate = true;

  const pmrem = new PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(eq);
  rt.texture.name = `FreeBlock ${mood} HDR IBL`;
  pmrem.dispose();
  eq.dispose();
  return rt;
}

function createStreetDrainageMap() {
  const resX = 256;
  const resZ = 512;
  const data = new Uint8Array(resX * resZ * 4);

  const smooth = (lo, hi, v) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  const hash2 = (ix, iz) => {
    let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff;
  };
  const vnoise = (x, z) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const u = smooth(0, 1, x - ix);
    const v = smooth(0, 1, z - iz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };

  for (let row = 0; row < resZ; row++) {
    const z = -115 + ((row + 0.5) / resZ) * 135;
    for (let col = 0; col < resX; col++) {
      const x = -16 + ((col + 0.5) / resX) * 34;

      const macro = vnoise(x * 0.22 + 11.2, z * 0.18 - 5.7);
      const mid = vnoise(x * 0.62 - 4.3, z * 0.56 + 18.1);
      const fine = vnoise(x * 1.55 + 2.1, z * 1.48 - 7.3);
      const micro = vnoise(x * 3.6 - 9.4, z * 3.4 + 4.2);
      const fbm = macro * 0.46 + mid * 0.28 + fine * 0.16 + micro * 0.10;

      const absX = Math.abs(x);
      const wheel = Math.min(Math.abs(absX - 1.55), Math.abs(absX - 3.65));
      const rut = 1 - smooth(0.14, 0.58, wheel);
      const gutter = 1 - smooth(0.05, 0.95, Math.abs(absX - 4.85));

      const warpX = x + (mid - 0.5) * 3.2 + (fine - 0.5) * 1.4;
      const warpZ = z + (macro - 0.5) * 4.0 + (fine - 0.5) * 1.7;
      const low1 = (1 - smooth(0.22, 1.38, Math.hypot((warpX - 2.3) / 2.2, (warpZ + 2.8) / 4.2))) * 0.36;
      const low2 = (1 - smooth(0.22, 1.34, Math.hypot((warpX + 2.4) / 2.1, (warpZ + 1.4) / 3.8))) * 0.34;
      const low3 = (1 - smooth(0.25, 1.35, Math.hypot((warpX - 0.4) / 2.6, (warpZ + 13.5) / 5.2))) * 0.30;

      const basin = Math.min(1, fbm * 0.62 + gutter * 0.24 + rut * 0.14 + low1 + low2 + low3);
      const idx = (row * resX + col) * 4;
      data[idx] = Math.round(basin * 255);
      data[idx + 1] = Math.round(rut * 255);
      data[idx + 2] = Math.round(gutter * 255);
      data[idx + 3] = Math.round(mid * 255);
    }
  }

  const tex = new DataTexture(data, resX, resZ);
  tex.name = 'FreeBlock drainage/snow profile';
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildShelterMaskNode(pXZ, shelters) {
  let exposed = float(1);
  for (const r of shelters) {
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;
    const hx = (r.maxX - r.minX) * 0.5;
    const hz = (r.maxZ - r.minZ) * 0.5;
    const d = pXZ.sub(vec2(cx, cz)).abs().sub(vec2(hx, hz)).max(vec2(0, 0)).length();
    exposed = exposed.min(d.smoothstep(0.0, 0.72));
  }
  return exposed;
}

// Deterministic realistic neon tube & faint spark flicker waves (no ugly strobe, organic electrical life!).
function evalSparkFlicker(t, phase) {
  const slow = 0.55 + 0.45 * Math.sin(t * 2.4 + phase * 6.28);
  const pulse = Math.pow(Math.max(0, Math.sin(t * 5.2 + phase * 11.3)), 4) * 0.35;
  return 0.45 + 0.55 * slow + pulse;
}

function evalNeonTubeFlicker(t, phase, strength) {
  if (strength <= 0.001) return 1.0;
  // Authentic cyberpunk neon tube hum, breathing surge & crisp ballast micro-blinks!
  const hum = 1.0 + Math.sin(t * 19.0 + phase * 9.1) * 0.14 * strength;
  const wave = Math.sin(t * 8.2 + phase * 4.7) * Math.sin(t * 15.3 + phase * 17.3);
  const dip = wave > 0.52 ? -0.52 * strength : (wave < -0.58 ? 0.42 * strength : 0.0);
  const breathe = Math.sin(t * 4.2 + phase * 3.1) * 0.18 * strength;
  return Math.max(0.28, hum + dip + breathe);
}

export class AtmosphereController {
  constructor({ scene, renderer, shelters = DEFAULT_DRY_SHELTERS }) {
    this.scene = scene;
    this.renderer = renderer;
    this.shelters = shelters && shelters.length > 0 ? shelters : DEFAULT_DRY_SHELTERS;

    // Live TSL uniforms (updated in place with zero GPU allocations).
    this.uWetness = uniform(0.0);
    this.uPuddleStrength = uniform(0.0);
    this.uNeonGlow = uniform(0.08);
    this.uRainIntensity = uniform(0.0);
    this.uSnowAccum = uniform(0.0);
    this.uNightEnvBlend = uniform(0.0);
    this.uNightFactor = uniform(0.0);

    // Live per-side neon flicker multipliers synced between emissive signs, point lights & wet road reflections!
    this.uStoreFlicker = uniform(1.0);
    this.uBarFlicker = uniform(1.0);
    this.uBankFlicker = uniform(1.0);
    this.uVioletFlicker = uniform(1.0);

    // Dynamic sky + procedural clouds + sun/moon + stars uniforms.
    this.uSkyZenith = uniform(new Color('#165cc8'));
    this.uSkyHorizon = uniform(new Color('#cde5fa'));
    this.uSkyGlow = uniform(new Color('#fff3d4'));
    this.uSkyGlowStrength = uniform(0.35);
    this.uCloudCover = uniform(0.0);
    this.uCloudLightColor = uniform(new Color('#d6dce6'));
    this.uCloudDarkColor = uniform(new Color('#5a6475'));
    this.uSunDir = uniform(new Vector3(0.3, 0.75, -0.5).normalize());
    this.uSunDiskColor = uniform(new Color('#fff4dc'));
    this.uSunDiskStrength = uniform(0.9);
    this.uMoonDir = uniform(new Vector3(0.02, 0.36, -0.93).normalize());
    this.uMoonColor = uniform(new Color('#cfe4ff'));
    this.uMoonStrength = uniform(0.0);
    this.uStarsStrength = uniform(0.0);

    // Hyper-saturated spectral neon pigments (tuned below AgX highlight roll-off so colors stay jewel-rich!).
    this.uStoreNeonColor = uniform(new Color('#00c8ff'));
    this.uBarNeonColor = uniform(new Color('#ff0058'));
    this.uBankNeonColor = uniform(new Color('#ff6a00'));
    this.uVioletNeonColor = uniform(new Color('#7b00ff'));
    this.uEmeraldNeonColor = uniform(new Color('#00f078'));
    this.vividPalette = {
      neon_cyan: new Color('#00c8ff'),
      neon_magenta: new Color('#ff0055'),
      neon_amber: new Color('#ff5e00'),
      sign: new Color('#ff1258'),
    };

    // Pre-baked dual HDR PMREM environments blended continuously in TSL.
    this.dayEnv = buildHdrEnv(renderer, 'day');
    this.duskEnv = buildHdrEnv(renderer, 'dusk');
    this.drainageMap = createStreetDrainageMap();

    // 0.5x Planar reflection RT for wet street.
    this.reflectionTarget = new RenderTarget(1, 1, {
      type: HalfFloatType,
      depthBuffer: true,
      samples: 0,
    });
    this.reflectionTarget.texture.name = 'FreeBlock wet planar reflection';
    this.mirrorCam = new PerspectiveCamera();
    this.mirrorCam.layers.set(REFLECTION_LAYER);
    this.tmpDir = new Vector3();
    this.tmpUp = new Vector3();
    this.tmpSize = new Vector2();

    // Scene fog + blended HDR IBL.
    this.scene.background = new Color('#c8e2f8');
    this.scene.fog = new FogExp2('#c6dcf0', 0.0011);
    this.scene.environment = null;
    this.scene.environmentNode = mix(
      pmremTexture(this.dayEnv.texture),
      pmremTexture(this.duskEnv.texture),
      this.uNightEnvBlend,
    );
    this.scene.environmentIntensity = 0.56;

    // Main directional sun / moon shadow rig (2048x2048 crisp architectural shadows).
    this.sun = new DirectionalLight('#fff4e0', 5.4);
    this.sun.position.set(24, 34, 22);
    this.sun.target.position.set(0, 1.5, -14);
    this.sun.castShadow = true;
    this.sun.layers.enable(REFLECTION_LAYER);
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.bias = -0.00038;
    sh.normalBias = 0.026;
    sh.camera.left = -46;
    sh.camera.right = 46;
    sh.camera.top = 68;
    sh.camera.bottom = -68;
    sh.camera.near = 2;
    sh.camera.far = 210;
    sh.autoUpdate = false;
    sh.needsUpdate = true;

    this.hemi = new HemisphereLight('#98cbff', '#4b433c', 0.54);
    this.hemi.layers.enable(REFLECTION_LAYER);

    // Practical streetlamp & storefront neon pools (tight moody pools so saturated neon colors pop off dark brick!).
    this.lampPoolSpecs = [
      { pos: new Vector3(7.2, 2.75, -2.5), color: 0xff0058, distance: 17, maxIntensity: 56, kind: 'bar', phase: 0.17 },
      { pos: new Vector3(-7.2, 2.65, -2.5), color: 0x00c8ff, distance: 17, maxIntensity: 52, kind: 'store', phase: 0.43 },
      { pos: new Vector3(-7.2, 3.6, -12.0), color: 0xff6e00, distance: 15, maxIntensity: 26, kind: 'bank', phase: 0.61 },
      { pos: new Vector3(6.4, 3.1, -13.2), color: 0xff9d2e, distance: 14, maxIntensity: 20, kind: 'lamp', phase: 0.29 },
      { pos: new Vector3(-3.4, 5.4, -14.5), color: 0xff8a1c, distance: 20, maxIntensity: 24, kind: 'lamp', phase: 0.73 },
      { pos: new Vector3(3.8, 5.4, -32.0), color: 0xff7814, distance: 20, maxIntensity: 22, kind: 'lamp', phase: 0.89 },
      // Vivid cyber-neon corridor accent pools (hot crimson-magenta, deep electric cyan, ultraviolet, emerald)!
      { pos: new Vector3(4.0, 3.1, -5.0), color: 0xff006a, distance: 18, maxIntensity: 48, kind: 'neon_accent', phase: 0.37 },
      { pos: new Vector3(-4.0, 3.1, -6.0), color: 0x00c4ff, distance: 18, maxIntensity: 44, kind: 'neon_accent', phase: 0.83 },
      { pos: new Vector3(-0.8, 4.2, -21.5), color: 0x7c00ff, distance: 24, maxIntensity: 54, kind: 'neon_accent', phase: 0.59 },
      { pos: new Vector3(4.8, 2.8, -14.8), color: 0x00ff7a, distance: 17, maxIntensity: 38, kind: 'neon_accent', phase: 0.11 },
    ];
    this.nightPoolLights = this.lampPoolSpecs.map(spec => {
      const pl = new PointLight(spec.color, 0, spec.distance, 1.75);
      pl.position.copy(spec.pos);
      return pl;
    });

    // Dynamic TSL sky dome with procedural cloud cover, moving sun/moon orb & stars.
    this.skyDome = this._buildDynamicSkyDome();

    // Pre-allocated 3D rain streaks (strictly spawned in front of camera lens, z <= 3.5).
    this.rainGroup = new Group();
    this.rainGroup.name = 'FreeBlockRainParticles';
    this.rainGroup.userData.__ignoreStats = true;
    this.rainCount = 540;
    this.rainDrops = [];
    this.rainDummy = new Matrix4();
    this.rainMat = null;
    this.rainMesh = null;
    this._initRainSystem();

    // Pre-allocated 3D drifting snowfall particles (900 soft wind-fluttering snowflakes!).
    this.snowGroup = new Group();
    this.snowGroup.name = 'FreeBlockSnowParticles';
    this.snowGroup.userData.__ignoreStats = true;
    this.snowCount = 920;
    this.snowFlakes = [];
    this.snowDummy = new Matrix4();
    this.snowMat = null;
    this.snowMesh = null;
    this._initSnowSystem();

    this.scene.add(
      this.skyDome,
      this.sun,
      this.sun.target,
      this.hemi,
      ...this.nightPoolLights,
      this.rainGroup,
      this.snowGroup,
    );

    // Registries for emissive materials, interior lights, and upgraded TSL materials.
    this.trackedEmissives = new Map();
    this.trackedInteriorLights = new Map();
    this.upgradedMaterials = [];
    this.dioramaSuppressed = false;
    this.interiorExposureScale = { env: 1.0, hemi: 1.0, exposureOffset: 0.0 };
    this.elapsedTime = 0;

    // Authoritative focused 4-axis state.
    this.state = {
      preset: 'sunny_day',
      focusMode: 'daylight', // 'daylight' | 'nightlight' | 'night_lights' | 'weather'
      daylightLevel: 0.96,   // 0 = dark overcast, 1 = bright crisp sunny day
      nightlightLevel: 0.50, // 0 = pitch-dark clouded night, 1 = luminous full moon night
      nightLightsLevel: 0.05,// 0 = faint flickering sparks, 1 = full city + flickering neon blaze
      weatherLevel: 0.0,     // 0 = dry, 0.25 = damp, 0.55 = heavy rain, 1.0 = heavy snowfall + snow cover
      // Derived / live physical metrics for telemetry & JSON recipe export
      wetness: 0.0,
      puddleStrength: 0.0,
      rainIntensity: 0.0,
      snowIntensity: 0.0,
      snowAccumulation: 0.0,
      cloudCover: 0.0,
      neonIntensity: 0.05,
      exposure: 1.08,
      fogDensity: 0.0010,
    };

    this.resolvedEnvIntensity = 0.58;
    this.resolvedHemiIntensity = 0.56;
    this.resolvedExposure = 1.08;
    this.activeFlickerIntensity = 0.0;
    this.activeSparkMode = 0.0;

    this.applyPreset('sunny_day');
  }

  _buildDynamicSkyDome() {
    const geom = new SphereGeometry(340, 48, 24);
    const mat = new MeshBasicNodeMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
    });

    const ray = positionWorld.sub(cameraPosition).normalize();
    const up = ray.y.clamp(0.0, 1.0);
    const horizon = up.mul(-4.0).exp();

    // Base clear sky gradient.
    const baseSky = mix(this.uSkyHorizon, this.uSkyZenith, up.pow(0.55));

    // Directional horizon glow.
    const sunHorizDir = vec3(this.uSunDir.x, float(0.12), this.uSunDir.z).normalize();
    const glowAlign = ray.dot(sunHorizDir).max(0);
    const horizonGlow = this.uSkyGlow
      .mul(horizon.pow(1.22))
      .mul(glowAlign.pow(2.0).mul(0.75).add(0.25))
      .mul(this.uSkyGlowStrength);

    // Sun disk + atmospheric halo (masked out naturally as clouds thicken!).
    const sunClear = float(1.0).sub(this.uCloudCover.smoothstep(0.35, 0.92));
    const sunDot = ray.dot(this.uSunDir).max(0);
    const sunHalo = sunDot.pow(10.0).mul(0.50).add(sunDot.pow(64.0).mul(0.85));
    const sunCore = sunDot.pow(340.0).mul(2.8);
    const sunContribution = this.uSunDiskColor.mul(sunHalo.add(sunCore)).mul(this.uSunDiskStrength).mul(sunClear);

    // Crisp refined cinema full moon disk + delicate tight silver-blue lunar halo (deep starry sapphire night sky!).
    const moonDot = ray.dot(this.uMoonDir).max(0);
    const moonHalo = moonDot.pow(88.0).mul(0.28).add(moonDot.pow(320.0).mul(0.55));
    const moonDiskSharp = moonDot.smoothstep(0.9985, 0.9992).mul(3.2);
    const moonContribution = this.uMoonColor.mul(moonHalo.add(moonDiskSharp)).mul(this.uMoonStrength).mul(sunClear);

    // Subtle crisp starfield visible only on clear nights.
    const starGrid = ray.mul(135.0);
    const starCell = starGrid.floor();
    const starHash = starCell.dot(vec3(127.1, 311.7, 74.7)).sin().mul(43758.5453).fract();
    const starPos = starGrid.fract().sub(0.5).length();
    const starDot = starPos.smoothstep(0.16, 0.02).mul(starHash.smoothstep(0.990, 0.999));
    const stars = vec3(0.86, 0.92, 1.0)
      .mul(starDot)
      .mul(up.smoothstep(0.14, 0.38))
      .mul(this.uStarsStrength)
      .mul(sunClear)
      .mul(1.45);

    const clearSkyRgb = baseSky
      .add(horizonGlow)
      .add(sunContribution)
      .add(moonContribution)
      .add(stars);

    // Volumetric-feel procedural 2D projected cloud canopy (parts smoothly from overcast -> clear!).
    const cloudPlaneUv = ray.xz.div(up.add(0.18)).mul(0.55).add(vec2(time.mul(0.012), time.mul(0.005)));
    const cloudNoise = tslCloudFbm(cloudPlaneUv);
    const cloudThreshold = float(0.92).sub(this.uCloudCover.mul(0.82));
    const cloudDensity = cloudNoise.smoothstep(cloudThreshold.sub(0.22), cloudThreshold.add(0.24))
      .mul(this.uCloudCover.smoothstep(0.02, 0.30))
      .mul(up.smoothstep(0.02, 0.22));
    const cloudShade = mix(this.uCloudDarkColor, this.uCloudLightColor, cloudNoise.smoothstep(0.30, 0.78));
    const finalRgb = mix(clearSkyRgb, cloudShade, cloudDensity.clamp(0, 0.96));

    mat.colorNode = vec4(finalRgb, 1);

    const mesh = new Mesh(geom, mat);
    mesh.name = 'FreeBlockDynamicSky';
    mesh.frustumCulled = false;
    mesh.renderOrder = -20;
    mesh.layers.enable(REFLECTION_LAYER);
    mesh.userData.__ignoreStats = true;
    return mesh;
  }

  _initRainSystem() {
    this.rainGroup.visible = false;
    const geo = new BoxGeometry(0.013, 0.62, 0.013);
    this.rainMat = new MeshBasicMaterial({
      color: 0xd0e4ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    // Three r180 uses vertex attributes above 1000 matrices, avoiding the 16 KiB WebGL UBO limit.
    const inst = new InstancedMesh(geo, this.rainMat, Math.max(1001, this.rainCount));
    inst.count = this.rainCount;
    inst.frustumCulled = false;
    inst.userData.__ignoreStats = true;
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 24;
      const y = Math.random() * 17;
      // Keep raindrops >= 3m ahead of hero camera lens so zero streaks clip the camera!
      const z = 3.5 - Math.random() * 54;
      const speed = 14 + Math.random() * 6;
      this.rainDrops.push({ x, y, z, speed });
      this.rainDummy.makeTranslation(x, y, z);
      inst.setMatrixAt(i, this.rainDummy);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.rainMesh = inst;
    this.rainGroup.add(inst);
  }

  _initSnowSystem() {
    this.snowGroup.visible = false;
    // Soft round low-poly spheres read as delicate organic snowflakes (never sharp polygonal diamonds!).
    const geo = new SphereGeometry(0.030, 8, 6);
    this.snowMat = new MeshBasicMaterial({
      color: 0xf4f9ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    // Three r180 uses vertex attributes above 1000 matrices, avoiding the 16 KiB WebGL UBO limit.
    const inst = new InstancedMesh(geo, this.snowMat, Math.max(1001, this.snowCount));
    inst.count = this.snowCount;
    inst.frustumCulled = false;
    inst.userData.__ignoreStats = true;
    for (let i = 0; i < this.snowCount; i++) {
      const x = (Math.random() - 0.5) * 24;
      const y = Math.random() * 16;
      // Keep flakes >= 4.5m in front of camera lens so zero outsized foreground blobs!
      const z = 2.6 - Math.random() * 48;
      const speed = 1.65 + Math.random() * 1.95;
      const phase = Math.random() * Math.PI * 2;
      const scale = 0.60 + Math.random() * 1.05;
      this.snowFlakes.push({ x, y, z, baseX: x, speed, phase, scale });
      this.snowDummy.makeTranslation(x, y, z);
      inst.setMatrixAt(i, this.snowDummy);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.snowMesh = inst;
    this.snowGroup.add(inst);
  }

  _classifyEmissive(mat, owner) {
    const n = mat.name || '';
    const hasEmissive =
      n.startsWith('emissive_') ||
      n.startsWith('light_') ||
      /LED|OpalGlass|Screen|Glow|Numeral/i.test(n) ||
      (mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.02);
    if (!hasEmissive) return null;

    const baseColor = mat.emissive ? mat.emissive.clone() : new Color('#ffffff');
    const baseStr = Math.max(0.4, mat.emissiveIntensity || 1.0);
    // Deterministic per-material phase for organic staggered twinkling & neon flickering!
    let hash = 0;
    for (let i = 0; i < n.length; i++) hash = ((hash << 5) - hash + n.charCodeAt(i)) | 0;
    const phase = ((hash >>> 0) % 1000) / 1000;

    if (n === 'emissive_traffic_amber' || n === 'emissive_traffic_green') {
      return { baseColor, dayFactor: 0, maxFactor: 0, tier: 'off', kind: 'off', phase, owner };
    }
    if (n === 'emissive_traffic_red' || n === 'emissive_ped_hand') {
      return { baseColor, dayFactor: 1.4, maxFactor: 3.0, tier: 'spark', kind: 'spark', phase, owner };
    }
    if (n.startsWith('emissive_skyline_')) {
      return { baseColor, dayFactor: 0.02, maxFactor: 1.15, tier: 'spark', kind: 'skyline', phase, owner };
    }
    if (n === 'emissive_window_warm') {
      return { baseColor, dayFactor: 0.04, maxFactor: 2.35, tier: 'spark_warm', kind: 'window', phase, owner };
    }
    if (n === 'emissive_street_lamp') {
      return { baseColor, dayFactor: 0.12, maxFactor: 4.2, tier: 'lamp', kind: 'lamp', phase, owner };
    }
    if (n === 'emissive_subway_globe') {
      return { baseColor, dayFactor: 0.45, maxFactor: 4.4, tier: 'lamp', kind: 'lamp', phase, owner };
    }
    if (n === 'emissive_neon_cyan' || n === 'emissive_neon_247' || n === 'emissive_neon_cove_cyan' || n === 'emissive_sign_interior_cyan' || n === 'emissive_subway_sign') {
      return { baseColor, dayFactor: 0.55, maxFactor: 7.4, tier: 'neon', kind: 'neon_cyan', phase, owner };
    }
    if (n === 'emissive_neon_magenta' || n === 'emissive_sign_afterglow' || n === 'emissive_sign_afterglow_frame' || n === 'emissive_neon_cove_magenta' || n === 'emissive_bar_underglow') {
      return { baseColor, dayFactor: 0.60, maxFactor: 8.2, tier: 'neon', kind: 'neon_magenta', phase, owner };
    }
    if (n === 'emissive_neon_amber' || n === 'emissive_backbar_led' || n === 'emissive_edison_bulb') {
      return { baseColor, dayFactor: 0.45, maxFactor: 6.4, tier: 'neon', kind: 'neon_amber', phase, owner };
    }
    if (n.startsWith('emissive_sign_')) {
      return { baseColor, dayFactor: 0.18, maxFactor: 5.4, tier: 'neon', kind: 'sign', phase, owner };
    }
    if (n.startsWith('light_') || /LED|OpalGlass/i.test(n)) {
      return { baseColor, dayFactor: baseStr * 0.42, maxFactor: Math.max(3.2, baseStr * 1.25), tier: 'interior', kind: 'interior', phase, owner };
    }
    return { baseColor, dayFactor: Math.min(0.3, baseStr * 0.2), maxFactor: Math.max(2.0, baseStr * 1.2), tier: 'interior', kind: 'generic', phase, owner };
  }

  _createDynamicWetSurfaceMaterial(src, isRoad) {
    const mat = new MeshStandardNodeMaterial({ metalness: 0.01 });
    mat.name = `${src.name}_dynamic_tsl`;

    const texUv = uv();
    const pXZ = positionWorld.xz;

    const drainUv = vec2(pXZ.x.add(16).div(34), pXZ.y.add(115).div(135)).clamp(0.002, 0.998);
    const field = texture(this.drainageMap, drainUv);

    const baseAlb = src.map ? texture(src.map, texUv).rgb : color(src.color);
    const baseRgh = src.roughnessMap ? texture(src.roughnessMap, texUv).g : float(src.roughness);

    const shelterExposure = buildShelterMaskNode(pXZ, this.shelters);
    // Wetness is naturally suppressed as snow blankets & freezes over the asphalt!
    const snowSuppress = float(1.0).sub(this.uSnowAccum.smoothstep(0.25, 0.85));
    const localWet = this.uWetness.mul(shelterExposure.mul(0.86).add(0.14)).mul(snowSuppress.mul(0.75).add(0.25));

    const basin = field.r;
    const rut = field.g;
    const gutter = field.b;
    const noiseMid = field.a;
    const microBreakup = baseRgh.sub(0.5).mul(0.28);
    const noisyBasin = basin.add(microBreakup);

    const puddleEdge = float(0.75).sub(this.uPuddleStrength.mul(0.24));
    const puddleMask = (isRoad
      ? noisyBasin.smoothstep(puddleEdge.sub(0.10), puddleEdge.add(0.14)).mul(this.uPuddleStrength).mul(shelterExposure)
      : noisyBasin.smoothstep(0.66, 0.88).mul(this.uPuddleStrength).mul(shelterExposure).mul(0.32)
    ).mul(snowSuppress);
    const dampHalo = noisyBasin.smoothstep(puddleEdge.sub(0.32), puddleEdge.add(0.06)).mul(localWet);

    // Sidewalk facade-contact & curb gutter AO darkening.
    const absX = pXZ.x.abs();
    const wallGrime = isRoad ? float(0) : absX.smoothstep(7.95, 8.85).mul(0.24);
    const curbGrime = isRoad ? float(0) : absX.smoothstep(5.85, 5.18).mul(0.18);
    const contactAO = float(1.0).sub(wallGrime).sub(curbGrime);

    // Wet charcoal asphalt darkening (obsidian wet sheen lets saturated neon pop cleanly).
    const wetDarken = float(1.0)
      .sub(localWet.mul(isRoad ? 0.80 : 0.44))
      .sub(dampHalo.mul(isRoad ? 0.14 : 0.08))
      .max(0.09);
    const gutterDarken = isRoad ? float(1.0).sub(gutter.mul(0.28)).sub(rut.mul(0.15)) : float(1.0);
    const wetAsphaltColor = baseAlb.mul(wetDarken).mul(gutterDarken).mul(contactAO);

    // Realistic winter snow accumulation: thick snow on sidewalks & curb gutters,
    // organic wind-blown drifts across asphalt with subtle darker slushy tire ruts peeking through!
    const snowNoise = noiseMid.mul(0.42).add(basin.mul(0.32)).add(gutter.mul(isRoad ? 0.42 : 0.16)).sub(rut.mul(isRoad ? 0.48 : 0.0));
    const snowThresh = float(1.06).sub(this.uSnowAccum.mul(1.18));
    const snowCoverage = snowNoise.smoothstep(snowThresh.sub(0.20), snowThresh.add(0.22))
      .mul(this.uSnowAccum.smoothstep(0.02, 0.28))
      .mul(shelterExposure)
      .clamp(0, isRoad ? 0.86 : 0.94);
    const snowAlb = mix(vec3(0.74, 0.82, 0.92), vec3(0.94, 0.97, 1.0), noiseMid.mul(0.75).add(basin.mul(0.25)));
    const finalAlbedo = mix(wetAsphaltColor, snowAlb, snowCoverage);
    mat.colorNode = finalAlbedo;

    const dryRough = baseRgh.mul(0.54).add(0.42);
    const dampRough = dryRough.sub(localWet.mul(0.48)).sub(rut.mul(localWet).mul(0.08)).max(0.14);
    const wetRough = mix(dampRough, float(0.022), puddleMask);
    // Fluffy snow is matte & diffuse (roughness 0.86).
    const finalRough = mix(wetRough, float(0.86), snowCoverage);
    mat.roughnessNode = finalRough;

    if (isRoad) {
      // Animated TSL concentric raindrop ripples in open-sky puddles.
      const cells = pXZ.mul(1.85);
      const cell = cells.floor();
      const seed = cell.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract();
      const age = time.mul(seed.mul(0.35).add(0.55)).add(seed).fract();
      const xy = cells.fract().sub(0.5).add(vec2(seed.sub(0.5), seed.mul(7.13).fract().sub(0.5)).mul(0.2));
      const radius = xy.length().max(0.001);
      const front = radius.sub(age.mul(0.38));
      const ripple = front
        .mul(96)
        .cos()
        .mul(front.abs().mul(-26).exp())
        .mul(age.oneMinus())
        .mul(age.smoothstep(0.0, 0.12))
        .mul(puddleMask)
        .mul(this.uRainIntensity)
        .mul(shelterExposure)
        .mul(0.026);

      const nTex = src.normalMap ? texture(src.normalMap, texUv).rg.mul(2).sub(1) : vec2(0, 0);
      const slope = nTex.mul(puddleMask.oneMinus()).mul(snowCoverage.oneMinus().mul(0.7).add(0.3)).mul(0.66).add(xy.div(radius).mul(ripple));
      const wNorm = vec3(slope.x, 1, slope.y).normalize();
      mat.normalNode = transformNormalToView(wNorm);

      // 0.5x Planar reflection blended via Schlick Fresnel onto wet puddles (masked cleanly under snow!).
      const eye = cameraPosition.sub(positionWorld).normalize();
      const ndv = wNorm.dot(eye).clamp(0, 1);
      const schlick = ndv.oneMinus().pow(5).mul(0.94).add(0.06);
      const rUv = screenUV
        .flipX()
        .add(vec2(slope.x, slope.y).mul(vec2(0.028, 0.018)))
        .clamp(0.002, 0.998);
      const blurPx = finalRough.mul(finalRough).mul(30).add(0.4);
      const blur = vec2(blurPx.mul(0.75), blurPx).div(screenSize);
      const sRefl = (ox, oy) =>
        texture(this.reflectionTarget.texture, rUv.add(blur.mul(vec2(ox, oy))).clamp(0.001, 0.999)).rgb;
      const reflRgb = sRefl(0, 0)
        .mul(0.4)
        .add(sRefl(1, 0.5).add(sRefl(-1, -0.5)).mul(0.15))
        .add(sRefl(-0.4, 1).add(sRefl(0.4, -1)).mul(0.15));

      const waterFilm = localWet.mul(0.22).add(dampHalo.mul(0.24)).add(puddleMask.mul(0.48))
        .mul(localWet.smoothstep(0.08, 0.48))
        .mul(snowCoverage.oneMinus());
      const reflWeight = schlick.mul(waterFilm).clamp(0, 0.78);
      const glints = reflRgb.mul(reflWeight);

      // Flicker-synchronized hyper-vivid neon storefront & overpass reflections onto obsidian wet asphalt!
      // Controlled linear ceiling keeps pure jewel chroma rich under AgX (zero milky pastel wash-out!).
      const neonVis = this.uNeonGlow.smoothstep(0.14, 1.05);
      const wetBounce = localWet.mul(puddleMask.mul(0.88).add(0.24)).mul(snowCoverage.oneMinus()).add(snowCoverage.mul(0.20));

      const storeDist = vec2(pXZ.x.sub(-6.4).div(4.6), pXZ.y.sub(-2.5).div(5.6)).lengthSq();
      const storeSpill = this.uStoreNeonColor
        .mul(storeDist.mul(-1.25).exp())
        .mul(neonVis)
        .mul(wetBounce)
        .mul(this.uStoreFlicker)
        .mul(0.92);

      const barDist = vec2(pXZ.x.sub(6.4).div(4.8), pXZ.y.sub(-2.75).div(5.8)).lengthSq();
      const barSpill = this.uBarNeonColor
        .mul(barDist.mul(-1.18).exp())
        .mul(neonVis)
        .mul(wetBounce)
        .mul(this.uBarFlicker)
        .mul(1.12);

      const bankDist = vec2(pXZ.x.sub(-6.6).div(4.5), pXZ.y.sub(-12.2).div(5.4)).lengthSq();
      const bankSpill = this.uBankNeonColor
        .mul(bankDist.mul(-1.25).exp())
        .mul(neonVis)
        .mul(wetBounce)
        .mul(this.uBankFlicker)
        .mul(0.68);

      const violetDist = vec2(pXZ.x.sub(-0.8).div(6.0), pXZ.y.sub(-20.5).div(8.4)).lengthSq();
      const violetSpill = this.uVioletNeonColor
        .mul(violetDist.mul(-1.18).exp())
        .mul(neonVis)
        .mul(wetBounce)
        .mul(this.uVioletFlicker)
        .mul(0.96);

      const emeraldDist = vec2(pXZ.x.sub(5.2).div(4.2), pXZ.y.sub(-14.2).div(5.0)).lengthSq();
      const emeraldSpill = this.uEmeraldNeonColor
        .mul(emeraldDist.mul(-1.28).exp())
        .mul(neonVis)
        .mul(wetBounce)
        .mul(this.uStoreFlicker)
        .mul(0.62);

      // Soft-compress peak linear energy so mixed spills never bleach white under AgX!
      const rawNeon = storeSpill.add(barSpill).add(bankSpill).add(violetSpill).add(emeraldSpill);
      const neonEmissive = rawNeon.div(rawNeon.mul(0.55).add(1.0)).mul(1.22);
      mat.emissiveNode = glints.add(neonEmissive);
      const baseLit = output.rgb.sub(glints).sub(neonEmissive).max(0);
      mat.outputNode = vec4(baseLit.mul(float(1).sub(reflWeight)).add(glints).add(neonEmissive), output.a);
    } else if (src.normalMap) {
      const flatN = normalMap(texture(src.normalMap, texUv), vec2(0.82, 0.82).mul(puddleMask.mul(-0.68).add(1)));
      mat.normalNode = flatN;
    }

    return mat;
  }

  // Upgrade upward-facing street props (curbs, crosswalk paint, awnings, trees, hydrants, mailboxes) with real TSL top-snow!
  _createSnowableMaterial(src, { isFoliage = false, isRoadPaint = false } = {}) {
    const mat = new MeshStandardNodeMaterial();
    MeshStandardMaterial.prototype.copy.call(mat, src);
    mat.name = `${src.name}_snow_tsl`;
    if (isFoliage) {
      mat.alphaTest = 0.36;
      mat.transparent = false;
      mat.depthWrite = true;
      mat.side = DoubleSide;
    }
    const texUv = uv();
    const baseAlb = src.map ? texture(src.map, texUv).rgb.mul(color(src.color)) : color(src.color);
    const pXZ = positionWorld.xz;
    const shelterExposure = buildShelterMaskNode(pXZ, this.shelters);
    const upFacing = isRoadPaint
      ? float(1.0)
      : normalWorld.y.smoothstep(isFoliage ? 0.18 : 0.42, isFoliage ? 0.72 : 0.82);
    const snowStrength = upFacing
      .mul(this.uSnowAccum.smoothstep(0.08, 0.92))
      .mul(isRoadPaint ? shelterExposure.mul(0.72) : float(0.88));
    mat.colorNode = mix(baseAlb, vec3(0.90, 0.94, 1.0), snowStrength);
    if (src.map && isFoliage) {
      mat.opacityNode = texture(src.map, texUv).a;
    }
    mat.roughnessNode = mix(float(src.roughness ?? 0.75), float(0.88), snowStrength);
    return mat;
  }

  attachStreet(root) {
    if (!root || root.userData.__atmosphereAttached) return;
    root.userData.__atmosphereAttached = true;

    const upgradedCache = new Map();
    const SNOWABLE_NAMES = new Set([
      'mat_curb_granite',
      'mat_road_marking_white',
      'mat_road_marking_yellow',
      'mat_tree_foliage',
      'mat_awning_burgundy',
      'mat_awning_blue',
      'mat_awning_olive',
      'mat_awning_green',
      'mat_awning_red',
      'mat_hydrant_red',
      'mat_usps_blue_hero',
      'mat_cornice_dark',
      'mat_cornice_green',
      'mat_newspaper_red',
    ]);

    root.traverse(obj => {
      if (!obj.isMesh) return;
      const name = obj.name || '';
      const isRoad = name.startsWith('road_asphalt') || name.startsWith('far_city_ground');
      const isSidewalk = name.startsWith('sidewalk_concrete');
      const isSkyline = name.startsWith('manhattan_skyline');
      const isReflectable =
        !isRoad &&
        !isSidewalk &&
        (name.startsWith('bldg_') ||
          name.startsWith('static_buildings') ||
          name.startsWith('bank_upper') ||
          name.startsWith('elevated_steel_overpass') ||
          name.startsWith('prop_neon') ||
          name.startsWith('prop_nyc_subway') ||
          name.startsWith('static_street_props') ||
          name.startsWith('tree_') ||
          name.startsWith('proxy_') ||
          isSkyline);

      obj.receiveShadow = !isSkyline;
      obj.castShadow = !isRoad && !isSidewalk && !isSkyline;

      if (isReflectable) obj.layers.enable(REFLECTION_LAYER);
      else obj.layers.disable(REFLECTION_LAYER);

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map(m => {
        if (!m || !m.isMeshStandardMaterial) return m;

        if (m.name === 'mat_road_asphalt' || m.name === 'mat_sidewalk_concrete') {
          let upgraded = upgradedCache.get(m);
          if (!upgraded) {
            upgraded = this._createDynamicWetSurfaceMaterial(m, m.name === 'mat_road_asphalt');
            upgradedCache.set(m, upgraded);
            this.upgradedMaterials.push(upgraded);
          }
          if (isRoad) obj.renderOrder = 100;
          return upgraded;
        }

        if (SNOWABLE_NAMES.has(m.name)) {
          let upgraded = upgradedCache.get(m);
          if (!upgraded) {
            upgraded = this._createSnowableMaterial(m, {
              isFoliage: m.name === 'mat_tree_foliage',
              isRoadPaint: m.name === 'mat_road_marking_white' || m.name === 'mat_road_marking_yellow',
            });
            upgradedCache.set(m, upgraded);
            this.upgradedMaterials.push(upgraded);
          }
          return upgraded;
        }

        if (m.name === 'mat_glass_storefront' || m.name === 'mat_glass_shelter') {
          m.transparent = true;
          m.opacity = m.name === 'mat_glass_shelter' ? 0.24 : 0.16;
          m.depthWrite = false;
          m.roughness = 0.04;
          m.metalness = 0.16;
          m.side = DoubleSide;
          m.needsUpdate = true;
        }

        if (!this.trackedEmissives.has(m)) {
          const info = this._classifyEmissive(m, root);
          if (info) this.trackedEmissives.set(m, info);
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    this._syncSceneLighting();
  }

  attachModule(root) {
    if (!root) return;
    const upgradedCache = new Map();
    root.traverse(obj => {
      if (obj.isPointLight && !this.trackedInteriorLights.has(obj)) {
        this.trackedInteriorLights.set(obj, { baseIntensity: obj.intensity, owner: root });
      }
      if (!obj.isMesh) return;
      const n = obj.name || '';
      if (/storefront|facade|awning|sign|neon|door|frame|wall|brick|shell|glass/i.test(n)) {
        obj.layers.enable(REFLECTION_LAYER);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map(m => {
        if (!m || !m.isMeshStandardMaterial) return m;
        if (m.name === 'mat_awning_stripe') {
          let upgraded = upgradedCache.get(m);
          if (!upgraded) {
            upgraded = this._createSnowableMaterial(m, {});
            upgradedCache.set(m, upgraded);
            this.upgradedMaterials.push(upgraded);
          }
          return upgraded;
        }
        if (/glass_storefront|Mat_GlassStorefront/i.test(m.name || '')) {
          m.transparent = true;
          m.opacity = 0.14;
          m.depthWrite = false;
          m.roughness = 0.06;
          m.metalness = 0.12;
          m.needsUpdate = true;
        }
        if (!this.trackedEmissives.has(m)) {
          const info = this._classifyEmissive(m, root);
          if (info) this.trackedEmissives.set(m, info);
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });
    this._syncSceneLighting();
  }

  detachModule(root) {
    if (!root) return;
    for (const [mat, info] of this.trackedEmissives.entries()) {
      if (info.owner === root) this.trackedEmissives.delete(mat);
    }
    for (const [light, info] of this.trackedInteriorLights.entries()) {
      if (info.owner === root) this.trackedInteriorLights.delete(light);
    }
  }

  setDioramaSuppressed(suppressed) {
    this.dioramaSuppressed = Boolean(suppressed);
    this.skyDome.visible = !this.dioramaSuppressed;
    if (this.dioramaSuppressed) {
      this.rainGroup.visible = false;
      this.snowGroup.visible = false;
    } else {
      this._syncSceneLighting();
    }
  }

  setInteriorBlend({ envScale = 1.0, hemiScale = 1.0, exposureOffset = 0.0 }) {
    this.interiorExposureScale.env = envScale;
    this.interiorExposureScale.hemi = hemiScale;
    this.interiorExposureScale.exposureOffset = exposureOffset;
    this.scene.environmentIntensity = this.resolvedEnvIntensity * envScale;
    this.hemi.intensity = this.resolvedHemiIntensity * hemiScale;
    this.renderer.toneMappingExposure = this.resolvedExposure + exposureOffset;
  }

  applyPreset(presetId) {
    const p = ATMOSPHERE_PRESETS[presetId];
    if (!p) return this.getState();
    this.state.preset = p.id;
    this.state.focusMode = p.focusMode;
    this.state.daylightLevel = p.daylightLevel;
    this.state.nightlightLevel = p.nightlightLevel;
    this.state.nightLightsLevel = p.nightLightsLevel;
    this.state.weatherLevel = p.weatherLevel;
    this._syncSceneLighting();
    return this.getState();
  }

  setFocusMode(mode) {
    if (!['daylight', 'nightlight', 'night_lights', 'weather'].includes(mode)) return this.getState();
    this.state.focusMode = mode;
    this._syncSceneLighting();
    return this.getState();
  }

  // Focused 4-axis setters (0.0 -> 1.0)
  setDaylight(level) {
    this.state.preset = null;
    this.state.focusMode = 'daylight';
    this.state.daylightLevel = MathUtils.clamp(Number(level), 0, 1);
    this._syncSceneLighting();
    return this.getState();
  }

  setNightlight(level) {
    this.state.preset = null;
    this.state.focusMode = 'nightlight';
    this.state.nightlightLevel = MathUtils.clamp(Number(level), 0, 1);
    this._syncSceneLighting();
    return this.getState();
  }

  setNightLights(level) {
    this.state.preset = null;
    this.state.focusMode = 'night_lights';
    this.state.nightLightsLevel = MathUtils.clamp(Number(level), 0, 1);
    this._syncSceneLighting();
    return this.getState();
  }

  setWeather(level) {
    this.state.preset = null;
    this.state.focusMode = 'weather';
    this.state.weatherLevel = MathUtils.clamp(Number(level), 0, 1);
    this._syncSceneLighting();
    return this.getState();
  }

  /**
   * Focused direct canvas horizontal drag (normX in [0..1] left->right controls the active dimension cleanly!).
   */
  dragLight(normX, _normY = 0.5, mode = this.state.focusMode) {
    const v = MathUtils.clamp(Number(normX), 0, 1);
    if (mode === 'daylight') return this.setDaylight(v);
    if (mode === 'nightlight') return this.setNightlight(v);
    if (mode === 'night_lights') return this.setNightLights(v);
    if (mode === 'weather') return this.setWeather(v);
    return this.setDaylight(v);
  }

  setParams(patch = {}) {
    if (!('preset' in patch)) this.state.preset = null;
    else this.state.preset = patch.preset;
    if (patch.focusMode) this.state.focusMode = patch.focusMode;
    if (Number.isFinite(patch.daylightLevel)) this.state.daylightLevel = MathUtils.clamp(patch.daylightLevel, 0, 1);
    if (Number.isFinite(patch.nightlightLevel)) this.state.nightlightLevel = MathUtils.clamp(patch.nightlightLevel, 0, 1);
    if (Number.isFinite(patch.nightLightsLevel)) this.state.nightLightsLevel = MathUtils.clamp(patch.nightLightsLevel, 0, 1);
    if (Number.isFinite(patch.weatherLevel)) this.state.weatherLevel = MathUtils.clamp(patch.weatherLevel, 0, 1);
    this._syncSceneLighting();
    return this.getState();
  }

  _syncSceneLighting() {
    const s = this.state;
    const mode = s.focusMode;

    // Default physical state values populated cleanly per focused axis.
    let skyZenith = new Color('#165cc8');
    let skyHorizon = new Color('#cde5fa');
    let skyGlow = new Color('#fff3db');
    let skyGlowStrength = 0.32;
    let cloudCover = 0.0;
    let cloudLight = new Color('#dce3ee');
    let cloudDark = new Color('#626d7f');

    let sunDir = new Vector3(0.55, 0.72, 0.42).normalize();
    let skySunDir = new Vector3(0.18, 0.48, -0.86).normalize();
    let sunCol = new Color('#fff5e0');
    let sunIntensity = 6.0;
    let sunDisk = 0.9;

    let moonDir = new Vector3(0.02, 0.36, -0.93).normalize();
    let moonCol = new Color('#cde4ff');
    let moonDisk = 0.0;
    let stars = 0.0;

    let hemiSky = new Color('#a6d4ff');
    let hemiGround = new Color('#585046');
    let hemiIntensity = 0.56;
    let envBlend = 0.0;
    let envIntensity = 0.58;
    let fogColor = new Color('#c4dcf2');
    let fogDensity = 0.0011;
    let exposure = 1.06;
    let nightFactor = 0.0;

    let wetness = 0.0;
    let puddleStrength = 0.0;
    let rainIntensity = 0.0;
    let snowIntensity = 0.0;
    let snowAccum = 0.0;

    let lightPower = 0.05; // drives tiered lamps/windows/neon
    let sparkMode = 0.0;
    let neonFlicker = 0.0;

    // =========================================================================
    // AXIS 1: DAYLIGHT — Heavy Gloomy Overcast (0.0) <-> Radiant Sunny Day (1.0)
    // =========================================================================
    if (mode === 'daylight') {
      const v = s.daylightLevel;
      const e = MathUtils.smoothstep(v, 0.0, 1.0);
      const sunBreak = MathUtils.smoothstep(v, 0.22, 0.95);

      skyZenith.set('#3d4654').lerp(new Color('#125ad0'), e);
      skyHorizon.set('#6b7482').lerp(new Color('#cfe8ff'), e);
      skyGlow.set('#848c99').lerp(new Color('#fff0cc'), sunBreak);
      skyGlowStrength = MathUtils.lerp(0.12, 0.58, sunBreak);

      cloudCover = MathUtils.lerp(0.96, 0.04, Math.pow(e, 0.82));
      cloudLight.set('#7c8696').lerp(new Color('#ffffff'), e);
      cloudDark.set('#3e4654').lerp(new Color('#b0c6e0'), e);

      // Diagonal crisp sunlight slicing down Mercer Ave so buildings & trees cast bold architectural shadows as sun breaks out!
      const elevRad = MathUtils.degToRad(MathUtils.lerp(32, 54, sunBreak));
      const azRad = MathUtils.degToRad(MathUtils.lerp(152, 134, sunBreak));
      sunDir.set(Math.cos(elevRad) * Math.sin(azRad), Math.sin(elevRad), -Math.cos(elevRad) * Math.cos(azRad)).normalize();
      skySunDir.set(MathUtils.lerp(-0.08, 0.16, sunBreak), MathUtils.lerp(0.24, 0.44, sunBreak), -0.88).normalize();

      sunCol.set('#aeb8c8').lerp(new Color('#fff3d4'), sunBreak);
      sunIntensity = MathUtils.lerp(0.28, 7.6, Math.pow(sunBreak, 1.15));
      sunDisk = MathUtils.lerp(0.0, 1.15, sunBreak);

      hemiSky.set('#667080').lerp(new Color('#aad8ff'), e);
      hemiGround.set('#2a2d34').lerp(new Color('#645a4e'), e);
      hemiIntensity = MathUtils.lerp(0.32, 0.62, e);
      envBlend = MathUtils.lerp(0.35, 0.0, e);
      envIntensity = MathUtils.lerp(0.28, 0.64, e);

      fogColor.set('#6d7684').lerp(new Color('#c8e2f8'), e);
      fogDensity = MathUtils.lerp(0.0029, 0.0008, e);
      exposure = MathUtils.lerp(0.76, 1.14, e);
      nightFactor = 0.0;
      lightPower = MathUtils.lerp(0.18, 0.04, e); // subtle overcast shop glow fades out in bright sun
      wetness = MathUtils.lerp(0.12, 0.0, MathUtils.smoothstep(v, 0.0, 0.45));
      puddleStrength = 0.0;
    }

    // =========================================================================
    // AXIS 2: NIGHTLIGHT — Pitch-Dark Overcast Night (0.0) <-> Bright Full-Moon Night (1.0)
    // =========================================================================
    else if (mode === 'nightlight') {
      const v = s.nightlightLevel;
      const e = MathUtils.smoothstep(v, 0.0, 1.0);
      const moonRise = MathUtils.smoothstep(v, 0.16, 0.96);

      skyZenith.set('#010206').lerp(new Color('#030a20'), e);
      skyHorizon.set('#03060f').lerp(new Color('#0d1d42'), e);
      skyGlow.set('#080d1c').lerp(new Color('#4278cc'), moonRise);
      skyGlowStrength = MathUtils.lerp(0.03, 0.22, moonRise);

      cloudCover = MathUtils.lerp(0.95, 0.05, Math.pow(e, 0.85));
      cloudLight.set('#141a28').lerp(new Color('#44649c'), e);
      cloudDark.set('#03050a').lerp(new Color('#0d1936'), e);

      // Luminous full moon rising cleanly in the center sky gap between skyscrapers while directional silver moonlight rakes the facades!
      const elevRad = MathUtils.degToRad(MathUtils.lerp(18, 44, moonRise));
      const azRad = MathUtils.degToRad(MathUtils.lerp(-144, -128, moonRise));
      sunDir.set(Math.cos(elevRad) * Math.sin(azRad), Math.sin(elevRad), -Math.cos(elevRad) * Math.cos(azRad)).normalize();
      moonDir.set(MathUtils.lerp(-0.08, 0.02, moonRise), MathUtils.lerp(0.16, 0.30, moonRise), -0.95).normalize();
      skySunDir.set(0.3, -0.4, -0.8).normalize();

      sunCol.set('#4c6aa8').lerp(new Color('#9ecbff'), moonRise);
      sunIntensity = MathUtils.lerp(0.03, 5.4, Math.pow(moonRise, 1.25));
      sunDisk = 0.0;
      moonDisk = MathUtils.lerp(0.0, 1.25, moonRise);
      stars = MathUtils.lerp(0.0, 1.35, MathUtils.smoothstep(v, 0.22, 0.88));

      hemiSky.set('#070b16').lerp(new Color('#2c4e8e'), e);
      hemiGround.set('#020308').lerp(new Color('#0f1628'), e);
      hemiIntensity = MathUtils.lerp(0.04, 0.28, e);
      envBlend = 0.96;
      envIntensity = MathUtils.lerp(0.04, 0.28, e);

      fogColor.set('#040710').lerp(new Color('#122246'), e);
      fogDensity = MathUtils.lerp(0.0042, 0.0018, e);
      exposure = MathUtils.lerp(0.68, 1.14, e);
      nightFactor = 1.0;

      // Keep artificial street neon very quiet so the viewer 100% focuses on the dark night <-> moonlight contrast!
      lightPower = 0.08;
      sparkMode = 0.25;
      wetness = 0.52;
      puddleStrength = 0.42;
    }

    // =========================================================================
    // AXIS 3: NIGHT LIGHTS — Faint Flickering Sparks (0.0) <-> Vivid Flickering Neon Blaze (1.0)
    // =========================================================================
    else if (mode === 'night_lights') {
      const v = s.nightLightsLevel;
      const e = MathUtils.smoothstep(v, 0.0, 1.0);

      // Velvet-deep midnight sky with rich magenta-violet urban horizon glow so saturated neon pops dramatically!
      skyZenith.set('#01020a');
      skyHorizon.set('#050818').lerp(new Color('#14062c'), e);
      skyGlow.set('#141840').lerp(new Color('#cc0078'), MathUtils.smoothstep(v, 0.36, 1.0));
      skyGlowStrength = MathUtils.lerp(0.12, 0.72, e);
      cloudCover = 0.14;
      cloudLight.set('#121834').lerp(new Color('#44105e'), e);
      cloudDark.set('#030510');

      sunDir.set(-0.4, 0.6, 0.65).normalize();
      moonDir.set(-0.14, 0.34, -0.92).normalize();
      sunCol.set('#38529e');
      sunIntensity = 0.08;
      sunDisk = 0.0;
      moonDisk = 0.24;
      stars = 0.85;

      // Deep velvet midnight fill so electric cyan, hot magenta, ultraviolet & emerald neon stay razor-vivid under AgX!
      hemiSky.set('#040714').lerp(new Color('#160a30'), e);
      hemiGround.set('#010103').lerp(new Color('#10041a'), e);
      hemiIntensity = MathUtils.lerp(0.022, 0.056, e);
      envBlend = 1.0;
      envIntensity = MathUtils.lerp(0.016, 0.095, e);

      fogColor.set('#040614').lerp(new Color('#120624'), e);
      fogDensity = 0.0029;
      exposure = MathUtils.lerp(0.84, 0.94, e);
      nightFactor = 1.0;

      // Deep glossy wet asphalt stays constant so liquid-color neon reflections blaze to life!
      wetness = 0.95;
      puddleStrength = 0.88;
      lightPower = v;
      // Low end (0..0.35): scattered faint twinkling sparks!
      sparkMode = 1.0 - MathUtils.smoothstep(v, 0.20, 0.55);
      // High end (0.58..1.0): living cyberpunk neon tube flicker!
      neonFlicker = MathUtils.smoothstep(v, 0.58, 1.0);
    }

    // =========================================================================
    // AXIS 4: WEATHER — Dry (0.0) -> Damp Wet (0.28) -> Heavy Rain (0.58) -> Heavy Snowfall & Snow Cover (1.0)
    // =========================================================================
    else if (mode === 'weather') {
      const v = s.weatherLevel;
      const dampT = MathUtils.smoothstep(v, 0.04, 0.32);
      const rainIn = MathUtils.smoothstep(v, 0.22, 0.56);
      const rainOut = 1.0 - MathUtils.smoothstep(v, 0.58, 0.76);
      rainIntensity = rainIn * rainOut;

      const snowFallIn = MathUtils.smoothstep(v, 0.58, 0.84);
      snowIntensity = snowFallIn;
      snowAccum = MathUtils.smoothstep(v, 0.64, 0.98);

      // Cool cinematic blue-hour twilight backdrop so dry road, wet mirror puddles, silver rain streaks,
      // AND white snowflakes + bright white snow accumulation ALL pop with maximum visual contrast!
      skyZenith.set('#142c5c')
        .lerp(new Color('#0a152e'), dampT)
        .lerp(new Color('#1b2944'), snowFallIn);
      skyHorizon.set('#445680')
        .lerp(new Color('#1e2a46'), dampT)
        .lerp(new Color('#4d5f7d'), snowFallIn);
      skyGlow.set('#d88c66')
        .lerp(new Color('#4e6496'), dampT)
        .lerp(new Color('#8da4c8'), snowFallIn);
      skyGlowStrength = MathUtils.lerp(0.68, 0.34, dampT);

      cloudCover = MathUtils.lerp(0.18, 0.92, MathUtils.smoothstep(v, 0.05, 0.55));
      cloudLight.set('#6a7b9e').lerp(new Color('#8a9bb8'), snowFallIn);
      cloudDark.set('#1f2a42').lerp(new Color('#3a4864'), snowFallIn);

      const elevRad = MathUtils.degToRad(34);
      const azRad = MathUtils.degToRad(138);
      sunDir.set(Math.cos(elevRad) * Math.sin(azRad), Math.sin(elevRad), -Math.cos(elevRad) * Math.cos(azRad)).normalize();
      skySunDir.set(0.12, 0.16, -0.92).normalize();
      sunCol.set('#d4a886').lerp(new Color('#88a8dc'), dampT).lerp(new Color('#c8ddfa'), snowFallIn);
      sunIntensity = MathUtils.lerp(1.45, 0.65, dampT) + snowFallIn * 0.45;
      sunDisk = 0.0;
      moonDisk = 0.0;
      stars = 0.0;

      hemiSky.set('#425e94').lerp(new Color('#243658'), dampT).lerp(new Color('#6e86b0'), snowFallIn);
      hemiGround.set('#221f2a').lerp(new Color('#121622'), dampT).lerp(new Color('#4c5a70'), snowAccum);
      hemiIntensity = MathUtils.lerp(0.32, 0.22, dampT) + snowAccum * 0.24;
      envBlend = MathUtils.lerp(0.75, 0.92, dampT) - snowAccum * 0.25;
      envIntensity = MathUtils.lerp(0.32, 0.24, dampT) + snowAccum * 0.16;

      fogColor.set('#2c3a5c').lerp(new Color('#182238'), dampT).lerp(new Color('#546682'), snowFallIn);
      fogDensity = MathUtils.lerp(0.0016, 0.0038, dampT) + snowFallIn * 0.0014;
      exposure = 1.04 + snowAccum * 0.04;
      nightFactor = 0.82;

      wetness = dampT * (1.0 - snowAccum * 0.62);
      puddleStrength = MathUtils.smoothstep(v, 0.14, 0.52) * (1.0 - snowAccum * 0.78);
      // Warm streetlamps & soft storefront neon stay gently lit so rain puddles & falling snow glow warmly!
      lightPower = 0.62;
    }

    // Store telemetry on state
    s.wetness = wetness;
    s.puddleStrength = puddleStrength;
    s.rainIntensity = rainIntensity;
    s.snowIntensity = snowIntensity;
    s.snowAccumulation = snowAccum;
    s.cloudCover = cloudCover;
    s.neonIntensity = lightPower;
    s.exposure = exposure;
    s.fogDensity = fogDensity;
    this.activeFlickerIntensity = neonFlicker;
    this.activeSparkMode = sparkMode;

    // Push sky & directional light uniforms.
    this.uSkyZenith.value.copy(skyZenith);
    this.uSkyHorizon.value.copy(skyHorizon);
    this.uSkyGlow.value.copy(skyGlow);
    this.uSkyGlowStrength.value = skyGlowStrength;
    this.uCloudCover.value = cloudCover;
    this.uCloudLightColor.value.copy(cloudLight);
    this.uCloudDarkColor.value.copy(cloudDark);
    this.uSunDir.value.copy(skySunDir);
    this.uSunDiskColor.value.copy(sunCol);
    this.uSunDiskStrength.value = sunDisk;
    this.uMoonDir.value.copy(moonDir);
    this.uMoonColor.value.copy(moonCol);
    this.uMoonStrength.value = moonDisk;
    this.uStarsStrength.value = stars;

    this.sun.position.copy(sunDir).multiplyScalar(86).add(new Vector3(0, 0, -14));
    this.sun.target.position.set(0, 1.5, -14);
    this.sun.target.updateMatrixWorld();
    this.sun.color.copy(sunCol);
    this.sun.intensity = sunIntensity;
    this.sun.shadow.needsUpdate = true;

    this.hemi.color.copy(hemiSky);
    this.hemi.groundColor.copy(hemiGround);
    this.resolvedHemiIntensity = hemiIntensity;
    this.resolvedEnvIntensity = envIntensity;
    this.resolvedExposure = exposure;

    this.uNightEnvBlend.value = envBlend;
    this.uNightFactor.value = nightFactor;
    this.uWetness.value = wetness;
    this.uPuddleStrength.value = puddleStrength;
    this.uRainIntensity.value = rainIntensity;
    this.uSnowAccum.value = snowAccum;

    if (!this.dioramaSuppressed) {
      this.scene.background.copy(skyHorizon);
      this.scene.fog.color.copy(fogColor);
      this.scene.fog.density = fogDensity;
      this.scene.environmentIntensity = this.resolvedEnvIntensity * this.interiorExposureScale.env;
      this.hemi.intensity = this.resolvedHemiIntensity * this.interiorExposureScale.hemi;
      this.renderer.toneMappingExposure = this.resolvedExposure + this.interiorExposureScale.exposureOffset;
    }

    // Particle systems visibility & opacity.
    const showRain = !this.dioramaSuppressed && rainIntensity > 0.015;
    this.rainGroup.visible = showRain;
    if (this.rainMat) this.rainMat.opacity = MathUtils.clamp(rainIntensity * 0.48, 0, 0.50);

    const showSnow = !this.dioramaSuppressed && snowIntensity > 0.015;
    this.snowGroup.visible = showSnow;
    if (this.snowMat) this.snowMat.opacity = MathUtils.clamp(snowIntensity * 0.88, 0, 0.90);

    // Immediately compute emissives & lights at current elapsedTime.
    this._updateAnimatedLights(this.elapsedTime);
  }

  _updateAnimatedLights(t) {
    const s = this.state;
    const p = s.neonIntensity; // 0..1 lightPower
    const isNightLightsMode = s.focusMode === 'night_lights';
    const isDay = s.focusMode === 'daylight';
    const sparkAmt = this.activeSparkMode;
    const flickerAmt = this.activeFlickerIntensity;

    // Tiered smooth ramp curves so sliding Night Lights 0 -> 1 awakens city layer by layer!
    const lampRamp = isNightLightsMode ? MathUtils.smoothstep(p, 0.14, 0.58) : MathUtils.clamp(p * 1.1, 0, 1);
    const interiorRamp = isNightLightsMode ? MathUtils.smoothstep(p, 0.28, 0.72) : MathUtils.clamp(p * 1.0, 0, 1);
    const neonRamp = isNightLightsMode ? MathUtils.smoothstep(p, 0.46, 0.96) : MathUtils.clamp(p * 1.15, 0, 1.3);

    // Synchronized flicker factors for storefront neon, overpass violet & wet road reflections!
    const barFlk = evalNeonTubeFlicker(t, 0.17, flickerAmt);
    const storeFlk = evalNeonTubeFlicker(t, 0.53, flickerAmt);
    const bankFlk = 1.0 + Math.sin(t * 4.5) * 0.04 * flickerAmt;
    const violetFlk = evalNeonTubeFlicker(t, 0.79, flickerAmt * 1.1);
    this.uBarFlicker.value = barFlk;
    this.uStoreFlicker.value = storeFlk;
    this.uBankFlicker.value = bankFlk;
    this.uVioletFlicker.value = violetFlk;
    this.uNeonGlow.value = neonRamp * (isNightLightsMode ? 1.25 : s.focusMode === 'weather' ? 0.56 : 0.90);

    // Update practical point lights.
    this.nightPoolLights.forEach((pl, i) => {
      const spec = this.lampPoolSpecs[i];
      if (isDay) {
        pl.intensity = 0;
        return;
      }
      if (spec.kind === 'lamp') {
        const sparkTick = sparkAmt > 0.05 && i === 4 ? 0.06 * sparkAmt * evalSparkFlicker(t, spec.phase) : 0;
        pl.intensity = spec.maxIntensity * (lampRamp + sparkTick);
      } else if (spec.kind === 'bank') {
        pl.intensity = spec.maxIntensity * interiorRamp * bankFlk;
      } else if (spec.kind === 'bar') {
        pl.intensity = spec.maxIntensity * neonRamp * barFlk;
      } else if (spec.kind === 'store') {
        pl.intensity = spec.maxIntensity * neonRamp * storeFlk;
      } else if (spec.kind === 'neon_accent') {
        const accFlk = evalNeonTubeFlicker(t, spec.phase, flickerAmt * 1.25);
        pl.intensity = spec.maxIntensity * MathUtils.smoothstep(p, 0.62, 1.0) * accFlk;
      }
    });

    // Update every tracked emissive material with real staggered twinkling (low) & neon flicker (high)!
    for (const [mat, info] of this.trackedEmissives.entries()) {
      if (info.tier === 'off') {
        mat.emissiveIntensity = 0;
        continue;
      }
      if (isDay) {
        mat.emissiveIntensity = info.dayFactor;
        continue;
      }

      if (info.tier === 'spark') {
        // Distant skyline tiny windows & red traffic dots: always softly flickering even at 0%!
        const twinkle = evalSparkFlicker(t, info.phase);
        const minSpark = 0.22 * twinkle;
        mat.emissiveIntensity = MathUtils.lerp(minSpark, info.maxFactor, MathUtils.clamp(p * 1.1, 0, 1));
      } else if (info.tier === 'spark_warm') {
        const twinkle = evalSparkFlicker(t, info.phase);
        const minSpark = isNightLightsMode ? 0.28 * twinkle : 0.08 * twinkle;
        mat.emissiveIntensity = MathUtils.lerp(minSpark, info.maxFactor, lampRamp);
      } else if (info.tier === 'lamp') {
        const minSpark = isNightLightsMode ? 0.22 * sparkAmt * evalSparkFlicker(t, info.phase) : 0.08;
        mat.emissiveIntensity = MathUtils.lerp(minSpark, info.maxFactor, lampRamp);
      } else if (info.tier === 'interior') {
        const minSpark = isNightLightsMode ? 0.05 * sparkAmt * evalSparkFlicker(t, info.phase) : 0.06;
        mat.emissiveIntensity = MathUtils.lerp(minSpark, info.maxFactor, interiorRamp);
      } else if (info.tier === 'neon') {
        const flk = info.kind === 'neon_magenta'
          ? barFlk
          : info.kind === 'neon_cyan'
            ? storeFlk
            : evalNeonTubeFlicker(t, info.phase, flickerAmt);
        const minOff = isNightLightsMode ? 0.02 : 0.04;
        if (mat.emissive) {
          const vivid = this.vividPalette[info.kind];
          if (vivid && isNightLightsMode) {
            mat.emissive.copy(info.baseColor).lerp(vivid, MathUtils.clamp(neonRamp * 0.92, 0, 0.92));
          } else {
            mat.emissive.copy(info.baseColor);
          }
        }
        mat.emissiveIntensity = MathUtils.lerp(minOff, info.maxFactor * flk, neonRamp);
      }
    }

    // Shop interior PointLights follow interiorRamp cleanly (restrained in neon mode so neon chroma stays dramatic!).
    const intScale = isDay
      ? MathUtils.lerp(0.85, 0.55, s.daylightLevel)
      : isNightLightsMode
        ? MathUtils.lerp(0.04, 0.92, interiorRamp)
        : MathUtils.lerp(0.06, 1.35, interiorRamp);
    for (const [light, info] of this.trackedInteriorLights.entries()) {
      light.intensity = info.baseIntensity * intScale;
    }
  }

  update(dt, camera) {
    const safeDt = Math.min(dt, 0.05);
    this.elapsedTime += safeDt;

    if (camera) {
      this.skyDome.position.copy(camera.position);
    }

    // Keep twinkling sparks & flickering neon tubes alive every frame!
    if (!this.dioramaSuppressed && (this.activeFlickerIntensity > 0.01 || this.activeSparkMode > 0.01)) {
      this._updateAnimatedLights(this.elapsedTime);
    }

    if (this.rainGroup.visible && this.rainMesh) {
      const fall = safeDt * (0.7 + this.state.rainIntensity * 0.95);
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * fall;
        if (drop.y < -0.2) drop.y = 17.0;
        this.rainDummy.makeTranslation(drop.x, drop.y, drop.z);
        this.rainMesh.setMatrixAt(i, this.rainDummy);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.snowGroup.visible && this.snowMesh) {
      const windRate = 0.55 + this.state.snowIntensity * 0.75;
      for (let i = 0; i < this.snowCount; i++) {
        const fl = this.snowFlakes[i];
        fl.y -= fl.speed * safeDt * windRate;
        if (fl.y < -0.2) fl.y = 16.0;
        const swayX = fl.baseX + Math.sin(this.elapsedTime * 1.45 + fl.phase) * 0.65;
        const swayZ = fl.z + Math.cos(this.elapsedTime * 1.1 + fl.phase) * 0.25;
        const sc = fl.scale * (0.55 + this.state.snowIntensity * 0.65);
        this.snowDummy.makeScale(sc, sc, sc);
        this.snowDummy.setPosition(swayX, fl.y, swayZ);
        this.snowMesh.setMatrixAt(i, this.snowDummy);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }
  }

  renderReflection(camera) {
    if (this.dioramaSuppressed || this.uWetness.value < 0.08 || this.uSnowAccum.value > 0.88) return;

    this.renderer.getDrawingBufferSize(this.tmpSize);
    this.reflectionTarget.setSize(
      Math.max(1, Math.floor(this.tmpSize.x * REFLECTION_SCALE)),
      Math.max(1, Math.floor(this.tmpSize.y * REFLECTION_SCALE)),
    );

    const planeY = -0.16;
    camera.updateMatrixWorld();
    this.mirrorCam.coordinateSystem = camera.coordinateSystem;
    this.mirrorCam.position.copy(camera.position);
    this.mirrorCam.position.y = 2 * planeY - camera.position.y;
    camera.getWorldDirection(this.tmpDir);
    this.tmpDir.y *= -1;
    this.tmpUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    this.tmpUp.y *= -1;
    this.mirrorCam.up.copy(this.tmpUp);
    this.mirrorCam.lookAt(this.tmpDir.add(this.mirrorCam.position));
    this.mirrorCam.near = camera.near;
    this.mirrorCam.far = camera.far;
    this.mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    this.mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.mirrorCam.updateMatrixWorld();

    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.reflectionTarget);
    this.renderer.render(this.scene, this.mirrorCam);
    this.renderer.setRenderTarget(prevTarget);
  }

  getActiveLevel() {
    const s = this.state;
    if (s.focusMode === 'daylight') return s.daylightLevel;
    if (s.focusMode === 'nightlight') return s.nightlightLevel;
    if (s.focusMode === 'night_lights') return s.nightLightsLevel;
    return s.weatherLevel;
  }

  getStatusBadge(lang = 'en') {
    const s = this.state;
    const v = this.getActiveLevel();
    if (s.focusMode === 'daylight') {
      if (v < 0.30) return lang === 'zh' ? '阴天' : 'Overcast';
      if (v < 0.68) return lang === 'zh' ? '多云' : 'Partly Cloudy';
      return lang === 'zh' ? '晴天' : 'Bright Sun';
    }
    if (s.focusMode === 'nightlight') {
      if (v < 0.28) return lang === 'zh' ? '极暗深夜' : 'Pitch Dark';
      if (v < 0.68) return lang === 'zh' ? '微月夜' : 'Moonrise';
      return lang === 'zh' ? '皎洁满月' : 'Full Moon';
    }
    if (s.focusMode === 'night_lights') {
      if (v < 0.25) return lang === 'zh' ? '点点微灯' : 'Faint Sparks';
      if (v < 0.68) return lang === 'zh' ? '街灯点亮' : 'Streetlights';
      return lang === 'zh' ? '霓虹闪烁' : 'Neon Flicker';
    }
    if (v < 0.16) return lang === 'zh' ? '干燥' : 'Dry';
    if (v < 0.36) return lang === 'zh' ? '潮湿' : 'Damp';
    if (v < 0.68) return lang === 'zh' ? '大雨' : 'Heavy Rain';
    return lang === 'zh' ? '漫天大雪' : 'Heavy Snow';
  }

  getState() {
    return {
      ...this.state,
      activeLevel: this.getActiveLevel(),
      statusEn: this.getStatusBadge('en'),
      statusZh: this.getStatusBadge('zh'),
    };
  }

  exportRecipe() {
    return {
      schema: 'freeblock.atmosphere.v2',
      preset: this.state.preset,
      focusMode: this.state.focusMode,
      daylightLevel: Number(this.state.daylightLevel.toFixed(2)),
      nightlightLevel: Number(this.state.nightlightLevel.toFixed(2)),
      nightLightsLevel: Number(this.state.nightLightsLevel.toFixed(2)),
      weatherLevel: Number(this.state.weatherLevel.toFixed(2)),
      wetness: Number(this.state.wetness.toFixed(2)),
      rainIntensity: Number(this.state.rainIntensity.toFixed(2)),
      snowIntensity: Number(this.state.snowIntensity.toFixed(2)),
      snowAccumulation: Number(this.state.snowAccumulation.toFixed(2)),
      cloudCover: Number(this.state.cloudCover.toFixed(2)),
      exposure: Number(this.state.exposure.toFixed(2)),
    };
  }

  importRecipe(recipe) {
    if (!recipe || typeof recipe !== 'object') return this.getState();
    if (recipe.preset && ATMOSPHERE_PRESETS[recipe.preset]) {
      this.state.preset = recipe.preset;
    }
    const patch = {};
    if (['daylight', 'nightlight', 'night_lights', 'weather'].includes(recipe.focusMode)) {
      patch.focusMode = recipe.focusMode;
    }
    if (Number.isFinite(Number(recipe.daylightLevel))) patch.daylightLevel = Number(recipe.daylightLevel);
    if (Number.isFinite(Number(recipe.nightlightLevel))) patch.nightlightLevel = Number(recipe.nightlightLevel);
    if (Number.isFinite(Number(recipe.nightLightsLevel))) patch.nightLightsLevel = Number(recipe.nightLightsLevel);
    if (Number.isFinite(Number(recipe.weatherLevel))) patch.weatherLevel = Number(recipe.weatherLevel);
    return this.setParams(patch);
  }

  dispose() {
    this.skyDome.removeFromParent();
    this.skyDome.geometry.dispose();
    this.skyDome.material.dispose();
    this.sun.removeFromParent();
    this.sun.target.removeFromParent();
    this.hemi.removeFromParent();
    for (const pl of this.nightPoolLights) pl.removeFromParent();
    this.rainGroup.removeFromParent();
    this.snowGroup.removeFromParent();
    this.dayEnv.dispose();
    this.duskEnv.dispose();
    this.drainageMap.dispose();
    this.reflectionTarget.dispose();
    for (const m of this.upgradedMaterials) m.dispose();
    if (this.rainMesh) {
      this.rainMesh.geometry.dispose();
      this.rainMat?.dispose();
    }
    if (this.snowMesh) {
      this.snowMesh.geometry.dispose();
      this.snowMat?.dispose();
    }
  }
}
