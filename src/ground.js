// Bakes a height field by drawing a world from straight above, for worlds that were built as films
// and have no walkable-ground data of their own. Handed to worlds as ctx.bakeGround.
import * as THREE from '../vendor/three/three.module.js';

const NO_GROUND = -1e6;

const materialHeight = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    varying float vHeight;
    void main() {
      vec4 local = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
      #endif
      vec4 world = modelMatrix * local;
      vHeight = world.y;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */`
    varying float vHeight;
    void main() { gl_FragColor = vec4(vHeight, 0.0, 0.0, 1.0); }`,
});

/**
 * @param renderer a world's renderer view
 * @param root the Object3D (or Scene) to stand on
 * @param options.bounds { minX, maxX, minZ, maxZ } in world units
 * @param options.top / options.bottom highest and lowest surface to consider, in world units
 * @param options.resolution samples per side (default 1024)
 * @param options.fallback height returned outside the bounds or where nothing was drawn
 * @param options.asyncReadback allow the GPU transfer to overlap other world frames
 * @returns groundAt(x, z), or a promise for it when using asynchronous readback
 */
export function bakeGround(renderer, root, { bounds, top, bottom, resolution = 1024, fallback = 0, asyncReadback = false }) {
  const { minX, maxX, minZ, maxZ } = bounds ?? {};
  if (![minX, maxX, minZ, maxZ, top, bottom].every(Number.isFinite) || maxX <= minX || maxZ <= minZ || top <= bottom) {
    throw new Error('[ground] bakeGround needs finite bounds { minX < maxX, minZ < maxZ } and top > bottom');
  }
  const target = new THREE.WebGLRenderTarget(resolution, resolution, { type: THREE.FloatType, depthBuffer: true });
  const camera = new THREE.OrthographicCamera((minX - maxX) / 2, (maxX - minX) / 2, (maxZ - minZ) / 2, (minZ - maxZ) / 2, 0, top - bottom);
  camera.position.set((minX + maxX) / 2, top, (minZ + maxZ) / 2);
  camera.up.set(0, 0, -1);
  camera.lookAt(camera.position.x, bottom, camera.position.z);
  const scene = root.isScene ? root : new THREE.Scene();
  const parent = root.parent, pixels = new Float32Array(resolution * resolution * 4);
  const overridePrevious = scene.overrideMaterial, backgroundPrevious = scene.background, targetPrevious = renderer.getRenderTarget();
  const clearColorPrevious = renderer.getClearColor(new THREE.Color()), clearAlphaPrevious = renderer.getClearAlpha();
  let pending;
  try {
    if (!root.isScene) scene.add(root);
    scene.overrideMaterial = materialHeight; scene.background = null;
    renderer.setRenderTarget(target);
    renderer.setClearColor(new THREE.Color(NO_GROUND, 0, 0), 1);
    renderer.clear();
    renderer.render(scene, camera);
    if (asyncReadback && renderer.readRenderTargetPixelsAsync) {
      pending = renderer.readRenderTargetPixelsAsync(target, 0, 0, resolution, resolution, pixels);
    } else {
      renderer.readRenderTargetPixels(target, 0, 0, resolution, resolution, pixels);
    }
  } finally {
    scene.overrideMaterial = overridePrevious; scene.background = backgroundPrevious;
    if (!root.isScene) { if (parent) parent.add(root); else scene.remove(root); }
    renderer.setClearColor(clearColorPrevious, clearAlphaPrevious);
    renderer.setRenderTarget(targetPrevious);
    if (!pending) target.dispose();
  }
  // Never keep the shared renderer bound to the bake scene while waiting for the GPU.
  const finish = () => heightSampler(pixels, resolution, fallback, bounds);
  return pending ? pending.then(finish).finally(() => target.dispose()) : finish();
}

function heightSampler(pixels, resolution, fallback, { minX, maxX, minZ, maxZ }) {
  // Only red contains heights. Retain 4 MiB instead of 16 MiB for a 1024² field.
  const heights = new Float32Array(resolution * resolution);
  for (let i = 0; i < heights.length; i++) {
    heights[i] = pixels[i * 4];
  }
  // Row 0 of the read-back is the bottom of the image, which the camera's up vector maps to maxZ.
  const sample = (column, row) => {
    const height = heights[row * resolution + column];
    return height <= NO_GROUND / 2 ? fallback : height;
  };
  return function groundAt(x, z) {
    const fx = ((x - minX) / (maxX - minX)) * resolution - 0.5, fz = ((maxZ - z) / (maxZ - minZ)) * resolution - 0.5;
    if (fx < 0 || fz < 0 || fx > resolution - 1 || fz > resolution - 1) return fallback;
    const column = Math.floor(fx), row = Math.floor(fz), tx = fx - column, tz = fz - row;
    const columnNext = Math.min(resolution - 1, column + 1), rowNext = Math.min(resolution - 1, row + 1);
    return (sample(column, row) * (1 - tx) + sample(columnNext, row) * tx) * (1 - tz)
      + (sample(column, rowNext) * (1 - tx) + sample(columnNext, rowNext) * tx) * tz;
  };
}
