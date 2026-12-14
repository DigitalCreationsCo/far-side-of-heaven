import { finishes } from '../client/world/shop-style.js';
import {
  AdditiveBlending, AgXToneMapping, BackSide, BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, DirectionalLight,
  EquirectangularReflectionMapping, FogExp2, HalfFloatType, HemisphereLight, LinearFilter,
  LinearSRGBColorSpace, MathUtils, Mesh, PCFSoftShadowMap, PMREMGenerator,
  PointLight, Points, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { DEFAULT_TOWN_THEME, TOWN_THEMES } from '../client/world/town-themes.js';
import {
  WORLD_TIMES,
  WORLD_WEATHERS_KIND,
  composeWeatherPreset,
  splitWeatherPreset,
} from '../client/world/world-blueprint.js';
import { createWeatherField } from './studio-weather.js';

export const STUDIO_TIME_BASE = Object.freeze({
  day: {
    zenith: 0x3b86ca,
    horizon: 0xc3e3f5,
    ground: 0x7b8683,
    light: 0xffefd7,
    fill: 0xc2dffa,
    direction: [-0.48, 0.78, 0.54],
    direct: 3.1,
    ambient: 0.91,
    environment: 0.58,
    exposure: 1.04,
    daylight: 1.0,
    lamps: 0,
    sunPower: 0.7,
    haze: 0.0021,
  },
  dusk: {
    zenith: 0x455382,
    horizon: 0xf0a384,
    ground: 0x5c4f5d,
    light: 0xffb376,
    fill: 0x9cb0e2,
    direction: [-0.8, 0.24, 0.56],
    direct: 2.35,
    ambient: 0.58,
    environment: 0.74,
    exposure: 1.09,
    daylight: 0.36,
    lamps: 48,
    sunPower: 0.46,
    haze: 0.0034,
  },
  night: {
    zenith: 0x132046,
    horizon: 0x40476e,
    ground: 0x353b54,
    light: 0x9cb8f3,
    fill: 0x7e97da,
    direction: [-0.31, 0.68, 0.66],
    direct: 0.8,
    ambient: 0.48,
    environment: 0.86,
    exposure: 1.16,
    daylight: 0.06,
    lamps: 94,
    sunPower: 0.2,
    haze: 0.0042,
  },
});

export const STUDIO_WEATHER_MODS = Object.freeze({
  clear: {
    cloud: 0.16,
    wetness: 0,
    snowCover: 0,
    precipitation: 'none',
    particles: 0,
    hazeAdd: 0,
    directScale: 1,
    ambientScale: 1,
    sunPowerScale: 1,
    skyTint: 0xffffff,
    skyMix: 0,
  },
  overcast: {
    cloud: 0.86,
    wetness: 0.14,
    snowCover: 0,
    precipitation: 'none',
    particles: 0,
    hazeAdd: 0.0038,
    directScale: 0.36,
    ambientScale: 1.18,
    sunPowerScale: 0.22,
    skyTint: 0x8f9aa8,
    skyMix: 0.44,
  },
  rain: {
    cloud: 0.72,
    wetness: 0.92,
    snowCover: 0,
    precipitation: 'rain',
    particles: 0.88,
    hazeAdd: 0.0044,
    directScale: 0.62,
    ambientScale: 0.96,
    sunPowerScale: 0.34,
    skyTint: 0x5d6c84,
    skyMix: 0.34,
  },
  snow: {
    cloud: 0.8,
    wetness: 0.32,
    snowCover: 1,
    precipitation: 'snow',
    particles: 0.96,
    hazeAdd: 0.0088,
    directScale: 0.48,
    ambientScale: 1.24,
    sunPowerScale: 0.28,
    skyTint: 0xb2c0d2,
    skyMix: 0.42,
  },
});

export const STUDIO_WEATHER_PRESETS = Object.freeze({
  day_clear: { timeOfDay: 'day', weather: 'clear' },
  overcast_day: { timeOfDay: 'day', weather: 'overcast' },
  day_rain: { timeOfDay: 'day', weather: 'rain' },
  snow_blizzard: { timeOfDay: 'day', weather: 'snow' },
  golden_afternoon: { timeOfDay: 'dusk', weather: 'clear' },
  dusk_overcast: { timeOfDay: 'dusk', weather: 'overcast' },
  dusk_wet: { timeOfDay: 'dusk', weather: 'rain' },
  dusk_snow: { timeOfDay: 'dusk', weather: 'snow' },
  neon_blaze: { timeOfDay: 'night', weather: 'clear' },
  night_overcast: { timeOfDay: 'night', weather: 'overcast' },
  night_rain: { timeOfDay: 'night', weather: 'rain' },
  night_snow: { timeOfDay: 'night', weather: 'snow' },
});

export function resolveTimeAndWeather(world, requested) {
  const theme = TOWN_THEMES[world?.blueprint?.theme] ?? TOWN_THEMES[DEFAULT_TOWN_THEME];
  const fallback = splitWeatherPreset(world?.blueprint?.weatherPreset ?? theme.weatherPreset);
  if (typeof requested === 'string' && requested) {
    const split = splitWeatherPreset(requested);
    return {
      timeOfDay: split.timeOfDay,
      weather: split.weather,
      preset: composeWeatherPreset(split.timeOfDay, split.weather),
    };
  }
  if (requested && typeof requested === 'object') {
    const timeOfDay = WORLD_TIMES.includes(requested.timeOfDay)
      ? requested.timeOfDay
      : (WORLD_TIMES.includes(world?.blueprint?.timeOfDay) ? world.blueprint.timeOfDay : fallback.timeOfDay);
    const weather = WORLD_WEATHERS_KIND.includes(requested.weather)
      ? requested.weather
      : (WORLD_WEATHERS_KIND.includes(world?.blueprint?.weather) ? world.blueprint.weather : fallback.weather);
    return { timeOfDay, weather, preset: composeWeatherPreset(timeOfDay, weather) };
  }
  const timeOfDay = WORLD_TIMES.includes(world?.blueprint?.timeOfDay) ? world.blueprint.timeOfDay : fallback.timeOfDay;
  const weather = WORLD_WEATHERS_KIND.includes(world?.blueprint?.weather) ? world.blueprint.weather : fallback.weather;
  return { timeOfDay, weather, preset: composeWeatherPreset(timeOfDay, weather) };
}

export function composeLightingParameters(themeId, requested) {
  const theme = TOWN_THEMES[themeId] ?? TOWN_THEMES[DEFAULT_TOWN_THEME];
  const { timeOfDay, weather, preset } = resolveTimeAndWeather({ blueprint: { theme: themeId } }, requested);
  const base = STUDIO_TIME_BASE[timeOfDay];
  const mod = STUDIO_WEATHER_MODS[weather];
  const weatherTint = new Color(mod.skyTint);
  if (timeOfDay === 'night') weatherTint.multiplyScalar(0.42);
  else if (timeOfDay === 'dusk') weatherTint.multiplyScalar(0.76);

  const zenith = new Color(base.zenith).lerp(weatherTint, mod.skyMix * 0.72);
  const horizon = new Color(base.horizon)
    .lerp(new Color(theme.skyTint), (1 - base.daylight) * 0.14)
    .lerp(weatherTint, mod.skyMix);
  const ground = new Color(base.ground).lerp(weatherTint, mod.skyMix * 0.5);
  const light = new Color(base.light).lerp(new Color(0xdbe7f6), mod.skyMix * 0.35);
  const fill = new Color(base.fill).lerp(weatherTint, mod.skyMix * 0.38);

  return {
    preset,
    timeOfDay,
    weather,
    zenith: zenith.getHex(),
    horizon: horizon.getHex(),
    ground: ground.getHex(),
    light: light.getHex(),
    fill: fill.getHex(),
    direction: base.direction,
    direct: Number((base.direct * mod.directScale).toFixed(3)),
    ambient: Number((base.ambient * mod.ambientScale).toFixed(3)),
    environment: base.environment,
    exposure: base.exposure + (weather === 'snow' ? 0.05 : 0),
    daylight: base.daylight,
    wetness: mod.wetness,
    snowCover: mod.snowCover,
    cloud: mod.cloud,
    haze: Number((base.haze + mod.hazeAdd).toFixed(5)),
    lamps: base.lamps,
    sunPower: Number((base.sunPower * mod.sunPowerScale).toFixed(3)),
    precipitation: mod.precipitation,
    particles: mod.particles,
  };
}

const skyVertex = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 ground;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  uniform float sunPower;
  uniform float cloudCover;
  varying vec3 direction;

  float hash(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 uv) {
    vec2 i = floor(uv), f = fract(uv);
    vec2 w = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
  }

  void main() {
    vec3 ray = normalize(direction);
    float elevation = ray.y;
    float skyBlend = pow(clamp(elevation, 0.0, 1.0), 0.55);
    vec3 air = mix(horizon, zenith, skyBlend);
    air = mix(air, ground, smoothstep(0.0, 0.28, -elevation));
    vec2 cloudPlane = ray.xz / (max(elevation, 0.02) + 0.22) * 2.4;
    float coverage = noise(cloudPlane) * 0.63 + noise(cloudPlane * 2.86 + 7.0) * 0.28
      + noise(cloudPlane * 7.1) * 0.09;
    float cloud = smoothstep(0.53 - cloudCover * 0.17, 0.81, coverage) * smoothstep(0.04, 0.35, elevation);
    air = mix(air, mix(air * 0.62, horizon * 1.26, cloudCover * 0.8), cloud * 0.76);
    float dotSun = max(dot(ray, sunDir), 0.0);
    float halation = pow(dotSun, 46.0) * 0.21 + pow(dotSun, 10.0) * 0.10;
    float disc = smoothstep(0.99966, 0.99984, dotSun) * 2.2;
    air += sunColor * sunPower * (halation + disc) * (1.0 - cloud * 0.64);
    gl_FragColor = vec4(air, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createSky(scene) {
  const sky = new Mesh(new SphereGeometry(290, 32, 16), new ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new Color() }, horizon: { value: new Color() }, ground: { value: new Color() },
      sunColor: { value: new Color() }, sunDir: { value: new Vector3() }, sunPower: { value: 0 }, cloudCover: { value: 0 },
    },
  }));
  sky.name = 'Studio atmospheric dome';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);
  return sky;
}

