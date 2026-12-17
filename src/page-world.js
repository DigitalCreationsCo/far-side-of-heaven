// Runs an unmodified single-page three.js site as a world.
//
// The page is loaded into an invisible same-origin iframe. Its import map is rewritten so that
// `three` resolves to a shim exporting the host's three.js classes and the world's view of the shared
// renderer, and requestAnimationFrame is replaced by a queue the host flushes when it draws the
// world. The page keeps its own DOM, assets and code; the host steers its camera (see adoptCamera).
import * as THREE from '../vendor/three/three.module.js';
import { APP_NAME } from './app-name.js';
import { fetchAsset } from './assets.js';

const READY_TIMEOUT_MS = 90000, PUMP_INTERVAL_MS = 16;
const log = (level, ...args) => console[level]('[page-world]', ...args);

const RAF_QUEUE = `<script>(() => {
  // three.js checks buffers with instanceof, which fails across realms: build typed arrays with the
  // host's constructors so the page's geometry is accepted by the host's three.js.
  for (const name of ['ArrayBuffer', 'DataView', 'Float32Array', 'Float64Array', 'Int8Array', 'Int16Array', 'Int32Array',
    'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'BigInt64Array', 'BigUint64Array']) window[name] = parent[name];
  let queue = [], next = 0;
  window.__worldPageErrors = [];
  addEventListener('error', event => { window.__worldPageErrors.push(String(event.error?.stack || event.message)); console.error('[page]', event.error || event.message); });
  addEventListener('unhandledrejection', event => { window.__worldPageErrors.push(String(event.reason?.stack || event.reason)); console.error('[page]', event.reason); });
  window.requestAnimationFrame = callback => { queue.push([++next, callback]); return next; };
  window.cancelAnimationFrame = id => { queue = queue.filter(entry => entry[0] !== id); };
  window.__worldPageTick = time => {
    const due = queue; queue = [];
    for (const [, callback] of due) { try { callback(time); } catch (error) { console.error('[page]', error); } }
  };
})();</script>`;

function shimSource(id) {
  const names = Object.keys(THREE).filter(name => name !== 'WebGLRenderer' && /^[A-Za-z_$][\w$]*$/.test(name));
  return `const bridge = parent.__worldPageBridges[${JSON.stringify(id)}], T = bridge.THREE;
export const { ${names.join(', ')} } = T;
export function WebGLRenderer(parameters = {}) { return bridge.acquire(parameters); }
export default T;`;
}

