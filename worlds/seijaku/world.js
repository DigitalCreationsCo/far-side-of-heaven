// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// Keep the opening position, but align movement with the axis-aligned courtyard instead of
// inheriting the opening camera's angle. The outer wall trim sets the clip, including through
// the gateway: the eave overhang and the decorative lawn are both outside the plot.
export const boundary = {
  plot: { center: [1.8, 30.5], yaw: 0 },
  shape: { type: 'rect', center: [-0.5, 2], width: 29.68, depth: 58.68, rotation: 0 },
  hardClip: true,
  // The 2.3 m gate opening about scene x=0.05, relative to the plot origin at x=1.8.
  openings: [{ side: 'south', span: [-2.9, -0.6] }],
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
  return html.slice(0, start) + `const door = new THREE.Group();
    door.position.x = sx * (w / 2);
    door.rotation.y = -sx * Math.PI / 2;
    const leafOffset = new THREE.Group();
    leafOffset.position.x = -door.position.x;
    door.add(leafOffset);
    g.add(door);
    ${doors}` + html.slice(end);
}

export const create = async ({ loadPage, quality }) => {
  // The upstream page already supports these rendering switches; use them rather than editing it.
  // Continuous leaf shadows and GTAO dominate the draw-call/vertex budget on mobile, and host-side
  // resolution scaling cannot reduce that cost. Low tiers trade those effects for the 44 fps target.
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
  clipEffects(page.window.__scene);
  return page;
};
