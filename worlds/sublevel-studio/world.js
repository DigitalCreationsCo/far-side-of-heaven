import * as THREE from 'three';
import { optimizeLocalLights } from '../../src/local-lights.js';

// The original single-file page in upstream/index.html is adapted only during the host transform;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// The studio floor footprint is a 34 x 34 m room centred near z = -2. Its opening camera is
// asymmetrically placed within that room and becomes the authoritative plot frame.
export const boundary = {
  floor: 0,
  plot: { center: [2.4, 4.8], yaw: 0 },
  shape: { type: 'rect', center: [0, -2], width: 34, depth: 34, rotation: 0 },
  hardClip: true,
  impostorClip: false,
  portal: {
    edgeFadeFraction: 0.002,
    bandMeters: 1,
    bandMaxFraction: 0.04,
    minNeighborRangeMeters: 3,
  }
};


// Everything after the first module script is DOM-only furniture: an embedded copy of three.js,
// a paper-certificate canvas, terrain/CRT demos, and a raw-WebGL VHS overlay. The iframe itself is
// invisible in the host, so those scripts can only burn CPU/GPU without contributing pixels. Keep
// the main studio module and remove the later scripts during the adapter rewrite; upstream remains
// byte-for-byte untouched.
function patchMainModule(html, { dprCap = 1.5, samples = 2 } = {}) {
  if (!html.includes('function drawStatic(tex, t, blobs)')) return html;
  let patched = html.replace('THREE.PCFSoftShadowMap', 'THREE.PCFShadowMap');
  let patchCount = 0;
  const replaceOnce = (search, replacement, label) => {
    const index = patched.indexOf(search);
    if (index < 0) {
      console.warn(`[sublevel-studio] upstream memory patch skipped; pattern missing: ${label}`);
      return;
    }
    patched = patched.slice(0, index) + replacement + patched.slice(index + search.length);
    patchCount++;
  };
  replaceOnce(
    'const img = g.createImageData(w, h); const d = img.data;',
    'if (!tex.userData.imageData) tex.userData.imageData = g.createImageData(w, h); const img = tex.userData.imageData; const d = img.data;',
    'reuse CRT static ImageData',
  );
  replaceOnce(
    'let DPR = Math.min(window.devicePixelRatio || 1, 1.5);',
    `let DPR = Math.min(window.devicePixelRatio || 1, 1.5, ${dprCap});`,
    'cap initial postprocess DPR',
  );
  replaceOnce(
    'depthBuffer: true, stencilBuffer: false, samples: 2 });',
    `depthBuffer: true, stencilBuffer: false, samples: ${samples} });`,
    'set initial postprocess MSAA samples',
  );
  if (patchCount) console.debug('[sublevel-studio] applied upstream memory patches', { patchCount });
  return patched;
}

function stripDomOnlyScripts(html, adaptation = {}) {
  const moduleOpen = html.search(/<script\s+type=["']module["'][^>]*>/i);
  if (moduleOpen < 0) return html;
  const moduleClose = html.indexOf('</script>', moduleOpen);
  if (moduleClose < 0) return html;
  const end = moduleClose + '</script>'.length;
  const stripped = (html.slice(0, end) + html.slice(end).replace(/<script\b[\s\S]*?<\/script>/gi, ''))
    // Megabytes of base64 screenshots/illustrations belong to the invisible marketing-page DOM.
    // The studio scene creates its textures procedurally or from embedded GLB data instead.
    .replace(/<img\b[^>]*>/gi, '');
  return patchMainModule(stripped, adaptation);
}

function hostBackedDprCap(pageWindow, canvas) {
  const backingWidth = Number(canvas?.width), backingHeight = Number(canvas?.height);
  const cssWidth = Number(canvas?.clientWidth) || Number(pageWindow?.innerWidth) || 0;
  const cssHeight = Number(canvas?.clientHeight) || Number(pageWindow?.innerHeight) || 0;
  if (!Number.isFinite(backingWidth) || !Number.isFinite(backingHeight) || backingWidth <= 0 || backingHeight <= 0 || cssWidth <= 0 || cssHeight <= 0) return null;
  const viewportWidth = Math.max(1, cssWidth), viewportHeight = Math.max(1, cssHeight);
  return Math.max(0.05, Math.min(1.5, backingWidth / viewportWidth, backingHeight / viewportHeight));
}

function fallbackDprCap(tier, mobile) {
  if (mobile || tier === 'critical') return 0.75;
  if (tier === 'low') return 1;
  return null;
}

// The original room has an open perimeter and uses its cream background to fill the gaps.
// Give those pixels real depth when seen as a neighbouring cell, within the clipped footprint.
function createImpostorBackdrop(scene) {
  if (!scene?.background?.isColor) return () => {};
  const { center, width, depth, rotation } = boundary.shape;
  const height = 7.6; // authored ceiling height
  const inset = 0.01; // keep the planes just inside the hard clipping planes
  const halfWidth = width / 2 - inset;
  const halfDepth = depth / 2 - inset;
  const material = new THREE.MeshBasicMaterial({
    color: scene.background, toneMapped: false, fog: false,
  });
  const backdrop = new THREE.Group();
  backdrop.name = 'Studio impostor backdrop';
  backdrop.position.set(center[0], boundary.floor + height / 2, center[1]);
  backdrop.rotation.y = rotation;
  backdrop.visible = false;
  scene.add(backdrop);

  function wall(span, x, z, yaw) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, height), material);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
    backdrop.add(mesh);
    return mesh;
  }

  const west = wall(halfDepth * 2, -halfWidth, 0, Math.PI / 2);
  const east = wall(halfDepth * 2, halfWidth, 0, -Math.PI / 2);
  const north = wall(halfWidth * 2, 0, -halfDepth, 0);
  const south = wall(halfWidth * 2, 0, halfDepth, Math.PI);
  const eye = new THREE.Vector3();
  return frame => {
    backdrop.visible = frame?.isNeighbor === true && !!frame.camera;
    if (!backdrop.visible) return;
    backdrop.worldToLocal(eye.copy(frame.camera.position));
    // Hide entrance-facing planes explicitly so the fallback double-sided depth pass
    // also sees through an open entrance to the interior.
    west.visible = eye.x > -halfWidth;
    east.visible = eye.x < halfWidth;
    north.visible = eye.z > -halfDepth;
    south.visible = eye.z < halfDepth;
  };
}

