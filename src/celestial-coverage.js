// Coverage for ray-traced celestial bodies. The host renders this before ordinary
// material coverage so the colour pass's solid foreground always wins within its
// own world. The encoded depth still participates in inter-world depth ordering.
import * as THREE from '../vendor/three/three.module.js';
import { CONFIG } from './config.js';

export const COVERAGE_LOG_RANGE = CONFIG.compositor.coverageLogRange;

export function coverageDepthGLSLFor(logRange = CONFIG.compositor.coverageLogRange) {
  return /* glsl */`
  #include <packing>
  float coverageDepth(float axial) { return clamp(log2(1.0 + max(0.0, axial)) / ${logRange}.0, 0.0, 1.0); }
`;
}

export const coverageDepthGLSL = coverageDepthGLSLFor(COVERAGE_LOG_RANGE);

const vertexShader = /* glsl */`
  varying vec2 ndc;
  void main() { ndc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */`
  varying vec2 ndc;
  uniform mat4 inverseProjection;
  uniform vec3 center, axis;
  uniform float radius, ringInner, ringOuter, hasRing, pixelAngle, coverageClass;
  uniform sampler2D ringMap;
  ${coverageDepthGLSL}
  void main() {
    vec4 projected = inverseProjection * vec4(ndc, 0.0, 1.0);
    vec3 viewRay = normalize(projected.xyz / projected.w);
    // viewMatrix is orthonormal. Multiply by its transpose to obtain the world ray.
    vec3 ray = normalize(viewRay * mat3(viewMatrix));
    vec3 offset = center - cameraPosition;
    float along = dot(offset, ray);
    float impact = length(offset - ray * along);
    float hit = -1.0;
    if (impact < radius) {
      float halfChord = sqrt(max(0.0, (radius - impact) * (radius + impact)));
      hit = along - halfChord;
      if (hit <= 0.0) hit = along + halfChord;
    }
    if (hasRing > 0.5) {
      float denom = dot(ray, axis);
      if (abs(denom) > 0.00001) {
        float t = dot(offset, axis) / denom;
        float r = length(ray * t - offset) / radius;
        float u = (r - ringInner) / (ringOuter - ringInner);
        if (t > 0.0 && u >= 0.0 && u <= 1.0 && (hit <= 0.0 || t < hit)) {
          float foot = pixelAngle * t / (radius * max(abs(denom), 0.04)) / (ringOuter - ringInner) * 4096.0;
          // Match the authored ring profile, including its gaps. The colour raster
          // already includes its optical transparency; do not multiply that twice.
          if (textureLod(ringMap, vec2(u, 0.5), log2(max(foot * 0.6, 1.0))).a > 0.025) hit = t;
        }
      }
    }
    if (hit <= 0.0) discard;
    float depth = coverageDepth(hit * -viewRay.z);
    gl_FragDepth = depth;
    gl_FragColor = vec4(packDepthToRGB(depth), coverageClass);
  }
`;

/** An analytic sphere with optional authored annular texture; no far plane or sky-shell limits. */
export function createCelestialCoverage({ center, radius, ring = null, coverageLogRange = CONFIG.compositor.coverageLogRange }) {
  const scene = new THREE.Scene();
  const uniforms = {
    inverseProjection: { value: new THREE.Matrix4() },
    coverageClass: { value: 1 },
    center: { value: center },
    radius: { value: radius },
    axis: { value: ring?.axis ?? new THREE.Vector3(0, 1, 0) },
    ringInner: { value: ring?.inner ?? 1 },
    ringOuter: { value: ring?.outer ?? 2 },
    hasRing: { value: ring ? 1 : 0 },
    ringMap: { value: ring?.texture ?? null },
    pixelAngle: ring?.pixelAngle ?? { value: 0.001 },
  };
  const shader = fragmentShader.replace(coverageDepthGLSL, coverageDepthGLSLFor(coverageLogRange));
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: shader, blending: THREE.NoBlending,
    depthTest: true, depthWrite: true, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
  };
  scene.add(mesh);
  return { scene, mesh, uniforms, coverageClass: uniforms.coverageClass };
}

/** Preserve a shader-displaced solid mesh's real vertex silhouette and camera depth. */
export function createDisplacedCoverageProxy(source, {
  coverageLogRange = CONFIG.compositor.coverageLogRange, coverageClass,
} = {}) {
  const original = source.material;
  const material = new THREE.ShaderMaterial({
    // Share the backdrop's class across satellites without modifying the colour shader.
    uniforms: coverageClass ? { ...original.uniforms, coverageClass } : original.uniforms,
    defines: { ...original.defines },
    vertexShader: original.vertexShader,
    fragmentShader: /* glsl */`
      ${coverageDepthGLSLFor(coverageLogRange)}
      ${coverageClass ? 'uniform float coverageClass;' : 'const float coverageClass = 1.0;'}
      void main() {
        float depth = coverageDepth(1.0 / gl_FragCoord.w);
        gl_FragDepth = depth;
        gl_FragColor = vec4(packDepthToRGB(depth), coverageClass);
      }
    `,
    side: original.side, blending: THREE.NoBlending, depthWrite: true, toneMapped: false,
  });
  const mesh = new THREE.Mesh(source.geometry, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    sync() {
      source.updateWorldMatrix(true, false);
      mesh.matrix.copy(source.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      mesh.visible = source.visible;
    },
  };
}
