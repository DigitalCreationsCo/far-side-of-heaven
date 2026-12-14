// What a blast throws out: streamers of burning metal dragging smoke. Each is a ribbon along the
// ballistic path of one fragment, drawn in the same pass as the fireballs so smoke can hide smoke.
import * as THREE from 'three';
import { rng, noise3D } from '../gfx/noise.js';
import { LOOK } from '../sky/sky.js';

const SEG = 20, DRAG = 0.55;

const VERT = /* glsl */ `
  attribute vec3 aC, aV; attribute vec4 aT;    // start time, width, seed, heat
  uniform float uTau; uniform vec3 uSun;
  varying float vS, vAcross, vAge, vSeed, vHeat, vAlong, vViewZ, vShade;
  vec3 at(float a) { return aC + aV * (1.0 - exp(-${DRAG.toFixed(2)} * a)) / ${DRAG.toFixed(2)}; }
  void main() {
    float age = uTau - aT.x;
    if (age <= 0.0 || age > 7.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float s = position.x;                      // 0 oldest smoke, 1 the fragment itself
    float born = max(0.0, age - 2.2);
    float a = mix(born, age, s);
    vec3 p = at(a);
    vec3 dir = normalize(at(a + 0.02) - at(max(a - 0.02, 0.0)));
    vec3 side = normalize(cross(dir, cameraPosition - p));
    float old = age - a;
    float w = aT.y * (0.5 + 2.6 * sqrt(old)) * (0.35 + 0.65 * smoothstep(0.0, 0.18, a));
    w *= 1.0 - 0.8 * smoothstep(0.93, 1.0, s);
    p += side * position.y * w;
    vS = s; vAcross = position.y * 2.0; vAge = age; vSeed = aT.z; vHeat = aT.w; vAlong = a * length(aV);
    vShade = 0.5 + 0.5 * dot(side * sign(position.y), uSun);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vViewZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform highp sampler3D uNoise; uniform highp sampler2D uDepth;
  uniform vec2 uVolRes; uniform float uNear, uFar; uniform vec3 uSunColor;
  varying float vS, vAcross, vAge, vSeed, vHeat, vAlong, vViewZ, vShade;
  void main() {
    float d = texture(uDepth, gl_FragCoord.xy / uVolRes).r;
    if (d < 0.9999999 && -(uNear * uFar) / ((uFar - uNear) * d - uFar) < vViewZ) discard;
    vec3 q = vec3(vAlong * 0.11, vAcross * 0.21 + vSeed * 7.0, vSeed);
    float puff = textureLod(uNoise, q, 0.0).g, fine = textureLod(uNoise, q * 3.1 + 0.4, 0.0).g;
    float edge = 1.0 - abs(vAcross) - (0.66 - puff) * 2.3 - (0.62 - fine) * 1.0;
    float a = smoothstep(0.0, 0.55, edge) * smoothstep(0.0, 0.45, vS) * 0.72;
    a *= exp(-max(vAge - 1.0, 0.0) * 0.45) * smoothstep(1.0, 4.0, vViewZ);
    if (a < 0.003) discard;
    vec3 smoke = vec3(0.009, 0.008, 0.008) + uSunColor * vec3(0.23, 0.19, 0.16) * pow(vShade, 2.0) * (0.3 + 1.2 * fine);
    // the head of the streamer still burns
    float burn = pow(vS, 11.0) * vHeat * exp(-vAge * 0.55) * smoothstep(0.45, 0.75, fine + 0.25 * vS) * smoothstep(0.7, 0.2, abs(vAcross));
    vec3 fire = mix(vec3(1.0, 0.4, 0.04), vec3(1.0, 0.82, 0.45), smoothstep(0.3, 0.9, burn)) * burn * 7.0;
    gl_FragColor = vec4(smoke * a + fire * a, a);
  }
`;

// one set of streamers for an explosion, or null for the ones too small or far to need them
export function makeTrails(e, index, shared) {
  const n = e.trails ?? (e.light ? Math.round(e.R * 2.6) : e.R >= 5 && e.R < 14 ? 8 : 0);
  if (!n) return null;
  const r = rng(9000 + index * 17);
  const C = new Float32Array(n * 3), Vl = new Float32Array(n * 3), T = new Float32Array(n * 4);
  const jets = Array.from({ length: 7 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  const d = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    if (r() < 0.55) d.multiplyScalar(0.35).add(jets[Math.floor(r() * jets.length)]).normalize();
    const speed = e.R * (1.0 + r() * r() * 2.4);
    C.set(e.c.map((v) => v + (r() - 0.5) * e.R * 0.35), i * 3);
    Vl.set([d.x * speed, d.y * speed, d.z * speed], i * 3);
    T.set([e.t + r() * 0.18, e.R * (0.03 + r() * r() * 0.13), r(), r() < 0.55 ? 0.4 + r() * 0.6 : 0], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  const pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    pos.push(i / SEG, -0.5, 0, i / SEG, 0.5, 0);
    if (i < SEG) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3));
  g.setAttribute('aV', new THREE.InstancedBufferAttribute(Vl, 3));
  g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 4));
  g.instanceCount = n;
  const uTau = { value: 0 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: {
      uTau, uNoise: { value: noise3D() }, uDepth: shared.uDepth, uVolRes: shared.uVolRes, uNear: shared.uNear, uFar: shared.uFar,
      uSun: { value: LOOK.sunDir }, uSunColor: { value: LOOK.sunColor },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false;
  return { mesh, update: (tau) => { uTau.value = tau; mesh.visible = tau > e.t && tau - e.t < 7; } };
}
