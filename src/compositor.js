// Composites the offscreen images of up to four neighbouring worlds onto the canvas. Material
// geometry is depth ordered using per-world coverage masks;
// sky/backdrop pixels crossfade separately in the walkable seam's sky band.
import * as THREE from '../vendor/three/three.module.js';

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Coverage alpha is produced by depth-override passes in worlds.js:
// 0 = no geometry (valid sky), about 0.5 = nearest geometry outside the boundary, 1 = nearest
// geometry inside the boundary (or intentionally unclipped exterior material).
const fragmentShader = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D map0, map1, map2, map3;
  uniform sampler2D preview0, preview1, preview2, preview3;
  uniform sampler2D coverage0, coverage1, coverage2, coverage3;
  uniform vec4 reveal, hasPreview, opacity, skyOpacity, exteriorOpacity;
  uniform vec4 unitsPerMeter;
  #include <packing>

  vec3 sampleWorld(sampler2D live, sampler2D preview, float ready, float cached, vec3 mist) {
    if (ready >= 1.0) return texture2D(live, vUv).rgb;
    vec3 background = cached > 0.0 ? texture2D(preview, vUv).rgb : mist;
    return mix(background, texture2D(live, vUv).rgb, ready);
  }
  void main() {
    vec3 haze = vec3(0.65, 0.69, 0.74);
    vec3 color0 = sampleWorld(map0, preview0, reveal.x, hasPreview.x, haze);
    vec3 color1 = sampleWorld(map1, preview1, reveal.y, hasPreview.y, haze);
    vec3 color2 = sampleWorld(map2, preview2, reveal.z, hasPreview.z, haze);
    vec3 color3 = sampleWorld(map3, preview3, reveal.w, hasPreview.w, haze);
    vec4 m0 = texture2D(coverage0, vUv), m1 = texture2D(coverage1, vUv);
    vec4 m2 = texture2D(coverage2, vUv), m3 = texture2D(coverage3, vUv);
    vec4 mask = vec4(m0.a, m1.a, m2.a, m3.a);
    vec4 inside = step(vec4(0.75), mask);
    vec4 empty = 1.0 - step(vec4(0.25), mask);

    // Sky opacity is independent of the material reveal distance and depth order.
    vec3 skySum = vec3(0.0);
    float skyTotal = 0.0;
    vec4 skyWeights = empty * skyOpacity;
    skySum = color0 * skyWeights.x + color1 * skyWeights.y + color2 * skyWeights.z + color3 * skyWeights.w;
    skyTotal = dot(skyWeights, vec4(1.0));
    // If geometry masks one of the skies, use the other instead of mixing in artificial haze.
    float skyReveal = min(1.0, dot(skyOpacity, vec4(1.0)));
    vec3 color = skyTotal > 0.0 ? mix(haze, skySum / skyTotal, skyReveal) : haze;

    // Only the occupied cell can fill gaps with exterior scenery. At the seam that permission
    // transfers immediately, even though the departing cell can still fade behind its own portal.
    vec4 exterior = (1.0 - empty - inside) * exteriorOpacity;
    color = mix(color, color0, exterior.x);
    color = mix(color, color1, exterior.y);
    color = mix(color, color2, exterior.z);
    color = mix(color, color3, exterior.w);

    // Convert each view's depth to metres. Each surface transmits only through the layers closer
    // than itself. At equal depth, the existing slot order breaks ties deterministically.
    vec4 depthCode = vec4(unpackRGBToDepth(m0.rgb), unpackRGBToDepth(m1.rgb),
                          unpackRGBToDepth(m2.rgb), unpackRGBToDepth(m3.rgb));
    vec4 d = (exp2(depthCode * 32.0) - 1.0) / unitsPerMeter;
    vec4 a = inside * opacity;
    vec4 t = 1.0 - a;
    float n01 = step(d.y, d.x), n02 = step(d.z, d.x), n03 = step(d.w, d.x);
    float n12 = step(d.z, d.y), n13 = step(d.w, d.y), n23 = step(d.w, d.z);
    color = color * t.x * t.y * t.z * t.w
      + color0 * a.x * (1.0 - n01 * a.y) * (1.0 - n02 * a.z) * (1.0 - n03 * a.w)
      + color1 * a.y * (1.0 - (1.0 - n01) * a.x) * (1.0 - n12 * a.z) * (1.0 - n13 * a.w)
      + color2 * a.z * (1.0 - (1.0 - n02) * a.x) * (1.0 - (1.0 - n12) * a.y) * (1.0 - n23 * a.w)
      + color3 * a.w * (1.0 - (1.0 - n03) * a.x) * (1.0 - (1.0 - n13) * a.y) * (1.0 - (1.0 - n23) * a.z);
    gl_FragColor = vec4(color, 1.0);
  }
