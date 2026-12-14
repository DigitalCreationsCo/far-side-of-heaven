// The sky: gas giant, rings, atmosphere, stars, galactic band and sun, all in one pass.
// The planet's cloud decks are baked once into a cube map; the ring profile into a mipmapped strip.
import * as THREE from 'three';
import { rng, noise3D } from '../gfx/noise.js';

export const LOOK = {
  sunDir: new THREE.Vector3(-0.62, 0.42, 0.66).normalize(),
  sunColor: new THREE.Color(1.0, 0.95, 0.88),
  sunPower: 4.2,
  planet: { center: new THREE.Vector3(-7200, -5200, -15500), radius: 6200, axis: new THREE.Vector3(0.18, 1, 0.34).normalize() },
  skyAmbient: new THREE.Color(0.06, 0.08, 0.12),
  bounce: new THREE.Color(0.55, 0.4, 0.26),
  bouncePower: 0.6,
  envPower: 0.6,
};

const RING_IN = 1.24, RING_OUT = 2.36;

function ringTexture() {
  const N = 4096, data = new Uint8Array(N * 4);
  const r = rng(17);
  const lattice = (n) => Float32Array.from({ length: n + 2 }, () => r());
  const bands = [[30, lattice(30)], [110, lattice(110)], [420, lattice(420)], [1500, lattice(1500)]];
  const tint = lattice(40), tint2 = lattice(170);
  const at = (l, n, u) => { const x = u * n, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return l[i] + (l[i + 1] - l[i]) * s; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), rr = RING_IN + u * (RING_OUT - RING_IN);
    let d = 0.25 + 0.9 * at(bands[0][1], 30, u);
    d *= 0.4 + 1.2 * at(bands[1][1], 110, u);
    d *= 0.65 + 0.7 * at(bands[2][1], 420, u);
    d *= 0.7 + 0.6 * at(bands[3][1], 1500, u);
    d *= ss(1.24, 1.37, rr) * (1 - ss(2.25, 2.36, rr));
    d *= 1 - 0.95 * ss(1.925, 1.942, rr) * (1 - ss(1.993, 2.012, rr));
    d *= 1 - 0.8 * ss(2.188, 2.198, rr) * (1 - ss(2.214, 2.224, rr));
    d *= 1 - 0.7 * ss(1.52, 1.526, rr) * (1 - ss(1.534, 1.54, rr));
    const mixA = at(tint, 40, u), mixB = at(tint2, 170, u);
    data[i * 4] = Math.round(255 * Math.min(1, 0.42 + 0.46 * mixA + 0.1 * mixB));
    data[i * 4 + 1] = Math.round(255 * Math.min(1, 0.33 + 0.46 * mixA + 0.08 * mixB));
    data[i * 4 + 2] = Math.round(255 * Math.min(1, 0.26 + 0.4 * mixA + 0.07 * mixB));
    data[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, d)));
  }
  const tex = new THREE.DataTexture(data, N, 1);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// cloud decks of the giant, in planet space with +y the spin axis