function adaptPrivatePostprocessTarget(page, canvas, initialTier, mobile) {
  const api = page.window?.__sblvl;
  if (!api) return page;
  const updateBackdrop = createImpostorBackdrop(api.scene);
  if (api.scene?.isScene) {
    optimizeLocalLights(api.scene);
    if (api.rt?.isWebGLRenderTarget) {
      api.rt.depthTexture ??= new THREE.DepthTexture(api.rt.width, api.rt.height);
      page.coverageDepthPass = api.scene;
    }
  }
  const pageWindow = page.window;
  const upstreamMaximumDpr = Math.min(Number(pageWindow?.devicePixelRatio) || 1.5, 1.5);
  const upstreamSamples = 2;
  const adaptation = { targetDpr: null };

  function apply(tier, reason, renderScale = 1) {
    const scale = Number.isFinite(renderScale) ? Math.min(1, Math.max(0.05, renderScale)) : 1;
    const hostCap = hostBackedDprCap(pageWindow, canvas) ?? fallbackDprCap(tier, mobile);
    const cap = hostCap == null ? null : hostCap * scale;
    const targetDpr = cap == null ? upstreamMaximumDpr : Math.min(upstreamMaximumDpr, cap);
    let changed = false;
    if (adaptation.targetDpr == null) {
      if (Number.isFinite(api.dpr) && api.dpr > targetDpr + 0.001) {
        api.dpr = targetDpr;
        changed = true;
      }
      adaptation.targetDpr = targetDpr;
    } else if (Math.abs(targetDpr - adaptation.targetDpr) > 0.005) {
      if (Number.isFinite(api.dpr) && Math.abs(api.dpr - targetDpr) > 0.001) {
        api.dpr = targetDpr;
        changed = true;
      }
      adaptation.targetDpr = targetDpr;
    }

    if (api.rt) {
      const targetSamples = mobile || tier !== 'high' ? 0 : upstreamSamples;
      if (api.rt.samples !== targetSamples) {
        api.rt.samples = targetSamples;
        api.rt.dispose();
        changed = true;
      }
    }
    if (changed) {
      console.debug('[sublevel-studio] adapted private postprocess target', {
        reason, tier, dpr: api.dpr, samples: api.rt?.samples ?? null,
      });
    }
  }

  apply(initialTier, 'load');
  if (typeof page.frame !== 'function') return page;
  const frameOriginal = page.frame;
  return {
    ...page,
    frame(frame) {
      apply(frame?.qualityTier ?? initialTier, 'frame', frame?.renderScale);
      updateBackdrop(frame);
      return frameOriginal.call(page, frame);
    },
  };
}

export const create = async ({ loadPage, quality, canvas }) => {
  const tier = typeof quality === 'string' ? quality : quality?.name ?? 'high';
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const dprCap = hostBackedDprCap(null, canvas) ?? fallbackDprCap(tier, mobile) ?? 1.5;
  const adaptation = {
    dprCap: Number.isFinite(dprCap) ? dprCap : 1.5,
    samples: mobile || tier !== 'high' ? 0 : 2,
  };
  const transform = html => stripDomOnlyScripts(html, adaptation);
  const page = await loadPage('upstream/index.html', { transform });
  // Sublevel exposes its render target through __sblvl. Its private half-float MSAA target is
  // expensive because the host composites into yet another target; align its resolution with the
  // host backing store and drop multisampling whenever the active tier is not high.
  // page.groundDatum = 0;
  // page.groundAt = (x, z) => Math.abs(x) <= 17 && Math.abs(z + 2) <= 17 ? 0 : null;
  page.coverageClip = false;
  return adaptPrivatePostprocessTarget(page, canvas, tier, mobile);
};
