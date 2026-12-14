import { afterEach, describe, expect, it, vi } from 'vitest';
import { create as createSublevel } from '../worlds/sublevel-studio/world.js';

afterEach(() => vi.unstubAllGlobals());

function sublevelHarness() {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const rt = { samples: 2, dispose: vi.fn() };
  const api = { dpr: 2, rt };
  const page = { window: { __sblvl: api } };
  const calls = [];
  const loadPage = vi.fn(async (path, options) => {
    calls.push({ path, options });
    return page;
  });
  return { rt, api, page, calls, loadPage };
}

describe('sublevel-studio performance adaptation', () => {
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

  it('drops private render-target multisampling and caps intermediate DPR on constrained tiers', async () => {
    const { api, rt, loadPage } = sublevelHarness();
    await createSublevel({ loadPage, quality: { name: 'critical' } });
    expect(api.dpr).toBe(0.75);
    expect(rt.samples).toBe(0);
    expect(rt.dispose).toHaveBeenCalledOnce();
  });

  it('leaves desktop high quality untouched', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const rt = { samples: 2, dispose: vi.fn() };
    const api = { dpr: 1.5, rt };
    const loadPage = vi.fn(async () => ({ window: { __sblvl: api } }));
    await createSublevel({ loadPage, quality: { name: 'high' } });
    expect(api.dpr).toBe(1.5);
    expect(rt.samples).toBe(2);
    expect(rt.dispose).not.toHaveBeenCalled();
  });
});
