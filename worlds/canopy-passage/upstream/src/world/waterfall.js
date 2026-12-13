import * as THREE from 'three';
import { cliffFace, cliffTop, prepareCliffGeometry } from './cliff.js';
import { hash2, noise2, smoothstep } from './trail.js';

const surfaceY = -0.48;
const gravity = 9.81;
const centerX = 1.4;
const launchSpeed = 1.45;

// Metres relative to the measured plunge. The strong main discharge and the
// left edge of the returning shelf fan strike at different depths and angles.
// Pool pressure, rebounding spray and radiating waves share these pour points.
export const plungeWells = [
  { x: -1.13, z: -0.11, rx: 0.86, rz: 0.61, strength: 1.00, phase: 0.82, rate: 2.48, heading: -0.39, k: 3.53 },
  { x:  1.08, z:  0.34, rx: 0.63, rz: 0.48, strength: 0.79, phase: 3.34, rate: 3.03, heading:  0.55, k: 4.39 },
  { x: -2.61, z: -0.58, rx: 0.39, rz: 0.36, strength: 0.48, phase: 5.10, rate: 2.03, heading: -1.06, k: 4.93 },
  { x:  3.04, z:  0.08, rx: 0.37, rz: 0.30, strength: 0.34, phase: 1.97, rate: 3.53, heading:  1.16, k: 5.67 },
];

const totalDischarge = plungeWells.reduce((sum,well) => sum + well.rx * well.rz * well.strength, 0);
export function samplePlungeWell(fraction) {
  let target = fraction * totalDischarge;
  for (const well of plungeWells) {
    target -= well.rx * well.rz * well.strength;
    if (target <= 0) return well;
  }
  return plungeWells[plungeWells.length - 1];
}

export const plungePulseGLSL = `
  float plungePulse(float t, float phase, float rate) {
    float beat = 0.57 * sin(t * rate + phase) + 0.27 * sin(t * rate * 1.71 + phase * 1.43)
      + 0.16 * sin(t * rate * 0.58 + phase * 2.19);
    return 0.27 + 0.73 * smoothstep(-0.62, 0.69, beat);
  }
`;

// A single tileable volume is sampled at different scales in the moving water's
// coordinates. Trilinear hardware interpolation keeps the field continuous in time.
function turbulenceVolume() {
  const size = 32;
  const data = new Uint8Array(size ** 3 * 4);
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = 4 * (x + size * (y + z * size));
        for (let c = 0; c < 3; c++) {
          data[index + c] = Math.floor(256 * hash2(x + z * 67 + c * 557, y + c * 61));
        }
        data[index + 3] = 255;
      }
    }
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RGBAFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const turbulence = `
  precision highp sampler3D;
  uniform sampler3D flowNoise;
  uniform float seconds;
  uniform vec3 openLight;
  vec3 field(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return texture(flowNoise, (i + f + 0.5) / 32.0).rgb;
  }
`;

