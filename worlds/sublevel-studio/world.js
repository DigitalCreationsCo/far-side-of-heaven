// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// The studio floor footprint is a 34 x 34 m room centred near z = -2. Its opening camera is
// asymmetrically placed within that room and becomes the authoritative plot frame.
export const boundary = {
  plot: { center: [2.4, 4.8], yaw: 0.22719146680088886 },
  shape: { type: 'rect', center: [0, -2], width: 34, depth: 34, rotation: 0 },
};


// Everything after the first module script is DOM-only furniture: an embedded copy of three.js,
// a paper-certificate canvas, terrain/CRT demos, and a raw-WebGL VHS overlay. The iframe itself is
// invisible in Colonies, so those scripts can only burn CPU/GPU without contributing pixels. Keep
// the main studio module and remove the later scripts during the adapter rewrite; upstream remains
// byte-for-byte untouched.
function stripDomOnlyScripts(html) {
  const moduleOpen = html.search(/<script\s+type=["']module["'][^>]*>/i);
  if (moduleOpen < 0) return html;
  const moduleClose = html.indexOf('</script>', moduleOpen);
  if (moduleClose < 0) return html;
  const end = moduleClose + '</script>'.length;
  return (html.slice(0, end) + html.slice(end).replace(/<script\b[\s\S]*?<\/script>/gi, ''))
    // Megabytes of base64 screenshots/illustrations belong to the invisible marketing-page DOM.
    // The studio scene creates its textures procedurally or from embedded GLB data instead.
    .replace(/<img\b[^>]*>/gi, '');
}

export const create = async ({ loadPage, quality }) => {
  const page = await loadPage('upstream/index.html', { transform: stripDomOnlyScripts });
  // Sublevel exposes its render target through __sblvl. Its private half-float MSAA target is
  // expensive because the host composites into yet another target; drop multisampling and cap the
  // intermediate resolution on tiers where the compositor itself has already reduced output scale.
  const tier = typeof quality === 'string' ? quality : quality?.name ?? 'high';
  const mobile = matchMedia('(pointer: coarse)').matches;
  const api = page.window?.__sblvl;
  if (api && (mobile || tier === 'low' || tier === 'critical')) {
    api.dpr = tier === 'critical' || mobile ? 0.75 : 1;
    if (api.rt && api.rt.samples !== 0) {
      api.rt.samples = 0;
      api.rt.dispose();  // the next render recreates the backing store with the cheaper settings
    }
  }
  return page;
};
