// Light effects: spark streaks, tracer fire, the killing slug and its trail, flashes.
import * as THREE from 'three';
import { rng, noise3D } from '../gfx/noise.js';
import { V } from '../ships/geo.js';
import { shared as clock } from '../ships/hullmat.js';
import { GUN, HIT, T_FIRE, T_HIT, T_FREEZE } from '../timeline.js';
import { TARGETS, KILL_AT, SHELL_SPEED } from '../gunnery.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));

const DEPTH = /* glsl */ `
  uniform highp sampler2D uDepth; uniform vec2 uFullRes;
  void depthCull() { if (gl_FragCoord.z > texture(uDepth, gl_FragCoord.xy / uFullRes).r + 1e-7) discard; }
`;

function instancedQuad(count, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, [data, size]] of Object.entries(attrs)) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
  g.instanceCount = count;
  return g;
}

export function makeEffects(fx, shared, capital) {
  const material = (vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({
    uniforms: { uTau: clock.uTau, uDepth: shared.uDepth, uFullRes: shared.uFullRes, uPixel: shared.uPixel, ...extra },
    vertexShader, fragmentShader,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const add = (mesh) => { mesh.frustumCulled = false; fx.add(mesh); return mesh; };

  // ---------- sparks: molten metal drawn as streaks along their flight ----------
  {
    const sources = [
      { c: [7, 4, 14], t: T_HIT, n: 2000, speed: 34, spread: 5 },
      { c: [2, 3, -2], t: T_HIT + 0.1, n: 900, speed: 22, spread: 22 },
      { c: [-14, 0, 0], t: 10.45, n: 520, speed: 16, spread: 12 },
      { c: [18, 0, 0], t: 10.3, n: 520, speed: 16, spread: 12 },
      { c: [31.2, 13.4, 43.6], t: 10.9, n: 300, speed: 9, spread: 1.2 },
      { c: [-46, 10, 8], t: 11.9, n: 900, speed: 22, spread: 8 },
      { c: [52, 0, -4], t: 12.7, n: 900, speed: 24, spread: 8 },
      { c: [-70, 1, 0], t: 13.3, n: 1200, speed: 32, spread: 12 },
      { c: [0, 4, 0], t: 13.9, n: 2600, speed: 42, spread: 24 },
      { c: TARGETS.K.p.toArray(), t: KILL_AT, n: 900, speed: 34, spread: 14 },
    ];
    const count = sources.reduce((s, x) => s + x.n, 0);
    const P = new Float32Array(count * 3), Vl = new Float32Array(count * 3), T = new Float32Array(count * 3);
    const r = rng(91), d = V();
    let i = 0;
    for (const s of sources) {
      // sparks leave in jets, not in an even ball
      const jets = Array.from({ length: 15 }, () => V(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
      for (let k = 0; k < s.n; k++, i++) {
        do d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (d.lengthSq() > 1 || d.lengthSq() < 0.02);
        d.normalize();
        if (r() < 0.74) d.multiplyScalar(0.11).add(jets[Math.floor(r() * jets.length)]).normalize();
        const sp = s.speed * (0.08 + Math.pow(r(), 2.0) * 1.5);
        P.set([s.c[0] + (r() - 0.5) * s.spread, s.c[1] + (r() - 0.5) * s.spread, s.c[2] + (r() - 0.5) * s.spread], i * 3);
        Vl.set([d.x * sp, d.y * sp, d.z * sp], i * 3);
        T.set([s.t + r() * 0.5, 1.5 + r() * r() * 9, r()], i * 3);
      }
    }
    add(new THREE.Mesh(instancedQuad(count, { aP: [P, 3], aV: [Vl, 3], aT: [T, 3] }), material(`
      attribute vec3 aP, aV, aT; uniform float uTau, uPixel; varying vec3 vC; varying vec2 vU;
      void main() {
        float a = uTau - aT.x;
        if (a < 0.0 || a > aT.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float k = 0.28;
        vec3 p = aP + aV * (1.0 - exp(-k * a)) / k;
        vec3 vel = aV * exp(-k * a);
        float slag = step(0.965, aT.z);
        float len = clamp(length(vel) * 0.045, 0.06, 2.2) * (0.14 + aT.z * aT.z * aT.z) * (1.0 + 1.6 * slag);
        vec3 dir = normalize(vel);
        vec3 side = normalize(cross(dir, cameraPosition - p));
        float dist = distance(cameraPosition, p);
        float real = 0.008 + 0.03 * pow(aT.z, 3.0) + 0.05 * slag;
        float w = max(real, dist * uPixel * 0.9);
        vec3 w3 = p - dir * len * (1.0 - position.x) + side * position.y * w;
        float life = 1.0 - a / aT.y;
        float heat = exp(-a * 0.25) * (0.5 + aT.z);
        vC = mix(vec3(1.0, 0.14, 0.012), vec3(1.0, 0.74, 0.38), clamp(heat - 0.35, 0.0, 1.0)) * (0.22 + 7.0 * heat * pow(aT.z, 5.0) + 6.0 * slag * heat) * smoothstep(0.0, 0.3, life);
        vC *= smoothstep(3.0, 16.0, dist) * mix(1.0, real / w, 0.6);
        vU = vec2(position.x, position.y * 2.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w3, 1.0);
      }`, `
      ${DEPTH}
      varying vec3 vC; varying vec2 vU;
      void main() { depthCull(); gl_FragColor = vec4(vC * (1.0 - vU.y * vU.y) * smoothstep(0.0, 0.85, vU.x) * smoothstep(1.0, 0.86, vU.x), 1.0); }`)));
  }

  // ---------- gun bolts across the whole engagement ----------
  // short capsules with a white-hot core inside a coloured sheath, a flash where they leave and where they land
  function tracers(list, { muzzle: atMuzzle = true, impact: atImpact = true } = {}) {
    const n = list.length;
    const S = new Float32Array(n * 3), E = new Float32Array(n * 3), T = new Float32Array(n * 4), B = new Float32Array(n * 2), C = new Float32Array(n * 3), G = new Float32Array(n * 3);
    list.forEach((t, i) => {
      S.set(t.s.toArray(), i * 3); E.set(t.e.toArray(), i * 3);
      T.set([t.t0, t.period, t.speed, t.until ?? 1e6], i * 4); B.set([t.len, t.width], i * 2);
      C.set(t.core, i * 3); G.set(t.glow, i * 3);
    });
    const attrs = { aS: [S, 3], aE: [E, 3], aT: [T, 4], aB: [B, 2], aC: [C, 3], aG: [G, 3] };
    const HEAD = `attribute vec3 aS, aE, aC, aG; attribute vec4 aT; attribute vec2 aB; uniform float uTau, uPixel;
      float boltAge() { float a = mod(uTau - aT.x, aT.y); return (uTau - a > aT.w) ? -100.0 : a; }`;
    add(new THREE.Mesh(instancedQuad(n, attrs), material(`
      ${HEAD}
      varying vec3 vC, vG; varying vec2 vU; varying float vEnd;
      void main() {
        float age = boltAge();
        float L = distance(aS, aE);
        float d = age * aT.z;
        float head = min(d, L), tail = clamp(d - aB.x, 0.0, L);
        if (age < 0.0 || head - tail < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 dir = (aE - aS) / L;
        vec3 p = aS + dir * mix(tail, head, position.x);
        float dist = distance(cameraPosition, p);
        float w = max(aB.y, dist * uPixel * 6.0);
        p += normalize(cross(dir, cameraPosition - p)) * position.y * w;
        float fade = smoothstep(1.0, 6.0, dist) * mix(1.0, aB.y / w, 0.35);
        vC = aC * fade; vG = aG * fade; vU = vec2(position.x, position.y * 2.0);
        vEnd = clamp(aB.y / max(head - tail, 0.01), 0.02, 0.45);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, `
      ${DEPTH}
      varying vec3 vC, vG; varying vec2 vU; varying float vEnd;
      void main() {
        depthCull();
        // distance from the bolt's spine, rounded off at both ends; the tail tapers
        float along = max(max(vEnd - vU.x, vU.x - (1.0 - vEnd)), 0.0) / vEnd;
        float taper = mix(0.55, 1.0, smoothstep(0.0, 0.7, vU.x));
        float r = length(vec2(vU.y / taper, along));
        float core = exp(-r * r * 30.0), sheath = exp(-r * r * 4.5) * max(1.0 - r, 0.0);
        gl_FragColor = vec4((vC * core + vG * sheath * 0.8) * smoothstep(0.0, 0.5, vU.x), 1.0);
      }`)));
    // one flash at the muzzle as it leaves, one ragged burst where it lands
    for (const [end, life, grow, base] of [[0, 0.11, 8, 1.6], [1, 0.4, 17, 1.8]].filter(([e]) => (e ? atImpact : atMuzzle))) {
      add(new THREE.Mesh(instancedQuad(n, attrs), material(`
        ${HEAD}
        varying vec3 vC; varying vec2 vU; varying float vSeed, vLife;
        void main() {
          float raw = mod(uTau - aT.x, aT.y);
          float age = boltAge() < 0.0 ? -1.0 : raw - ${end ? 'distance(aS, aE) / aT.z' : '0.0'};
          if (age < 0.0 || age > ${life.toFixed(2)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float size = (${base.toFixed(1)} + ${grow.toFixed(1)} * age) * (0.7 + aB.y * 0.45);
          vec4 mv = viewMatrix * vec4(${end ? 'aE' : 'aS'}, 1.0);
          mv.xyz *= max(1.0 - 1.5 / max(length(mv.xyz), 0.001), 0.5);
          mv.xy += vec2(position.x - 0.5, position.y) * size;
          vLife = age / ${life.toFixed(2)};
          vC = (aG * 0.7 + aC * 0.45) * pow(1.0 - vLife, 2.0);
          vSeed = fract(aT.x * 7.31 + float(gl_InstanceID) * 0.173);
          vU = vec2(position.x - 0.5, position.y) * 2.0;
          gl_Position = projectionMatrix * mv;
        }`, `
        ${DEPTH}
        uniform highp sampler3D uNoise; varying vec3 vC; varying vec2 vU; varying float vSeed, vLife;
        void main() {
          depthCull();
          float d = length(vU);
          float rag = texture(uNoise, vec3(vU * 0.6 + 0.5, vSeed)).g - 0.62;
          float body = smoothstep(0.72, 0.0, d * clamp(1.0 - rag * 2.4, 0.62, 1.8)) * max(1.0 - d, 0.0);
          float heart = exp(-d * d * 22.0) * 2.0 * (1.0 - vLife);
          gl_FragColor = vec4(vC * (body * body * 1.8 + heart), 1.0);
        }`, { uNoise: { value: noise3D() } })));
    }
  }

  // ---------- the flagship's main guns: heavy shells, a flash and jet at each barrel, bursts where they land ----------
  const gunLamps = Array.from({ length: 4 }, () => new THREE.PointLight(new THREE.Color(0.45, 0.66, 1.0), 0, 0, 2));
  let fired = [];
  function broadside(list) {
    fired = list;
    const shells = list.flatMap((sv) => sv.shells.map((sh) => ({ ...sh, size: sv.size })));
    tracers(shells.map((sh) => ({ s: sh.s, e: sh.e, t0: sh.t0, period: 1000, speed: SHELL_SPEED, len: 26 * sh.size, width: 3.3 * sh.size, core: [7.5, 11, 17], glow: [0.2, 1.4, 8.5] })), { muzzle: false, impact: false });
    const n = shells.length;
    const flashes = (place, time) => {
      const P = new Float32Array(n * 3), D = new Float32Array(n * 3), T = new Float32Array(n * 2);
      shells.forEach((sh, i) => { P.set(place(sh).toArray(), i * 3); D.set(sh.e.clone().sub(sh.s).normalize().toArray(), i * 3); T.set([time(sh), sh.size], i * 2); });
      return instancedQuad(n, { aP: [P, 3], aD: [D, 3], aT: [T, 2] });
    };
    const burst = (geo, life, base, grow, core, glow, decay, vary = 0) => add(new THREE.Mesh(geo, material(`
      attribute vec3 aP; attribute vec2 aT; uniform float uTau; varying vec2 vU; varying float vFade, vSeed;
      void main() {
        float age = uTau - aT.x;
        if (age < 0.0 || age > ${life.toFixed(2)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float size = aT.y * (${base.toFixed(1)} + ${grow.toFixed(1)} * age) * (1.0 + ${vary.toFixed(2)} * (fract(aT.x * 9.13 + float(gl_InstanceID) * 0.377) * 2.0 - 1.0));
        vec4 mv = viewMatrix * vec4(aP, 1.0);
        mv.xyz *= max(1.0 - 2.0 / max(length(mv.xyz), 0.001), 0.5);
        vU = vec2(position.x - 0.5, position.y) * 2.0;
        mv.xy += vU * size;
        vFade = exp(-age * ${decay.toFixed(1)}) * smoothstep(${life.toFixed(2)}, ${(life * 0.6).toFixed(2)}, age);
        vSeed = fract(aT.x * 5.17 + float(gl_InstanceID) * 0.211);
        gl_Position = projectionMatrix * mv;
      }`, `
      ${DEPTH}
      uniform highp sampler3D uNoise; uniform vec3 uCore, uGlow; varying vec2 vU; varying float vFade, vSeed;
      void main() {
        depthCull();
        float d = length(vU);
        float rag = texture(uNoise, vec3(vU * 0.6 + 0.5, vSeed)).g - 0.62;
        float body = smoothstep(0.75, 0.0, d * clamp(1.0 - rag * 2.4, 0.62, 1.8)) * max(1.0 - d, 0.0);
        gl_FragColor = vec4((uGlow * body * body * 2.2 + uCore * exp(-d * d * 20.0)) * vFade, 1.0);
      }`, { uNoise: { value: noise3D() }, uCore: { value: core }, uGlow: { value: glow } })));
    // a small hard flash at the mouth: the jets carry the shape, so it does not read as a round puff
    burst(flashes((sh) => sh.s, (sh) => sh.t0), 0.32, 3.4, 11, new THREE.Color(7, 10, 15), new THREE.Color(0.55, 1.8, 6), 11);
    burst(flashes((sh) => sh.e, (sh) => sh.hit), 0.6, 4.5, 26, new THREE.Color(9, 6.4, 3.2), new THREE.Color(3.6, 1.1, 0.16), 5, 0.6);
    // hot gas out of the barrel: a long tongue forward and a short vent to each side
    for (const [turn, reach, spread] of [[0, 34, 3.0], [1, 11, 2.0], [-1, 11, 2.0]]) {
      add(new THREE.Mesh(flashes((sh) => sh.s, (sh) => sh.t0), material(`
        attribute vec3 aP, aD; attribute vec2 aT; uniform float uTau; varying vec2 vU; varying float vFade, vSeed;
        void main() {
          float age = uTau - aT.x;
          if (age < 0.0 || age > 0.28) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 dir = ${turn ? `normalize(normalize(cross(aD, vec3(0.0, 1.0, 0.0))) * ${turn.toFixed(1)} + aD * 0.45)` : 'aD'};
          float len = aT.y * ${reach.toFixed(1)} * min(1.0, 0.4 + age * 14.0), wide = aT.y * (${spread.toFixed(1)} + 10.0 * age);
          vec3 p = aP + dir * position.x * len;
          p += normalize(cross(dir, cameraPosition - p)) * position.y * wide;
          vU = vec2(position.x, position.y * 2.0); vFade = exp(-age * 11.0);
          vSeed = fract(aT.x * 3.77 + float(gl_InstanceID) * 0.137);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`, `
        ${DEPTH}
        uniform highp sampler3D uNoise; varying vec2 vU; varying float vFade, vSeed;
        void main() {
          depthCull();
          float puff = texture(uNoise, vec3(vU.x * 1.3, vU.y * 0.5, vSeed)).g;
          float taper = max(1.0 - abs(vU.y) / (1.0 - 0.6 * vU.x), 0.0);
          float shape = pow(taper, 1.6) * pow(max(1.0 - vU.x, 0.0), 1.2) * smoothstep(0.0, 0.05, vU.x);
          float spine = pow(taper, 6.0) * pow(max(1.0 - vU.x, 0.0), 2.0);
          gl_FragColor = vec4((vec3(1.0, 2.8, 8.0) * shape * (0.35 + 2.0 * puff * puff) + vec3(5.0, 7.0, 10.0) * spine) * vFade, 1.0);
        }`, { uNoise: { value: noise3D() } })));
    }
    return gunLamps;
  }
  // the lamps jump to whichever salvos are flashing, so each one lights the deck around it
  function lightGuns(tau) {
    const live = fired.filter((sv) => tau >= sv.t && tau - sv.t < 0.3).sort((a, b) => b.t - a.t);
    gunLamps.forEach((lamp, i) => {
      const sv = live[i];
      lamp.intensity = sv ? 2600 * sv.size * sv.size * Math.exp(-((tau - sv.t - 0.055) ** 2) * 80) : 0;
      if (sv) {
        lamp.position.copy(sv.shells[1].s).addScaledVector(sv.shells[1].e.clone().sub(sv.shells[1].s).normalize(), 2.5);
        lamp.position.y += lamp.position.y < 0 ? -1.5 : 1.5;
      }
    });
  }

  // ---------- the slug and its ionised trail ----------
  const trail = { uA: { value: GUN }, uB: { value: HIT }, uHead: { value: 0 }, uFade: { value: 0 }, uNoise: { value: noise3D() } };
  {
    const SEG = 600, pos = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      pos.push(i / SEG, -0.5, 0, i / SEG, 0.5, 0);
      if (i < SEG) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    add(new THREE.Mesh(g, material(`
      uniform vec3 uA, uB; uniform float uHead, uPixel; varying float vAlong, vAcross;
      void main() {
        float s = position.x * uHead;
        vec3 p = mix(uA, uB, s);
        vec3 dir = normalize(uB - uA);
        float behind = (uHead - s) * distance(uA, uB);
        float dist = distance(cameraPosition, p);
        float w = max(0.5 + min(behind, 400.0) * 0.007, dist * uPixel * 3.0);
        p += normalize(cross(dir, cameraPosition - p)) * position.y * w * 2.0;
        vAlong = s * distance(uA, uB); vAcross = position.y * 2.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, `
      ${DEPTH}
      uniform highp sampler3D uNoise; uniform float uHead, uFade; uniform vec3 uA, uB; varying float vAlong, vAcross;
      void main() {
        depthCull();
        float behind = uHead * distance(uA, uB) - vAlong;
        float wob = texture(uNoise, vec3(vAlong * 0.012, vAcross * 0.25, 0.3)).r;
        float curl = texture(uNoise, vec3(vAlong * 0.045, 0.5, 0.7)).b - 0.5;
        float bead = texture(uNoise, vec3(vAlong * 0.065, 0.2, 0.9)).g;
        float tatter = texture(uNoise, vec3(vAlong * 0.03, vAcross * 0.9, 0.55)).g;
        float core = pow(max(1.0 - abs(vAcross), 0.0), 11.0) * (0.55 + 1.3 * smoothstep(0.45, 0.8, bead));
        float swing = 0.55 * sin(vAlong * 0.42 + curl * 5.0) * (0.55 + curl);
        float twist = pow(max(1.0 - abs(vAcross - swing) * 6.5, 0.0), 2.0) + pow(max(1.0 - abs(vAcross + swing * 0.7) * 8.0, 0.0), 2.0) * 0.6;
        float halo = pow(max(1.0 - abs(vAcross), 0.0), 2.2) * (0.05 + 2.4 * wob * wob) * smoothstep(0.35, 0.75, tatter);
        float k = exp(-behind / 40.0) * 5.0 + 0.5;
        gl_FragColor = vec4((vec3(0.72, 0.93, 1.0) * core * 2.6 + vec3(0.25, 0.6, 1.0) * twist * 0.95 + vec3(0.08, 0.36, 1.0) * halo * 0.75) * k * uFade, 1.0);
      }`, trail)));
  }

  // ---------- flashes ----------
  // a ragged white-hot heart, a soft halo, a thin lens streak and, for the big ones, a shock front racing out
  const flashOf = (color, size, seed = 0.2, ragged = 0.55) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material(`
      uniform float uSize; varying vec2 vU; varying float vFade; void main(){ vU = uv * 2.0 - 1.0;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vFade = smoothstep(18.0, 80.0, length(mv.xyz));
        // come 4 units nearer along the line of sight: nudging z alone slides the glow off its source up close
        mv.xyz *= max(1.0 - 4.0 / max(length(mv.xyz), 0.001), 0.5); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }`, `
      ${DEPTH}
      uniform highp sampler3D uNoise; uniform vec3 uColor; uniform float uAmt, uSeed, uBody; varying vec2 vU; varying float vFade;
      void main(){ depthCull(); float d = length(vU);
        // lumps in the picture plane, not along rays, so the heart is ragged without growing spikes
        float lumps = texture(uNoise, vec3(vU * 0.55 + 0.5, uSeed)).g - 0.62;
        float fine = texture(uNoise, vec3(vU * 1.7, uSeed + 0.37)).g - 0.62;
        float body = smoothstep(0.4, 0.0, d * clamp(1.0 - lumps * 1.9 - fine * 1.1, 0.6, 1.9));
        float heart = smoothstep(0.11, 0.015, d) * 2.4;
        float halo = pow(max(1.0 - d, 0.0), 4.0) * 0.55;
        float streak = pow(max(1.0 - abs(vU.y) * 40.0, 0.0), 2.0) * pow(max(1.0 - abs(vU.x), 0.0), 2.0) * 0.55;
        gl_FragColor = vec4(uColor * uAmt * vFade * (body * body * uBody + heart + halo * 1.5 + streak * 1.4), 1.0); }`,
    { uSize: { value: size }, uColor: { value: color }, uAmt: { value: 0 }, uSeed: { value: seed }, uBody: { value: ragged }, uNoise: { value: noise3D() } }));
    return add(m);
  };
  const head = flashOf(new THREE.Color(1.6, 3.4, 6), 5, 0.11, 0.15);
  const muzzle = flashOf(new THREE.Color(1.8, 3.8, 8), 70, 0.47, 0.18);
  muzzle.position.copy(GUN);
  const impact = flashOf(new THREE.Color(9, 6.5, 4), 60, 0.71);
  impact.position.copy(HIT).add(V(0, 0, 3));
  const finale = flashOf(new THREE.Color(9, 6, 3.4), 330, 0.29);
  finale.position.set(0, 4, 0);
  const charge = flashOf(new THREE.Color(0.7, 1.4, 5), 8, 0.83, 0.04);
  charge.position.copy(capital.world(-9));
  const death = flashOf(new THREE.Color(9, 6.2, 3.6), 130, 0.33);     // the ship the flagship destroys
  death.position.copy(TARGETS.K.p).add(V(0, 0, 6));
  const muzzleLamp = new THREE.PointLight(new THREE.Color(0.4, 0.62, 1.0), 0, 0, 2);
  muzzleLamp.position.copy(capital.world(4));

  function update(tau) {
    const f = (tau - T_FIRE) / (T_HIT - T_FIRE);
    trail.uHead.value = clamp01(f);
    trail.uFade.value = f <= 0 ? 0 : f < 1 ? 1 : Math.exp(-(tau - T_HIT) * 0.28);
    // the slug in flight, then the wound it left still burning blue: something for the eye to hold on in the frozen cloud
    head.visible = f > 0 && tau < T_HIT + 5;
    head.position.lerpVectors(GUN, HIT, clamp01(f));
    head.material.uniforms.uSize.value = f < 1 ? 5 : 9;
    head.material.uniforms.uAmt.value = f < 1 ? 1.2 : 1.3 * Math.exp(-(tau - T_HIT) * 0.55);
    const flash = (mesh, at, decay, amp) => {
      const age = tau - at;
      mesh.visible = age >= 0 && age < 3;
      mesh.material.uniforms.uAmt.value = amp * Math.exp(-age * decay);
    };
    flash(muzzle, T_FIRE, 3.6, 1.1);
    flash(impact, T_HIT, 3.6, 1.6);
    flash(finale, 13.6, 2.1, 0.5);
    flash(death, KILL_AT, 3.0, 1.2);
    lightGuns(tau);
    const c = tau < T_FIRE ? capital.chargeAt(tau) : 0;
    charge.visible = c > 0.02;
    charge.material.uniforms.uSize.value = 5 + 22 * c * c;
    charge.material.uniforms.uAmt.value = 0.7 * c * (0.85 + 0.15 * Math.sin(tau * 47));
    muzzleLamp.intensity = tau < T_FIRE ? c * c * 1400 : 9000 * Math.exp(-(tau - T_FIRE) * 3);
  }

  return { update, tracers, broadside, muzzleLamp };
}

// salvos between the two fleets: twin guns firing short bursts, a few heavy batteries among many light ones
export function volleys(friends, foes, flagshipGuns = 0, deadAt = 1e6) {
  const r = rng(551);
  const jitter = (v, x, y, z) => v.clone().add(V((r() - 0.5) * x, (r() - 0.5) * y, (r() - 0.5) * z));
  const FRIEND = { core: [3.2, 5.4, 8.5], glow: [0.12, 0.85, 5.2] }, FOE = { core: [8.5, 5.2, 2.2], glow: [5.6, 0.7, 0.08] };
  const shots = [];
  for (let k = 0; k < 130; k++) {
    const fromFriend = k % 2 === 0;
    const A = fromFriend ? friends : foes, B = fromFriend ? foes : friends;
    const i = Math.floor(r() * A.length);
    const s = jitter(A[i], 36, 7, 10), e = jitter(B[Math.floor(r() * B.length)], 60, 22, 40);
    const heavy = r() < 0.22;
    const t0 = r() * 5, period = (heavy ? 3.6 : 2.6) + r() * 3.4, speed = heavy ? 170 + r() * 50 : 290 + r() * 130;
    const len = heavy ? 26 + r() * 12 : 13 + r() * 8, width = heavy ? 2.6 + r() * 0.8 : 0.9 + r() * 0.4;
    const pulses = heavy ? 1 : 2 + Math.floor(r() * 3), gap = heavy ? 0.4 : 0.15 + r() * 0.05;
    const side = e.clone().sub(s).cross(V(0, 1, 0)).normalize().multiplyScalar(heavy ? 1.9 : 1.1);
    const own = fromFriend && i < flagshipGuns;     // the flagship's: now fired by its turrets instead
    const until = own ? deadAt : 1e6;
    for (let j = 0; j < pulses; j++) {
      for (const barrel of [-1, 1]) {
        const o = side.clone().multiplyScalar(barrel);
        shots.push({ s: s.clone().add(o), e: jitter(e, 7, 4, 7).add(o), t0: t0 + j * gap, period, speed, len, width, until, own, ...(fromFriend ? FRIEND : FOE) });
      }
    }
  }
  // Time stops with some rounds in mid-air. None may hang across the wreck, where it would sit in every
  // frozen shot and fight the slug's trail for the eye.
  const spine = new THREE.Line3(), nearest = V(), wreck = V(0, 2, 4);
  const clear = shots.filter((b) => {
    const age = ((T_FREEZE - b.t0) % b.period + b.period) % b.period;
    if (T_FREEZE - age > b.until) return true;
    const L = b.s.distanceTo(b.e), d = age * b.speed;
    const head = Math.min(d, L), tail = Math.min(Math.max(d - b.len, 0), L);
    if (head - tail < 0.01) return true;
    spine.set(b.s.clone().lerp(b.e, tail / L), b.s.clone().lerp(b.e, head / L));
    return spine.closestPointToPoint(wreck, true, nearest).distanceTo(wreck) > (b.width > 1.8 ? 130 : 60);
  });
  // two bolts that hang right by the lens while time is stopped
  clear.push({ s: V(84, -3, 33), e: V(-90, -11, 20), t0: 10.85, period: 1000, speed: 120, len: 13, width: 1.1, ...FOE });
  clear.push({ s: V(-90, 17, 52), e: V(90, 9, 34), t0: 10.6, period: 1000, speed: 130, len: 12, width: 1.0, ...FRIEND });
  return clear.filter((b) => !b.own);
}
