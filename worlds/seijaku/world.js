import { batchArchitecture } from './architecture.js';
import { batchGardenShadows } from './shadow-batches.js';
import { indexRepeatedVertices } from '../../src/index-instances.js';
// Pond water surface level for cross-world impostor height alignment.
// The pond Reflector is at y=0 with rim stone at y=-0.012.
export const POND_SURFACE_ATLAS_METERS = 0;

// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// Keep the opening position, but align movement with the axis-aligned courtyard instead of
// inheriting the opening camera's angle. The inner wall face defines the collision boundary,
// stopping at the actual courtyard interior rather than the outer trim.
// Inner wall face coordinates from upstream: [[-15.2, -27.2], [14.2, -27.2], [14.2, 31.2], [-15.2, 31.2]]
export const boundary = {
  floor: 0,
  plot: { center: [1.8, 30.5], yaw: 0 },
  shape: { type: 'rect', center: [-0.5, 2], width: 28.9, depth: 68.3, rotation: 0 },
  hardClip: false,
  openings: [{ side: 'south', span: [-2.9, -0.6] }],
  portal: {
    edgeFadeFraction: 0.02,
    // bandMeters: 1,
    // bandMaxFraction: 0.04,
    minNeighborRangeMeters: 5,
  },
};

function clipEffects(scene) {
  scene?.traverse(object => {
    for (const material of [].concat(object.material ?? [])) {
      // Keep the sky shell as sky. The garden's custom world-space effects must clip just
      // like the built-in mesh materials; recover their final position after billboard offsets.
      if (!material.isShaderMaterial || material.uniforms.uPano || material.clipping) continue;
      material.clipping = true;
      material.vertexShader = `
#include <clipping_planes_pars_vertex>
#define main effectMain
${material.vertexShader}
#undef main
void main() {
  effectMain();
  #if NUM_CLIPPING_PLANES > 0
    vec4 viewPosition = inverse(projectionMatrix) * gl_Position;
    vClipPosition = -viewPosition.xyz / viewPosition.w;
  #endif
}`;
      material.fragmentShader = `
#include <clipping_planes_pars_fragment>
#define main effectMain
${material.fragmentShader}
#undef main
void main() {
  #undef ALPHA_TO_COVERAGE
  #include <clipping_planes_fragment>
  effectMain();
}`;
      material.needsUpdate = true;
    }
  });
}

function openFrontGate(html) {
  // Keep the upstream gate meshes, but hang each leaf and its fittings on an open hinge.
  const leaf = 'const geos = [], cx = sx * (lw / 2 + 0.01);';
  const sill = 'const sill = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w + 0.5, 0.1, 0.56)';
  const start = html.indexOf(leaf), end = html.indexOf(sill, start);
  if (start < 0 || end < 0) throw new Error('Seijaku front gate source no longer matches the walking adapter');
  const doors = html.slice(start, end).replaceAll('g.add(', 'leafOffset.add(');
  const opened = html.slice(0, start) + `const door = new THREE.Group();
    door.position.x = sx * (w / 2);
    door.rotation.y = -sx * Math.PI / 2;
    const leafOffset = new THREE.Group();
    leafOffset.position.x = -door.position.x;
    door.add(leafOffset);
    g.add(door);
    ${doors}` + html.slice(end);
  // Capture explicit raised walking surfaces from the house builder at page construction.
  // These are the source's own metre coordinates, including the tatami top thickness.
  // The invisible page header samples the rendered frame.
  // It never contributes to the shared framebuffer.
  return opened
    .replace('if (!capture) chromeSample(renderer, renderer.domElement);', '')
    .replace('  hdr.update(now);', '')
    .replace('if (capture) ui.snap(t, t / T); else ui.update(t, t / T);', '')
    .replaceAll('THREE.PCFSoftShadowMap', 'THREE.PCFShadowMap')
    // The walking host has no scroll-driven day/night change. The light pool
    // still reserves evening lights, including a shadowed spot, at zero gain.
    .replace('  renderer.shadowMap.needsUpdate = !(pose', `
      for (const bank of [pool.points, pool.rects, pool.spots]) {
        for (const light of bank) light.visible = light.intensity !== 0;
      }
      renderer.shadowMap.needsUpdate = !(pose`)
    // Only the perspective pass needs MSAA and depth. Keep that resolved target
    // intact for border coverage while the full-screen passes ping-pong colour.
    .replace('const composer = new EffectComposer(renderer, rt);', `
      rt.depthTexture = new THREE.DepthTexture(size.x, size.y);
      const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y,
        { type: THREE.HalfFloatType, depthBuffer: false }));`)
    .replace('composer.addPass(renderPass);', `
      const drawScene = renderPass.render.bind(renderPass);
      renderPass.render = (r, write, read, ...args) => {
        rt.setSize(read.width, read.height);
        drawScene(r, write, rt, ...args);
      };
      const first = opts.ao ? gtao : rays;
      const processScene = first.render.bind(first);
      first.render = (r, write, read, ...args) => processScene(r, write, rt, ...args);
      composer.addPass(renderPass);`)
    .replace('  const X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Z0 = Math.min(z0, z1), Z1 = Math.max(z0, z1);',
      '  (window.__hostFloorRects ??= []).push([x0,z0,x1,z1,y]);\n  const X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Z0 = Math.min(z0, z1), Z1 = Math.max(z0, z1);')
    .replace('function tatamiFloor(x0, z0, x1, z1, y) {',
      'function tatamiFloor(x0, z0, x1, z1, y) { (window.__hostFloorRects ??= []).push([x0,z0,x1,z1,y+0.055]);');
}

