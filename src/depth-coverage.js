// Convert a colour pass's actual depth attachment into the compositor's coverage format.
// The near/far values must come from the camera which wrote that attachment.
import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js';

export const MAX_DEPTH_PLANES = 32;

export function createDepthCoverage(renderer) {
  const uniforms = {
    sourceDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 1000 },
    logRange: { value: CONFIG.compositor.coverageLogRange },
    cameraWorld: { value: new THREE.Matrix4() },
    inverseProjection: { value: new THREE.Matrix4() },
    planes: { value: Array.from({ length: MAX_DEPTH_PLANES }, () => new THREE.Vector4()) },
    planeCount: { value: 0 },
    outsideClass: { value: CONFIG.host.outsideCoverageClass },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */`
      #include <packing>
      varying vec2 vUv;
      uniform highp sampler2D sourceDepth;
      uniform float cameraNear, cameraFar, logRange, outsideClass;
      uniform mat4 cameraWorld, inverseProjection;
      uniform vec4 planes[${MAX_DEPTH_PLANES}];
      uniform int planeCount;
      void main() {
        float z = texture2D(sourceDepth, vUv).r;
        // The host clears the mask first. Leave any analytic planet/rings underneath.
        if (z >= 1.0) discard;
        // The standard perspectiveDepthToViewZ denominator loses the near term for
        // very long camera ranges. This equivalent form avoids that cancellation.
        float axial = cameraNear * cameraFar / (cameraFar * (1.0 - z) + cameraNear * z);
        float coverage = 1.0;
        if (planeCount > 0) {
          vec3 ray = (inverseProjection * vec4(vUv * 2.0 - 1.0, 0.0, 1.0)).xyz;
          vec4 world = cameraWorld * vec4(ray * (axial / -ray.z), 1.0);
          for (int i = 0; i < planeCount; ++i) {
            if (dot(world, planes[i]) < 0.0) { coverage = outsideClass; break; }
          }
        }
        float encoded = clamp(log2(1.0 + axial) / logRange, 0.0, 1.0);
        gl_FragColor = vec4(packDepthToRGB(encoded), coverage);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    draw(depthTexture, camera, logRange = CONFIG.compositor.coverageLogRange, planes = [], outside = CONFIG.host.outsideCoverageClass) {
      uniforms.sourceDepth.value = depthTexture;
      uniforms.cameraNear.value = camera.near;
      uniforms.cameraFar.value = camera.far;
      uniforms.logRange.value = logRange;
      uniforms.planeCount.value = planes.length;
      uniforms.outsideClass.value = outside;
      if (planes.length) {
        uniforms.cameraWorld.value.copy(camera.matrixWorld);
        uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
        for (let i = 0; i < planes.length; i++) {
          const { normal, constant } = planes[i];
          uniforms.planes.value[i].set(normal.x, normal.y, normal.z, constant);
        }
      }
      try { renderer.render(scene, quadCamera); }
      finally { uniforms.sourceDepth.value = null; }
    },
    dispose() { material.dispose(); mesh.geometry.dispose(); },
  };
}
