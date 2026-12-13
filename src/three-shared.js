// `import ... from 'three'` resolves here for every world (see the import map in index.html).
// It is the vendored three.js with one substitution: `new THREE.WebGLRenderer()` hands back the
// world's view of the host's single renderer instead of opening another WebGL context.
export * from '../vendor/three/three.module.js';
import { acquireRendererView } from './host-context.js';

export function WebGLRenderer(parameters = {}) {
  return acquireRendererView(parameters);
}
