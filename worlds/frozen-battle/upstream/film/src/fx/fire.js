// Explosions as ray-marched volumes: rolling billows of soot around incandescent gas,
// self-shadowed toward the sun and lit from inside. Pure function of the battle clock.
import * as THREE from 'three';
import { rng, noise3D } from '../gfx/noise.js';
import { makeTrails } from './trails.js';
import { LOOK } from '../sky/sky.js';
import { GUNNERY_FIRES } from '../gunnery.js';

// c centre, t ignition, R radius, drift velocity, light: casts light on the ships
export const EXPLOSIONS = [
  // the kill
  { c: [7, 8, 17], t: 10.0, R: 9.5, drift: [0.8, 1.5, 2.2], light: 1 },
  { c: [1, 8, -5], t: 10.1, R: 11.5, drift: [0.5, 5, 0.6], light: 1 },
  { c: [20, 1, 2], t: 10.3, R: 7, drift: [4, 0, 0], light: 1 },
  { c: [-11, -5, -11], t: 10.45, R: 6.5, drift: [-1.5, -1, -2], light: 1 },
  { c: [2, -2, 1], t: 10.05, R: 7.5, drift: [0, -0.5, 0], light: 1 },
  { c: [11, 17, -13], t: 10.75, R: 5.5, drift: [1, 3, -2] },
  // pockets to fly between
  { c: [24, -9, 20], t: 10.55, R: 2.8, drift: [3, -2, 3] }, { c: [-13, -11, 9], t: 10.7, R: 3.2, drift: [-2, -3, 2] },
  { c: [15, -4, -17], t: 10.4, R: 3.4, drift: [3, 0, -4] }, { c: [-14, 7, 24], t: 10.5, R: 2.4, drift: [-4, 1, 5] },
  { c: [19, 15, 15], t: 10.8, R: 2.8, drift: [4, 3, 3] }, { c: [-6, -13, -22], t: 10.65, R: 2.2, drift: [-1, -3, -4] },
  { c: [46, 7, 6], t: 11.05, R: 5.5, drift: [5, 0, 0] },
  { c: [30.6, 13.8, 43], t: 10.9, R: 1.9, drift: [0, 0, 0] },
  // after time restarts
  { c: [-46, 10, 8], t: 11.9, R: 14, drift: [-3, 1, 0], light: 1 },
  { c: [52, 0, -4], t: 12.7, R: 16, drift: [6, 0, 0], light: 1 },
  { c: [-70, 1, 0], t: 13.3, R: 30, drift: [-4, 0, 0], light: 1 },
  { c: [0, 4, 0], t: 13.6, R: 46, drift: [0, 1, 0], light: 1, trails: 90, core: 1, broad: 1 },
  { c: [40, 16, 11], t: 13.72, R: 24, drift: [19, 7, 5], trails: 34, heat: 0.74, broad: 1 }, { c: [-36, -13, -16], t: 13.8, R: 28, drift: [-17, -7, -7], trails: 34, heat: 0.7, broad: 1 },
  { c: [12, 36, -20], t: 13.95, R: 20, drift: [5, 19, -9], trails: 30, heat: 0.74, broad: 1 }, { c: [-21, 23, 34], t: 14.08, R: 18, drift: [-9, 13, 15], trails: 26, heat: 0.7, broad: 1 },
  { c: [32, -28, -9], t: 14.2, R: 17, drift: [13, -16, -4], trails: 26, heat: 0.66, broad: 1 }, { c: [-60, 8, 13], t: 14.32, R: 15, drift: [-17, 4, 4], trails: 22, heat: 0.66, broad: 1 },
  { c: [66, -2, 17], t: 14.55, R: 18, drift: [18, 0, 7], trails: 22, heat: 0.7, broad: 1 },
  { c: [4, 2, 2], t: 14.45, R: 56, drift: [0, 1, 0], light: 1, trails: 60, core: 0.7, broad: 1 },
  // elsewhere in the fight
  { c: [310, 46, -505], t: 2.2, R: 17 }, { c: [195, -32, -215], t: 4.4, R: 12 }, { c: [-415, 66, -590], t: 6.1, R: 22 },
  { c: [-322, 24, -55], t: 8.3, R: 10 }, { c: [415, 94, 65], t: 0.8, R: 18 }, { c: [70, -40, -790], t: 12.8, R: 26 },
  { c: [46, 32, -88], t: 1.6, R: 7 }, { c: [-64, -20, 62], t: 5.2, R: 5 }, { c: [94, 22, 36], t: 3.1, R: 4 },
  { c: [-96, 34, -40], t: 7.4, R: 6 }, { c: [130, -8, -130], t: 9.1, R: 9 }, { c: [-160, 10, 90], t: 15.1, R: 8 },
  // what the flagship's own guns do (added at the end so the fires above keep their shapes)
  ...GUNNERY_FIRES,
];

