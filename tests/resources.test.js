import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { collectTextures, disposeResources, disposeScene } from '../src/resources.js';

describe('GPU resource collection and disposal', () => {
  it('collects direct, array and uniform textures without collecting ordinary values', () => {
    const direct = new THREE.Texture();
    const arrayed = new THREE.Texture();
    const uniform = new THREE.Texture();
    const textures = new Set();
    collectTextures({
      map: direct,
      nested: [null, arrayed],
      colour: new THREE.Color(),
      uniforms: { overlay: { value: uniform }, weights: { value: [1, 2] } },
    }, textures);
    expect([...textures]).toEqual([direct, arrayed, uniform]);
  });

  it('disposes scene geometry, materials, plain textures, skeletons and object resources once', () => {
    const scene = new THREE.Scene();
    const geometry = new THREE.BufferGeometry();
    const texture = new THREE.Texture();
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const mesh = new THREE.Mesh(geometry, material);
    const skinned = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    skinned.skeleton = { dispose: vi.fn() };
    const instanced = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1);
    instanced.dispose = vi.fn();
    scene.add(mesh, skinned, instanced);
    scene.background = new THREE.Texture();

    for (const object of [geometry, material, texture, scene.background]) vi.spyOn(object, 'dispose');
    vi.spyOn(skinned.geometry, 'dispose');
    disposeResources([scene]);

    expect(geometry.dispose).toHaveBeenCalledTimes(1);
    expect(material.dispose).toHaveBeenCalledTimes(1);
    expect(texture.dispose).toHaveBeenCalledTimes(1);
    expect(scene.background.dispose).toHaveBeenCalledTimes(1);
    expect(skinned.geometry.dispose).toHaveBeenCalledTimes(1);
    expect(skinned.skeleton.dispose).toHaveBeenCalledTimes(1);
    expect(instanced.dispose).toHaveBeenCalledTimes(1);
  });

  it('disposes owning render targets instead of their texture view and preserves shared targets', () => {
    const target = new THREE.WebGLRenderTarget(4, 4);
    const material = new THREE.MeshBasicMaterial();
    material.uniforms = { input: { value: target.texture } };
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    const scene = new THREE.Scene();
    scene.add(mesh);
    const explicitTarget = new THREE.WebGLRenderTarget(4, 4);
    vi.spyOn(target, 'dispose');
    vi.spyOn(target.texture, 'dispose');
    vi.spyOn(explicitTarget, 'dispose');

    disposeResources([scene], new Set([explicitTarget]));

    expect(target.dispose).toHaveBeenCalledTimes(1);
    expect(target.texture.dispose).not.toHaveBeenCalled();
    expect(explicitTarget.dispose).toHaveBeenCalledTimes(1);
  });

  it('disposeScene is the single-root convenience wrapper', () => {
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    scene.add(mesh);
    vi.spyOn(mesh.geometry, 'dispose');
    vi.spyOn(mesh.material, 'dispose');
    disposeScene(scene);
    expect(mesh.geometry.dispose).toHaveBeenCalledTimes(1);
    expect(mesh.material.dispose).toHaveBeenCalledTimes(1);
  });
});