`;

const sameCell = (a, b) => Boolean(a && b && a.i === b.i && a.j === b.j);
const opacityOf = slot => slot?.opacity ?? slot?.weight ?? 0;
const skyShareOf = slot => (slot?.skyWeight ?? 0) * (slot?.revealProgress ?? 0);

/**
 * Returns the bottom-to-top tie order for equal-depth pixels: diagonals, cardinal neighbours,
 * then the occupied cell. Weights break ties within a role.
 */
export function orderSlotsForCompositing(slots, currentCell) {
  const role = slot => {
    if (sameCell(slot, currentCell)) return 2;
    if (currentCell && slot.i !== currentCell.i && slot.j !== currentCell.j) return 0;
    return 1;
  };
  return slots
    .map((slot, slotIndex) => ({ slot, slotIndex }))
    .filter(({ slot }) => slot && (slot.weight > 0 || slot.skyWeight > 0))
    .sort((a, b) => {
      const roleDifference = role(a.slot) - role(b.slot);
      if (roleDifference) return roleDifference;
      const weightDifference = a.slot.weight - b.slot.weight;
      if (weightDifference) return weightDifference;
      return a.slotIndex - b.slotIndex;
    })
    .map(entry => entry.slot);
}

export function createCompositor(renderer) {
  const textureEmpty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textureEmpty.needsUpdate = true;
  // A missing coverage mask is conservative: the layer is treated as opaque geometry rather than
  // allowing a neighbour to ghost through the current world while its first mask is unavailable.
  const textureCoverageOpaque = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textureCoverageOpaque.needsUpdate = true;
  const uniforms = {
    map0: { value: textureEmpty }, map1: { value: textureEmpty }, map2: { value: textureEmpty }, map3: { value: textureEmpty },
    preview0: { value: textureEmpty }, preview1: { value: textureEmpty }, preview2: { value: textureEmpty }, preview3: { value: textureEmpty },
    coverage0: { value: textureCoverageOpaque }, coverage1: { value: textureCoverageOpaque },
    coverage2: { value: textureCoverageOpaque }, coverage3: { value: textureCoverageOpaque },
    hasPreview: { value: new THREE.Vector4() },
    reveal: { value: new THREE.Vector4() }, opacity: { value: new THREE.Vector4() },
    skyOpacity: { value: new THREE.Vector4() },
    exteriorOpacity: { value: new THREE.Vector4() },
    unitsPerMeter: { value: new THREE.Vector4(1, 1, 1, 1) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  // Single texture copy for the common full-opacity path and for downsampling
  // a departing world's final frame. No readPixels, depth buffer or MSAA.
  const copy = new THREE.ShaderMaterial({
    uniforms: { sourceMap: { value: null } }, vertexShader, depthTest: false, depthWrite: false, toneMapped: false,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D sourceMap; void main() { gl_FragColor = vec4(texture2D(sourceMap, vUv).rgb, 1.0); }',
  });
  function blit(texture, target) {
    quad.material = copy;
    copy.uniforms.sourceMap.value = texture;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    copy.uniforms.sourceMap.value = null;
  }
  function snapshot(output) {
    const scale = Math.min(1, 512 / Math.max(output.width, output.height));
    const target = new THREE.WebGLRenderTarget(Math.max(1, Math.round(output.width * scale)),
      Math.max(1, Math.round(output.height * scale)), { depthBuffer: false });
    // Host outputs contain display-encoded colour. Preserve that colour-space tag so the copy pass
    // decodes and re-encodes losslessly; otherwise cached departure previews are visibly gamma-shifted.
    target.texture.colorSpace = output.texture?.colorSpace ?? target.texture.colorSpace;
    target.texture.name = `preview:${output.texture?.name ?? 'world-output'}`;
    blit(output.texture, target);
    renderer.setRenderTarget(null);
    return target;
  }

  /**
   * @param slots entries of { texture | null, preview, reveal, weight, coverage } from blend slots
   * @param currentCell { i, j } of the player's cell; only this cell may fill exterior gaps
   */
  function draw(slots, currentCell) {
    const visible = slots.filter(slot => opacityOf(slot) > 0 || skyShareOf(slot) > 0);
    if (visible.length === 1 && opacityOf(visible[0]) === 1 && sameCell(visible[0], currentCell)) {
      const slot = visible[0];
      if (slot?.texture && slot.reveal === 1) return blit(slot.texture, null);
      if (slot?.preview && !slot.texture) return blit(slot.preview, null);
    }
    const ordered = orderSlotsForCompositing(visible, currentCell).slice(0, 4);
    const neighborSky = ordered.reduce((sum, slot) => sum + skyShareOf(slot), 0);
    quad.material = material;
    for (let k = 0; k < 4; k++) {
      const slot = ordered[k];
      uniforms[`preview${k}`].value = slot?.preview ?? textureEmpty;
      uniforms.hasPreview.value.setComponent(k, slot?.preview ? 1 : 0);
      uniforms[`map${k}`].value = slot?.texture ?? textureEmpty;
      uniforms[`coverage${k}`].value = slot?.coverage ?? textureCoverageOpaque;
      uniforms.reveal.value.setComponent(k, slot?.texture ? slot.reveal : 0);
      const opacity = opacityOf(slot);
      uniforms.opacity.value.setComponent(k, opacity);
      uniforms.skyOpacity.value.setComponent(k, sameCell(slot, currentCell) ? opacity * (1 - neighborSky) : skyShareOf(slot));
      uniforms.unitsPerMeter.value.setComponent(k, slot?.unitsPerMeter ?? 1);
      uniforms.exteriorOpacity.value.setComponent(k, sameCell(slot, currentCell) ? opacity : 0);
    }
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  function dispose() {
    copy.dispose(); material.dispose(); quad.geometry.dispose(); textureEmpty.dispose(); textureCoverageOpaque.dispose();
  }
  return { draw, snapshot, dispose };
}
