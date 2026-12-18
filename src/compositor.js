// Composites the offscreen images of up to four neighbouring worlds onto the canvas. Material
// geometry is depth ordered using per-world coverage masks;
// sky/backdrop pixels crossfade separately on a timed border crossing.
import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js';
import { UNDERWATER_FRAGMENT_SHADER, underwaterOptics } from './water-visuals.js';

export const COMPOSITOR_HAZE_COLOR = Object.freeze([...CONFIG.compositor.hazeColor]);
export const COMPOSITOR_COVERAGE_INSIDE_THRESHOLD = CONFIG.compositor.coverageInsideThreshold;
export const COMPOSITOR_COVERAGE_EMPTY_THRESHOLD = CONFIG.compositor.coverageEmptyThreshold;
export const COMPOSITOR_REPROJECTION_ITERATIONS = CONFIG.compositor.reprojectionIterations;
export const COMPOSITOR_RAY_EPSILON = CONFIG.compositor.rayEpsilon;
export const COMPOSITOR_ORIGIN_EPSILON = CONFIG.compositor.originEpsilon;
export const COMPOSITOR_DEPTH_EPSILON = CONFIG.compositor.depthEpsilon;
export const COMPOSITOR_DEFAULT_FOV = CONFIG.compositor.defaultFov;
export const COMPOSITOR_SNAPSHOT_MAX_SIZE = CONFIG.compositor.snapshotMaxSize;
export const COMPOSITOR_MAX_SLOTS = CONFIG.compositor.maxSlots;
export const COMPOSITOR_DEBUG_MODES = Object.freeze([
  { id: 0, name: 'composite', label: 'Composite' },
  { id: 1, name: 'coverage-alpha', label: 'Coverage Alpha' },
  { id: 2, name: 'log-depth', label: 'Log Depth' },
  { id: 3, name: 'sky-only', label: 'Sky Only' },
  { id: 4, name: 'exterior-only', label: 'Exterior Fallback' },
  { id: 5, name: 'inside-valid', label: 'Inside / Valid' },
]);

