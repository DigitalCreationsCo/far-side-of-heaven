import * as THREE from 'three';
import { foldGLSL } from '../../sky/fold/index.js';
import * as lens from './lenses.js';

const additive = {
  transparent: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor
};

// Thin-lens image plane at the focus distance. Objects nearer than the
// focus have negative CoC. Lengths are in metres, CoC is a pixel radius.
export function lensRadius(height, fov, focus, fStop, sensorHeight = .036) {
  const f = .5 * sensorHeight / Math.tan(THREE.MathUtils.degToRad(.5 * fov));
  return .5 * height * f * f / (sensorHeight * fStop * Math.max(.001, focus - f));
}

export function createPost({ renderer, width, height, quality = 'preview' }) {
  const final = quality === 'final';
  const aspect = width / height;
  const texel = new THREE.Vector2(1 / width, 1 / height);
  const camera = new THREE.Camera();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const materials = [];
  function pass(name, fragmentShader, bindings, options) {
    const uniforms = {};
    for (const [key, value] of Object.entries(bindings)) uniforms[key] = { value };
    const material = new THREE.ShaderMaterial({
      name, uniforms, vertexShader: lens.screen, fragmentShader,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      toneMapped: false, ...options
    });
    materials.push(material);
    return material;
  }
  const buffers = [];
  function buffer(name, w = width, h = height, depth = false) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: depth, depthTexture: depth ? new THREE.DepthTexture(w, h) : null,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false
    });
    rt.texture.name = name;
    buffers.push(rt);
    return rt;
  }

  const sensor = buffer('film.scene', width, height, true);
  const shutter = buffer('film.shutter');
  const levels = [];
  for (let i = 1; i <= (final ? 6 : 5); ++i) {
    levels.push(buffer('film.halation.' + i, Math.ceil(width / 2 ** i), Math.ceil(height / 2 ** i)));
    if (Math.min(levels.at(-1).width, levels.at(-1).height) < 8) break;
  }
  const integrate = pass('FilmExposure', lens.accumulate, {
    radiance: sensor.texture, zBuffer: sensor.depthTexture, texel,
    nearClip: 0, farClip: 0, logFar: 0, focus: 0, cocInf: 0,
    limitPx: Math.max(4, height / 92), phase: 0, sampleWeight: 1, threshold: 0
  }, { ...additive, defines: { APERTURE_TAPS: final ? 40 : 20 } });
  const fold = pass('FilmFold', lens.lensing(foldGLSL), {
    image: shutter.texture, progress: 0, origin: new THREE.Vector2(), aspect
  });
  const extract = pass('FilmExtract', lens.isolate, { image: null, texel });
  const blur = pass('FilmDown', lens.scatter, { image: null, stride: new THREE.Vector2(), weight: 1 });
  const ratio = .73;
  const veil = pass('FilmUp', lens.scatter, { image: null, stride: new THREE.Vector2(), weight: ratio }, additive);
  const normalize = (1 - ratio) / (1 - ratio ** levels.length);
  const finish = pass('FilmPrint', lens.print, {
    image: null, diffusion: levels[0].texture, aspect,
    fringe: 0, scatterGain: 0, grain: 0, vignette: 0, frameIndex: 0,
    source: new THREE.Vector3(), sampleRadius: new THREE.Vector2(.0026 / aspect, .0026)
  }, { vertexShader: lens.gate, toneMapped: true });

  const triangle = new THREE.Mesh(geometry, integrate);
  triangle.frustumCulled = false;
  function blit(material, destination) {
    triangle.material = material;
    renderer.setRenderTarget(destination);
    renderer.render(triangle, camera);
  }
  function bloom(image) {
    extract.uniforms.image.value = image;
    blit(extract, levels[0]);
    for (let i = 1; i < levels.length; ++i) {
      const prev = levels[i - 1];
      blur.uniforms.stride.value.set(1.4 / prev.width, 1.4 / prev.height);
      blur.uniforms.image.value = prev.texture;
      blit(blur, levels[i]);
    }
    // Each upsample adds to the finer octave just written on the way down.
    // The weights form a normalized geometric series, independent of resolution.
    for (let i = levels.length - 2; i >= 0; --i) {
      const prev = levels[i + 1];
      veil.uniforms.stride.value.set(1 / prev.width, 1 / prev.height);
      veil.uniforms.image.value = prev.texture;
      blit(veil, levels[i]);
    }
  }

  const savedColour = new THREE.Color();
  function render(t, draw, settings = {}) {
    const {
      focus = 30, fov = 45, fStop = 2.8, sensorHeight = .036, exposure = 1,
      near = .05, far = 1e6, shutter: duration = 1 / 120, flare, fold: event
    } = settings;
    const samples = Math.max(1, Math.floor(settings.samples ?? (final ? 3 : 1)));
    const previousTarget = renderer.getRenderTarget();
    const oldAuto = renderer.autoClear;
    const oldMap = renderer.toneMapping;
    const oldExposure = renderer.toneMappingExposure;
    const oldAlpha = renderer.getClearAlpha();
    renderer.getClearColor(savedColour);

    try {
      renderer.autoClear = false;
      renderer.setRenderTarget(shutter);
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
      renderer.setClearColor(savedColour, oldAlpha);

      const u = integrate.uniforms;
      u.nearClip.value = near;
      u.farClip.value = far;
      u.logFar.value = Math.log2(1 + far);
      u.focus.value = Math.max(.05, Math.min(focus, far));
      u.cocInf.value = lensRadius(height, fov, u.focus.value, fStop, sensorHeight);
      u.threshold.value = settings.threshold ?? 1.65;
      u.sampleWeight.value = 1 / samples;
      // The two sides of a fold converge in the same exposure. At the peak,
      // the ring carries exactly half of each world. No preceding frame is read.
      const progress = event?.p || 0;
      const mix = THREE.MathUtils.smoothstep(progress, .421, .579);
      const crossing = mix > 0 && mix < 1;
      const offset = (progress - .5) * .9;
      const root = Math.sqrt(offset * offset + .000144);
      function expose(instant, i, gain) {
        renderer.setRenderTarget(sensor);
        renderer.clear(true, true, false);
        draw(instant, i);
        u.sampleWeight.value = gain / samples;
        u.phase.value = i * .38196601125;
        blit(integrate, shutter);
      }
      for (let i = 0; i < samples; ++i) {
        const dt = duration * ((i + .5) / samples - .5);
        if (crossing) {
          const cut = t - offset;
          expose(cut + Math.min(-.0001, (offset-root)*.5 + dt), i, 1-mix);
          expose(cut + Math.max( .0001, (offset+root)*.5 + dt), i, mix);
        } else {
          expose(t + dt, i, 1);
        }
      }

      let plate = shutter.texture;
      const p = event?.p ?? 0;
      if (p > 0 && p < 1) {
        fold.uniforms.progress.value = p;
        fold.uniforms.origin.value.set(event.centre?.x ?? .5, event.centre?.y ?? .5);
        blit(fold, sensor); // the previous scene buffer is free after the shutter closes
        plate = sensor.texture;
      }
      bloom(plate);
      const v = finish.uniforms;
      v.image.value = plate;
      v.scatterGain.value = normalize * (settings.bloom ?? .075);
      v.grain.value = settings.grain ?? 1;
      v.vignette.value = settings.vignette ?? .15;
      v.fringe.value = (settings.fringe ?? .00058);
      v.frameIndex.value = Math.round(t * 60) % 2880;
      v.source.value.set(flare?.x ?? 0, flare?.y ?? 0, flare?.strength ?? 0);

      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = exposure;
      blit(finish, null);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.autoClear = oldAuto;
      renderer.toneMapping = oldMap;
      renderer.toneMappingExposure = oldExposure;
      renderer.setClearColor(savedColour, oldAlpha);
    }
  }

  function dispose() {
    geometry.dispose();
    for (const material of materials) material.dispose();
    for (const rt of buffers) rt.dispose();
  }
  return { render, dispose };
}
