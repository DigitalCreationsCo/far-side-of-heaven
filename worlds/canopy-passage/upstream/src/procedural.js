import * as THREE from 'three';

export function randomStream(seed) {
  return () => {
    seed |= 0;
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function canvasTexture(canvas, color = true) {
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function canvas2d(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
}

// A tileable scalar field. Integer octave frequencies keep the seam continuous.
export function noiseField(seed, size = 128) {
  const random = randomStream(seed);
  const grid = Float32Array.from({ length: size * size }, random);
  return (x, y, frequency = 1) => {
    x *= frequency;
    y *= frequency;
    const ix = Math.floor(x), iy = Math.floor(y);
    const period = Math.min(size, frequency);
    const wrap = n => (n % period + period) % period;
    const x0 = wrap(ix), x1 = wrap(ix + 1), y0 = wrap(iy) * size, y1 = wrap(iy + 1) * size;
    let u = x - ix, v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (grid[y0 + x0] * (1 - u) + grid[y0 + x1] * u) * (1 - v) +
      (grid[y1 + x0] * (1 - u) + grid[y1 + x1] * u) * v;
  };
}
