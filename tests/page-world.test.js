import { describe, it, expect } from 'vitest';
import { rewritePage } from '../src/page-world.js';

const urls = { urlPage: 'http://x/worlds/a/upstream/index.html', urlShim: 'blob:shim', urlAddons: 'http://x/vendor/three/addons/' };

describe('rewritePage', () => {
  it('replaces the import map and CDN three.js URLs and injects the frame queue', () => {
    const html = `<html><head><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.176.0/build/three.module.js"}}</script></head>
      <body><script type="module">import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
      import 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/build/three.module.min.js';</script></body></html>`;
    const out = rewritePage(html, urls);
    expect(out.match(/type="importmap"/g)).toHaveLength(1);
    expect(out).toContain('"three":"blob:shim"');
    expect(out).toContain("import('http://x/vendor/three/addons/loaders/GLTFLoader.js')");
    expect(out).toContain("import 'blob:shim'");
    expect(out).toContain('<base href="http://x/worlds/a/upstream/index.html">');
    expect(out).toContain('__coloniesTick');
    expect(out.indexOf('__coloniesTick')).toBeLessThan(out.indexOf('<body>'));
  });
  it('works without a head element', () => {
    expect(rewritePage('<p>hi</p>', urls).startsWith('<base')).toBe(true);
  });
});