const FRAG = /* glsl */ `
  uniform highp sampler3D uNoise; uniform highp sampler2D uDepth;
  uniform vec2 uVolRes; uniform float uNear, uFar, uSteps, uJitter;
  uniform vec3 uForward, uSun, uSunColor, uC, uAxis;
  uniform float uR, uAge, uSeed, uHeat, uDens, uSquash, uFreq, uSoot, uCore, uBroad, uRim;
  uniform vec2 uDetail;      // how much of the two finest octaves this view can resolve
  varying vec3 vW;

  float billow(vec3 p) { return textureLod(uNoise, p, 0.0).g; }

  // density in x, temperature in y
  vec2 field(vec3 p, bool fine, float near) {
    p += uAxis * (dot(p, uAxis) * uSquash);          // squashed or drawn out along its own axis
    float r = length(p);
    if (r > 1.0) return vec2(0.0);
    vec3 dir = p / max(r, 1e-3);
    float roll = min(uAge, 5.0);
    vec3 q = p * 0.47 * uFreq + uSeed - dir * roll * 0.035;
    vec3 warp = vec3(textureLod(uNoise, q * 0.9, 0.0).r, textureLod(uNoise, q * 0.9 + 0.43, 0.0).b, textureLod(uNoise, q * 0.9 + 0.71, 0.0).r) - 0.5;
    q += warp * 0.11;        // any stronger and the folds smear into curtains
    // ejecta fingers: how far the cloud reaches depends on direction
    float lobeA = billow(dir * 0.42 + uSeed * 1.7);
    float lobeB = billow(dir * 1.15 + uSeed * 3.1);
    float reach = clamp(0.62 + (lobeA - 0.62) * 1.8 + (lobeB - 0.62) * 1.0, 0.26, 0.98);
    float big = billow(q * 0.75);
    float mid = billow(q * 1.9 + 0.2 - dir * roll * 0.02);
    float small = fine ? mix(0.62, billow(q * 4.4 + 0.6), uDetail.x) : 0.62;
    float tiny = fine ? mix(0.62, billow(q * 9.7 + 0.15), uDetail.y) : 0.62;
    float inner = 1.0 - r / reach;
    // close to the lens the fine folds carry the picture, so give them more say
    float grit = 0.0;
    if (fine && near > 0.01) grit = (billow(q * 21.0 + 0.5) - 0.62) * near;
    float shape = inner * 0.85 + (big - 0.66) * 2.6 + (mid - 0.63) * 1.5 + (small - 0.62) * (0.62 + 0.5 * near) + (tiny - 0.62) * (0.24 + 0.4 * near) + grit * 0.35;
    float dens = smoothstep(0.0, 0.14 + uAge * 0.07, shape);   // old smoke goes soft
    // skimmed by the lens, the bounding ball's own outline showed as a straight edge: fray it there
    float edge = r + ((big - 0.66) * 0.9 + (mid - 0.63) * 0.5) * uRim;
    dens *= smoothstep(1.0, 0.82 - 0.4 * uRim, edge) * mix(1.0, smoothstep(1.0, 0.86, r), uRim);
    // flame shows in the folds between billows and deep inside; soot rides the crests
    float fold = (0.63 - mid) * 2.4 + (0.62 - small) * 0.9 + (0.62 - tiny) * 0.35 + (0.66 - big) * 0.7;
    float vein = textureLod(uNoise, q * 1.45 + 0.8, 0.0).b - 0.5;
    float temp = uHeat * (0.42 + inner * 0.74) + fold * 0.9 + vein * 1.4 + grit * 0.8 - uSoot * 0.17 - (1.0 - uHeat) * 0.15;
    // a blast seen whole reads by its big shapes: hot deep inside, dark at the rim, no peppering
    if (uBroad > 0.5) temp = uHeat * (0.34 + inner * 1.5) + (0.66 - big) * 1.9 + (0.63 - mid) * 0.9 + (0.62 - small) * 0.35 + vein * 0.35 - uSoot * 0.1;
    return vec2(dens, clamp(temp, 0.0, 1.0));
  }

  vec3 blackbody(float t) {
    vec3 c = mix(vec3(0.16, 0.006, 0.0), vec3(0.8, 0.07, 0.002), smoothstep(0.12, 0.42, t));
    c = mix(c, vec3(1.0, 0.24, 0.012), smoothstep(0.42, 0.66, t));
    c = mix(c, vec3(1.0, 0.5, 0.075), smoothstep(0.66, 0.86, t));
    c = mix(c, vec3(1.0, 0.82, 0.5), smoothstep(0.88, 1.0, t));
    float t2 = t * t;
    return c * t2 * (0.7 + 3.6 * t2 * t2 * t2 * t2);
  }

  void main() {
    vec3 ro = (cameraPosition - uC) / uR;
    vec3 rd = normalize(vW - cameraPosition);
    float b = dot(ro, rd), c = dot(ro, ro) - 1.0, h = b * b - c;
    if (h < 0.0) discard;
    h = sqrt(h);
    float t0 = max(-b - h, 0.0), t1 = -b + h;
    float d = texture(uDepth, gl_FragCoord.xy / uVolRes).r;
    if (d < 0.9999999) {
      float viewZ = (uNear * uFar) / ((uFar - uNear) * d - uFar);
      t1 = min(t1, (-viewZ / dot(rd, uForward)) / uR);
    }
    if (t1 <= t0) discard;
    float dt = 2.0 / uSteps;
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uJitter * 7.0);
    float t = t0 + dt * jit;
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 140; i++) {
      if (t > t1 || acc.a > 0.985) break;
      vec3 p = ro + rd * t;
      // the white heart of the biggest blasts
      if (uCore > 0.001) acc.rgb += (1.0 - acc.a) * uCore * vec3(30.0, 19.0, 9.0) * exp(-dot(p, p) * 22.0) * dt;
      float near = 1.0 - smoothstep(15.0, 70.0, t * uR);
      vec2 f = field(p, true, near);
      if (f.x > 0.004) {
        // thin the gas right in front of the lens, so flying past a fireball never whites the frame out
        float a = 1.0 - exp(-f.x * dt * uDens * 17.0 * (1.0 - 0.42 * uBroad) * smoothstep(2.0, 13.0, t * uR));
        float shade = field(p + uSun * 0.035, false, 0.0).x * 0.9 + field(p + uSun * 0.1, false, 0.0).x * 1.2 + field(p + uSun * 0.24, false, 0.0).x * 1.5;
        float lit = exp(-shade * 1.25);
        vec3 smoke = vec3(0.0045, 0.0045, 0.0055) * (0.6 + 0.4 * p.y) + uSunColor * vec3(0.125, 0.1, 0.085) * lit * lit * mix(1.35, 0.55, uSoot);
        // soot picks up the glow of the core
        float core = 1.0 - smoothstep(0.05, 0.7, length(p));
        smoke += vec3(0.3, 0.045, 0.004) * uHeat * core * (1.0 - 0.7 * f.x);
        vec3 fire = blackbody(f.y) * (0.25 + 0.75 * uHeat) * (1.0 + 0.7 * uBroad);
        acc.rgb += (1.0 - acc.a) * a * (smoke * (1.0 - smoothstep(0.4, 0.72, f.y)) + fire);
        acc.a += (1.0 - acc.a) * a;
      }
      t += dt;
    }
    gl_FragColor = acc;
  }
`;