export const create = async ({ loadPage, quality, breathe }) => {
  // The upstream page already supports these rendering switches; use them rather than editing it.
  // Continuous leaf shadows and GTAO dominate the draw-call/vertex budget on mobile, and host-side
  // resolution scaling cannot reduce that cost. Low tiers trade those effects on lower-powered devices.
  const tier = typeof quality === 'string' ? quality : quality?.name ?? 'high';
  const mobile = matchMedia('(pointer: coarse)').matches;
  const options = [];
  if (mobile || tier === 'low' || tier === 'critical') options.push('noao', 'nobloom', 'noreflect');
  if (mobile || tier === 'critical') options.push('noshadow', 'points=4', 'rects=0', 'spots=0');
  else if (tier === 'low') options.push('points=6', 'rects=0', 'spots=0');
  const suffix = options.length ? `?${options.join('&')}` : '';
  const page = await loadPage(`upstream/index.html${suffix}`, {
    transform: openFrontGate,
    readyWhen: page => {
      const loader = page.document.getElementById('loader');
      return !loader || loader.classList.contains('done');
    },
  });
  if (page.window.__scene) {
    try {
      await batchArchitecture(page.window.__scene, breathe);
    } catch (error) {
      page.dispose();
      throw error;
    }
    indexRepeatedVertices(page.window.__scene);
    if (!options.includes('noshadow')) batchGardenShadows(page.window.__scene);
  }
  clipEffects(page.window.__scene);
  page.colorOnlyOutput = true;
  page.coverageDepthPass = page.window.__scene;
  const floors = page.window.__hostFloorRects ?? [];
  const groundAt = (x, z) => {
    // The surrounding moss and gravel are authored at ~0, with earth underlying the pond.
    let height = 0;
    for (const [x0, z0, x1, z1, y] of floors) {
      if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1)
        && z >= Math.min(z0, z1) && z <= Math.max(z0, z1)) height = Math.max(height, y);
    }
    return height;
  };
  page.groundDatum = 0; // Align the authored courtyard floor with the ground worlds.
  page.groundAt = groundAt;
  page.shadowGroundAt = (x, z) => {
    // Do not project a contact shadow onto the pond's reflective water.
    if (x > -7 && x < 6 && z > -22 && z < -12) return null;
    return groundAt(x, z);
  };
  // Allow neighboring worlds to render Seijaku at pond water level when appropriate.
  page.impostorEyeHeight = (worldId, ni, nj, neighborGroundDatum) => {
    // Return pond surface level for water surface alignment with neighboring worlds.
    return POND_SURFACE_ATLAS_METERS;
  };
  return page;
};
