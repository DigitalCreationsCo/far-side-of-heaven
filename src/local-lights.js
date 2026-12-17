import { ShaderChunk } from '../vendor/three/three.module.js';

// Large banks of short-range lights otherwise unroll the full physical BRDF per light,
// even for pixels receiving exactly zero radiance. Retain Three's shadowed-light path.
const chunk = ShaderChunk.lights_fragment_begin;
const pointLoop = /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?#pragma unroll_loop_end/;
const localLights = chunk.replace(pointLoop, original => `
#if NUM_POINT_LIGHT_SHADOWS > 0
${original}
#else
  for (int lightIndex = 0; lightIndex < NUM_POINT_LIGHTS; ++lightIndex) {
    pointLight = pointLights[lightIndex];
    vec3 offset = pointLight.position - geometryPosition;
    if (pointLight.distance > 0.0 && dot(offset, offset) >= pointLight.distance * pointLight.distance) continue;
    getPointLightInfo(pointLight, geometryPosition, directLight);
    if (directLight.visible) {
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }
#endif
`);

const patched = new WeakSet();
export function optimizeLocalLights(scene) {
  if (chunk === localLights) return;
  scene.traverse(object => {
    if (!object.isMesh) return;
    for (const mat of [].concat(object.material)) {
      if (!mat?.isMeshStandardMaterial || patched.has(mat)) continue;
      patched.add(mat);
      const compile = mat.onBeforeCompile;
      const key = mat.customProgramCacheKey();
      mat.onBeforeCompile = function(shader, renderer) {
        compile.call(this, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', localLights);
      };
      mat.customProgramCacheKey = () => key + '/bounded-point-lights';
      mat.needsUpdate = true;
    }
  });
}