/** Rewrites a page so every three.js import resolves to the host's copy. Exported for tests. */
export function rewritePage(html, { urlPage, urlShim, urlAddons }) {
  // An import map prefix and a CDN directory rewrite both only work with the trailing slash, and
  // Vite hands `.../three/addons/` back as `.../three/addons`; a slashless prefix blocks every import.
  const addons = urlAddons.replace(/\/+$/, '') + '/';
  const importMap = JSON.stringify({ imports: { three: urlShim, 'three/addons/': addons, 'three/examples/jsm/': addons } });
  let rewritten = html.replace(/<script\s+type=["']importmap["'][^>]*>[\s\S]*?<\/script>/gi, '');
  rewritten = rewritten
    .replace(/https:\/\/[^"'\s)]*three(?:@|\.js\/)[\d.]+\/examples\/jsm\//g, addons)
    .replace(/https:\/\/[^"'\s)]*three(?:@|\.js\/)[\d.]+\/build\/three\.module(?:\.min)?\.js/g, urlShim)
    .replaceAll('https://cdn.jsdelivr.net/npm/meshoptimizer@1.2.0/meshopt_decoder.mjs',
      new URL('../vendor/meshoptimizer/meshopt_decoder.mjs', import.meta.url).href);
  const head = `<base href="${urlPage}"><script>history.replaceState(null, '', ${JSON.stringify(urlPage)});</script>${RAF_QUEUE}<script type="importmap">${importMap}</script>`;
  return /<head[^>]*>/i.test(rewritten) ? rewritten.replace(/<head[^>]*>/i, match => match + head) : head + rewritten;
}

/** Writes multi-megabyte single-file worlds in parser-sized pieces. One document.write() call with a
 * 4 MB HTML string creates a monolithic parse/compile task; chunking lets the host render between
 * chunks while preserving normal document.write parser semantics. */
async function writeDocumentProgressively(document, html, signal) {
  const CHUNK_CHARS = 192 * 1024;
  document.open();
  let offset = 0;
  while (offset < html.length) {
    signal.throwIfAborted();
    let end = Math.min(html.length, offset + CHUNK_CHARS);
    // Never split a surrogate pair; doing so would corrupt a character inside the source text.
    const lead = html.charCodeAt(end - 1), trail = html.charCodeAt(end);
    if (end < html.length && lead >= 0xD800 && lead <= 0xDBFF && trail >= 0xDC00 && trail <= 0xDFFF) end--;
    document.write(html.slice(offset, end));
    offset = end;
    if (offset < html.length) await new Promise(resolve => requestAnimationFrame(resolve));
  }
  document.close();
}

export async function loadPage(world, urlWorlds, path, { readyWhen = null, transform = null } = {}) {
  const urlPage = new URL(path, new URL(`${world.id}/`, urlWorlds)).href;
  const { signal } = world.controller;
  const response = await fetchAsset(urlPage, signal);
  if (!response.ok) throw new Error(`[page-world] ${response.status} ${response.statusText} for ${urlPage}`);
  const source = await response.text();
  signal.throwIfAborted();
  window.__worldPageBridges ??= {};
  window.__worldPageBridges[world.id] = {
    THREE,
    acquire: parameters => world.acquireRenderer(parameters),
  };
  const urlShim = URL.createObjectURL(new Blob([shimSource(world.id)], { type: 'text/javascript' }));
  const iframe = document.createElement('iframe');
  iframe.title = `${world.manifest.name} (rendered into ${APP_NAME})`;
  iframe.setAttribute('aria-hidden', 'true'); iframe.tabIndex = -1;
  iframe.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;opacity:0;pointer-events:none;z-index:-1';
  const sourceTransformed = transform ? await transform(source) : source;
  signal.throwIfAborted();
  const html = rewritePage(sourceTransformed, { urlPage, urlShim, urlAddons: new URL('../vendor/three/addons/', import.meta.url).href });

  // Written into a same-origin blank document rather than srcdoc, so location.href is a real URL
  // (the replaceState above points it at the page) and pages can resolve assets against it.
  document.body.append(iframe);
  const pageWindow = iframe.contentWindow;
  const nativeFetch = pageWindow.fetch.bind(pageWindow);
  pageWindow.fetch = (input, options) => {
    // three.js FileLoader normally passes a Request rather than a bare string. Preserve the page's
    // custom fetches, but route ordinary same-origin asset requests through the worker cache/abort path.
    const inputUrl = typeof input === 'string' || input instanceof URL ? String(input) : (input?.url ?? input?.href);
    const headerCount = input?.headers ? [...input.headers.keys()].length : 0;
    if (inputUrl && !options && !headerCount) {
      const url = new URL(inputUrl, urlPage);
      if (url.origin === location.origin && /\.(glb|gltf|bin|webp|png|jpe?g)$/i.test(url.pathname)) {
        return fetchAsset(url.href, signal);
      }
    }
    return nativeFetch(input, options);
  };
  function close() {
    iframe.remove();
    URL.revokeObjectURL(urlShim);
    delete window.__worldPageBridges[world.id];
  }
  try {
    await writeDocumentProgressively(iframe.contentDocument, html, signal);
  } catch (error) {
    close();
    throw error;
  }
  const tick = () => iframe.contentWindow?.__worldPageTick?.(performance.now());
  // The page's startup usually waits on animation frames, so drive them until it draws by itself.
  const pump = setInterval(tick, PUMP_INTERVAL_MS);
  const started = performance.now();
  try {
    await new Promise((resolve, reject) => {
      const check = setInterval(() => {
        if (signal.aborted) { clearInterval(check); reject(signal.reason); return; }
        const page = iframe.contentWindow;
        const ready = world.adoption?.anchor && (!readyWhen || readyWhen(page));
        if (ready) { clearInterval(check); resolve(); }
        else if (performance.now() - started > READY_TIMEOUT_MS) { clearInterval(check); reject(new Error(`page did not draw within ${READY_TIMEOUT_MS / 1000} s`)); }
      }, 100);
    });
  } catch (error) {
    clearInterval(pump); close();
    throw error;
  }
  clearInterval(pump);
  log('info', `"${world.id}" page is drawing after ${Math.round(performance.now() - started)} ms`);
  return {
    window: iframe.contentWindow,
    frame: ({ time }) => { tick(); world.state.animationLoop?.(time * 1000); },
    resize: () => {},
    dispose: close,
  };
}
