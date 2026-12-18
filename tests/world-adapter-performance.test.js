import { afterEach, describe, expect, it, vi } from 'vitest';
import { create as createSublevel } from '../worlds/sublevel-studio/world.js';
import { Color, PerspectiveCamera, Scene } from '../vendor/three/three.module.js';

afterEach(() => vi.unstubAllGlobals());

function sublevelHarness({ mobile = true, devicePixelRatio = 1.5, includeFrame = true } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: mobile }));
  const rt = { samples: 2, dispose: vi.fn() };
  const api = { dpr: 1.5, rt };
  const frame = vi.fn();
  const page = {
    window: { __sblvl: api, devicePixelRatio, innerWidth: 1280, innerHeight: 720 },
    ...(includeFrame ? { frame } : {}),
  };
  const calls = [];
  const loadPage = vi.fn(async (path, options) => {
    calls.push({ path, options });
    return page;
  });
  return { rt, api, page, frame, calls, loadPage };
}

function studioModuleHtml() {
  return [
    '<html><head><script type="module">',
    'function drawStatic(tex, t, blobs) {',
    '  const img = g.createImageData(w, h); const d = img.data;',
    '}',
    'let DPR = Math.min(window.devicePixelRatio || 1, 1.5);',
    'const rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, samples: 2 });',
    '</script><script>domOnly()</script></head><body><img src="data:image/webp;base64,abc"></body></html>',
  ].join('\n');
}

