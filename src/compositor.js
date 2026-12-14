// Composites the offscreen images of up to four neighbouring worlds onto the canvas. Material
// geometry is ordered strictly underneath the current world using per-world coverage masks;
// sky/backdrop pixels deliberately crossfade globally so atmospheres can envelop the player.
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
  uniform vec4 reveal, hasPreview, opacity;

  vec3 sampleWorld(sampler2D live, sampler2D preview, float ready, float cached, vec3 mist) {
    if (ready >= 1.0) return texture2D(live, vUv).rgb;
    vec3 background = cached > 0.0 ? texture2D(preview, vUv).rgb : mist;
    return mix(background, texture2D(live, vUv).rgb, ready);
  }
  float insideGeometry(sampler2D coverage) {
    return step(0.75, texture2D(coverage, vUv).a);
  }
  float emptyBackdrop(sampler2D coverage) {
    return 1.0 - step(0.25, texture2D(coverage, vUv).a);
  }
  void main() {
    vec3 haze = vec3(0.65, 0.69, 0.74);
    vec3 color0 = sampleWorld(map0, preview0, reveal.x, hasPreview.x, haze);
    vec3 color1 = sampleWorld(map1, preview1, reveal.y, hasPreview.y, haze);
    vec3 color2 = sampleWorld(map2, preview2, reveal.z, hasPreview.z, haze);
    vec3 color3 = sampleWorld(map3, preview3, reveal.w, hasPreview.w, haze);
    float inside0 = insideGeometry(coverage0), inside1 = insideGeometry(coverage1);
    float inside2 = insideGeometry(coverage2), inside3 = insideGeometry(coverage3);
    float empty0 = emptyBackdrop(coverage0), empty1 = emptyBackdrop(coverage1);
    float empty2 = emptyBackdrop(coverage2), empty3 = emptyBackdrop(coverage3);

    // Backdrops intentionally ignore layering. Their opacity-weighted average lets the next
    // world's sky fill the entire sky dome while geometry still appears only across its boundary.
    vec3 skySum = vec3(0.0);
    float skyTotal = 0.0;
    skySum += color0 * empty0 * opacity.x; skyTotal += empty0 * opacity.x;
    skySum += color1 * empty1 * opacity.y; skyTotal += empty1 * opacity.y;
    skySum += color2 * empty2 * opacity.z; skyTotal += empty2 * opacity.z;
    skySum += color3 * empty3 * opacity.w; skyTotal += empty3 * opacity.w;
    vec3 color = skyTotal > 0.0001 ? skySum / skyTotal : haze;

    // Slots are already sorted bottom-to-top. Because the current world is last and has opacity
    // one, its material geometry always wins; neighbours can never screen-blend over it.
    color = mix(color, color0, inside0 * opacity.x);
    color = mix(color, color1, inside1 * opacity.y);
    color = mix(color, color2, inside2 * opacity.z);
    color = mix(color, color3, inside3 * opacity.w);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Returns visible slots in bottom-to-top compositing order. Diagonal cells are lowest, cardinal
 * neighbours next, and the current cell always last. Weights break ties deterministically.
 */
export function orderSlotsForCompositing(slots, currentCell, topCell = currentCell) {
  const role = slot => {
    if (topCell && slot.i === topCell.i && slot.j === topCell.j) return 2;
    if (currentCell && slot.i === currentCell.i && slot.j === currentCell.j) return 1.5;
    if (currentCell && slot.i !== currentCell.i && slot.j !== currentCell.j) return 0;
    return 1;
  };
  return slots
    .map((slot, slotIndex) => ({ slot, slotIndex }))
    .filter(entry => entry.slot?.weight > 0)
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
   * @param currentCell { i, j } of the player's cell; that world's geometry is always topmost
   */
  function draw(slots, currentCell, topCell = currentCell) {
    const visible = slots.filter(slot => slot?.weight > 0);
    if (visible.length === 1 && visible[0].weight === 1) {
      const slot = visible[0];
      if (slot?.texture && slot.reveal === 1) return blit(slot.texture, null);
      if (slot?.preview && !slot.texture) return blit(slot.preview, null);
    }
    const ordered = orderSlotsForCompositing(slots, currentCell, topCell).slice(0, 4);
    quad.material = material;
    for (let k = 0; k < 4; k++) {
      const slot = ordered[k];
      uniforms[`preview${k}`].value = slot?.preview ?? textureEmpty;
      uniforms.hasPreview.value.setComponent(k, slot?.preview ? 1 : 0);
      uniforms[`map${k}`].value = slot?.texture ?? textureEmpty;
      uniforms[`coverage${k}`].value = slot?.coverage ?? textureCoverageOpaque;
      uniforms.reveal.value.setComponent(k, slot?.texture ? slot.reveal : 0);
      uniforms.opacity.value.setComponent(k, slot?.weight ?? 0);
    }
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  function dispose() {
    copy.dispose(); material.dispose(); quad.geometry.dispose(); textureEmpty.dispose(); textureCoverageOpaque.dispose();
  }
  return { draw, snapshot, dispose };
}
