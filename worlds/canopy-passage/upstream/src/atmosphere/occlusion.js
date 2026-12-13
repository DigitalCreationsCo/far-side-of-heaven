import * as THREE from 'three';

const vertexShader = `
varying vec2 screenUV;
void main() {
  screenUV = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = `
uniform sampler2D sceneDepth;
uniform vec2 clipPlanes;
uniform vec2 invFocal;
uniform vec2 opticalOffset;
uniform vec2 sourceTexel;
varying vec2 screenUV;

float eyeDistance(float d) {
  return clipPlanes.x * clipPlanes.y / (clipPlanes.y - d * (clipPlanes.y - clipPlanes.x));
}

// Position difference in camera space. Working relative to the center retains
// enough precision to resolve leaf litter within a few centimetres of the soil.
vec3 neighbor(vec2 offset, vec2 ray, float centerZ) {
  vec2 sampleUV = clamp(screenUV + offset, sourceTexel * .5, 1.0 - sourceTexel * .5);
  float z = eyeDistance(texture2D(sceneDepth, sampleUV).r);
  float dz = z - centerZ;
  return vec3(ray * dz + (sampleUV - screenUV) * (2.0 * invFocal) * z, -dz);
}

float horizon(vec3 delta, vec3 normal, float reach) {
  float squared = dot(delta, delta);
  // The metric falloff rejects disconnected silhouettes, including fern pinnae
  // that overlap distant trunks on screen. A tangent plane has zero horizon.
  float weight = max(0.0, 1.0 - squared / (reach * reach));
  float cosine = dot(normal, delta) * inversesqrt(max(squared, 0.000001));
  return weight * weight * max(0.0, cosine - .075) / .925;
}

float sideHorizon(vec2 direction, vec2 projectedMetre, vec2 ray, float z, vec3 normal) {
  vec2 stepUV = direction * projectedMetre;
  vec2 contactStep = stepUV * .047;
  // At several metres the nearest sample still needs to reach a different pixel.
  float contactPixels = length(contactStep / sourceTexel);
  contactStep *= max(1.0, 1.15 / max(contactPixels, .001));
  float contact = horizon(neighbor(contactStep, ray, z), normal, .23);
  float joint = horizon(neighbor(stepUV * .19, ray, z), normal, .56);
  float bank = horizon(neighbor(stepUV * .47, ray, z), normal, 1.00);
  return .38 * max(contact, joint * .62) + .62 * max(joint, bank * .82);
}

void main() {
  float d = texture2D(sceneDepth, screenUV).r;
  float z = eyeDistance(d);
  float logDepth = log2(1.0 + z) / log2(1.0 + clipPlanes.y);
  if (d >= .999995 || z > 44.0) {
    gl_FragColor = vec4(1.0, 1.0, 1.0, min(1.0, logDepth));
    return;
  }
  vec2 ray = (screenUV * 2.0 - 1.0 + opticalOffset) * invFocal;
  vec3 left = neighbor(vec2(-sourceTexel.x, 0.0), ray, z);
  vec3 right = neighbor(vec2(sourceTexel.x, 0.0), ray, z);
  vec3 down = neighbor(vec2(0.0, -sourceTexel.y), ray, z);
  vec3 up = neighbor(vec2(0.0, sourceTexel.y), ray, z);
  vec3 dx = abs(right.z) < abs(left.z) ? right : -left;
  vec3 dy = abs(up.z) < abs(down.z) ? up : -down;
  vec3 n = cross(dx, dy);
  vec3 normal = n * inversesqrt(max(dot(n, n), 1e-14));
  float isolated = max(min(abs(left.z), abs(right.z)), min(abs(up.z), abs(down.z)));
  float edgeRange = .034 + .012 * z;
  float reliable = 1.0 - smoothstep(edgeRange, edgeRange * 3.0, isolated);

  vec2 projectedMetre = .5 / (max(z, .28) * invFocal);
  projectedMetre *= min(1.0, 172.0 / length(projectedMetre / sourceTexel));
  // Uniform paired directions integrate the horizon without a per-frame noise
  // pattern, so shaded roots stay stationary as the player stops or turns.
  vec2 axis = vec2(.966, .259);
  const mat2 turn = mat2(.70710678, .70710678, -.70710678, .70710678);
  float blocked = 0.0;
  for (int i = 0; i < 4; ++i) {
    blocked += sideHorizon(axis, projectedMetre, ray, z, normal);
    blocked += sideHorizon(-axis, projectedMetre, ray, z, normal);
    axis = turn * axis;
  }
  float range = 1.0 - smoothstep(21.0, 44.0, z);
  float visibility = clamp(1.0 - blocked * (1.48 / 8.0) * range * reliable, .47, 1.0);
  gl_FragColor = vec4(vec3(visibility), logDepth);
}`;

export function createOcclusion(renderer, camera, economy=false) {
  const resolutionScale=economy ? .36 : .5;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  target.texture.name = 'Ambient visibility and logarithmic view depth';
  const uniforms = {
    sceneDepth: { value: null },
    clipPlanes: { value: new THREE.Vector2() },
    invFocal: { value: new THREE.Vector2() },
    opticalOffset: { value: new THREE.Vector2() },
    sourceTexel: { value: new THREE.Vector2(1, 1) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const triangle = new THREE.Mesh(geometry, material);
  triangle.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(triangle);
  const screenCamera = new THREE.Camera();

  return {
    resize(pixelWidth, pixelHeight) {
      target.setSize(Math.max(1, Math.ceil(pixelWidth * resolutionScale)), Math.max(1, Math.ceil(pixelHeight * resolutionScale)));
    },
    render(colorTarget) {
      const matrix = camera.projectionMatrix.elements;
      uniforms.sceneDepth.value = colorTarget.depthTexture;
      uniforms.sourceTexel.value.set(1 / colorTarget.width, 1 / colorTarget.height);
      uniforms.clipPlanes.value.set(camera.near, camera.far);
      uniforms.invFocal.value.set(1 / matrix[0], 1 / matrix[5]);
      uniforms.opticalOffset.value.set(matrix[8], matrix[9]);
      const prior = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, screenCamera);
      renderer.setRenderTarget(prior);
      return target.texture;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
