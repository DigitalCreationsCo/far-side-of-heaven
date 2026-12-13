// Blends the offscreen images of up to four neighbouring worlds onto the canvas.
// Away from borders one world fills the screen. Inside a transition band the next world appears
// first where the player looks across the border and the previous one lingers behind them, so
// walking from one world into another has no cut, loading screen or teleport.
import * as THREE from '../vendor/three/three.module.js';
import { LOOK_BIAS_STRENGTH } from './atlas.js';

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Slot order: (low x, low z), (high x, low z), (low x, high z), (high x, high z). See atlas.blendAt.
const fragmentShader = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D map0, map1, map2, map3;
  uniform vec4 reveal;
  uniform vec2 phase, tanHalfFov;
  uniform vec3 cameraRight, cameraUp, cameraForward;
  uniform float time, lookBias;

  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 cell = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(cell), hash(cell + vec3(1, 0, 0)), f.x), mix(hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(cell + vec3(0, 0, 1)), hash(cell + vec3(1, 0, 1)), f.x), mix(hash(cell + vec3(0, 1, 1)), hash(cell + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // Shown in place of a world that is still loading, so the player walks into mist rather than a void.
  vec3 mist(vec3 direction) {
    float drift = noise(direction * 2.6 + vec3(time * 0.03, 0.0, time * 0.02)) * 0.6 + noise(direction * 6.1 - time * 0.02) * 0.4;
    vec3 low = vec3(0.50, 0.54, 0.60), high = vec3(0.80, 0.83, 0.87);
    return mix(low, high, smoothstep(-0.35, 0.55, direction.y)) * (0.9 + 0.2 * drift);
  }
  void main() {
    vec2 ndc = vUv * 2.0 - 1.0;
    vec3 direction = normalize(cameraForward + cameraRight * ndc.x * tanHalfFov.x + cameraUp * ndc.y * tanHalfFov.y);
    float wobble = (noise(direction * 3.3 + time * 0.05) - 0.5) * 0.5;
    vec2 open = 1.0 - phase * phase;
    vec2 share = smoothstep(-1.0, 1.0, phase + (lookBias * direction.xz + wobble) * open);
    vec4 weight = vec4((1.0 - share.x) * (1.0 - share.y), share.x * (1.0 - share.y), (1.0 - share.x) * share.y, share.x * share.y);
    vec3 haze = mist(direction);
    vec3 color = vec3(0.0);
    if (weight.x > 0.0) color += weight.x * mix(haze, texture2D(map0, vUv).rgb, reveal.x);
    if (weight.y > 0.0) color += weight.y * mix(haze, texture2D(map1, vUv).rgb, reveal.y);
    if (weight.z > 0.0) color += weight.z * mix(haze, texture2D(map2, vUv).rgb, reveal.z);
    if (weight.w > 0.0) color += weight.w * mix(haze, texture2D(map3, vUv).rgb, reveal.w);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createCompositor(renderer) {
  const textureEmpty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textureEmpty.needsUpdate = true;
  const uniforms = {
    map0: { value: textureEmpty }, map1: { value: textureEmpty }, map2: { value: textureEmpty }, map3: { value: textureEmpty },
    reveal: { value: new THREE.Vector4() }, phase: { value: new THREE.Vector2() }, tanHalfFov: { value: new THREE.Vector2(1, 1) },
    cameraRight: { value: new THREE.Vector3(1, 0, 0) }, cameraUp: { value: new THREE.Vector3(0, 1, 0) },
    cameraForward: { value: new THREE.Vector3(0, 0, -1) }, time: { value: 0 }, lookBias: { value: LOOK_BIAS_STRENGTH },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  const orientation = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');

  /**
   * @param slots four entries of { texture | null, reveal } in atlas.blendAt order
   * @param view { phaseX, phaseZ, heading, pitch, fov (degrees), aspect, time }
   */
  function draw(slots, view) {
    for (let k = 0; k < 4; k++) {
      uniforms[`map${k}`].value = slots[k]?.texture ?? textureEmpty;
      uniforms.reveal.value.setComponent(k, slots[k]?.texture ? slots[k].reveal : 0);
    }
    uniforms.phase.value.set(view.phaseX, view.phaseZ);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(view.fov) / 2);
    uniforms.tanHalfFov.value.set(tanHalf * view.aspect, tanHalf);
    orientation.setFromEuler(euler.set(view.pitch, view.heading, 0, 'YXZ'));
    uniforms.cameraRight.value.set(1, 0, 0).applyQuaternion(orientation);
    uniforms.cameraUp.value.set(0, 1, 0).applyQuaternion(orientation);
    uniforms.cameraForward.value.set(0, 0, -1).applyQuaternion(orientation);
    uniforms.time.value = view.time;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  function dispose() { material.dispose(); quad.geometry.dispose(); textureEmpty.dispose(); }
  return { draw, dispose };
}
