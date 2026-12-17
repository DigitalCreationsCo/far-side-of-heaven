// `import ... from 'three'` resolves here for every world (see the import map in index.html).
// It uses the vendored three.js with shared texture fetching. `new THREE.WebGLRenderer()` hands back the
// world's view of the host's single renderer instead of opening another WebGL context.
export * from '../vendor/three/three.module.js';
import { acquireRendererView, assetSignal } from './host-context.js';
import { TextureLoader as NativeLoader, Texture } from '../vendor/three/three.module.js';
import { fetchAsset } from './assets.js';

export function WebGLRenderer(parameters = {}) {
  return acquireRendererView(parameters);
}

// Keep an HTML image for adapters that also draw the texture to a 2D canvas.
// ImageBitmap would change WebGL's flipY and premultiplication behaviour.
export class TextureLoader extends NativeLoader {
  load(url, onLoad, onProgress, onError) {
    const src = new URL(this.path + url, document.baseURI);
    const worlds = new URL(`${import.meta.env.BASE_URL}worlds/`, location.origin);
    if (src.origin !== location.origin || !src.href.startsWith(worlds.href)) {
      return super.load(url, onLoad, onProgress, onError);
    }
    const resolved = this.manager.resolveURL(src.href);
    const texture = new Texture();
    this.manager.itemStart(resolved);
    fetchAsset(resolved, assetSignal(src)).then(async response => {
      if (!response.ok) throw new Error(`Texture ${resolved}: ${response.status}`);
      const image = new Image();
      const objectURL = URL.createObjectURL(await response.blob());
      try {
        image.src = objectURL;
        await image.decode();
        texture.image = image;
        texture.needsUpdate = true;
      } finally { URL.revokeObjectURL(objectURL); }
      onLoad?.(texture);
    }).catch(error => {
      this.manager.itemError(resolved);
      onError?.(error);
    }).finally(() => this.manager.itemEnd(resolved));
    return texture;
  }
}
