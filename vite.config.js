import { cp, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createDevWorkbenchPlugin } from './dev/tuning-server.js';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// Worlds are plain files beside the app, not imports: the build copies them and the dev server has
// to deliver their pages untouched. Vite's HTML pipeline moves inline module scripts onto
// `?html-proxy` URLs, which strips the source the walking adapters edit, so those pages are served
// here ahead of it.
let base = '/', outDir = join(rootDir, 'dist');
const worldFiles = {
  name: 'colonies-world-files',
  configResolved(config) {
    base = config.base;
    outDir = resolve(config.root, config.build.outDir);
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      let pathname = decodeURIComponent((req.url ?? '').split('?')[0]);
      if (pathname.startsWith(base)) pathname = pathname.slice(base.length - 1);
      if (pathname.includes('..') || !/^\/worlds\/[^/]+\/upstream\/.*\.html$/.test(pathname)) return next();
      readFile(join(rootDir, pathname), 'utf8').then(source => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(source);
      }, next);
    });
  },
  async closeBundle() {
    // World pages import `three/addons/*` and the meshopt decoder by URL, not through the bundle.
    await Promise.all([
      cp(join(rootDir, 'worlds'), join(outDir, 'worlds'), { recursive: true }),
      cp(join(rootDir, 'vendor'), join(outDir, 'vendor'), { recursive: true }),
    ]);
  },
};

export default defineConfig({
  appType: 'mpa',
  plugins: [worldFiles, createDevWorkbenchPlugin({ rootDir })],
  build: {
    rollupOptions: {
      // World adapters are copied as native ES modules. Their stable imports need
      // entry points which share the host's Three instance and renderer context.
      preserveEntrySignatures: 'strict',
      input: {
        index: join(rootDir, 'index.html'),
        ...Object.fromEntries(['vespera-physics', 'freeblock-walking', 'three-shared', 'celestial-coverage', 'index-instances', 'instance-clusters', 'local-lights']
          .map(name => ['src/' + name, join(rootDir, 'src', name + '.js')])),
      },
      output: { entryFileNames: chunk => chunk.name.startsWith('src/') ? '[name].js' : 'assets/[name]-[hash].js' },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      // Upstream world assets and vendored three.js are static; skipping them keeps file watching fast.
      ignored: ['**/worlds/*/upstream/**', '**/vendor/**'],
    },
  },
  resolve: {
    alias: [
      { find: /^three$/, replacement: '/src/three-shared.js' },
      { find: /^three\/addons\/(.*)$/, replacement: '/vendor/three/addons/$1' },
      { find: /^three\/examples\/jsm\/(.*)$/, replacement: '/vendor/three/addons/$1' },
    ],
  },
});
