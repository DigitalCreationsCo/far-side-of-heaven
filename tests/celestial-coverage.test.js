import { describe, expect, it } from 'vitest';
import * as THREE from '../vendor/three/three.module.js';
import { createCelestialCoverage, createDisplacedCoverageProxy, COVERAGE_LOG_RANGE } from '../src/celestial-coverage.js';

describe('celestial coverage', () => {
  it('uses a screen-space analytic surface independent of the camera far plane', () => {
    const center = new THREE.Vector3(0, 0, -1e10);
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 1000);
    const { scene, mesh, uniforms } = createCelestialCoverage({ center, radius: 3e9 });
    expect(scene.children).toContain(mesh);
    expect(mesh.frustumCulled).toBe(false);
    expect(uniforms.center.value).toBe(center);
    expect(uniforms.hasRing.value).toBe(0);
    mesh.onBeforeRender(null, scene, camera);
    expect(uniforms.inverseProjection.value.equals(camera.projectionMatrixInverse)).toBe(true);
    expect(mesh.material.fragmentShader).toContain('hit * -viewRay.z');
    expect(mesh.material.fragmentShader).toContain('if (hit <= 0.0) discard');
    expect(2 ** COVERAGE_LOG_RANGE).toBeGreaterThan(1e10);
  });

  it('uses the authored annulus and texture, rather than a solid disk or sky shell', () => {
    const axis = new THREE.Vector3(0, 1, 0), texture = new THREE.Texture(), pixelAngle = { value: 0.003 };
    const { uniforms, mesh } = createCelestialCoverage({
      center: new THREE.Vector3(0, 0, -1e6), radius: 2e5,
      ring: { axis, inner: 1.24, outer: 2.36, texture, pixelAngle },
    });
    expect(uniforms.hasRing.value).toBe(1);
    expect(uniforms.ringInner.value).toBe(1.24);
    expect(uniforms.ringOuter.value).toBe(2.36);
    expect(uniforms.ringMap.value).toBe(texture);
    expect(uniforms.pixelAngle).toBe(pixelAngle);
    expect(mesh.material.fragmentShader).toContain('textureLod(ringMap');
  });

  it('shares the visibility class with camera-relative satellite silhouettes', () => {
    const planet = createCelestialCoverage({ center: new THREE.Vector3(), radius: 50 });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.ShaderMaterial());
    const proxy = createDisplacedCoverageProxy(moon, planet);
    expect(proxy.mesh.material.uniforms.coverageClass).toBe(planet.coverageClass);
    expect(moon.material.uniforms.coverageClass).toBeUndefined();
    expect(proxy.mesh.material.fragmentShader).toContain('packDepthToRGB(depth), coverageClass');
    expect(planet.mesh.material.fragmentShader).toContain('packDepthToRGB(depth), coverageClass');
    planet.coverageClass.value = 0.5;
    expect(proxy.mesh.material.uniforms.coverageClass.value).toBe(0.5);
  });

  it('matches displaced celestial geometry and tracks its visibility and transform', () => {
    const original = new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 1.1, 1.0); }',
      uniforms: { radius: { value: 100 } },
    });
    const source = new THREE.Mesh(new THREE.SphereGeometry(), original);
    const group = new THREE.Group();
    group.position.set(4, 5, 6);
    group.add(source);
    source.position.set(1, 2, 3);
    const proxy = createDisplacedCoverageProxy(source);
    proxy.sync();
    expect(proxy.mesh.material.vertexShader).toBe(original.vertexShader);
    expect(proxy.mesh.material.uniforms).toBe(original.uniforms);
    expect(proxy.mesh.geometry).toBe(source.geometry);
    expect(new THREE.Vector3().setFromMatrixPosition(proxy.mesh.matrix).toArray()).toEqual([5, 7, 9]);
    source.visible = false;
    proxy.sync();
    expect(proxy.mesh.visible).toBe(false);
  });
});