const glslFloat = value => {
  const s = String(value);
  return /[eE.]/.test(s) ? s : `${s}.0`;
};

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Coverage alpha is produced by depth-override passes in worlds.js:
// 0 = no geometry (valid sky), about 0.5 = nearest geometry outside the boundary, 1 = nearest
// geometry inside the material closure (including explicitly unbounded solid geometry).
// Exterior fallback is never a core material occluder.
export function buildCompositorFragmentShader(settings = CONFIG.compositor) {
  const logRange = glslFloat(settings.coverageLogRange ?? 48);
  const insideThreshold = glslFloat(settings.coverageInsideThreshold ?? 0.75);
  const emptyThreshold = glslFloat(settings.coverageEmptyThreshold ?? 0.25);
  const reprojectionIterations = Math.max(0, Math.floor(settings.reprojectionIterations ?? 2));
  const rayEpsilon = glslFloat(settings.rayEpsilon ?? 0.00001);
  const originEpsilon = glslFloat(settings.originEpsilon ?? 1e-8);
  const depthEpsilon = glslFloat(settings.depthEpsilon ?? 0.0001);
  return /* glsl */`
  varying vec2 vUv;
  uniform sampler2D map0, map1, map2, map3;
  uniform sampler2D preview0, preview1, preview2, preview3;
  uniform sampler2D coverage0, coverage1, coverage2, coverage3;
  uniform vec4 reveal, hasPreview, opacity, skyOpacity, exteriorOpacity;
  uniform vec4 unitsPerMeter;
  uniform vec4 neighborExteriorOpacity;
  uniform vec3 hazeColor;
  uniform float skyRevealMax, debugMode;

  #include <packing>

  uniform mat4 sourceView[4];
  uniform vec4 warped;
  uniform vec2 halfFrustum, sourceFrustum[4];

  float depthOf(vec4 hit) {
    return exp2(unpackRGBToDepth(hit.rgb) * ${logRange}) - 1.0;
  }

  bool insideRaster(vec2 uv) {
    return all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
  }

  // A cached neighbour includes an overscan guard band. Never stretch its edge texels
  // (which may be opaque geometry) into newly exposed pixels outside the source raster.
  vec3 sourceUV(sampler2D mask, mat4 view, vec2 sourceHalf, float enabled, out vec4 hit) {
    hit = vec4(0.0);
    if (enabled < 0.5) {
      hit = texture2D(mask, vUv);
      return vec3(vUv, 1.0);
    }
    vec3 ray = mat3(view) * vec3((vUv * 2.0 - 1.0) * halfFrustum, -1.0);
    if (ray.z >= -${rayEpsilon}) return vec3(0.5, 0.5, 0.0);
    vec2 uv = 0.5 + 0.5 * ray.xy / (-ray.z * sourceHalf);
    if (!insideRaster(uv)) return vec3(0.5, 0.5, 0.0);
    vec3 origin = view[3].xyz;
    hit = texture2D(mask, uv);
    if (dot(origin, origin) > ${originEpsilon}) {
      // Refine inverse reprojection against the actual depth at the resulting sample.
      for (int iteration = 0; iteration < ${reprojectionIterations}; iteration++) {
        if (hit.a < ${emptyThreshold}) break;
        float depth = depthOf(hit);
        float t = (depth + origin.z) / -ray.z;
        if (t <= 0.0 || depth <= ${depthEpsilon}) return vec3(0.5, 0.5, 0.0);
        uv = 0.5 + 0.5 * (origin.xy + ray.xy * t) / (depth * sourceHalf);
        if (!insideRaster(uv)) return vec3(0.5, 0.5, 0.0);
        hit = texture2D(mask, uv);
      }
    }
    return vec3(uv, 1.0);
  }

  // Compare surfaces along the current camera axis, including after movement.
  float currentDepth(float depth, mat4 view, float enabled) {
    if (enabled < 0.5) return depth;
    vec3 ray = mat3(view) * vec3((vUv * 2.0 - 1.0) * halfFrustum, -1.0);
    return ray.z < -${rayEpsilon} ? max(0.0, (depth + view[3].z) / -ray.z) : 1.0e20;
  }

  // Composite a class of surfaces with real depth, using the existing slot order
  // only for equal depth. Exterior fallback and genuine material use the same algorithm
  // independently: fallback can never obscure core material.
  vec3 depthComposite(vec3 base, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec4 a, vec4 d) {
    vec4 t = 1.0 - a;
    #ifdef TWO_LAYERS
    float n01 = step(d.y, d.x);
    return base * t.x * t.y + c0 * a.x * (1.0 - n01 * a.y) + c1 * a.y * (1.0 - (1.0 - n01) * a.x);
    #else
    float n01 = step(d.y, d.x), n02 = step(d.z, d.x), n03 = step(d.w, d.x);
    float n12 = step(d.z, d.y), n13 = step(d.w, d.y), n23 = step(d.w, d.z);
    return base * t.x * t.y * t.z * t.w
      + c0 * a.x * (1.0 - n01 * a.y) * (1.0 - n02 * a.z) * (1.0 - n03 * a.w)
      + c1 * a.y * (1.0 - (1.0 - n01) * a.x) * (1.0 - n12 * a.z) * (1.0 - n13 * a.w)
      + c2 * a.z * (1.0 - (1.0 - n02) * a.x) * (1.0 - (1.0 - n12) * a.y) * (1.0 - n23 * a.w)
      + c3 * a.w * (1.0 - (1.0 - n03) * a.x) * (1.0 - (1.0 - n13) * a.y) * (1.0 - (1.0 - n23) * a.z);
    #endif
  }

  vec3 sampleWorld(vec2 uv, sampler2D live, sampler2D preview, float ready, float cached, vec3 mist) {
    if (ready >= 1.0) return texture2D(live, uv).rgb;
    vec3 background = cached > 0.0 ? texture2D(preview, uv).rgb : mist;
    return mix(background, texture2D(live, uv).rgb, ready);
  }
  void main() {
    vec3 haze = hazeColor;
    vec4 m0, m1, m2, m3;
    vec3 sample0 = sourceUV(coverage0, sourceView[0], sourceFrustum[0], warped.x, m0);
    vec2 uv0 = sample0.xy;
    vec3 color0 = sampleWorld(uv0, map0, preview0, reveal.x, hasPreview.x, haze);
    vec3 sample1 = sourceUV(coverage1, sourceView[1], sourceFrustum[1], warped.y, m1);
    vec2 uv1 = sample1.xy;
    vec3 color1 = sampleWorld(uv1, map1, preview1, reveal.y, hasPreview.y, haze);
    #ifdef TWO_LAYERS
    vec3 color2 = vec3(0.0), color3 = vec3(0.0);
    m2 = m3 = vec4(0.0);
    vec4 valid = vec4(sample0.z, sample1.z, 0.0, 0.0);
    #else
    vec3 sample2 = sourceUV(coverage2, sourceView[2], sourceFrustum[2], warped.z, m2);
    vec2 uv2 = sample2.xy;
    vec3 color2 = sampleWorld(uv2, map2, preview2, reveal.z, hasPreview.z, haze);
    vec3 sample3 = sourceUV(coverage3, sourceView[3], sourceFrustum[3], warped.w, m3);
    vec2 uv3 = sample3.xy;
    vec3 color3 = sampleWorld(uv3, map3, preview3, reveal.w, hasPreview.w, haze);
    vec4 valid = vec4(sample0.z, sample1.z, sample2.z, sample3.z);
    #endif
    vec4 mask = vec4(m0.a, m1.a, m2.a, m3.a);
    vec4 inside = valid * step(vec4(${insideThreshold}), mask);
    vec4 empty = valid * (1.0 - step(vec4(${emptyThreshold}), mask));

    // Sky opacity is independent of the proximity trigger and material depth order.
    vec3 skySum = vec3(0.0);
    float skyTotal = 0.0;
    vec4 skyWeights = empty * skyOpacity;
    skySum = color0 * skyWeights.x + color1 * skyWeights.y + color2 * skyWeights.z + color3 * skyWeights.w;
    skyTotal = dot(skyWeights, vec4(1.0));
    // If geometry masks one of the skies, use the other instead of mixing in artificial haze.
    float skyReveal = min(skyRevealMax, dot(skyOpacity, vec4(1.0)));
    vec3 color = skyTotal > 0.0 ? mix(haze, skySum / skyTotal, skyReveal) : haze;

    // Packed eye-space depth is valid over planetary scales, independent of clip planes.
    vec4 d = vec4(currentDepth(depthOf(m0), sourceView[0], warped.x),
                  currentDepth(depthOf(m1), sourceView[1], warped.y),
                  #ifdef TWO_LAYERS
                  0.0, 0.0) / unitsPerMeter;
                  #else
                  currentDepth(depthOf(m2), sourceView[2], warped.z),
                  currentDepth(depthOf(m3), sourceView[3], warped.w)) / unitsPerMeter;
                  #endif
    // Exterior fallback is only for explicitly opted-in neighbours. Its *geometry* and
    // depth determine its silhouette; no arbitrary view hemisphere cuts or fixed ordering.
    vec4 outside = valid - empty - inside;
    vec4 exterior = outside * (exteriorOpacity + neighborExteriorOpacity);
    color = depthComposite(color, color0, color1, color2, color3, exterior, d);
    color = depthComposite(color, color0, color1, color2, color3, inside * opacity, d);
    if (debugMode > 0.5) {
      if (debugMode < 1.5) {
        color = vec3(m0.a, m1.a, m2.a);
      } else if (debugMode < 2.5) {
        color = vec3(unpackRGBToDepth(m0.rgb), unpackRGBToDepth(m1.rgb), unpackRGBToDepth(m2.rgb));
      } else if (debugMode < 3.5) {
        color = skyTotal > 0.0 ? mix(haze, skySum / skyTotal, skyReveal) : haze;
      } else if (debugMode < 4.5) {
        color = depthComposite(vec3(0.0), color0, color1, color2, color3, exterior, d);
      } else {
        color = vec3(inside.x, inside.y, valid.x * valid.y);
      }
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;
}

const sameCell = (a, b) => Boolean(a && b && a.i === b.i && a.j === b.j);
const opacityOf = slot => slot?.opacity ?? slot?.weight ?? 0;
const skyShareOf = slot => (slot?.skyWeight ?? 0) * (slot?.revealProgress ?? 0);

/**
 * Returns the bottom-to-top tie order for equal-depth pixels: diagonals, cardinal neighbours,
 * then the occupied cell. Weights break ties within a role.
 */
export function orderSlotsForCompositing(slots, currentCell) {
  const role = slot => {
    if (sameCell(slot, currentCell)) return 2;
    if (currentCell && slot.i !== currentCell.i && slot.j !== currentCell.j) return 0;
    return 1;
  };
  return slots
    .map((slot, slotIndex) => ({ slot, slotIndex }))
    .filter(({ slot }) => slot && (slot.weight > 0 || slot.skyWeight > 0))
    .sort((a, b) => {
      const roleDifference = role(a.slot) - role(b.slot);
      if (roleDifference) return roleDifference;
      const weightDifference = a.slot.weight - b.slot.weight;
      if (weightDifference) return weightDifference;
      return a.slotIndex - b.slotIndex;
    })
    .map(entry => entry.slot);
}

const shaderCompileSignature = settings => [
  settings.coverageLogRange,
  settings.coverageInsideThreshold,
  settings.coverageEmptyThreshold,
  settings.reprojectionIterations,
  settings.rayEpsilon,
  settings.originEpsilon,
  settings.depthEpsilon,
].join('|');

export function createCompositor(renderer, config = CONFIG.compositor) {
  let settings = config ?? CONFIG.compositor;
  const textureEmpty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textureEmpty.needsUpdate = true;
  // A missing coverage mask is conservative: the layer is treated as opaque geometry rather than
  // allowing a neighbour to ghost through the current world while its first mask is unavailable.
  const textureCoverageOpaque = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textureCoverageOpaque.needsUpdate = true;
  const haze = settings.hazeColor ?? COMPOSITOR_HAZE_COLOR;
  const uniforms = {
    sourceView: { value: Array.from({ length: 4 }, () => new THREE.Matrix4()) },
    warped: { value: new THREE.Vector4() },
    halfFrustum: { value: new THREE.Vector2() },
    neighborExteriorOpacity: { value: new THREE.Vector4() },
    sourceFrustum: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) },
    map0: { value: textureEmpty }, map1: { value: textureEmpty }, map2: { value: textureEmpty }, map3: { value: textureEmpty },
    preview0: { value: textureEmpty }, preview1: { value: textureEmpty }, preview2: { value: textureEmpty }, preview3: { value: textureEmpty },
    coverage0: { value: textureCoverageOpaque }, coverage1: { value: textureCoverageOpaque },
    coverage2: { value: textureCoverageOpaque }, coverage3: { value: textureCoverageOpaque },
    hasPreview: { value: new THREE.Vector4() },
    reveal: { value: new THREE.Vector4() }, opacity: { value: new THREE.Vector4() },
    skyOpacity: { value: new THREE.Vector4() },
    exteriorOpacity: { value: new THREE.Vector4() },
    unitsPerMeter: { value: new THREE.Vector4(1, 1, 1, 1) },
    hazeColor: { value: new THREE.Vector3(haze[0], haze[1], haze[2]) },
    skyRevealMax: { value: settings.skyRevealMax ?? 1 },
    debugMode: { value: settings.debugMode ?? 0 },
  };
  let activeCompileKey = shaderCompileSignature(settings);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: buildCompositorFragmentShader(settings),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  // Ordinary borders only need two layers. Keep the full shader for corners and diagnostics.
  const pair = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: material.fragmentShader, defines: { TWO_LAYERS: 1 },
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  // Single texture copy for the common full-opacity path and for downsampling
  // a departing world's final frame. No readPixels, depth buffer or MSAA.
  const copy = new THREE.ShaderMaterial({
    uniforms: { sourceMap: { value: null } }, vertexShader, depthTest: false, depthWrite: false, toneMapped: false,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D sourceMap; void main() { gl_FragColor = vec4(texture2D(sourceMap, vUv).rgb, 1.0); }',
  });
  const underwater = new THREE.ShaderMaterial({
    uniforms: {
      depth: { value: 0 }, time: { value: 0 }, pitch: { value: 0 }, heading: { value: 0 },
      cameraXZ: { value: new THREE.Vector2() }, halfFrustum: { value: new THREE.Vector2() },
      waterColor: { value: new THREE.Vector3() }, lightColor: { value: new THREE.Vector3() },
      sunDirection: { value: new THREE.Vector3() }, bedColor: { value: new THREE.Vector3() },
      extinction: { value: 0.12 }, illumination: { value: 1 },
      volumeSteps: { value: 10 }, particleSteps: { value: 24 },
      surfaceMap: { value: textureEmpty }, hasSurfaceMap: { value: 0 }, hasCausticMap: { value: 0 },
    },
    vertexShader, fragmentShader: UNDERWATER_FRAGMENT_SHADER,
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  });
  function drawUnderwater(depth, time, pitch, {
    worldId, heading = 0, x = 0, z = 0, fov = COMPOSITOR_DEFAULT_FOV, aspect = 1,
    quality = 'high', optics = {},
  } = {}) {
    if (depth <= 0) return;
    const profile = underwaterOptics(worldId);
    const u = underwater.uniforms;
    u.depth.value = depth;
    u.time.value = time;
    u.pitch.value = pitch;
    u.heading.value = heading;
    u.cameraXZ.value.set(x, z);
    const half = Math.tan(fov * Math.PI / 360);
    u.halfFrustum.value.set(half * aspect, half);
    u.waterColor.value.fromArray(profile.waterColor);
    u.lightColor.value.fromArray(profile.lightColor);
    u.sunDirection.value.fromArray(profile.sunDirection);
    if (optics.sunDirection) u.sunDirection.value.copy(optics.sunDirection);
    u.bedColor.value.fromArray(profile.bedColor);
    u.extinction.value = profile.extinction;
    u.illumination.value = optics.illumination ?? profile.illumination;
    u.volumeSteps.value = quality === 'high' ? 12 : quality === 'balanced' ? 8 : 5;
    u.particleSteps.value = quality === 'critical' ? 12 : quality === 'low' ? 18 : 24;
    u.surfaceMap.value = optics.surfaceMap ?? textureEmpty;
    u.hasSurfaceMap.value = optics.surfaceMap ? 1 : 0;
    u.hasCausticMap.value = optics.surfaceMap && optics.causticMap ? 1 : 0;
    quad.material = underwater;
    const previous = renderer.autoClear;
    try {
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = previous;
      // The adapter owns this texture. Do not retain it when travelling to another world.
      u.surfaceMap.value = textureEmpty;
    }
  }
  function syncSettings(nextSettings = settings) {
    settings = nextSettings ?? settings;
    const nextHaze = settings.hazeColor ?? COMPOSITOR_HAZE_COLOR;
    uniforms.hazeColor.value.set(nextHaze[0], nextHaze[1], nextHaze[2]);
    uniforms.skyRevealMax.value = settings.skyRevealMax ?? 1;
    uniforms.debugMode.value = settings.debugMode ?? 0;
    const nextKey = shaderCompileSignature(settings);
    if (nextKey !== activeCompileKey) {
      activeCompileKey = nextKey;
      material.fragmentShader = buildCompositorFragmentShader(settings);
      pair.fragmentShader = material.fragmentShader;
      material.needsUpdate = pair.needsUpdate = true;
    }
  }
  function blit(texture, target) {
    quad.material = copy;
    copy.uniforms.sourceMap.value = texture;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    copy.uniforms.sourceMap.value = null;
  }
  function snapshot(output, { maxSize } = {}) {
    const limit = maxSize ?? settings.snapshotMaxSize ?? COMPOSITOR_SNAPSHOT_MAX_SIZE;
    const scale = Math.min(1, limit / Math.max(output.width, output.height));
    const target = new THREE.WebGLRenderTarget(Math.max(1, Math.round(output.width * scale)),
      Math.max(1, Math.round(output.height * scale)), { depthBuffer: false });
    // Host outputs contain display-encoded colour. Preserve that colour-space tag so the copy pass
    // decodes and re-encodes losslessly; otherwise cached departure previews are visibly gamma-shifted.
    target.texture.colorSpace = output.texture?.colorSpace ?? target.texture.colorSpace;
    target.texture.name = `preview:${output.texture?.name ?? 'world-output'}`;
    blit(output.texture, target);
    renderer.setRenderTarget(null);
    return target;
  }

  /**
   * @param slots entries of { texture | null, preview, reveal, weight, coverage } from blend slots
   * @param currentCell { i, j } of the player's cell; its exterior is the base fallback
   */
  function draw(slots, currentCell, target = null) {
    syncSettings(settings);
    const visible = slots.filter(slot => opacityOf(slot) > 0 || skyShareOf(slot) > 0);
    const allowDirectBlit = settings.allowDirectBlit ?? true;
    if (allowDirectBlit && (settings.debugMode ?? 0) === 0
      && visible.length === 1 && opacityOf(visible[0]) === 1 && sameCell(visible[0], currentCell)) {
      const slot = visible[0];
      if (slot?.texture && slot.reveal === 1) return blit(slot.texture, target);
      if (slot?.preview && !slot.texture) return blit(slot.preview, target);
    }
    const maxSlots = Math.max(1, Math.min(4, Math.floor(settings.maxSlots ?? COMPOSITOR_MAX_SLOTS)));
    const ordered = orderSlotsForCompositing(visible, currentCell).slice(0, maxSlots);
    const neighborSky = ordered.reduce((sum, slot) => sum + skyShareOf(slot), 0);
    quad.material = ordered.length <= 2 && !settings.debugMode ? pair : material;
    const defaultFov = settings.defaultFov ?? COMPOSITOR_DEFAULT_FOV;
    const viewSlot = ordered.find(slot => sameCell(slot, currentCell)) ?? ordered[0];
    const half = Math.tan((viewSlot?.fov ?? defaultFov) * Math.PI / 360);
    uniforms.halfFrustum.value.set(half * (viewSlot?.aspect ?? 1), half);
    const opacityMult = settings.opacityMultiplier ?? 1;
    const skyMult = settings.skyOpacityMultiplier ?? 1;
    const extMult = settings.exteriorOpacityMultiplier ?? 1;
    const neighborExtMult = settings.neighborExteriorOpacityMultiplier ?? 1;
    for (let k = 0; k < 4; k++) {
      const slot = ordered[k];
      uniforms.warped.value.setComponent(k, slot?.reprojection ? 1 : 0);
      if (slot?.reprojection) uniforms.sourceView.value[k].copy(slot.reprojection);
      const sourceHalf = Math.tan((slot?.sourceFov ?? slot?.fov ?? defaultFov) * Math.PI / 360);
      uniforms.sourceFrustum.value[k].set(sourceHalf * (slot?.aspect ?? 1), sourceHalf);
      uniforms[`preview${k}`].value = slot?.preview ?? textureEmpty;
      uniforms.hasPreview.value.setComponent(k, slot?.preview ? 1 : 0);
      uniforms[`map${k}`].value = slot?.texture ?? textureEmpty;
      uniforms[`coverage${k}`].value = slot?.coverage ?? textureCoverageOpaque;
      uniforms.reveal.value.setComponent(k, slot?.texture ? slot.reveal : 0);
      const opacity = opacityOf(slot);
      uniforms.opacity.value.setComponent(k, opacity * opacityMult);
      uniforms.skyOpacity.value.setComponent(k, (sameCell(slot, currentCell) ? opacity * (1 - neighborSky) : skyShareOf(slot)) * skyMult);
      uniforms.unitsPerMeter.value.setComponent(k, slot?.unitsPerMeter ?? 1);
      const occupied = sameCell(slot, currentCell);
      uniforms.exteriorOpacity.value.setComponent(k, occupied ? opacity * extMult : 0);
      const allowExterior = slot?.allowExterior && !slot.manifest?.plot?.impostorClip;
      uniforms.neighborExteriorOpacity.value.setComponent(k, allowExterior && !occupied ? opacity * neighborExtMult : 0);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }

  function dispose() {
    underwater.dispose(); copy.dispose(); pair.dispose(); material.dispose(); quad.geometry.dispose(); textureEmpty.dispose(); textureCoverageOpaque.dispose();
  }
  return {
    draw,
    drawUnderwater,
    snapshot,
    dispose,
    uniforms,
    material,
    configure: next => syncSettings(next ? Object.assign(settings, next) : settings),
    getSettings: () => settings,
  };
}
