import * as THREE from 'three';

const fragment = `
  varying vec2 vUv;
  uniform sampler2D frame;
  uniform vec2 pixel;
  uniform float apertureScale, inverseFocusDistance, radiusLimit;

  const vec3 observerLuma = vec3(.2126, .7152, .0722);

  vec3 sceneLight(vec3 signal) {
    return signal / max(.0001, 1. - dot(signal, observerLuma));
  }

  // The film plane stays focused down the trail. Only the near half of the
  // thin-lens circle of confusion grows large enough to resolve at this stop.
  float nearRadius(float inverseDepth) {
    return clamp(apertureScale * (inverseDepth - inverseFocusDistance), 0., radiusLimit);
  }

  float perceived(vec3 signal) {
    return sqrt(max(0., dot(signal, observerLuma)));
  }

  vec3 resolveEdges(vec3 center, vec3 north, vec3 south, vec3 east, vec3 west) {
    float c = perceived(center), n = perceived(north), s = perceived(south);
    float e = perceived(east), w = perceived(west);
    float lo = min(min(n, s), min(e, w)), hi = max(max(n, s), max(e, w));
    float contrast = max(hi, c) - min(lo, c);
    float threshold = .017 + .068 * max(hi, c);
    if (contrast < threshold) return center;

    // A short bilinear pair walks the local edge tangent. A level lintel or
    // trunk edge stays sharp, while a stair-stepped diagonal acquires coverage.
    vec2 tangent = vec2(n - s, w - e);
    tangent *= .69 / max(max(abs(tangent.x), abs(tangent.y)), .0001);
    vec3 edge = .5 * (texture2D(frame, vUv + tangent * pixel).rgb
                    + texture2D(frame, vUv - tangent * pixel).rgb);
    float isolated = max(max(c - hi, lo - c), 0.) / max(contrast, .0001);
    vec3 neighbors = .25 * (north + south + east + west);
    edge = mix(edge, neighbors, .47 * isolated);
    return mix(center, edge, .87 * smoothstep(threshold, 2.4 * threshold, contrast));
  }

  void gatherAperture(vec2 direction, float aperture, float centerRadius, inout vec4 integral) {
    vec4 sampleValue = texture2D(frame, vUv + direction * aperture * pixel);
    float distanceFromCenter = length(direction) * aperture;
    // A soft foreground can reveal the background through the aperture and
    // can also contribute to an adjacent sharp pixel when its own disc reaches it.
    float reach = max(centerRadius, nearRadius(sampleValue.a));
    float coverage = smoothstep(distanceFromCenter - .4, distanceFromCenter + .4, reach);
    integral += vec4(sceneLight(sampleValue.rgb), 1.) * coverage;
  }

  void main() {
    vec4 center = texture2D(frame, vUv);
    vec4 n = texture2D(frame, vUv + vec2(0., pixel.y));
    vec4 s = texture2D(frame, vUv - vec2(0., pixel.y));
    vec4 e = texture2D(frame, vUv + vec2(pixel.x, 0.));
    vec4 w = texture2D(frame, vUv - vec2(pixel.x, 0.));
    vec3 radiance = sceneLight(resolveEdges(center.rgb, n.rgb, s.rgb, e.rgb, w.rgb));
    float centerRadius = nearRadius(center.a);
    float aperture = max(centerRadius, nearRadius(max(max(n.a, s.a), max(e.a, w.a))));
    if (aperture > .30) {
      vec4 integral = vec4(radiance, 1.);
      // Symmetric sampling is fixed to the sensor. Two inner samples and six
      // outer ones resolve the small near disc without a moving noise pattern.
      gatherAperture(vec2(.37, .13), aperture, centerRadius, integral);
      gatherAperture(vec2(-.37, -.13), aperture, centerRadius, integral);
      gatherAperture(vec2(.72, -.39), aperture, centerRadius, integral);
      gatherAperture(vec2(-.72, .39), aperture, centerRadius, integral);
      gatherAperture(vec2(.70, .43), aperture, centerRadius, integral);
      gatherAperture(vec2(-.70, -.43), aperture, centerRadius, integral);
      gatherAperture(vec2(-.02, .82), aperture, centerRadius, integral);
      gatherAperture(vec2(.02, -.82), aperture, centerRadius, integral);
      radiance = mix(radiance, integral.rgb / integral.a, smoothstep(.30, 1.05, aperture));
    }
    gl_FragColor = vec4(radiance, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLens(vertexShader) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: false, depthBuffer: false, stencilBuffer: false,
  });
  target.texture.name = 'Forest radiance and inverse view depth';
  const uniforms = {
    frame: { value: target.texture }, pixel: { value: new THREE.Vector2(1, 1) },
    apertureScale: { value: 0 }, inverseFocusDistance: { value: 1 / 4.5 }, radiusLimit: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'Wide documentary lens', uniforms, vertexShader, fragmentShader: fragment,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  return {
    target, material,
    resize(width, height) {
      target.setSize(width, height);
      uniforms.pixel.value.set(1 / width, 1 / height);
      uniforms.radiusLimit.value = Math.min(7, height * .008);
    },
    update(camera) {
      const sensorHeight = .024, fNumber = 3.5;
      const focalLength = .5 * sensorHeight * camera.projectionMatrix.elements[5];
      const requested = camera.userData.focusDistance;
      const focusDistance = Number.isFinite(requested) && requested > focalLength ? requested : 4.5;
      uniforms.inverseFocusDistance.value = 1 / focusDistance;
      uniforms.apertureScale.value = target.height * focalLength * focalLength * focusDistance
        / (2 * sensorHeight * fNumber * (focusDistance - focalLength));
    },
  };
}
