import { expect, it } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { bakeGround } from '../src/ground.js';

const options = { bounds: { minX: 0, maxX: 2, minZ: 0, maxZ: 2 }, top: 20, bottom: -10, resolution: 2, fallback: -3.1 };
function setup() {
  const parent = new THREE.Group(), blocks = new THREE.Group();
  parent.add(blocks);
  const renderer = {
    target: null, clear() {}, render() {},
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    getClearColor(color) { return color.set(0x123456); },
    getClearAlpha() { return 0.75; },
    setClearColor(color, alpha) { this.color = color; this.alpha = alpha; },
    readRenderTargetPixels(target, x, y, w, h, pixels) {
      for (const [i, value] of [1, 3, 5, -1e6].entries()) pixels[4 * i] = value;
    },
  };
  return { parent, blocks, renderer };
}

it('restores the live view before GPU transfer completes and preserves height and fallback interpolation', async () => {
  const { parent, blocks, renderer } = setup();
  const sync = bakeGround(renderer, blocks, options);
  let complete, disposed = false;
  renderer.readRenderTargetPixelsAsync = (...args) => new Promise(resolve => {
    args[0].addEventListener('dispose', () => { disposed = true; });
    complete = () => { renderer.readRenderTargetPixels(...args); resolve(); };
  });
  const pending = bakeGround(renderer, blocks, { ...options, asyncReadback: true });
  expect(blocks.parent).toBe(parent);
  expect(renderer.target).toBeNull();
  expect(renderer.color.getHex()).toBe(0x123456);
  expect(renderer.alpha).toBe(0.75);
  expect(disposed).toBe(false);
  renderer.target = 'next frame';
  complete();
  const sample = await pending;
  expect(renderer.target).toBe('next frame');
  expect(disposed).toBe(true);
  expect(sample(0.5, 1.5)).toBe(1);
  expect(sample(1.5, 0.5)).toBe(options.fallback);
  expect(sample(1, 1)).toBeCloseTo((1 + 3 + 5 + options.fallback) / 4);
  for (const x of [0, 0.5, 0.91, 1.5, 2]) for (const z of [0.5, 1, 1.5]) expect(sample(x, z)).toBe(sync(x, z));
});

it('disposes the bake target on asynchronous failure and supports a synchronous renderer', async () => {
  const { renderer, blocks, parent } = setup();
  let disposed = false;
  const asyncOptions = { ...options, asyncReadback: true };
  expect((await bakeGround(renderer, blocks, asyncOptions))(0.5, 0.5)).toBe(5);
  renderer.readRenderTargetPixelsAsync = async target => {
    target.addEventListener('dispose', () => { disposed = true; });
    throw Error('transfer failed');
  };
  await expect(bakeGround(renderer, blocks, asyncOptions)).rejects.toThrow('transfer failed');
  expect(disposed).toBe(true);
  expect(blocks.parent).toBe(parent);
  expect(renderer.target).toBeNull();
});