export function makeFire(volumes, shared) {
  const geo = new THREE.BoxGeometry(2, 2, 2);
  const r = rng(733);
  const booms = EXPLOSIONS.map((e, i) => {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uNoise: { value: noise3D() }, uDepth: shared.uDepth, uVolRes: shared.uVolRes, uNear: shared.uNear, uFar: shared.uFar,
        uForward: shared.uForward, uSteps: shared.uSteps, uJitter: shared.uJitter,
        uSun: { value: LOOK.sunDir }, uSunColor: { value: LOOK.sunColor },
        uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uAge: { value: 0 }, uSeed: { value: (i * 0.371) % 1 }, uHeat: { value: 1 }, uDens: { value: 1 }, uCore: { value: 0 }, uBroad: { value: e.broad ?? 0 }, uRim: { value: 0 }, uDetail: { value: new THREE.Vector2(1, 1) },
        // no two alike: grain, stretch and how much soot they carry
        uFreq: { value: 0.85 + r() * 0.55 }, uSoot: { value: r() },
        uAxis: { value: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() }, uSquash: { value: -0.3 + r() * 0.85 },
      },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FRAG,
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    volumes.add(mesh);
    const trails = makeTrails(e, i, shared);
    if (trails) volumes.add(trails.mesh);
    return { ...e, heat0: e.heat, mesh, trails, pos: new THREE.Vector3(), age: -1, radius: 0, heat: 0 };
  });

  // lights that follow the brightest fires
  const lamps = Array.from({ length: 5 }, () => new THREE.PointLight(new THREE.Color(1.0, 0.48, 0.17), 0, 0, 2));
  const drift = new THREE.Vector3();

  function update(tau) {
    for (const b of booms) {
      const age = tau - b.t;
      b.age = age;
      const on = age > 0.01 && age < (b.life ?? (b.light ? 11 : 6));
      b.mesh.visible = on;
      b.trails?.update(tau);
      if (!on) { b.heat = 0; continue; }
      b.radius = b.R * 1.3 * (1 - Math.exp(-age * 3.0)) * (1 + age * 0.09) + 0.2;
      b.heat = (b.heat0 ?? 1) * Math.min(1, 1.35 * Math.exp(-age * 0.24));
      b.pos.set(...b.c);
      if (b.drift) b.pos.addScaledVector(drift.set(...b.drift), age);
      b.mesh.position.copy(b.pos);
      b.mesh.scale.setScalar(b.radius);
      const u = b.mesh.material.uniforms;
      u.uC.value.copy(b.pos); u.uR.value = b.radius; u.uAge.value = age;
      u.uHeat.value = b.heat;
      u.uCore.value = (b.core ?? 0) * Math.min(1, age * 14) * Math.exp(-age * 1.1);
      // old fire thins into wisps, far faster away from the wreck
      u.uDens.value = Math.exp(-Math.max(0, age - 1.2) * (b.fade ?? (b.light ? 0.34 : 0.75)));
    }
    const lit = booms.filter((b) => b.light && b.heat > 0)
      .map((b) => ({ b, i: b.R * b.R * b.heat * Math.exp(-b.age * 0.3) * Math.min(1, b.age * 8) }))
      .sort((x, y) => y.i - x.i);
    lamps.forEach((l, i) => {
      const e = lit[i];
      l.intensity = e ? e.i * 2.5 : 0;
      if (e) l.position.copy(e.b.pos);
    });
  }

  // far to near, from the camera in use for this sample; a small fireball on screen drops detail it cannot show
  function sort(camera) {
    for (const b of booms) {
      const order = -b.pos.distanceTo(camera.position);
      b.mesh.renderOrder = order;
      b.mesh.material.uniforms.uRim.value = 1 - THREE.MathUtils.smoothstep(-order / b.radius, 1.2, 1.8);
      const across = (2 * b.radius) / (Math.max(-order, 1) * shared.uPixel.value);
      b.mesh.material.uniforms.uDetail.value.set(THREE.MathUtils.smoothstep(across, 80, 420), THREE.MathUtils.smoothstep(across, 200, 900));
      if (b.trails) b.trails.mesh.renderOrder = order + 0.001;
    }
  }

  return { update, sort, lamps, booms };
}
