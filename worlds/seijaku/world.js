// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// Keep the opening position, but align movement with the axis-aligned courtyard instead of
// inheriting the opening camera's angle. The portal fits the wall caps and south gate eave,
// not the 1,200 m decorative ground plane.
export const boundary = {
  plot: { center: [1.8, 30.5], yaw: 0 },
  shape: { type: 'rect', center: [-0.5, 2.33], width: 29.68, depth: 59.34, rotation: 0 },
};

export const create = ({ loadPage, quality }) => {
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
  return loadPage(`upstream/index.html${suffix}`, {
    readyWhen: page => {
      const loader = page.document.getElementById('loader');
      return !loader || loader.classList.contains('done');
    },
  });
};
