import * as THREE from '../vendor/three/three.module.js';
import { impostorFov } from '../src/performance.js';
import { describe, it, expect } from 'vitest';
import { createCompositor, orderSlotsForCompositing } from '../src/compositor.js';

const slot = (i, j, weight, id = `${i},${j}`) => ({ i, j, weight, id });

describe('orderSlotsForCompositing', () => {
  it('puts diagonals underneath cardinal neighbours and the current cell on top', () => {
    const current = slot(0, 0, 1, 'current');
    const east = slot(1, 0, 0.6, 'east');
    const south = slot(0, 1, 0.4, 'south');
    const diagonal = slot(1, 1, 0.9, 'diagonal');
    expect(orderSlotsForCompositing([current, east, south, diagonal], { i: 0, j: 0 }).map(entry => entry.id))
      .toEqual(['diagonal', 'south', 'east', 'current']);
  });

  it('orders equal-role neighbours by rising opacity with stable slot-order ties', () => {
    const current = slot(0, 0, 1, 'current');
    const strong = slot(1, 0, 0.8, 'strong');
    const weak = slot(-1, 0, 0.2, 'weak');
    expect(orderSlotsForCompositing([strong, weak, current], { i: 0, j: 0 }).map(entry => entry.id))
      .toEqual(['weak', 'strong', 'current']);
  });

  it('gives the entered cell equal-depth priority even while the old world is visible', () => {
    const entered = slot(1, 0, 1, 'entered');
    const departed = slot(0, 0, 0.35, 'departed');
    const neighbour = slot(1, 1, 0.8, 'neighbour');
    expect(orderSlotsForCompositing([entered, departed, neighbour], { i: 1, j: 0 }).map(entry => entry.id))
      .toEqual(['departed', 'neighbour', 'entered']);
  });

  it('drops null and invisible slots and is deterministic without a current cell', () => {
    const first = slot(1, 0, 0.5, 'first');
    const second = slot(-1, 0, 0.5, 'second');
    expect(orderSlotsForCompositing([first, null, { ...second, weight: 0 }, second], null).map(entry => entry.id))
      .toEqual(['first', 'second']);
  });

  it('preserves output colour-space metadata when snapshotting a departing world', () => {
    const renderer = {
      render() {}, setRenderTarget(target) { this.target = target; },
    };
    const compositor = createCompositor(renderer);
    const source = { isTexture: true, colorSpace: 'srgb', name: 'output:test' };
    const preview = compositor.snapshot({ width: 1024, height: 512, texture: source });
    expect(preview.width).toBe(512);
    expect(preview.height).toBe(256);
    expect(preview.texture.colorSpace).toBe('srgb');
    preview.dispose();
    compositor.dispose();
  });
});