function bakePlanet(renderer, size) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: noise3D() } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform highp sampler3D uNoise; varying vec3 vD;
      float n(vec3 p) { return textureLod(uNoise, p, 0.0).r; }
      float m(vec3 p) { return textureLod(uNoise, p, 0.0).b; }
      float fbm(vec3 p) { return n(p) * 0.55 + m(p * 2.7 + 0.3) * 0.28 + n(p * 7.1 + 0.7) * 0.17; }
      vec3 swirl(vec3 p, vec3 c, float radius, float turns, out float inside) {
        vec3 d = p - c; d.y *= 1.9;
        float l = length(d) / radius;
        inside = smoothstep(1.0, 0.55, l);
        float a = turns * exp(-l * l * 1.4);
        float s = sin(a), co = cos(a);
        vec3 axis = normalize(c), q = p - c;
        vec3 rot = q * co + cross(axis, q) * s + axis * dot(axis, q) * (1.0 - co);
        return l < 2.2 ? normalize(c + rot) : p;
      }
      void main() {
        vec3 p = normalize(vD);
        float s1, s2, s3;
        p = swirl(p, normalize(vec3(0.35, -0.34, 0.87)), 0.2, 5.5, s1);
        p = swirl(p, normalize(vec3(-0.7, 0.28, 0.65)), 0.09, -4.0, s2);
        p = swirl(p, normalize(vec3(0.82, 0.12, 0.55)), 0.06, 4.0, s3);
        // a chain of small ovals strung along two latitudes
        float chain = 0.0;
        for (int i = 0; i < 14; i++) {
          float fi = float(i), lat = i < 8 ? 0.47 : -0.58;
          float lon = fi * (i < 8 ? 0.55 : 0.8) + 0.35 * sin(fi * 5.1);
          float sk;
          p = swirl(p, normalize(vec3(cos(lon) * sqrt(1.0 - lat * lat), lat + 0.02 * sin(fi * 9.0), sin(lon) * sqrt(1.0 - lat * lat))), 0.028 + 0.012 * fract(fi * 0.37), i < 8 ? 4.5 : -4.0, sk);
          chain = max(chain, sk);
        }
        // zonal flow: stretched along latitude, folded where bands shear
        vec3 stretch = vec3(1.0, 3.2, 1.0);
        vec3 w = vec3(fbm(p * stretch * 0.9), fbm(p * stretch * 0.9 + 0.37), fbm(p * stretch * 0.9 + 0.71)) - 0.5;
        vec3 w2 = vec3(fbm(p * stretch * 2.6 + w * 0.9), fbm(p * stretch * 2.6 + w * 0.9 + 0.5), fbm(p * stretch * 2.6 + w * 0.9 + 0.2)) - 0.5;
        float shear = 0.45 + 0.9 * smoothstep(0.35, 0.7, n(vec3(0.2, p.y * 1.7, 0.6)));
        // eddies curling off the band edges
        vec3 w3 = vec3(fbm(p * stretch * 6.5 + w2 * 2.0), fbm(p * stretch * 6.5 + w2 * 2.0 + 0.31), fbm(p * stretch * 6.5 + w2 * 2.0 + 0.62)) - 0.5;
        float y = p.y + (w.y * 0.085 + w2.y * 0.045 * shear + w3.y * 0.022 * shear * shear);
        float b1 = n(vec3(0.13, y * 0.85, 0.41));
        float b2 = m(vec3(0.57, y * 2.3, 0.19));
        float b3 = n(vec3(0.83, y * 5.9, 0.77));
        float b4 = m(vec3(0.33, y * 13.0, 0.55));
        vec3 col = mix(vec3(0.34, 0.17, 0.09), vec3(0.76, 0.59, 0.39), smoothstep(0.28, 0.68, b1));
        col = mix(col, vec3(0.9, 0.83, 0.69), smoothstep(0.52, 0.78, b2) * 0.8);
        col = mix(col, vec3(0.43, 0.2, 0.11), smoothstep(0.56, 0.8, b3) * 0.6);
        col = mix(col, vec3(0.96, 0.92, 0.84), smoothstep(0.64, 0.82, b4) * 0.35);
        col = mix(col, vec3(0.2, 0.13, 0.1), smoothstep(0.38, 0.2, b4) * 0.3);
        float b5 = n(vec3(0.51, y * 31.0, 0.27));
        col *= 0.88 + 0.26 * smoothstep(0.3, 0.7, b5);
        float fine = fbm(p * stretch * 6.0 + w2 * 2.4);
        col *= 0.72 + 0.56 * fine;
        float finer = fbm(p * stretch * 19.0 + w3 * 4.0);
        col *= 0.84 + 0.32 * finer;
        float wisp = smoothstep(0.55, 0.8, fbm(p * vec3(3.0, 14.0, 3.0) + w2 * 3.0));
        col = mix(col, vec3(0.93, 0.89, 0.8), wisp * 0.28);
        col = mix(col, vec3(0.2, 0.27, 0.36) * (0.45 + 0.7 * fine + 1.3 * smoothstep(0.4, 0.72, b3) * finer), smoothstep(0.68, 0.96, abs(y)) * 0.92);   // banded to the pole
        float eye = fbm(p * 9.0 + w2 * 2.0);
        col = mix(col, vec3(0.66, 0.25, 0.12) * (0.55 + 0.9 * eye), s1);
        col = mix(col, vec3(0.94, 0.9, 0.82) * (0.7 + 0.6 * eye), max(s2, s3) * 0.85);
        col = mix(col, vec3(0.97, 0.91, 0.78) * (0.55 + 0.8 * eye), chain * 0.7);
        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
      }`,
    side: THREE.BackSide,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat));
  const cam = new THREE.CubeCamera(0.1, 100, target);
  cam.update(renderer, scene);
  mat.dispose();
  return target.texture;
}

const SKY_FRAG = /* glsl */ `
  uniform highp samplerCube uPlanet; uniform highp sampler3D uNoise; uniform sampler2D uRing;
  uniform vec3 uSun, uSunColor, uCenter, uAxis, uEye; uniform float uRadius, uPixel, uDisc, uRes;
  uniform mat3 uBody;
  varying vec3 vD;

  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

  vec3 stars(vec3 d, float G, float chance, float gain, float seed) {
    vec3 a = abs(d);
    float face; vec2 uv;
    if (a.x >= a.y && a.x >= a.z) { uv = d.yz / a.x; face = d.x > 0.0 ? 0.0 : 1.0; }
    else if (a.y >= a.z) { uv = d.xz / a.y; face = d.y > 0.0 ? 2.0 : 3.0; }
    else { uv = d.xy / a.z; face = d.z > 0.0 ? 4.0 : 5.0; }
    vec2 g = (uv * 0.5 + 0.5) * G, cell = floor(g);
    vec3 key = vec3(cell, face * 17.0 + seed);
    if (h13(key) > chance) return vec3(0.0);
    vec2 pos = 0.15 + 0.7 * vec2(h13(key + 1.3), h13(key + 2.7));
    float scale = (2.0 / G) / (1.0 + dot(uv, uv) * 0.7);
    float px = length(g - cell - pos) * scale / max(uPixel, 1e-5);
    float b = pow(h13(key + 4.1), 7.0);
    // sized for a 1080-line frame; smaller frames get the same stars, dimmer rather than fatter
    float want = (0.65 + 1.1 * pow(b, 3.0)) * uRes, size = max(want, 0.6);
    float I = smoothstep(size + 0.45, size - 0.55, px) * (0.05 + b * gain) * min(1.0, want * want / (size * size));
    float warm = h13(key + 5.9);
    return I * mix(vec3(0.72, 0.82, 1.2), vec3(1.2, 0.9, 0.68), warm);
  }

  vec3 galaxy(vec3 d) {
    vec3 N = normalize(vec3(0.3, 0.85, 0.42));
    float h = dot(d, N);
    float band = exp(-h * h * 22.0);
    float n1 = texture(uNoise, d * 0.8).r, n2 = texture(uNoise, d * 2.4 + 0.3).b, n3 = texture(uNoise, d * 6.5 + 0.6).r;
    float cloud = smoothstep(0.38, 0.78, n1 * 0.55 + n2 * 0.3 + n3 * 0.15);
    float lane = smoothstep(0.46, 0.68, texture(uNoise, d * 3.1 + 0.8).r) * exp(-h * h * 90.0);
    vec3 col = mix(vec3(0.03, 0.045, 0.08), vec3(0.085, 0.062, 0.052), smoothstep(0.3, 0.8, n2));
    vec3 neb = vec3(0.012, 0.006, 0.022) * smoothstep(0.55, 0.85, texture(uNoise, d * 1.3 + 0.15).b);
    return col * band * cloud * (1.0 - 0.8 * lane) * 0.55 + neb * 0.5 + vec3(0.0012, 0.0017, 0.0028);
  }

  vec4 ringAt(vec3 ro, vec3 rd, out float tr) {
    float denom = dot(rd, uAxis);
    tr = abs(denom) > 1e-5 ? dot(uCenter - ro, uAxis) / denom : -1.0;
    if (tr <= 0.0) return vec4(0.0);
    vec3 P = ro + rd * tr;
    float r = length(P - uCenter) / uRadius;
    float u = (r - ${RING_IN.toFixed(2)}) / ${(RING_OUT - RING_IN).toFixed(2)};
    if (u < 0.0 || u > 1.0) return vec4(0.0);
    float foot = uPixel * tr / (uRadius * max(abs(denom), 0.04)) / ${(RING_OUT - RING_IN).toFixed(2)} * 4096.0;
    vec4 s = textureLod(uRing, vec2(u, 0.5), log2(max(foot * 0.6, 1.0)));
    vec3 oc = P - uCenter;
    float b = dot(oc, uSun), c = dot(oc, oc) - uRadius * uRadius;
    float lit = 1.0;
    if (b * b - c > 0.0 && -b + sqrt(b * b - c) > 0.0) lit = mix(1.0, 0.05, smoothstep(0.0, uRadius * uRadius * 0.02, b * b - c));
    float fwd = pow(max(dot(rd, uSun), 0.0), 6.0);
    float side = 0.35 + 0.65 * sqrt(abs(dot(uSun, uAxis)));
    vec3 base = s.rgb * s.rgb * 1.15;
    vec3 col = base * uSunColor * (0.85 * side + fwd * 1.5) * lit + base * 0.012;
    return vec4(col, clamp(s.a * 0.95, 0.0, 0.96));
  }

  void main() {
    vec3 rd = normalize(vD);
    vec3 ro = uEye;
    vec3 col = galaxy(rd);
    col += stars(rd, 56.0, 0.42, 2.6, 3.0) + stars(rd, 170.0, 0.2, 0.4, 11.0) * 0.5;   // sparse, so debris never reads as noise

    float mu = dot(rd, uSun);
    float ang = acos(clamp(mu, -1.0, 1.0));
    col += uSunColor * (smoothstep(0.0128, 0.0108, ang) * 60.0 * uDisc + exp(-ang * 38.0) * 1.1 + exp(-ang * 7.0) * 0.075 + exp(-ang * 2.2) * 0.012);

    // planet
    vec3 oc = ro - uCenter;
    float b = dot(oc, rd), c = dot(oc, oc) - uRadius * uRadius;
    float disc = b * b - c;
    float tp = -1.0;
    if (disc > 0.0) tp = -b - sqrt(disc);

    // the thread of lit atmosphere outside the limb
    if (tp < 0.0 && b < 0.0) {
      vec3 closest = ro - rd * b;
      float h = (length(closest - uCenter) - uRadius) / uRadius;
      vec3 n = normalize(closest - uCenter);
      float lit = smoothstep(-0.25, 0.3, dot(n, uSun));
      float fwd = pow(max(mu, 0.0), 60.0);
      float dens = exp(-h * 160.0) + 0.2 * exp(-h * 55.0) + 0.03 * exp(-h * 16.0);
      vec3 hue = mix(vec3(0.28, 0.5, 0.98), vec3(1.0, 0.55, 0.22), clamp(fwd * 1.6, 0.0, 1.0));
      col += hue * dens * (lit * 0.7 + fwd * 9.0);
    }
    if (tp > 0.0) {
      vec3 P = ro + rd * tp;
      vec3 n = normalize(P - uCenter);
      float viewMu = max(dot(n, -rd), 0.0);
      float lod = log2(max(uPixel * tp / (uRadius * max(viewMu, 0.12)) * 2048.0 * 0.52, 1.0));
      vec3 alb = textureLod(uPlanet, uBody * n, lod).rgb;
      alb *= alb;
      float ndl = dot(n, uSun);
      float day = smoothstep(-0.1, 0.4, ndl) * pow(max(ndl, 0.0) + 0.04, 0.8);
      float denom = dot(uSun, uAxis);
      float sh = 1.0;
      if (abs(denom) > 0.001) {
        float t = dot(uCenter - P, uAxis) / denom;
        if (t > 0.0) {
          float r = length(P + uSun * t - uCenter) / uRadius;
          float u = (r - ${RING_IN.toFixed(2)}) / ${(RING_OUT - RING_IN).toFixed(2)};
          if (u > 0.0 && u < 1.0) sh = 1.0 - 0.86 * textureLod(uRing, vec2(u, 0.5), 1.5).a;
        }
      }
      vec3 lit = alb * uSunColor * day * sh * 1.3 * (0.42 + 0.58 * pow(viewMu, 0.35));
      vec3 atmo = mix(vec3(0.3, 0.5, 0.9), vec3(0.95, 0.46, 0.2), smoothstep(0.28, -0.05, ndl));
      lit += atmo * pow(1.0 - viewMu, 3.0) * smoothstep(-0.2, 0.35, ndl) * 1.0;
      lit += atmo * 0.025 * smoothstep(-0.2, 0.5, ndl);
      // night side: faint ringshine and storms flickering deep in the clouds
      lit += alb * vec3(0.006, 0.01, 0.018) * (0.5 + 0.8 * (1.0 - viewMu));
      float night = smoothstep(0.05, -0.2, ndl);
      float cell = texture(uNoise, uBody * n * 7.0).r;
      lit += vec3(0.25, 0.35, 0.6) * night * smoothstep(0.8, 0.86, cell) * smoothstep(0.6, 0.75, texture(uNoise, uBody * n * 31.0).b) * 0.35;
      col = lit;
    }

    float tr;
    vec4 ring = ringAt(ro, rd, tr);
    if (ring.a > 0.0 && (tp < 0.0 || tr < tp)) col = mix(col, ring.rgb, ring.a);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function makeSky(renderer, { planetSize = 2048 } = {}) {
  const planet = bakePlanet(renderer, planetSize);
  const { center, radius, axis } = LOOK.planet;
  const body = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(0, 1, 0))));
  const uniforms = {
    uPlanet: { value: planet }, uNoise: { value: noise3D() }, uRing: { value: ringTexture() },
    uSun: { value: LOOK.sunDir }, uSunColor: { value: LOOK.sunColor }, uCenter: { value: center }, uRadius: { value: radius },
    uAxis: { value: axis }, uBody: { value: body }, uEye: { value: new THREE.Vector3() }, uPixel: { value: 0.001 }, uDisc: { value: 1 }, uRes: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthTest: false, depthWrite: false,
  });
  const geometry = new THREE.BoxGeometry(100, 100, 100);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  // image-based light for the hulls, taken from the same sky
  function environment() {
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(1, 500, cube);
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(geometry, material));
    uniforms.uEye.value.set(0, 0, 0);
    uniforms.uPixel.value = Math.PI / 2 / 256;
    uniforms.uDisc.value = 0;          // the directional light already is the sun
    cam.update(renderer, scene);
    uniforms.uDisc.value = 1;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const out = pmrem.fromCubemap(cube.texture).texture;
    pmrem.dispose();
    cube.dispose();
    return out;
  }

  return { mesh, uniforms, environment };
}
