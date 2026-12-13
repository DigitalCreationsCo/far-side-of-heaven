// Runs an unmodified single-page three.js site as a world.
//
// The page is loaded into an invisible same-origin iframe. Its import map is rewritten so that
// `three` resolves to a shim exporting the host's three.js classes and the world's view of the shared
// renderer, and requestAnimationFrame is replaced by a queue the host flushes when it draws the
// world. The page keeps its own DOM, assets and code; the host steers its camera (see adoptCamera).
import * as THREE from '../vendor/three/three.module.js';

const READY_TIMEOUT_MS = 90000, PUMP_INTERVAL_MS = 16;
const log = (level, ...args) => console[level]('[page-world]', ...args);

const RAF_QUEUE = `<script>(() => {
  // three.js checks buffers with instanceof, which fails across realms: build typed arrays with the
  // host's constructors so the page's geometry is accepted by the host's three.js.
  for (const name of ['ArrayBuffer', 'DataView', 'Float32Array', 'Float64Array', 'Int8Array', 'Int16Array', 'Int32Array',
    'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'BigInt64Array', 'BigUint64Array']) window[name] = parent[name];
  let queue = [], next = 0;
  window.__coloniesErrors = [];
  addEventListener('error', event => { window.__coloniesErrors.push(String(event.error?.stack || event.message)); console.error('[page]', event.error || event.message); });
  addEventListener('unhandledrejection', event => { window.__coloniesErrors.push(String(event.reason?.stack || event.reason)); console.error('[page]', event.reason); });
  window.requestAnimationFrame = callback => { queue.push([++next, callback]); return next; };
  window.cancelAnimationFrame = id => { queue = queue.filter(entry => entry[0] !== id); };
  window.__coloniesTick = time => {
    const due = queue; queue = [];
    for (const [, callback] of due) { try { callback(time); } catch (error) { console.error('[page]', error); } }
  };
})();</script>`;

function shimSource(id) {
  const names = Object.keys(THREE).filter(name => name !== 'WebGLRenderer' && /^[A-Za-z_$][\w$]*$/.test(name));
  return `const bridge = parent.__coloniesPages[${JSON.stringify(id)}], T = bridge.THREE;
export const { ${names.join(', ')} } = T;
export function WebGLRenderer(parameters = {}) { return bridge.acquire(parameters); }
export default T;`;
}

/** Rewrites a page so every three.js import resolves to the host's copy. Exported for tests. */
export function rewritePage(html, { urlPage, urlShim, urlAddons }) {
  const importMap = JSON.stringify({ imports: { three: urlShim, 'three/addons/': urlAddons, 'three/examples/jsm/': urlAddons } });
  let rewritten = html.replace(/<script\s+type=["']importmap["'][^>]*>[\s\S]*?<\/script>/gi, '');
  rewritten = rewritten
    .replace(/https:\/\/[^"'\s)]*three(?:@|\.js\/)[\d.]+\/examples\/jsm\//g, urlAddons)
    .replace(/https:\/\/[^"'\s)]*three(?:@|\.js\/)[\d.]+\/build\/three\.module(?:\.min)?\.js/g, urlShim);
  const head = `<base href="${urlPage}"><script>history.replaceState(null, '', ${JSON.stringify(urlPage)});</script>${RAF_QUEUE}<script type="importmap">${importMap}</script>`;
  return /<head[^>]*>/i.test(rewritten) ? rewritten.replace(/<head[^>]*>/i, match => match + head) : head + rewritten;
}

export async function loadPage(world, urlWorlds, path, { readyWhen = null } = {}) {
  const urlPage = new URL(path, new URL(`${world.id}/`, urlWorlds)).href;
  const response = await fetch(urlPage);
  if (!response.ok) throw new Error(`[page-world] ${response.status} ${response.statusText} for ${urlPage}`);
  window.__coloniesPages ??= {};
  window.__coloniesPages[world.id] = {
    THREE,
    acquire: parameters => world.acquireRenderer(parameters),
  };
  const urlShim = URL.createObjectURL(new Blob([shimSource(world.id)], { type: 'text/javascript' }));
  const iframe = document.createElement('iframe');
  iframe.title = `${world.manifest.name} (rendered into Colonies)`;
  iframe.setAttribute('aria-hidden', 'true'); iframe.tabIndex = -1;
  iframe.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;opacity:0;pointer-events:none;z-index:-1';
  const html = rewritePage(await response.text(), { urlPage, urlShim, urlAddons: new URL('../vendor/three/addons/', import.meta.url).href });

  // Written into a same-origin blank document rather than srcdoc, so location.href is a real URL
  // (the replaceState above points it at the page) and pages can resolve assets against it.
  document.body.append(iframe);
  iframe.contentDocument.open(); iframe.contentDocument.write(html); iframe.contentDocument.close();
  const tick = () => iframe.contentWindow?.__coloniesTick?.(performance.now());
  // The page's startup usually waits on animation frames, so drive them until it draws by itself.
  const pump = setInterval(tick, PUMP_INTERVAL_MS);
  const started = performance.now();
  try {
    await new Promise((resolve, reject) => {
      const check = setInterval(() => {
        const page = iframe.contentWindow;
        const ready = world.adoption?.anchor && (!readyWhen || readyWhen(page));
        if (ready) { clearInterval(check); resolve(); }
        else if (performance.now() - started > READY_TIMEOUT_MS) { clearInterval(check); reject(new Error(`page did not draw within ${READY_TIMEOUT_MS / 1000} s`)); }
      }, 100);
    });
  } catch (error) {
    clearInterval(pump); iframe.remove(); URL.revokeObjectURL(urlShim);
    throw error;
  }
  clearInterval(pump);
  log('info', `"${world.id}" page is drawing after ${Math.round(performance.now() - started)} ms`);
  return {
    window: iframe.contentWindow,
    frame: ({ time }) => { tick(); world.state.animationLoop?.(time * 1000); },
    resize: () => {},
    dispose() { iframe.remove(); URL.revokeObjectURL(urlShim); delete window.__coloniesPages[world.id]; },
  };
}