describe('createCompositor drawing state', () => {
  function fakeRenderer() {
    const calls = [];
    return {
      calls,
      render(scene) { calls.push({ scene, material: scene.children[0].material, target: this.target ?? null }); },
      setRenderTarget(target) { this.target = target; },
    };
  }
  const texture = { isTexture: true };

  it('draws the underwater overlay only when submerged and restores renderer clearing', () => {
    const renderer = fakeRenderer();
    renderer.autoClear = true;
    const compositor = createCompositor(renderer);
    compositor.drawUnderwater(0, 1, 0);
    expect(renderer.calls).toHaveLength(0);
    compositor.drawUnderwater(2, 1, .1);
    expect(renderer.calls).toHaveLength(1);
    expect(renderer.calls[0].material.uniforms.depth.value).toBe(2);
    expect(renderer.autoClear).toBe(true);
    compositor.draw([{ texture, reveal: 1, weight: 1, i: 0, j: 0 }], { i: 0, j: 0 });
    expect(renderer.calls[1].material.uniforms.sourceMap).toBeTruthy();
    compositor.dispose();
  });

  it('uses world-space underwater optics and lowers volumetric samples for critical quality', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const surfaceMap = new THREE.Texture();
    const sunDirection = new THREE.Vector3(-1, 1, 0).normalize();
    compositor.drawUnderwater(4, 12, .25, {
      worldId: 'port-solana', heading: .7, x: 11, z: -23, fov: 75, aspect: 2, quality: 'critical',
      optics: { surfaceMap, causticMap: true, sunDirection, illumination: .65 },
    });
    const u = renderer.calls[0].material.uniforms;
    expect(u.cameraXZ.value.toArray()).toEqual([11, -23]);
    expect(u.heading.value).toBe(.7);
    expect(u.sunDirection.value.toArray()).toEqual(sunDirection.toArray());
    expect(u.hasCausticMap.value).toBe(1);
    expect(u.volumeSteps.value).toBe(5);
    expect(u.particleSteps.value).toBe(12);
    expect(u.surfaceMap.value).not.toBe(surfaceMap); // World-owned texture is released after the draw.
    compositor.drawUnderwater(2, 14, 0, { worldId: 'the-narrows', quality: 'high' });
    expect(u.hasSurfaceMap.value).toBe(0);
    expect(u.hasCausticMap.value).toBe(0);
    expect(u.volumeSteps.value).toBe(12);
    expect(u.illumination.value).toBe(.57);
    surfaceMap.dispose();
    compositor.dispose();
  });

  it('keeps a fully visible current raster intact while an incoming cell has no visible pixels', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    compositor.draw([
      { texture, reveal: 1, weight: 1, opacity: 1, i: 0, j: 0 },
      { texture, reveal: 1, weight: 0.8, opacity: 0, i: 1, j: 0 },
    ], { i: 0, j: 0 });
    expect(renderer.calls[0].material.uniforms.sourceMap).toBeTruthy();
    compositor.dispose();
  });

  it('drops departed exterior pixels at the crossing without cutting the portal fade', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    compositor.draw([
      { texture, reveal: 1, weight: 0.7, opacity: 0.2, i: 0, j: 0 },
      { texture, reveal: 1, weight: 1, opacity: 1, i: 1, j: 0 },
      { texture, reveal: 1, weight: 0.4, opacity: 0.1, i: 1, j: 1 },
    ], { i: 1, j: 0 });
    const uniforms = renderer.calls[0].material.uniforms;
    expect(uniforms.opacity.value.toArray()).toEqual([0.1, 0.2, 1, 0]);
    expect(uniforms.exteriorOpacity.value.toArray()).toEqual([0, 0, 1, 0]);
    compositor.draw([
      { texture, reveal: 1, weight: 1, opacity: 1, i: 0, j: 0 },
      { texture, reveal: 1, weight: 0.7, opacity: 0.2, i: 1, j: 0 },
    ], { i: 0, j: 0 });
    expect(uniforms.exteriorOpacity.value.toArray()).toEqual([0, 1, 0, 0]);
    compositor.dispose();
  });

  it.each([
    ['frozen-battle', 'lanternfall'], ['lanternfall', 'frozen-battle'], ['freeblock', 'strada'],
  ])('keeps %s exterior behind %s material and depth-sorts neighbour exterior', (from, to) => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const current = { texture, reveal: 1, weight: 1, allowExterior: true, i: 0, j: 0, id: from };
    const neighbor = { texture, reveal: 1, weight: 0.8, opacity: 0.5, allowExterior: true, i: 1, j: 0, id: to };
    compositor.draw([current, neighbor], current, { heading: -Math.PI / 2 });
    const { uniforms, fragmentShader } = renderer.calls.at(-1).material;
    expect(uniforms.exteriorOpacity.value.toArray()).toEqual([0, 1, 0, 0]);
    expect(uniforms.neighborExteriorOpacity.value.toArray()).toEqual([0.5, 0, 0, 0]);
    // Exterior pixels are mixed below the in-bound material depth comparison.
    expect(fragmentShader.indexOf('depthComposite(color, color0, color1, color2, color3, exterior, d)'))
      .toBeLessThan(fragmentShader.indexOf('depthComposite(color, color0, color1, color2, color3, inside * opacity, d)'));
    expect(fragmentShader).toContain('outside * (exteriorOpacity + neighborExteriorOpacity)');
    expect(fragmentShader).not.toContain('exteriorDirection');
    compositor.draw([current, { ...neighbor, allowExterior: false }], current);
    expect(uniforms.neighborExteriorOpacity.value.toArray()).toEqual([0, 0, 0, 0]);
    compositor.dispose();
  });

  it('never exports exterior pixels from an explicitly clipped neighbour, including the departing sky', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const current = { texture, reveal: 1, weight: 1, i: 0, j: 0 };
    const neighbor = { ...current, i: 1, weight: 0.5, skyWeight: 0.5, revealProgress: 1,
      allowExterior: true, manifest: { plot: { impostorClip: true } } };
    compositor.draw([current, neighbor], current);
    const { uniforms, fragmentShader } = renderer.calls.at(-1).material;
    expect(uniforms.neighborExteriorOpacity.value.toArray()).toEqual([0, 0, 0, 0]);
    expect(uniforms.opacity.value.toArray()).toEqual([0.5, 1, 0, 0]);
    expect(uniforms.skyOpacity.value.toArray()).toEqual([0.5, 0.5, 0, 0]);
    expect(fragmentShader).toContain('skyWeights = empty * skyOpacity');
    compositor.draw([current, { ...neighbor, weight: 1 }], neighbor);
    expect(uniforms.exteriorOpacity.value.toArray()).toEqual([0, 1, 0, 0]);
    compositor.dispose();
  });

  it('uses an independent overscan frustum and rejects out-of-raster samples rather than smearing edge texels', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const current = { texture, weight: 1, reveal: 1, i: 0, j: 0, fov: 60, aspect: 2 };
    const neighbor = { ...current, i: 1, sourceFov: impostorFov(60), reprojection: new THREE.Matrix4() };
    compositor.draw([current, neighbor], current);
    const { uniforms, fragmentShader } = renderer.calls[0].material;
    expect(uniforms.sourceFrustum.value[0].y / uniforms.halfFrustum.value.y).toBeCloseTo(1.2);
    expect(uniforms.warped.value.toArray()).toEqual([1, 0, 0, 0]);
    expect(fragmentShader).toContain('if (!insideRaster(uv))');
    expect(fragmentShader).toContain('valid * step(vec4(0.75), mask)');
    expect(fragmentShader).toContain('unpackRGBToDepth(hit.rgb) * 48.0');
    compositor.dispose();
  });

  it('uses a direct copy for one fully revealed live world', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    compositor.draw([{ texture, reveal: 1, weight: 1, i: 0, j: 0 }], { i: 0, j: 0 });
    expect(renderer.calls).toHaveLength(1);
    expect(renderer.calls[0].target).toBeNull();
    expect(renderer.calls[0].material.uniforms.sourceMap).toBeTruthy();
    compositor.dispose();
  });

  it('keeps sky opacity separate from geometry, including before the neighbour raster reveals', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const current = { texture, reveal: 1, weight: 1, i: 0, j: 0 };
    const neighbor = { texture, reveal: 1, weight: 0.7, opacity: 0.35, i: 1, j: 0 };
    compositor.draw([current, neighbor], current);
    const uniforms = renderer.calls[0].material.uniforms;
    expect(uniforms.skyOpacity.value.toArray()).toEqual([0, 1, 0, 0]);
    compositor.draw([current, { ...neighbor, skyWeight: 0.5, revealProgress: 0.5 }], current);
    expect(uniforms.skyOpacity.value.toArray()).toEqual([0.25, 0.75, 0, 0]);
    expect(uniforms.opacity.value.toArray()).toEqual([0.35, 1, 0, 0]);
    compositor.draw([current, { ...neighbor, weight: 0, opacity: 0, skyWeight: 0.25, revealProgress: 1 }], current);
    expect(uniforms.skyOpacity.value.toArray()).toEqual([0.25, 0.75, 0, 0]);
    expect(uniforms.opacity.value.toArray()).toEqual([0, 1, 0, 0]);
    compositor.dispose();
  });

  it('uploads ordered layers, opacities, reveals, previews, and coverage for multi-world compositing', () => {
    const renderer = fakeRenderer();
    const compositor = createCompositor(renderer);
    const liveA = { isTexture: true, name: 'live-a' }, liveB = { isTexture: true, name: 'live-b' };
    const preview = { isTexture: true, name: 'preview' }, coverage = { isTexture: true, name: 'coverage' };
    compositor.draw([
      { texture: liveA, preview, reveal: 0.25, weight: 0.5, coverage, i: 0, j: 0 },
      { texture: liveB, reveal: 1, weight: 0.75, i: 1, j: 0 },
    ], { i: 0, j: 0 });
    const material = renderer.calls[0].material;
    expect(material.uniforms.map0.value).toBe(liveB);
    expect(material.uniforms.map1.value).toBe(liveA);
    expect(material.uniforms.preview1.value).toBe(preview);
    expect(material.uniforms.coverage1.value).toBe(coverage);
    expect(material.uniforms.opacity.value.toArray()).toEqual([0.75, 0.5, 0, 0]);
    expect(material.uniforms.reveal.value.toArray()).toEqual([1, 0.25, 0, 0]);
    expect(material.uniforms.hasPreview.value.toArray()).toEqual([0, 1, 0, 0]);
    compositor.dispose();
  });
});