const vertexShader = `
  ${turbulence}
  attribute vec4 waterCourse;
  attribute vec4 sheetInfo;
  attribute vec4 sheetShape;
  varying vec4 vCourse;
  varying vec4 vSheet;
  varying vec4 vShape;
  varying vec3 vWaterPosition;
  void main() {
    vCourse = waterCourse;
    vSheet = sheetInfo;
    vShape = sheetShape;
    float drop = waterCourse.w;
    float parcel = waterCourse.z - seconds;
    vec3 eddy = field(vec3(waterCourse.y * 1.12 + sheetInfo.z,
                            parcel * 2.45, seconds * 0.19 + 4.6));
    float breeze = 0.5 - field(vec3(waterCourse.y * 0.52 + 12.5,
                                    parcel * 1.7, seconds * 0.38)).r;
    float amplitude = (0.021 + 0.67 * pow(drop, 1.35)) * (1.0 + sheetInfo.x * 0.25);
    if (sheetInfo.x > 2.5) amplitude = 0.035 + 0.29 * drop;
    float reach = smoothstep(0.0, 0.20, sheetShape.z);
    vec3 p = position;
    p.x += reach * amplitude * (eddy.r - 0.5 + breeze);
    p.z += reach * amplitude * (eddy.g - 0.5) + (eddy.b - 0.5) * 0.038;
    p.y += (eddy.b - 0.5) * 0.049 * (1.0 - smoothstep(0.0, 0.1, drop));
    vWaterPosition = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  ${turbulence}
  varying vec4 vCourse;
  varying vec4 vSheet;
  varying vec4 vShape;
  varying vec3 vWaterPosition;
  void main() {
    float x = vCourse.y;
    float elapsed = vCourse.z;
    float drop = vCourse.w;
    float travel = elapsed - seconds;
    float key = vSheet.z;
    float veil = smoothstep(0.5, 1.5, vSheet.x);

    // A parcel retains its identity during its flight. Equal intervals in
    // travel time cover greater vertical distances as the water accelerates.
    vec3 eddy = field(vec3(x * 1.08 + key, travel * 1.7, seconds * 0.19 + key));
    float bent = x + (eddy.r - 0.5) * (0.22 + 0.74 * drop);
    vec3 folds = field(vec3(bent * 3.9 + key * 0.7, travel * 4.5 + eddy.g * 1.3,
                            seconds * 0.33 + key + 3.1));
    float filamentX = bent + (folds.b - 0.5) * (0.11 + drop * 0.41);
    vec3 fibres = field(vec3(filamentX * 17.9 + 2.1, travel * 9.1 + eddy.r + folds.g,
                             seconds * 0.38 + key));
    vec3 froth = field(vec3(filamentX * 8.6 + folds.r * 1.8, travel * 18.1 + fibres.b,
                            seconds * 0.51 + key + 11.2));
    vec3 small = field(vec3(filamentX * 42.1 + froth.g, travel * 38.4 + folds.b,
                            seconds * 0.52 + key));
    // Subpixel fibres average to grey at long distances.
    float filterWeight = 1.0 - smoothstep(0.34, 1.5,
      max(fwidth(filamentX * 42.1), fwidth(elapsed * 38.4)));
    small = mix(vec3(0.5), small, filterWeight);

    // The large rounded knots are between 0.4 and 1.3 metres across. Each
    // one has a bright leading fold and a blue shadow on the lee side.
    vec3 knots = field(vec3(bent * 1.85 + folds.r * 0.58 + key * 1.7,
      travel * 13.2 + eddy.b * 1.8 + drop * 2.2, seconds * 0.39 + key + 6.3));
    vec3 rolls = field(vec3(bent * 1.68 + eddy.b * 0.38 + key * 0.42,
      travel * 2.9 + folds.g * 0.45, seconds * 0.23 + key + 3.7));
    float localDrop = max(0.0, vShape.z);
    float feed = clamp(vSheet.y + (eddy.b - 0.5) * 0.34 + (folds.g - 0.5) * 0.19, 0.0, 1.0);
    float fracture = 0.40 * rolls.r + 0.25 * knots.b + 0.25 * folds.g + 0.10 * fibres.g;
    float holeLimit = 0.29 + (1.0 - feed) * 0.19 + 0.075 * drop + 0.035 * veil;
    float intact = smoothstep(holeLimit - 0.09, holeLimit + 0.085, fracture);
    intact = mix(1.0, intact, smoothstep(0.015, 0.29, localDrop) * mix(1.0, 0.79, feed));
    float edgeBreak = (0.018 + (0.23 + 0.61 * drop) * smoothstep(0., 0.3, localDrop))
      * (0.09 + 0.71 * rolls.r + 0.46 * knots.g + 0.34 * folds.g);
    edgeBreak *= min(1.0, vShape.y * 0.49) * mix(1.0, 0.55, veil);
    float softness = max(fwidth(vCourse.x) * 0.75, 0.017 + drop * 0.025);
    float margin = smoothstep(edgeBreak - softness, edgeBreak + softness, vCourse.x);

    float air = smoothstep(0.015, 0.43, localDrop);
    air = clamp(air * (0.42 + 0.39 * feed) + 0.19 * knots.r
      + (rolls.b - 0.4) * 0.18 + veil * 0.13, 0.0, 1.0);
    float streak = smoothstep(0.38, 0.79, 0.51 * fibres.r + 0.30 * folds.b + 0.19 * small.b);
    float brokenWhite = smoothstep(0.36, 0.71, knots.r * 0.40 + froth.b * 0.26
      + folds.b * 0.19 + small.r * 0.15);
    float faceLight = smoothstep(0.28, 0.78, 0.60 * rolls.b + 0.25 * folds.r + 0.15 * eddy.g);
    float bulb = smoothstep(0.26, 0.75, 0.61 * knots.r + 0.39 * froth.b);
    float light = 0.22 + faceLight * 0.77 + streak * 0.27
      + air * (0.10 + brokenWhite * 0.42) + bulb * (0.18 + 0.31 * drop);
    // The intact, convex lip reflects the bright opening overhead. The
    // underside is cooler and darker until entrained air scatters the light.
    float crest = 1.0 - smoothstep(0.055, 0.37, abs(elapsed - 0.08));
    float glint = smoothstep(0.51, 0.79, folds.b * 0.54 + fibres.g * 0.28 + eddy.r * 0.18);
    float eyeFacing = abs(dot(normalize(cross(dFdx(vWaterPosition), dFdy(vWaterPosition))),
                              normalize(cameraPosition - vWaterPosition)));
    float reflection = crest * (0.13 + glint * 0.77 + 0.20 * (1.0 - eyeFacing));
    vec3 glass = vec3(0.072, 0.131, 0.139) * (0.71 + 0.87 * eddy.b);
    glass += vec3(0.75, 0.85, 0.80) * reflection;
    vec3 aerated = mix(vec3(0.62, 0.78, 0.79), vec3(0.97, 1.02, 0.98), faceLight * 0.67 + bulb * 0.33) * light;
    float whiteness = clamp(0.075 + air * 0.66 + 0.23 * streak + 0.15 * feed + 0.10 * faceLight, 0.0, 1.0);
    vec3 color = mix(glass, aerated, whiteness);
    color += vec3(0.27, 0.27, 0.23) * glint * (0.48 * crest + 0.33 * air * brokenWhite);
    float opacity = 0.17 + 0.53 * feed + 0.14 * air + 0.13 * streak + 0.12 * reflection;
    opacity *= intact;
    if (vSheet.x > 0.5 && vSheet.x < 1.5) {
      opacity *= 0.11 + 0.68 * smoothstep(0.38, 0.70,
        0.36 * eddy.r + 0.29 * folds.b + 0.25 * fibres.b + 0.10 * small.b);
    }
    if (veil > 0.5) {
      float droplets = 0.34 * folds.b + 0.34 * fibres.r + 0.23 * froth.r + 0.09 * small.g;
      opacity *= smoothstep(0.34, 0.66, droplets) * (0.53 + 0.37 * brokenWhite);
      color = mix(color, aerated, 0.28);
    }
    // A metre-wide spine of dense water persists beneath the torn edges.
    // Its opacity tapers inside the mesh; there is no hard lower silhouette.
    float onShelf = step(1.5, vShape.w);
    float crossStream = (vShape.x - 0.51) * vShape.y + (rolls.g - 0.5) * 0.24
      + (eddy.b - 0.5) * 0.16;
    float core = 1.0 - smoothstep(mix(0.22, 0.12, onShelf),
      mix(0.92, 0.52, onShelf), abs(crossStream));
    float whole = smoothstep(0.22, 0.73, 0.47 * rolls.b + 0.33 * folds.g + 0.20 * knots.g);
    float residual = core * (0.52 + 0.35 * whole)
      + (1.0 - core) * (0.025 + 0.12 * whole * intact);
    if (vSheet.x > 1.5 && vSheet.x < 2.5) residual *= 0.32;
    float sheetEnd = (vShape.w > 0.5 && vShape.w < 1.5) ? 1.0
      : mix(1.0, residual, smoothstep(0.18, 0.61, vShape.z * max(0.0, vShape.z)));
    if (vSheet.x > 2.5) {
      // Thin, overlapping veils travel on different ballistic paths. Broad
      // gaps remain visible through their fringes and fill gradually at depth.
      float middle = (vShape.x - 0.49 - 0.15 * (rolls.g - 0.5)) * 2.0;
      float gauze = exp(-3.35 * middle * middle);
      float tears = smoothstep(0.25, 0.70, 0.35 * rolls.r + 0.29 * folds.g
        + 0.22 * knots.b + 0.14 * fibres.g);
      float ribs = smoothstep(0.42, 0.77, 0.49 * fibres.r + 0.33 * folds.r + 0.18 * small.b);
      opacity = (0.075 + 0.62 * feed) * (0.17 + 0.83 * gauze)
        * (0.12 + 0.88 * tears) * (0.71 + 0.29 * ribs);
      color = mix(vec3(0.19, 0.29, 0.30), vec3(0.88, 0.98, 0.94),
        0.29 + 0.40 * faceLight + 0.19 * ribs + 0.11 * brokenWhite);
      color += vec3(0.19, 0.19, 0.17) * ribs * tears;
      if (vSheet.x > 3.5) opacity *= 0.30;
      sheetEnd = 1.0;
    }
    if (vShape.w > 0.5 && vShape.w < 1.5) {
      // The subsidiary spill has several small pour points. Flow swells off
      // axis and thins out on both sides, intermittently exposing dark rock.
      float falling = smoothstep(0.10, 0.48, localDrop);
      vec3 pulse = field(vec3(x * 3.31 + rolls.b * 0.91 + key,
        travel * 7.13 + eddy.r * 0.83, seconds * 0.24 + key + 4.68));
      vec3 shreds = field(vec3(filamentX * 12.31 + pulse.g,
        travel * 16.63 + folds.g * 0.87, seconds * 0.42 + key + 1.43));
      float course = vShape.x - (0.47 + 0.21 * (pulse.b - 0.5) + 0.16 * (rolls.r - 0.5));
      float thickness = 0.20 + 0.14 * pulse.r + 0.095 * folds.b;
      float crossSection = exp(-course * course / (thickness * thickness));
      float window = smoothstep(0.36 + 0.085 * (1.0 - feed), 0.68,
        0.45 * pulse.g + 0.29 * rolls.r + 0.17 * shreds.b + 0.09 * fibres.r);
      float threads = smoothstep(0.39, 0.77, 0.45 * fibres.g + 0.32 * shreds.r + 0.23 * folds.r);
      float running = crossSection * (0.10 + (0.22 + 0.52 * feed) * window)
        + (1.0 - crossSection) * threads * window * 0.14;
      if (vSheet.x > 1.5) running *= 0.67;
      opacity = mix(opacity * 0.91, running, falling);
      vec3 thinWater = mix(vec3(0.16, 0.247, 0.25), vec3(0.90, 0.99, 0.95),
        0.19 + 0.38 * faceLight + 0.23 * threads + 0.16 * window);
      thinWater += vec3(0.23, 0.24, 0.21) * threads * shreds.g;
      color = mix(color, thinWater, 0.86 * falling);
    }
    opacity = min(0.98, opacity) * margin * vSheet.w * sheetEnd;
    if (opacity < 0.012) discard;
    gl_FragColor = vec4(color*openLight, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const bell = (d, width) => Math.exp(-(d * d) / (width * width));
const crown = x => Math.max(cliffTop(x) + 0.11, 20.97);

// The broad chute is fed most strongly just left of its centre.
function discharge(x) {
  return 0.44 + 0.37 * bell(x - 0.13, 0.83) + 0.27 * bell(x + 0.86, 0.34)
    - 0.16 * bell(x - 0.98, 0.23) + 0.15 * noise2(x * 2.1 + 563, 2.3);
}

function startZ(x) {
  return cliffFace(x, cliffTop(x)) + 0.11;
}

function landingZ(x) {
  return startZ(x) + launchSpeed * Math.sqrt(2 * (crown(x) - surfaceY) / gravity);
}

// A bedding plane projects far enough into the right-hand chute to intercept
// it. Its nose slopes to the left, where most of its discharge leaves again.
function shelfTop(x) {
  return 11.83 + 0.29 * (x - 3.48) + 0.115 * (noise2(x * 1.54, 26.4) - 0.5);
}

function shelfNose(x) {
  const d = (x - 3.75) / 2.12;
  return -109.99 - 0.89 * d * d + 0.08 * d + 0.13 * (noise2(x * 1.4, 12.7) - 0.5);
}

// start is a fraction of flight time, not a fraction of height. Satellite
// curtains that leave the main body partway down can appear without a cut seam.
const streams = [
  { left: -1.47, right: 1.45, flow: 1, start: -0.57, drift: 0.18, bend: -0.055, spread: 0.49, speed: 1.45, front: 0, mode: 0, key: 0.71, columns: 39 },
  { left: -2.24, right: -1.74, flow: 0.55, start: -0.20, drift: 0.08, bend: -0.13, spread: 0.39, speed: 1.09, front: 0, mode: 2, key: 5.62, columns: 11 },
  { left: 2.52, right: 3.19, flow: 0.90, start: -0.37, drift: -0.06, bend: -0.20, spread: 0.13, speed: 1.14, front: 0, mode: 0, key: 8.78, columns: 16, landsOnShelf: true },
  { left: 3.15, right: 3.76, flow: 0.67, start: -0.34, drift: 0.16, bend: 0.17, spread: 0.22, speed: 1.29, front: 0.02, mode: 0, key: 10.46, columns: 14, landsOnShelf: true },
  { left: 2.88, right: 3.18, flow: 0.50, start: 0.16, drift: 0.26, bend: 0.09, spread: 0.25, speed: 1.32, front: 0.10, mode: 3, key: 23.67, columns: 9, landsOnShelf: true },
  { left: 3.37, right: 3.65, flow: 0.53, start: 0.43, drift: -0.25, bend: -0.07, spread: 0.19, speed: 1.38, front: 0.08, mode: 3, key: 26.84, columns: 9, landsOnShelf: true },
  { left: 4.21, right: 4.55, flow: 0.50, start: -0.14, drift: -0.22, bend: -0.09, spread: 0.27, speed: 0.80, front: 0, mode: 2, key: 14.86, columns: 9, landsOnShelf: true },
  { left: 2.24, right: 3.33, flow: 0.88, start: -0.43, drift: -0.43, bend: -0.27, spread: 1.08, speed: 0.57, front: 0, mode: 0, key: 3.47, columns: 22, leavesShelf: true },
  { left: 3.92, right: 4.45, flow: 0.54, start: -0.29, drift: 0.35, bend: 0.12, spread: 0.73, speed: 0.44, front: 0, mode: 2, key: 11.30, columns: 11, leavesShelf: true },
  { left: -0.98, right: 0.37, flow: 0.75, start: 0.07, drift: 0.12, bend: -0.12, spread: 0.71, speed: 1.69, front: 0.19, mode: 1, key: 2.33, columns: 23 },
  { left: 0.94, right: 1.46, flow: 0.48, start: 0.23, drift: 0.45, bend: 0.20, spread: 0.67, speed: 1.62, front: 0.12, mode: 2, key: 8.51, columns: 10 },
  { left: -1.50, right: -1.17, flow: 0.40, start: 0.32, drift: -0.61, bend: -0.18, spread: 0.61, speed: 1.58, front: 0.09, mode: 2, key: 12.71, columns: 9 },
  { left: 2.64, right: 3.24, flow: 0.62, start: 0.14, drift: -0.63, bend: -0.22, spread: 1.25, speed: 0.72, front: 0.13, mode: 2, key: 19.46, columns: 11, leavesShelf: true },
];

// Narrower veils overlap through the centre, while the ones at the margins
// are sparse and disperse laterally. Their releases span several metres.
const veilSources = [
  [-1.37, 0.33], [-1.07, 0.47], [-0.81, 0.61], [-0.58, 0.64], [-0.33, 0.83],
  [-0.07, 0.87], [0.12, 0.72], [0.41, 0.70], [0.61, 0.49], [0.84, 0.47],
  [1.08, 0.34], [1.39, 0.24], [2.43, 0.39], [2.67, 0.57], [2.91, 0.63],
  [3.16, 0.54], [3.33, 0.29], [4.18, 0.27], [-1.61, 1.2], [1.56, 1.03],
];
for (let i = 0; i < veilSources.length; i++) {
  const [center, width] = veilSources[i];
  const shelf = i >= 12 && i < 18;
  const mist = i >= 18;
  const r = salt => hash2(317 + i, 22 + salt);
  const diverge = shelf ? (center - 2.84) * 0.44 - 0.19 : 0.16 + center * 0.43;
  streams.push({
    left: center - width * 0.5, right: center + width * 0.5,
    flow: mist ? 0.22 : 0.42 + 0.42 * Math.min(1, width / 0.72),
    start: (shelf ? 0.26 : 0.34) + 0.17 * r(1), drift: diverge + (r(2) - 0.5) * 0.53,
    bend: (r(3) - 0.5) * 0.14, spread: mist ? 1.1 : 0.15 + 0.39 * r(4),
    speed: (shelf ? 0.55 : 1.45) + (r(5) - 0.5) * 0.38,
    front: (r(6) - 0.27) * 0.39, mode: mist ? 4 : 3,
    key: i * 1.39 + 1.83, columns: mist ? 8 : 10, leavesShelf: shelf,
  });
}

function waterGeometry(courses) {
  const vertices = [], waterCourse = [], sheetInfo = [], sheetShape = [], indices = [];
  for (const c of courses) {
    const rows = c.mode >= 3 ? 40 : 69;
    const offset = vertices.length / 3;
    const width = c.right - c.left;
    for (let j = 0; j <= rows; j++) {
      const q = c.start + (1.014 - c.start) * j / rows;
      const h = Math.max(0, q) ** 2;
      for (let i = 0; i <= c.columns; i++) {
        const u = i / c.columns;
        const sourceX = c.left + width * u;
        const top = c.leavesShelf ? shelfTop(sourceX) + 0.065 : crown(sourceX);
        const lipZ = c.leavesShelf ? shelfNose(sourceX) + 0.035 : startZ(sourceX);
        const floor = c.landsOnShelf ? shelfTop(sourceX + c.drift) - 0.18 : surfaceY;
        const endTime = Math.sqrt(2 * (top - floor) / gravity);
        const elapsed = q * endTime;
        const upstream = Math.max(0, -elapsed * c.speed);
        // Contraction below the crest relaxes into a broader spray at the toe.
        const broadening = -width * 0.15 * bell(h - 0.23, 0.17) + h * h * c.spread;
        const yaw = (noise2(sourceX * 0.87 + c.key, 11.13) - 0.5) * 0.54;
        const sideways = 4 * h * (1 - h) * c.bend + (c.drift + yaw) * h;
        let y = top - h * (top - floor);
        const seep=c.landsOnShelf?(noise2(y*.57+c.key,sourceX*.52)-.48)*.26*smoothstep(.04,.32,h):0;
        const x = sourceX + (u - 0.5) * broadening + sideways+seep;
        let z = lipZ + c.speed * elapsed;
        if (elapsed < 0) {
          y += c.leavesShelf ? upstream * 0.12
            : Math.min(0.65, upstream * 0.24)
              + 0.5 * noise2(sourceX * 0.26, upstream * 0.26) * smoothstep(0, 3, upstream);
        } else {
          const fold = (noise2(sourceX * 2.2 + c.key, 2.7) - 0.5) * (0.26 + h * 0.43);
          z += fold * smoothstep(0, 0.19, q) + c.front * smoothstep(c.start, 0.85, q);
          // Slower seeps run over projecting rock strata and peel away again.
          if (c.speed < 1.15 && !c.leavesShelf) z = Math.max(z, cliffFace(x, y) + 0.075);
        }
        let feed = c.mode === 0 && width > 2.3 ? discharge(sourceX)
          : c.flow * (0.44 + 0.46 * Math.sin(Math.PI * u) + 0.18 * noise2(sourceX * 2 + 3, c.key));
        feed *= 1.0 - 0.12 * smoothstep(0.3, 0.8, h);
        const fade = c.start < 0 ? smoothstep(c.start - 0.004, c.start + 0.07, q)
          : smoothstep(c.start, c.start + 0.13 + 0.08 * noise2(sourceX * 2.7, c.key), q);
        vertices.push(x, y, z);
        waterCourse.push(Math.min(u, 1 - u) * (width + broadening), sourceX, elapsed,
          Math.max(0, (crown(sourceX) - y) / (crown(sourceX) - surfaceY)));
        sheetInfo.push(c.mode, feed, c.key, fade);
        sheetShape.push(u, width + broadening, q, c.landsOnShelf ? 1 : c.leavesShelf ? 2 : 0);
        if (i && j) {
          const d = offset + j * (c.columns + 1) + i;
          const a = d - c.columns - 2;
          indices.push(a, d - 1, d, a, d, a + 1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('waterCourse', new THREE.Float32BufferAttribute(waterCourse, 4));
  geometry.setAttribute('sheetInfo', new THREE.Float32BufferAttribute(sheetInfo, 4));
  geometry.setAttribute('sheetShape', new THREE.Float32BufferAttribute(sheetShape, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.5;
  return geometry;
}

function channelRock(scene) {
  const position = [], colors = [], cover = [], uvs = [], indices = [];
  function addSurface(cols, rows, point, inward = false) {
    const start = position.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const [x, y, z, wet, top] = point(i / cols, j / rows);
        position.push(x, y, z);
        const bed = noise2(x * 0.91 + z * 0.27, y * 1.64 + 35);
        const pores = noise2(x * 4.4 + z * 2.2, y * 5.9 + 8);
        const moss = (1 - wet) * smoothstep(0.43, 0.84, 0.69 * bed + 0.31 * pores) * top;
        const value = (0.327 + 0.115 * bed + 0.06 * pores) * (1 - 0.52 * wet);
        colors.push(value * (1.07 - 0.19 * moss), value, value * (0.91 + 0.07 * wet));
        cover.push(wet, moss);
        uvs.push((x + y * 0.10 + z * 0.18) / 4.6, (y + z * (top ? 0.75 : 0.12)) / 4.6);
        if (i && j) {
          const d = start + j * (cols + 1) + i;
          const b = d - cols - 1, c = d - 1, a = b - 1;
          if (inward) indices.push(a, b, c, b, d, c);
          else indices.push(a, c, b, b, c, d);
        }
      }
    }
  }
  for (const crest of [true, false]) {
    const left = crest ? 1.17 : 1.46, right = crest ? 2.82 : 6.04;
    function point(u, depth, underside) {
      const x = left + u * (right - left);
      const middle = Math.sin(Math.PI * u);
      const anchored = smoothstep(0, 0.16, Math.min(u, 1 - u));
      const height = crest ? cliffTop(x) + 0.025 + 0.24 * Math.pow(middle, 0.78)
        * (1.23 - 0.64 * u) - 0.105 * depth : shelfTop(x);
      const back = cliffFace(x, height) - 1.13;
      const nose = crest ? startZ(x) + 0.17 + 0.32 * middle : shelfNose(x);
      const z = back + depth * (0.12 + (nose - back - 0.12) * anchored);
      const facet = noise2(x * 2.3 + z * 0.65 + 3, z * 2.1 + 11) - 0.5;
      const thick = middle ** 0.52 * (crest ? 0.49 + 0.28 * (1 - depth)
        : 0.60 + 0.54 * (1 - depth) + 0.29 * noise2(x * 1.76, 32.8));
      const y = height + (1 - depth) * (crest ? 0.12 : 0.11)
        + facet * (crest ? 0.21 : 0.115) - underside * thick;
      const wet = crest ? 0.26 + 0.47 * (1 - middle) + 0.22 * underside
        : 0.65 + 0.25 * bell(x - 3.13, 1.14) + 0.09 * facet;
      return [x, y, z, wet, underside ? 0 : 1];
    }
    const cols = crest ? 16 : 35;
    addSurface(cols, 9, (u, v) => point(u, v, 0));
    addSurface(cols, 7, (u, v) => point(u, 1, v));
    addSurface(cols, 7, (u, v) => point(u, v, 1), true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('rockCover', new THREE.Float32BufferAttribute(cover, 2));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  prepareCliffGeometry(g);
  const cliffMaterial = scene.getObjectByName('Sandstone escarpment')?.children[0]?.material;
  const mesh = new THREE.Mesh(g, cliffMaterial ?? new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.42,
  }));
  mesh.name = 'Crest tooth and overhanging wet sandstone bed';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function particleQuads() {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

// Narrow filaments peel off the continuous flow into the aerated margins.
// Source lanes retain their own lateral velocity after breakup. Neighbouring
// filaments share an origin but leave with slightly different impulses.
function brokenCataract(uniforms) {
  const lanes = [
    { count: 38, perLane: 19, left: -1.48, right: 1.45, speed: 1.45, body: 1, kind: 'main' },
    { count: 16, perLane: 14, left: 2.23, right: 3.36, speed: 0.58, body: 0.83, kind: 'fan' },
    { count: 6, perLane: 8, left: 3.90, right: 4.47, speed: 0.46, body: 0.54, kind: 'fringe' },
    { count: 4, perLane: 8, left: -2.17, right: -1.71, speed: 1.09, body: 0.40, kind: 'seep' },
  ];
  const clots = [];
  let laneID = 0;
  for (const source of lanes) {
    const main = source.kind === 'main';
    const shelf = source.kind === 'fan' || source.kind === 'fringe';
    for (let l = 0; l < source.count; l++, laneID++) {
      const rand = salt => hash2(laneID + 661, salt + 821);
      const u = (l + 0.15 + rand(0) * 0.70) / source.count;
      const weighted = main ? 0.5 + (u - 0.5) * (0.56 + 0.44 * Math.abs(2 * u - 1)) : u;
      const margin = smoothstep(0.47, 0.97, Math.abs(2 * u - 1));
      const center = source.left + (source.right - source.left) * weighted;
      const out = (2 * u - 1) * (main ? 0.92 : 0.57) + (rand(1) - 0.5) * 1.17;
      const outZ = (rand(2) - 0.41) * (main ? 1.17 : 0.79);
      const vx = (main ? 0.14 : source.kind === 'fan' ? -0.20 : 0.05) + (rand(3) - 0.5) * 0.36;
      const density = main ? 0.80 + 0.31 * discharge(center) : 0.85 + 0.29 * rand(4);
      const count = Math.round(source.perLane * density);
      const seedPhase = rand(5);
      for (let j = 0; j < count; j++) {
        const part = (j + rand(10 + j) * 0.69) / count + seedPhase;
        const centerPhase = (rand(43 + j) - 0.5) * 0.09;
        const pieces = source.body > 0.65 ? (rand(65 + j) < 0.40 ? 3 : 2) : 2;
        const energy = 0.24 + 0.52 * rand(95 + j) + 0.11 * (1 - margin);
        for (let k = 0; k < pieces; k++) {
          const r = salt => hash2((laneID * 31 + j) * 5 + k + 181, salt + 907);
          const x = center + (r(0) - 0.5) * 0.17 + centerPhase;
          const top = shelf ? shelfTop(x) + 0.06 : crown(x);
          const z = (shelf ? shelfNose(x) : startZ(x)) + (r(1) - 0.45) * 0.28;
          const end = Math.sqrt(2 * (top - surfaceY + 0.21) / gravity);
          const birth = end * ((shelf ? 0.38 : 0.42) + 0.13 * r(2));
          const phase = part + 0.008 * k + (r(3) - 0.5) * 0.012;
          const radius = (0.017 + 0.051 * Math.pow(r(4), 1.36))
            * (0.65 + source.body * 0.37) * (k === 0 ? 1.06 : 0.87);
          const boost = k === 0 ? 1 : 0.80;
          clots.push({
            depth: z + source.speed * (birth + end) * 0.5 + outZ * 0.45,
            emission: [x, top, z, birth],
            orbit: [vx, source.speed + (r(5) - 0.5) * 0.35, end, phase],
            shear: [out + (r(6) - 0.5) * 0.42, outZ + (r(7) - 0.5) * 0.36,
              radius, 2.93 + 3.03 * r(8)],
            appearance: [r(9) * 29, energy + 0.13 * (r(10) - 0.5),
              (0.30 + r(11) * 0.34) * boost * (1 - 0.47 * margin), r(12)],
          });
        }
      }
    }
  }
  clots.sort((a, b) => a.depth - b.depth);
  const geometry = particleQuads();
  for (const name of ['emission', 'orbit', 'shear', 'appearance']) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(
      new Float32Array(clots.flatMap(clot => clot[name])), 4));
  }
  geometry.instanceCount = clots.length;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.4, 8.5, -110), 11);
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      ${turbulence}
      attribute vec4 emission, orbit, shear, appearance;
      varying vec2 vLocal;
      varying vec4 vPacket;
      void main() {
        float life = orbit.z - emission.w;
        float cycle = seconds / life + orbit.w;
        float age = fract(cycle);
        float tau = emission.w + age * life;
        float detached = max(0., tau - emission.w * 0.88);
        vec3 event = field(vec3(appearance.x + 4.1, floor(cycle), 3.8)) - 0.5;
        vec3 p = emission.xyz;
        p.xz += orbit.xy * tau + (shear.xy + event.xy * 0.81) * detached;
        p.y -= 4.905 * tau * tau;
        p += event * vec3(0.19, 0.24, 0.23);
        vec3 velocity = vec3(orbit.x + shear.x, -9.81 * tau, orbit.y + shear.y);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        vec2 direction = normalize((mat3(modelViewMatrix) * velocity).xy);
        float skew = (appearance.w - 0.5) * (0.09 + 0.20 * age);
        direction = mat2(cos(skew), sin(skew), -sin(skew), cos(skew)) * direction;
        vec2 across = vec2(direction.y, -direction.x);
        float radius = shear.z * (0.88 + 0.23 * age);
        // Detached water breaks into progressively shorter elements. The
        // remaining elongation is the distance travelled during a short shutter.
        float stretch = radius * shear.w * (1.43 - 0.46 * age) + 0.0038 * length(velocity);
        eye.xy += across * position.x * radius + direction * position.y * stretch;
        vLocal = position.xy;
        vPacket = vec4(appearance.x + event.x, appearance.y, appearance.z
          * smoothstep(0., 0.16, age), age * 1.71 + appearance.w);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      ${turbulence}
      varying vec2 vLocal;
      varying vec4 vPacket;
      void main() {
        vec2 uv = vLocal;
        vec3 clump = field(vec3(uv * vec2(1.68, 2.73) + vPacket.x, vPacket.w));
        vec3 grain = field(vec3(uv * vec2(4.6, 1.8) + clump.rb * 0.73 + vPacket.x, vPacket.w + 5.1));
        vec3 fleck = field(vec3(uv * vec2(6.7, 5.4) + grain.rb + vPacket.x, vPacket.w + 2.9));
        float axis = uv.x + (clump.r - 0.5) * 0.45 + uv.y * (grain.b - 0.5) * 0.34;
        float cap = abs(uv.y + (clump.b - 0.5) * 0.13);
        float taper = 0.25 + 0.65 * pow(max(0.0, 1.0 - cap), 0.45);
        float strand = abs(axis) / max(0.09, taper * (0.67 + 0.68 * clump.g));
        float softness = clamp(fwidth(strand) * 0.51, 0.09, 0.47);
        float outline = (1. - smoothstep(0.55 - softness, 1.02 + softness, strand))
          * (1. - smoothstep(0.61, 1.01, cap));
        float pores = smoothstep(0.22, 0.71, 0.44 * clump.g + 0.32 * grain.r + 0.24 * fleck.b);
        float opacity = outline * vPacket.z * (0.19 + 0.81 * pores);
        if (opacity < 0.008) discard;
        float shine = smoothstep(0.47, 0.80, 0.49 * grain.g + 0.33 * grain.r + 0.18 * fleck.b);
        vec3 color = mix(vec3(0.23, 0.32, 0.33), vec3(0.80, 0.89, 0.85),
          0.17 + 0.35 * vPacket.y + 0.31 * clump.b + 0.15 * pores);
        color += vec3(0.32, 0.34, 0.31) * shine * (0.54 + 0.40 * vPacket.y);
        gl_FragColor = vec4(color*openLight, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Disintegrating chutes below the lip';
  mesh.renderOrder = 5.5;
  return mesh;
}

// Airborne packets tear from the free edges and burst outward where the
// smaller chute hits the shelf. Each follows its own ballistic arc.
function airborneWater(uniforms) {
  const geometry = particleQuads();
  const origins = [], throws = [], droplets = [];
  const count = 510;
  for (let i = 0; i < count; i++) {
    const r = salt => hash2(i + 751, salt + 415);
    let x, y, z, vx, vy, vz;
    if (i < 195) {
      x = 2.52 + (r(0) + r(1)) * 0.65;
      z = shelfNose(x) - 0.22 - 0.46 * r(2);
      y = shelfTop(x) + 0.055;
      const angle = (r(3) - 0.53) * Math.PI * 1.47;
      const speed = 0.8 + 2.5 * r(4);
      vx = Math.sin(angle) * speed;
      vy = 0.55 + Math.pow(r(5), 1.7) * 3.07;
      vz = Math.cos(angle) * speed;
    } else {
      const left = r(1) < 0.46;
      const side = left ? -1 : 1;
      const source = left ? -1.42 + 0.55 * r(2) : 1.43 - 0.55 * r(2);
      const drop = 0.09 + 0.76 * r(0);
      const secondsFallen = Math.sqrt(2 * drop * (crown(source) - surfaceY) / gravity);
      x = source + 0.18 * drop - 0.055 * 4 * drop * (1 - drop);
      z = startZ(source) + launchSpeed * secondsFallen + (r(3) - 0.43) * 0.42;
      y = crown(source) - drop * (crown(source) - surfaceY);
      vx = side * (0.18 + r(4) * 1.35);
      vy = -gravity * secondsFallen * (0.49 + r(5) * 0.43);
      vz = 0.51 + r(6) * 1.41;
    }
    const untilPool = (vy + Math.sqrt(vy * vy + 2 * gravity * (y - surfaceY))) / gravity;
    const duration = Math.min(untilPool, 0.20 + r(7) * (i < 195 ? 0.88 : 0.67));
    origins.push(x, y, z, r(8));
    throws.push(vx, vy, vz, duration);
    droplets.push(0.013 + Math.pow(r(9), 2.0) * 0.055, r(10) * 26.9,
      0.15 + 0.34 * r(11), 0.32 + 0.61 * r(12));
  }
  geometry.setAttribute('emission', new THREE.InstancedBufferAttribute(new Float32Array(origins), 4));
  geometry.setAttribute('ballistic', new THREE.InstancedBufferAttribute(new Float32Array(throws), 4));
  geometry.setAttribute('packet', new THREE.InstancedBufferAttribute(new Float32Array(droplets), 4));
  geometry.instanceCount = count;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.4, 9.6, -110), 12.4);
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      ${turbulence}
      attribute vec4 emission, ballistic, packet;
      varying vec2 vLocal;
      varying vec4 vPacket;
      void main() {
        float cycle = seconds / ballistic.w + emission.w;
        float age = fract(cycle), dt = age * ballistic.w;
        vec3 jitter = field(vec3(packet.y + floor(cycle), emission.x * 1.7, 3.78)) - 0.5;
        vec3 v = ballistic.xyz + jitter * vec3(0.52, 0.48, 0.50);
        vec3 p = emission.xyz + jitter * vec3(0.19, 0.12, 0.14) + v * dt;
        p.y -= 4.905 * dt * dt;
        vec4 eye = modelViewMatrix * vec4(p, 1.0);
        vec2 motion = (mat3(modelViewMatrix) * (v - vec3(0., 9.81 * dt, 0.))).xy;
        vec2 along = normalize(motion + vec2(0.0001));
        vec2 across = vec2(along.y, -along.x);
        float radius = packet.x * (0.71 + 0.76 * age);
        eye.xy += radius * position.x * across
          + (radius * 0.91 + min(0.44, length(motion) * 0.012)) * position.y * along;
        vLocal = position.xy;
        vPacket = vec4(packet.y, packet.z * smoothstep(0., 0.12, age)
          * (1.0 - smoothstep(0.64, 1.0, age)), packet.w, age);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      ${turbulence}
      varying vec2 vLocal;
      varying vec4 vPacket;
      void main() {
        vec3 cells = field(vec3(vLocal * vec2(2.9, 4.2) + vPacket.x, vPacket.w + vPacket.x));
        float edge = length(vLocal * vec2(1., 1.04)) + (cells.r - 0.5) * 0.48;
        float alpha = (1.0 - smoothstep(0.24, 0.98, edge)) * vPacket.y
          * smoothstep(0.14, 0.81, cells.b);
        if (alpha < 0.014) discard;
        vec3 color = mix(vec3(0.54, 0.66, 0.66), vec3(1.33, 1.42, 1.35),
          0.67 * vPacket.z + 0.33 * cells.g);
        gl_FragColor = vec4(color*openLight, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Spindrift at the projecting bed and sheared edges';
  mesh.renderOrder = 6;
  return mesh;
}

export function buildWaterfall(scene,openLight={value:new THREE.Vector3(1,1,1)}) {
  const group = new THREE.Group();
  group.name = 'Water spilling over the escarpment';
  group.userData.poolReflection = true;
  const uniforms = { flowNoise: { value: turbulenceVolume() }, seconds: { value: 0 },openLight };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, forceSinglePass: true,
  });
  group.add(channelRock(scene));
  for (const [index, courses] of [
    streams.filter(c => c.mode === 0),
    streams.filter(c => c.mode > 0),
  ].entries()) {
    const mesh = new THREE.Mesh(waterGeometry(courses), material);
    mesh.name = index ? 'Detached veils and falling filaments' : 'Overhanging lip and main cataract';
    mesh.renderOrder = 4 + index;
    group.add(mesh);
  }
  group.add(brokenCataract(uniforms), airborneWater(uniforms));
  scene.add(group);
  const impact = { x: centerX, y: surfaceY, z: landingZ(centerX) };
  return {
    group, impact, impactHalfWidth: 3.0,
    update(t, camera) { uniforms.seconds.value = t; },
  };
}
