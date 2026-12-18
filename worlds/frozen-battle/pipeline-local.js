// Adapter-owned derivative of upstream/film/src/gfx/pipeline.js (MIT, copyright millZach).
// The upstream pipeline is a fixed-size film renderer with no dispose contract. This version keeps
// its pass graph and shaders intact while making the private targets resizable and explicitly
// disposable, as required by the host's world lifecycle.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function halton(i, base) {
  let f = 1, r = 0;
  while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
  return r;
}

function disk(u, v) {
  const a = 2 * u - 1, b = 2 * v - 1;
  if (a === 0 && b === 0) return [0, 0];
  const [r, t] = Math.abs(a) > Math.abs(b) ? [a, (Math.PI / 4) * (b / a)] : [b, Math.PI / 2 - (Math.PI / 4) * (a / b)];
  return [r * Math.cos(t), r * Math.sin(t)];
}

export function createFrozenPipeline(renderer, initialWidth, initialHeight, { msaa = 0 } = {}) {
  const rt = (w, h, extra = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...extra });
  let W = 1, H = 1, VW = 1, VH = 1;
  let depth = null, sceneRT = null, aoRT = null, volRT = null, hdrRT = null, accumRT = null;
  let mips = [], streakA = null, streakB = null;

  const shared = {
    uDepth: { value: null }, uFullRes: { value: new THREE.Vector2(1, 1) }, uVolRes: { value: new THREE.Vector2(1, 1) },
    uPixel: { value: 0.001 }, uNear: { value: 0.5 }, uFar: { value: 30000 }, uForward: { value: new THREE.Vector3() },
    uSteps: { value: 48 }, uJitter: { value: 0 },
  };

  function targetList() {
    return [sceneRT, aoRT, volRT, hdrRT, accumRT, ...mips, streakA, streakB].filter(Boolean);
  }

  function disposeTargets() {
    for (const target of targetList()) target.dispose();
    depth = sceneRT = aoRT = volRT = hdrRT = accumRT = streakA = streakB = null;
    mips = [];
  }

  function allocateTargets(width, height) {
    disposeTargets();
    W = Math.max(2, Math.round(width));
    H = Math.max(2, Math.round(height));
    depth = new THREE.DepthTexture(W, H);
    depth.type = THREE.FloatType;
    sceneRT = rt(W, H, { depthBuffer: true, depthTexture: depth, samples: msaa });
    aoRT = rt(W, H, { type: THREE.UnsignedByteType });
    VW = Math.max(2, Math.round(W * 0.66));
    VH = Math.max(2, Math.round(H * 0.66));
    volRT = rt(VW, VH);
    hdrRT = rt(W, H);
    // The held view uses one sample. Allocate accumulation only for multi-sample film renders.
    mips = [];
    for (let i = 1; i <= 7; i++) mips.push(rt(Math.max(2, W >> i), Math.max(2, H >> i)));
    streakA = rt(Math.max(2, W >> 2), Math.max(2, H >> 2));
    streakB = rt(Math.max(2, W >> 2), Math.max(2, H >> 2));
    for (const target of targetList()) target.texture.name = `frozen-battle/${target.width}x${target.height}`;
    shared.uDepth.value = depth;
    shared.uFullRes.value.set(W, H);
    shared.uVolRes.value.set(VW, VH);
  }

  allocateTargets(initialWidth, initialHeight);

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(tri);
  quad.frustumCulled = false;
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra });
  const run = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, ortho); };

  // ambient occlusion from the depth buffer: what makes thousands of small parts sit on the hull
  const ao = pass(/* glsl */ `
    uniform highp sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uTexel; uniform float uSeed; uniform int uAOSamples;
    varying vec2 vUv;
    vec3 viewAt(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).r; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      float d = texture(tDepth, vUv).r;
      if (d >= 0.9999999) { gl_FragColor = vec4(1.0); return; }
      vec3 P = viewAt(vUv);
      vec3 r = viewAt(vUv + vec2(uTexel.x, 0.0)) - P, l = P - viewAt(vUv - vec2(uTexel.x, 0.0));
      vec3 u = viewAt(vUv + vec2(0.0, uTexel.y)) - P, b = P - viewAt(vUv - vec2(0.0, uTexel.y));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
      vec3 T = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0)));
      vec3 B = cross(N, T);
      float turn = ign(gl_FragCoord.xy + uSeed * 5.588) * 6.2831853;
      float jit = ign(gl_FragCoord.yx + uSeed * 11.3);
      float occ = 0.0;
      const int K = 14;
      for (int i = 0; i < K; i++) {
        if (i >= uAOSamples) break;
        float fi = (float(i) + jit) / float(uAOSamples);
        float a = turn + float(i) * 2.399963;
        float rad = (i < 8 ? 0.55 : 2.6) * clamp(-P.z * 0.018, 0.5, 2.5);
        float sr = sqrt(fi);
        vec3 dir = T * cos(a) * sr + B * sin(a) * sr + N * sqrt(max(1.0 - fi, 0.0));
        float len = rad * mix(0.15, 1.0, fract(fi * 7.13 + jit));
        vec3 S = P + dir * len + N * (0.015 - P.z * 0.0004);
        vec4 q = uProj * vec4(S, 1.0);
        vec2 suv = q.xy / q.w * 0.5 + 0.5;
        if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
        float z = viewAt(suv).z;
        float diff = z - S.z;
        if (diff > 0.0) occ += smoothstep(0.0, 1.0, rad / max(abs(P.z - z), 1e-4));
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - occ / float(max(uAOSamples, 1)) * 1.35, 0.0, 1.0)), 1.0);
    }`,
  { tDepth: { value: depth }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2(1 / W, 1 / H) }, uSeed: { value: 0 }, uAOSamples: { value: 14 } });

  const combine = pass(/* glsl */ `
    uniform sampler2D tS, tA, tV; uniform float uVol, uAO; varying vec2 vUv;
    void main() {
      vec3 s = texture(tS, vUv).rgb;
      float a = mix(1.0, texture(tA, vUv).r, uAO);
      float l = max(s.r, max(s.g, s.b));
      s *= mix(a, 1.0, smoothstep(0.9, 2.6, l));
      vec4 v = uVol > 0.5 ? texture(tV, vUv) : vec4(0.0);
      gl_FragColor = vec4(min(s * (1.0 - v.a) + v.rgb, vec3(90.0)), 1.0);
    }`,
  { tS: { value: sceneRT.texture }, tA: { value: aoRT.texture }, tV: { value: volRT.texture }, uVol: { value: 0 }, uAO: { value: 1 } });

  const add = pass(`uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(max(texture(t, vUv).rgb, 0.0) * w, w); }`,
    { t: { value: hdrRT.texture }, w: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

  const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float uFirst; varying vec2 vUv;
    vec3 s(float x, float y){ vec3 c = texture(t, vUv + px * vec2(x,y)).rgb; if (uFirst > 0.5) { c = min(c, vec3(60.0)); float l = max(c.r, max(c.g, c.b)); c *= max(l - 1.05, 0.0) / max(l, 1e-4); } return c; }
    void main(){ gl_FragColor = vec4((s(0.,0.)*4.0 + s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.)) / 8.0, 1.0); }`,
  { t: { value: null }, px: { value: new THREE.Vector2() }, uFirst: { value: 0 } });

  const up = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    vec3 s(float x, float y){ return texture(t, vUv + px * vec2(x,y)).rgb; }
    void main(){ gl_FragColor = vec4((s(0.,0.)*4.0 + (s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.0 + s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.)) / 16.0 * 0.72, 1.0); }`,
  { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });

  const streak = pass(`uniform sampler2D t; uniform float px, uThresh; varying vec2 vUv;
    void main(){ vec3 acc = vec3(0.0); float w = 0.0;
      for (int i = -10; i <= 10; i++) { float k = 1.0 - abs(float(i)) / 11.0; vec3 c = texture(t, vUv + vec2(float(i) * px, 0.0)).rgb; acc += max(c - uThresh, 0.0) * k; w += k; }
      gl_FragColor = vec4(acc / w, 1.0); }`,
  { t: { value: null }, px: { value: 0 }, uThresh: { value: 0 } });

  const grade = pass(/* glsl */ `
    uniform sampler2D tH, tB, tK; uniform float uExposure, uBloom, uTime; uniform vec2 uRes; varying vec2 vUv;
    // filmic curve (ACES fit with its colour matrices, so hot colours roll off toward white)
    vec3 aces(vec3 x) {
      const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      x = IN * x;
      x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
      return clamp(OUT * x, 0.0, 1.0);
    }
    float h(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec2 d = vUv - 0.5;
      float ca = dot(d, d) * 0.0035;
      vec3 c = vec3(texture(tH, vUv - d * ca).r, texture(tH, vUv).g, texture(tH, vUv + d * ca).b);
      // gentle sharpening: sample accumulation softens fine panel lines a little
      vec2 px = 1.0 / uRes;
      vec3 around = (texture(tH, vUv + vec2(px.x, 0.0)).rgb + texture(tH, vUv - vec2(px.x, 0.0)).rgb + texture(tH, vUv + vec2(0.0, px.y)).rgb + texture(tH, vUv - vec2(0.0, px.y)).rgb) * 0.25;
      c = max(c + clamp(c - around, -0.12 * c - 0.004, 0.18 * c + 0.004) * 0.7, 0.0);
      c += texture(tB, vUv).rgb * uBloom * 0.2;
      c += texture(tK, vUv).rgb * vec3(0.3, 0.55, 1.0) * uBloom * 0.07;
      c *= uExposure * (1.0 - dot(d, d) * 0.55);
      c = aces(c * 1.35);
      c = pow(c, vec3(1.0 / 2.2));
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c += vec3(-0.008, 0.0, 0.014) * (1.0 - smoothstep(0.0, 0.45, lum)) * smoothstep(0.0, 0.08, lum);
      float g = h(floor(vUv * uRes) + fract(uTime * 7.13) * 173.0) + h(floor(vUv * uRes) * 1.37 + fract(uTime * 3.77) * 91.0) - 1.0;
      gl_FragColor = vec4(c + g * 0.018 * (1.0 - c * 0.6), 1.0);
    }`,
  {
    tH: { value: hdrRT.texture }, tB: { value: mips[0].texture }, tK: { value: streakB.texture },
    uExposure: { value: 1 }, uBloom: { value: 0.6 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) },
  });

  function refreshTargetReferences() {
    ao.uniforms.tDepth.value = depth;
    ao.uniforms.uTexel.value.set(1 / W, 1 / H);
    combine.uniforms.tS.value = sceneRT.texture;
    combine.uniforms.tA.value = aoRT.texture;
    combine.uniforms.tV.value = volRT.texture;
    add.uniforms.t.value = hdrRT.texture;
    grade.uniforms.tH.value = hdrRT.texture;
    grade.uniforms.tB.value = mips[0].texture;
    grade.uniforms.tK.value = streakB.texture;
    grade.uniforms.uRes.value.set(W, H);
  }
  refreshTargetReferences();

  const camera = new THREE.PerspectiveCamera(40, W / H, 0.5, 30000);
  const right = new THREE.Vector3(), upv = new THREE.Vector3(), fwd = new THREE.Vector3();

  function resize(width, height) {
    const nextWidth = Math.max(2, Math.round(width)), nextHeight = Math.max(2, Math.round(height));
    if (nextWidth === W && nextHeight === H) return false;
    allocateTargets(nextWidth, nextHeight);
    refreshTargetReferences();
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    return true;
  }

  function dispose() {
    disposeTargets();
    tri.dispose();
    for (const material of [ao, combine, add, down, up, streak, grade]) material.dispose();
  }

  // view(i, u) -> { pos, aim, fov, roll, focus, aperture } after posing the world for shutter position u
  function render(world, view, { samples = 1, time = 0, look, aoSamples = 14, volumeSteps = 40 } = {}) {
    if (samples > 1) {
      accumRT ??= rt(W, H);
      renderer.setRenderTarget(accumRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
    }
    let exposure = 1, bloom = 0.6;
    for (let i = 0; i < samples; i++) {
      const k = i + 1;
      const shutter = samples > 1 ? (i + 0.5) / samples - 0.5 : 0;
      const c = view(shutter);
      exposure = c.exposure ?? 1; bloom = c.bloom ?? 0.6;
      camera.fov = c.fov;
      camera.near = c.near ?? 0.5;
      camera.position.copy(c.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(c.aim);
      camera.rotateZ(c.roll || 0);
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(right, upv, fwd);
      fwd.negate();
      const focalPx = H / 2 / Math.tan(THREE.MathUtils.degToRad(c.fov) / 2);
      const focus = c.focus ?? c.pos.distanceTo(c.aim);
      let ox = samples > 1 ? halton(k, 2) - 0.5 : 0, oy = samples > 1 ? halton(k, 3) - 0.5 : 0;
      if (samples > 1 && c.aperture) {
        const [ax, ay] = disk(halton(k, 5), halton(k, 7));
        const dx = ax * c.aperture, dy = ay * c.aperture;
        camera.position.addScaledVector(right, dx).addScaledVector(upv, dy);
        ox -= (dx / focus) * focalPx;
        oy += (dy / focus) * focalPx;
        camera.updateMatrixWorld();
      }
      camera.setViewOffset(W, H, ox, oy, W, H);
      camera.updateProjectionMatrix();
      shared.uNear.value = camera.near;
      shared.uForward.value.copy(fwd);
      shared.uPixel.value = 1 / focalPx;
      shared.uJitter.value = samples > 1 ? halton(k, 11) : 0.5;
      shared.uSteps.value = samples > 4 ? Math.max(volumeSteps, 72) : volumeSteps;

      world.prepare(camera, {
        sunJitter: samples > 1 ? disk(halton(k, 13), halton(k, 17)) : [0, 0],
        pixel: 1 / focalPx,
        res: H / 1080,
      });

      renderer.setRenderTarget(sceneRT);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(world.scene, camera);

      const useAO = aoSamples > 0;
      if (useAO) {
        ao.uniforms.uProj.value.copy(camera.projectionMatrix);
        ao.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
        ao.uniforms.uSeed.value = i;
        ao.uniforms.uAOSamples.value = Math.min(14, Math.max(1, Math.round(aoSamples)));
        run(ao, aoRT);
      }

      const hasVol = volumeSteps > 0 && world.volumes && world.volumes.children.some((m) => m.visible);
      if (hasVol) {
        renderer.setRenderTarget(volRT);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(world.volumes, camera);
      }
      combine.uniforms.uVol.value = hasVol ? 1 : 0;
      combine.uniforms.uAO.value = useAO ? 1 : 0;
      run(combine, hdrRT);
      if (world.fx) {
        renderer.setRenderTarget(hdrRT);
        renderer.render(world.fx, camera);
      }
      if (samples > 1) {
        add.uniforms.w.value = 1 / samples;
        run(add, accumRT);
      }
    }

    // Both inputs to the HDR pass are nonnegative radiance, including additive FX.
    let src = samples === 1 ? hdrRT : accumRT;
    grade.uniforms.tH.value = src.texture;
    mips.forEach((m, i) => {
      down.uniforms.t.value = src.texture;
      down.uniforms.px.value.set(1 / src.width, 1 / src.height);
      down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      run(down, m);
      src = m;
    });
    streak.uniforms.t.value = mips[1].texture;
    streak.uniforms.px.value = 1.6 / streakA.width;
    streak.uniforms.uThresh.value = 1.3;
    run(streak, streakA);
    streak.uniforms.t.value = streakA.texture;
    streak.uniforms.px.value = 11 / streakA.width;
    streak.uniforms.uThresh.value = 0;
    run(streak, streakB);
    for (let i = mips.length - 2; i >= 0; i--) {
      up.uniforms.t.value = mips[i + 1].texture;
      up.uniforms.px.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height);
      run(up, mips[i]);
    }
    grade.uniforms.uExposure.value = exposure;
    grade.uniforms.uBloom.value = bloom;
    present(time);
  }

  function present(time) {
    grade.uniforms.uTime.value = time;
    run(grade, null);
  }

  return {
    render, present, shared, camera, resize, dispose,
    get width() { return W; },
    get height() { return H; },
  };
}