function createEnvironment(pmrem, uniforms, accentColors, preset) {
  const width = 256;
  const height = 128;
  const values = new Uint16Array(width * height * 4);
  const half = DataUtils.toHalfFloat;
  const sky = uniforms.zenith.value;
  const horizon = uniforms.horizon.value;
  const ground = uniforms.ground.value;
  const light = uniforms.sunColor.value;
  const direction = uniforms.sunDir.value;
  const accents = accentColors.map(color => new Color(color));
  const color = new Color();
  for (let py = 0; py < height; py++) {
    const lambda = ((py + 0.5) / height - 0.5) * Math.PI;
    const elevation = Math.sin(lambda);
    const horizontal = Math.cos(lambda);
    for (let px = 0; px < width; px++) {
      const azimuth = ((px + 0.5) / width - 0.5) * Math.PI * 2;
      const facing = Math.cos(azimuth) * horizontal * direction.x + Math.sin(azimuth) * horizontal * direction.z + elevation * direction.y;
      const glare = Math.max(0, facing) ** 84 * (0.35 + preset.direct * 0.37);
      color.copy(horizon).lerp(sky, Math.max(0, elevation) ** 0.55);
      color.lerp(ground, MathUtils.smoothstep(-elevation, 0, 0.32));
      if (preset.lamps > 0) {
        const blocks = (px * 11 / width) % 1;
        const stripe = Math.max(0, 1 - Math.abs(blocks - 0.5) * 4.4);
        const pool = stripe * Math.max(0, 1 - Math.abs(elevation - 0.024) * 11.0) ** 2;
        const accent = accents[Math.floor(px * 11 / width) % accents.length];
        color.r += accent.r * pool * preset.lamps / 72;
        color.g += accent.g * pool * preset.lamps / 72;
        color.b += accent.b * pool * preset.lamps / 72;
      }
      const index = (py * width + px) * 4;
      values[index] = half(color.r + light.r * glare);
      values[index + 1] = half(color.g + light.g * glare);
      values[index + 2] = half(color.b + light.b * glare);
      values[index + 3] = half(1);
    }
  }
  const texture = new DataTexture(values, width, height, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  try {
    return pmrem.fromEquirectangular(texture);
  } finally {
    texture.dispose();
  }
}

const MERCER_LAMPS = [
  [-6.5, 4.8, -28.2, 0xffcc99], [6.3, 4.7, -23.8, 0xffbc85], [-6.65, 4.4, -15.7, 0xffd497],
  [7.7, 3.2, -5.4, 0x78cbef], [-7.8, 3.0, -2.3, 0xffbb86], [6.3, 4.9, 7.8, 0xffd1a3],
].map(([x, y, z, color]) => ({ position: { x, y, z }, color }));

function distanceToLamp(camera, lamp) {
  const { x, y, z } = lamp.position;
  return (camera.x - x) ** 2 + (camera.y - y) ** 2 * 2 + (camera.z - z) ** 2;
}

function createLampHalos(scene, count, pixelRatio) {
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  const color = new BufferAttribute(new Float32Array(count * 3), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('tint', color);
  geometry.setDrawRange(0, 0);
  const material = new ShaderMaterial({
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    uniforms: { pixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute vec3 tint;
      uniform float pixelRatio;
      varying vec3 lightColor;
      void main() {
        lightColor = tint;
        vec4 projected = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * projected;
        gl_PointSize = clamp(260.0 / max(-projected.z, 1.0), 4.0, 38.0) * pixelRatio;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 lightColor;
      void main() {
        float radius = 2.0 * length(gl_PointCoord - 0.5);
        float opacity = 0.36 * exp(-5.2 * radius) * (1.0 - smoothstep(0.44, 1.0, radius));
        gl_FragColor = vec4(lightColor, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.name = 'Studio lamp halos';
  points.frustumCulled = false;
  scene.add(points);
  return { points, position, color };
}

export function createStudioLighting(renderer, scene) {
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const sky = createSky(scene);
  const hemi = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.name = 'Studio sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00022;
  sun.shadow.normalBias = 0.058;
  sun.shadow.radius = 2;
  scene.add(hemi, sun, sun.target);
  scene.fog = new FogExp2();
  const weatherField = createWeatherField(scene);
  const pmrem = new PMREMGenerator(renderer);
  const pool = Array.from({ length: 6 }, () => {
    const light = new PointLight(0xffffff, 0, 14, 2);
    light.name = 'Studio street lamp';
    scene.add(light);
    return light;
  });
  // Single reusable non-shadow interior fill light for whichever walk-in shop is nearest.
  const shopInteriorLight = new PointLight(0xffe1b8, 0, 14, 1.55);
  shopInteriorLight.name = 'Studio shop interior fill';
  scene.add(shopInteriorLight);
  const halos = createLampHalos(scene, pool.length, renderer.getPixelRatio());
  const keyDirection = new Vector3();
  const lastCameraPosition = new Vector3();
  let environment;
  let environmentKey;
  let lamps = [];
  let shopCenters = [];
  let lampIntensity = 0;
  let generatedLamps = false;
  let activeLights = 0;
  let elapsed = 0;
  let currentParams = composeLightingParameters(DEFAULT_TOWN_THEME, { timeOfDay: 'day', weather: 'clear' });

  function set(world, requested) {
    const themeId = world.blueprint.theme;
    const theme = TOWN_THEMES[themeId] ?? TOWN_THEMES[DEFAULT_TOWN_THEME];
    const resolved = resolveTimeAndWeather(world, requested);
    currentParams = composeLightingParameters(themeId, resolved);
    const {
      preset, timeOfDay, weather, zenith, horizon, ground, light, fill,
      direction, direct, ambient, environment: envIntensity, exposure,
      daylight, wetness, snowCover, cloud, haze, lamps: baseLamps, sunPower,
      precipitation, particles,
    } = currentParams;

    lampIntensity = baseLamps;
    const uniforms = sky.material.uniforms;
    uniforms.zenith.value.set(zenith);
    uniforms.horizon.value.set(horizon);
    uniforms.ground.value.set(ground);
    uniforms.sunColor.value.set(light);
    uniforms.sunDir.value.set(...direction).normalize();
    uniforms.sunPower.value = sunPower;
    uniforms.cloudCover.value = cloud;

    renderer.toneMappingExposure = exposure;
    scene.fog.color.copy(uniforms.horizon.value);
    scene.fog.density = haze;
    hemi.color.set(fill);
    hemi.groundColor.set(theme.shadowTint).lerp(uniforms.ground.value, 0.61);
    hemi.intensity = ambient;
    sun.color.set(light);
    sun.intensity = direct;
    scene.environmentIntensity = envIntensity;

    const key = `${themeId}/${timeOfDay}/${weather}`;
    if (key !== environmentKey) {
      const next = createEnvironment(pmrem, uniforms, theme.signColors, { direct, lamps: lampIntensity });
      next.texture.name = 'Studio procedural sky PMREM';
      scene.environment = next.texture;
      environment?.dispose();
      environment = next;
      environmentKey = key;
    }

    const bounds = world.walkBounds;
    const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    const extent = span * 0.79 + 10;
    // Fit the orthographic shadow volume around the playable land and tallest towers.
    sun.target.position.set((bounds.minX + bounds.maxX) / 2, Math.min(bounds.maxY * 0.23, 10),
      (bounds.minZ + bounds.maxZ) / 2);
    keyDirection.copy(uniforms.sunDir.value).multiplyScalar(span + 52);
    sun.position.copy(sun.target.position).add(keyDirection);
    Object.assign(sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: span * 2.75 + 84,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;

    world.setSurfaceWeather?.({ wetness, daylight, snowCover });
    if (world.blueprint.baseLayout === 'mercer_flagship') {
      const snowColor = new Color(0xebf2fa);
      world.root.traverse(object => {
        const mat = object.material;
        if (!mat) return;
        if (mat.name === 'mat_road_asphalt') {
          mat.roughness = MathUtils.lerp(0.92, 0.28, wetness * (1 - snowCover * 0.6));
          mat.metalness = wetness * (1 - snowCover * 0.7) * 0.29;
        }
        if (mat.color && /asphalt|sidewalk|curb|roof/i.test(mat.name || '')) {
          if (mat.userData.baseColorHex === undefined) mat.userData.baseColorHex = mat.color.getHex();
          mat.color.setHex(mat.userData.baseColorHex).lerp(snowColor, snowCover * 0.52);
        }
      });
    }

    lamps = lampIntensity === 0
      ? []
      : world.blueprint.baseLayout === 'mercer_flagship' ? MERCER_LAMPS : world.lampSpecs ?? [];
    shopCenters = (world.roomSlots ?? []).map(slot => {
      const url = slot.url ?? '';
      const color = /laundromat/i.test(url)
        ? 0xdceeff
        : /retro_arcade/i.test(url)
          ? 0xd8c6ff
          : finishes[themeId]?.fill ?? 0xffe1b8;
      const cx = slot.center?.x ?? slot.x ?? 0;
      const cz = slot.center?.z ?? slot.z ?? 0;
      const cy = Math.min(3.1, (slot.height ?? 3.5) * 0.78);
      const forward = Math.min(1.2, (slot.depth ?? 0) * .15);
      return { position: new Vector3(cx + forward * Math.sin(slot.yaw ?? 0), cy, cz + forward * Math.cos(slot.yaw ?? 0)), color };
    });
    generatedLamps = world.blueprint.baseLayout !== 'mercer_flagship';
    activeLights = 0;
    halos.points.visible = false;
    for (const pointLight of pool) pointLight.intensity = 0;
    shopInteriorLight.intensity = 0;
    elapsed = 1;
    weatherField.set(precipitation, particles, world.dryShelters, renderer.getPixelRatio());
    return preset;
  }

  function step(dt, camera) {
    sky.position.copy(camera.position);
    weatherField.step(dt, camera);
    if (shopCenters.length) {
      let best = null;
      let bestDistSq = 14 * 14;
      let runnerUp = Infinity;
      for (const shop of shopCenters) {
        const dSq = camera.position.distanceToSquared(shop.position);
        if (dSq < bestDistSq) {
          runnerUp = bestDistSq;
          bestDistSq = dSq;
          best = shop;
        } else runnerUp = Math.min(runnerUp, dSq);
      }
      if (best) {
        const dist = Math.sqrt(bestDistSq);
        const fade = 1 - MathUtils.smoothstep(dist, 5.5, 14);
        const baseStrength = MathUtils.lerp(24, 9, currentParams.daylight);
        shopInteriorLight.position.copy(best.position);
        shopInteriorLight.color.setHex(best.color);
        // Fade to zero at the bisector before moving the shared light.
        shopInteriorLight.intensity = baseStrength * fade * MathUtils.smoothstep(Math.sqrt(runnerUp) - dist, 0, 2.5);
      } else {
        shopInteriorLight.intensity = 0;
      }
    } else {
      shopInteriorLight.intensity = 0;
    }
    if (!lamps.length) return;
    elapsed += dt;
    if (elapsed < 0.22 && lastCameraPosition.distanceToSquared(camera.position) < 1.5) return;
    elapsed = 0;
    lastCameraPosition.copy(camera.position);
    const nearest = lamps.map(lamp => ({ lamp, distance: distanceToLamp(camera.position, lamp) }))
      .filter(({ distance }) => distance <= 37 ** 2).sort((a, b) => a.distance - b.distance);
    activeLights = Math.min(nearest.length, pool.length);
    for (let index = 0; index < pool.length; index++) {
      const light = pool[index];
      const entry = nearest[index];
      if (!entry) {
        light.intensity = 0;
        continue;
      }
      const { lamp, distance } = entry;
      light.position.copy(lamp.position);
      light.color.set(lamp.color);
      light.intensity = lampIntensity * (1 - MathUtils.smoothstep(Math.sqrt(distance), 18, 39));
      if (generatedLamps) {
        const { x, y, z } = lamp.position;
        halos.position.setXYZ(index, x, y + 0.1, z);
        const gain = light.intensity / 80;
        halos.color.setXYZ(index, light.color.r * gain, light.color.g * gain, light.color.b * gain);
      }
    }
    halos.points.visible = generatedLamps && activeLights > 0;
    if (halos.points.visible) {
      halos.points.geometry.setDrawRange(0, activeLights);
      halos.position.needsUpdate = true;
      halos.color.needsUpdate = true;
    }
  }

  return {
    set,
    step,
    getState: () => {
      const precip = weatherField.getState();
      return {
        preset: currentParams.preset,
        timeOfDay: currentParams.timeOfDay,
        weather: currentParams.weather,
        wetness: currentParams.wetness,
        daylight: currentParams.daylight,
        snowCover: currentParams.snowCover,
        cloudCover: currentParams.cloud,
        fogDensity: scene.fog.density,
        lampIntensity,
        sunIntensity: sun.intensity,
        hemiIntensity: hemi.intensity,
        zenithColor: sky.material.uniforms.zenith.value.getHex(),
        horizonColor: sky.material.uniforms.horizon.value.getHex(),
        shadowEnabled: renderer.shadowMap.enabled,
        shadowMapEnabled: renderer.shadowMap.enabled,
        sunCastsShadow: sun.castShadow,
        shadowMapType: renderer.shadowMap.type,
        toneMapping: renderer.toneMapping,
        exposure: renderer.toneMappingExposure,
        environment: scene.environment?.name ?? null,
        pointLights: activeLights,
        pointLightCapacity: pool.length,
        precipitation: precip,
        weatherField: precip,
      };
    },
    dispose() {
      weatherField.dispose();
      scene.remove(sky, hemi, sun, sun.target, halos.points, shopInteriorLight, ...pool);
      sky.geometry.dispose();
      sky.material.dispose();
      halos.points.geometry.dispose();
      halos.points.material.dispose();
      sun.shadow.dispose();
      if (environment && scene.environment === environment.texture) scene.environment = null;
      environment?.dispose();
      pmrem.dispose();
    },
  };
}