describe('sublevel-studio performance adaptation', () => {
  it('exports the cream backdrop inside the clipped plot only for impostors', async () => {
    const { api, loadPage } = sublevelHarness();
    api.scene = new Scene();
    api.scene.background = new Color(0xb9b09d);
    const instance = await createSublevel({ loadPage, quality: 'critical' });
    const backdrop = api.scene.getObjectByName('Studio impostor backdrop');
    expect(backdrop.visible).toBe(false);
    const camera = new PerspectiveCamera();
    camera.position.set(-20, 1.7, 20);
    instance.frame({ camera, isNeighbor: true });
    expect(backdrop.visible).toBe(true);
    const [west, east, north, south] = backdrop.children;
    expect([west.visible, east.visible, north.visible, south.visible]).toEqual([false, true, true, false]);
    for (const wall of backdrop.children) {
      expect(wall.material.color.equals(api.scene.background)).toBe(true);
      expect(wall.material.depthWrite).toBe(true);
    }
    camera.position.set(20, 1.7, -22);
    instance.frame({ camera, isNeighbor: true });
    expect([west.visible, east.visible, north.visible, south.visible]).toEqual([true, false, false, true]);
    instance.frame({ camera, isNeighbor: false });
    expect(backdrop.visible).toBe(false);
  });

  it('strips DOM-only scripts after the main module without changing upstream', async () => {
    const { calls, loadPage } = sublevelHarness();
    await createSublevel({ loadPage, quality: { name: 'critical' } });
    const html = [
      '<html><head><script type="importmap">{}</script><script type="module">main()</script>',
      '<script>embeddedThree()</script><script><span></script>',
      '</head><body><img src="data:image/webp;base64,abc"><script>domOnly()</script></body></html>',
    ].join('');
    const transformed = calls[0].options.transform(html);
    expect(transformed).toContain('main()');
    expect(transformed).not.toContain('embeddedThree()');
    expect(transformed).not.toContain('domOnly()');
    expect(transformed).not.toContain('data:image/webp');
    expect(transformed).toContain('</body></html>');
  });

  it('reuses static ImageData and initializes the private target with constrained settings', async () => {
    const { calls, loadPage } = sublevelHarness();
    await createSublevel({ loadPage, quality: { name: 'critical' } });
    const transformed = calls[0].options.transform(studioModuleHtml());
    expect(transformed).toContain('tex.userData.imageData = g.createImageData(w, h)');
    expect(transformed).toContain('const img = tex.userData.imageData;');
    expect(transformed).not.toContain('const img = g.createImageData(w, h);');
    expect(transformed).toContain('let DPR = Math.min(window.devicePixelRatio || 1, 1.5, 0.75);');
    expect(transformed).toContain('samples: 0 });');
    expect(transformed).not.toContain('domOnly()');
  });

  it('warns and preserves the module when an upstream memory patch pattern is missing', async () => {
    const { calls, loadPage } = sublevelHarness();
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await createSublevel({ loadPage, quality: { name: 'critical' } });
    const html = studioModuleHtml().replace('  const img = g.createImageData(w, h); const d = img.data;\n', '');
    const transformed = calls[0].options.transform(html);
    expect(transformed).toContain('function drawStatic');
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('reuse CRT static ImageData'));
    warning.mockRestore();
  });

  it('returns the page unchanged when the upstream memory API is absent', async () => {
    const { loadPage, page } = sublevelHarness();
    delete page.window.__sblvl;
    const instance = await createSublevel({ loadPage, quality: { name: 'high' } });
    expect(instance).toBe(page);
  });


  it('leaves malformed or incomplete module HTML unchanged', async () => {
    const { calls, loadPage } = sublevelHarness();
    await createSublevel({ loadPage, quality: { name: 'high' } });
    const transform = calls[0].options.transform;
    expect(transform('<html><body>no module</body></html>')).toBe('<html><body>no module</body></html>');
    expect(transform('<script type="module">unterminated')).toBe('<script type="module">unterminated');
  });

  it('warns for every missing memory patch without applying a partial patch count', async () => {
    const { calls, loadPage } = sublevelHarness({ mobile: false });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await createSublevel({ loadPage, quality: { name: 'high' } });
    const html = studioModuleHtml()
      .replace('  const img = g.createImageData(w, h); const d = img.data;\n', '')
      .replace('let DPR = Math.min(window.devicePixelRatio || 1, 1.5);', '')
      .replace('depthBuffer: true, stencilBuffer: false, samples: 2 });', '');
    calls[0].options.transform(html);
    expect(warning).toHaveBeenCalledTimes(3);
    warning.mockRestore();
  });

  it('uses conservative defaults when quality, media, canvas, target, and frame details are unavailable', async () => {
    vi.stubGlobal('matchMedia', undefined);
    const frame = vi.fn();
    const api = { dpr: Number.NaN };
    const page = { window: { __sblvl: api, devicePixelRatio: 'invalid' }, frame };
    const calls = [];
    const loadPage = vi.fn(async (path, options) => { calls.push({ path, options }); return page; });
    const canvas = { width: 0, height: 0, clientWidth: 0, clientHeight: 0 };
    const instance = await createSublevel({ loadPage, quality: 'high', canvas });
    expect(api.dpr).toBeNaN();
    expect(calls[0].options.transform(studioModuleHtml())).toContain('let DPR = Math.min(window.devicePixelRatio || 1, 1.5, 1.5);');
    instance.frame({ renderScale: Number.NaN });
    expect(api.dpr).toBeNaN();
    expect(frame).toHaveBeenCalledWith({ renderScale: Number.NaN });
  });

  it('uses the low-quality fallback and clamps extreme dynamic render scales', async () => {
    const { api, calls, loadPage } = sublevelHarness({ mobile: false });
    const instance = await createSublevel({ loadPage, quality: { name: 'low' } });
    expect(api.dpr).toBe(1);
    expect(calls[0].options.transform(studioModuleHtml())).toContain('let DPR = Math.min(window.devicePixelRatio || 1, 1.5, 1);');
    instance.frame({ qualityTier: 'critical', renderScale: 0.001 });
    expect(api.dpr).toBeCloseTo(0.0375);
  });

  it('drops private render-target multisampling and caps intermediate DPR on constrained tiers', async () => {
    const { api, rt, loadPage } = sublevelHarness();
    await createSublevel({ loadPage, quality: { name: 'critical' } });
    expect(api.dpr).toBe(0.75);
    expect(rt.samples).toBe(0);
    expect(rt.dispose).toHaveBeenCalledOnce();
  });

  it('caps high-quality intermediate DPR to the host backing-store ratio', async () => {
    const { api, rt, loadPage } = sublevelHarness({ mobile: false });
    const canvas = { width: 960, height: 540, clientWidth: 1920, clientHeight: 1080 };
    await createSublevel({ loadPage, quality: { name: 'high' }, canvas });
    expect(api.dpr).toBe(0.5);
    expect(rt.samples).toBe(2);
    expect(rt.dispose).not.toHaveBeenCalled();
  });

  it('reacts to dynamic quality tier and render scale through the frame wrapper', async () => {
    const { api, rt, frame, loadPage } = sublevelHarness({ mobile: false, devicePixelRatio: 2 });
    const canvas = { width: 1920, height: 1080, clientWidth: 1280, clientHeight: 720 };
    const instance = await createSublevel({ loadPage, quality: { name: 'high' }, canvas });
    expect(api.dpr).toBe(1.5);
    expect(rt.dispose).not.toHaveBeenCalled();

    const balancedFrame = { qualityTier: 'balanced', renderScale: 0.5 };
    instance.frame(balancedFrame);
    expect(api.dpr).toBe(0.75);
    expect(rt.samples).toBe(0);
    expect(rt.dispose).toHaveBeenCalledOnce();
    expect(frame).toHaveBeenCalledWith(balancedFrame);

    instance.frame({ qualityTier: 'high', renderScale: 1 });
    expect(api.dpr).toBe(1.5);
    expect(rt.samples).toBe(2);
    expect(rt.dispose).toHaveBeenCalledTimes(2);
  });

  it('disables multisampling immediately for desktop balanced quality', async () => {
    const { rt, loadPage } = sublevelHarness({ mobile: false });
    await createSublevel({ loadPage, quality: { name: 'balanced' } });
    expect(rt.samples).toBe(0);
    expect(rt.dispose).toHaveBeenCalledOnce();
  });

  it('returns the original page object when no frame wrapper is needed', async () => {
    const { page, loadPage } = sublevelHarness({ includeFrame: false });
    const instance = await createSublevel({ loadPage, quality: { name: 'high' } });
    expect(instance).toBe(page);
  });
});
