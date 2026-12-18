// Small waves are slope-only: they improve lighting without displacing the authored water plane.
// Frequencies are in radians per metre and are faded before they become subpixel features.
export const WATER_RIPPLE_GLSL = /* glsl */`
vec2 waterRippleBand(vec2 p, vec2 axis, float frequency, float phase, float amplitude, float footprint) {
  float resolved = 1.0 - smoothstep(0.65, 2.4, frequency * footprint);
  return axis * (amplitude * resolved * cos(dot(p, axis) * frequency + phase));
}
vec2 waterFineSlope(vec2 p, float time) {
  float footprint = max(length(dFdx(p)), length(dFdy(p)));
  vec2 warp = vec2(sin(p.y * 1.27 + time * 0.73), cos(p.x * 1.41 - time * 0.64));
  p += 0.13 * warp;
  float group = 0.72 + 0.28 * sin(dot(p, vec2(0.73, -0.44)) + time * 0.39);
  vec2 ripple = waterRippleBand(p, vec2(0.94, 0.342), 8.3, -time * 7.2, 0.064, footprint);
  ripple += waterRippleBand(p, vec2(-0.46, 0.888), 13.7, -time * 9.5, 0.048, footprint);
  ripple += waterRippleBand(p, vec2(0.62, 0.785), 22.4, time * 11.9, 0.029, footprint);
  ripple += waterRippleBand(p, vec2(-0.87, 0.493), 39.6, -time * 16.6, 0.018, footprint);
  return group * ripple;
}
`;

// These optical defaults follow each world's lighting and water colour. Worlds can also supply
// their own live light and reusable textures via the adapter. No physics data is sourced from here.
const DEFAULT_OPTICS = {
  waterColor: [.035, .20, .22], lightColor: [.65, .84, .79], sunDirection: [-.51, .26, -.82],
  illumination: 1, extinction: .115, bedColor: [.29, .31, .24],
};
const OPTICS = {
  strada: { ...DEFAULT_OPTICS, waterColor: [.035, .225, .229], lightColor: [.92, .89, .67],
    extinction: .083, bedColor: [.35, .34, .25] },
  vespera: { ...DEFAULT_OPTICS, waterColor: [.019, .105, .171], lightColor: [.50, .65, .89],
    sunDirection: [-.57, .285, -.82], illumination: .75, extinction: .125, bedColor: [.27, .29, .31] },
  'the-narrows': { ...DEFAULT_OPTICS, waterColor: [.022, .099, .126], lightColor: [.47, .64, .76],
    sunDirection: [-.35, .63, -.69], illumination: .57, extinction: .18, bedColor: [.23, .26, .25] },
  'port-solana': { ...DEFAULT_OPTICS, waterColor: [.027, .196, .229], lightColor: [.97, .88, .67],
    sunDirection: [-.90, .33, .19], extinction: .105, bedColor: [.39, .355, .255] },
};

// The film adapters have no full underwater cameras in these four deep-water worlds. This is a
// separate visual environment in metres. Its bed, particles and light have no colliders, and the
// ordinary terrain/camera passes stay on the authored side of the water surface.
export function underwaterOptics(worldId) {
  return OPTICS[worldId] ?? DEFAULT_OPTICS;
}

export const UNDERWATER_FRAGMENT_SHADER = /* glsl */`
  varying vec2 vUv;
  uniform float depth, time, pitch, heading, extinction, illumination;
  uniform vec2 cameraXZ, halfFrustum;
  uniform vec3 waterColor, lightColor, sunDirection, bedColor;
  uniform int volumeSteps, particleSteps;
  uniform sampler2D surfaceMap;
  uniform float hasSurfaceMap, hasCausticMap;

  ${WATER_RIPPLE_GLSL}

  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float noise2(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(cell), hash21(cell + vec2(1, 0)), f.x),
               mix(hash21(cell + vec2(0, 1)), hash21(cell + vec2(1, 1)), f.x), f.y);
  }
  vec2 waterSlope(vec2 p) {
    vec2 wave = p + 0.16 * vec2(sin(p.y * 1.8 + time * 0.7), cos(p.x * 1.5 - time * 0.5));
    vec2 slope = vec2(sin(dot(wave, vec2(2.8, 1.9)) - time * 2.1),
                      sin(dot(wave, vec2(-1.7, 3.1)) - time * 1.8)) * 0.12;
    slope += waterFineSlope(p, time);
    if (hasSurfaceMap > 0.5) {
      slope += (texture2D(surfaceMap, p * 0.12 + vec2(time * 0.012, -time * 0.015)).rg - 0.5) * 0.13;
    }
    return slope;
  }
  float beamField(vec2 p) {
    // Long crests along one axis create distinct, soft curtains of light in the volume.
    float drift = sin(p.y * 0.57 + time * 0.29) * 1.2;
    float band = 0.5 + 0.5 * cos(p.x * 1.65 + p.y * 0.35 + drift + time * 0.24);
    return 0.14 + 0.86 * pow(band, 5.0) * (0.46 + 0.54 * noise2(p * 0.39));
  }
  float focusField(vec2 p) {
    // Animated bands of focused sunlight, anchored in the world at their water-entry point.
    p += vec2(sin(p.y * 1.4 + time * 0.7), cos(p.x * 1.1 - time * 0.5)) * 0.38;
    float a = 0.5 + 0.5 * sin(dot(p, vec2(1.65, 0.71)) + time * 0.37);
    float b = 0.5 + 0.5 * cos(dot(p, vec2(-0.84, 1.96)) - time * 0.29);
    return 0.09 + 0.91 * pow(a * b, 2.5);
  }
  float caustics(vec2 p) {
    // The strongest transmission is concentrated on the cell boundaries. The port's original
    // surface texture already packs this field in blue, so reuse that where available.
    if (hasCausticMap > 0.5) {
      vec2 drift = vec2(0.025, -0.017) * time;
      float a = texture2D(surfaceMap, p * 0.16 + drift).b;
      float b = texture2D(surfaceMap, p * 0.21 - drift.yx).b;
      return 0.65 * a + 0.35 * b;
    }
    vec2 q = p * 1.05 + 0.30 * vec2(sin(p.y * 1.3 + time * 0.63), cos(p.x * 1.7 - time * 0.49));
    vec2 cell = floor(q), f = fract(q);
    float first = 10.0, second = 10.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 offset = vec2(float(i), float(j));
      vec2 seed = hash33(vec3(cell + offset, 17.0)).xy;
      seed = 0.5 + 0.32 * sin(6.283185 * seed + time * vec2(0.42, 0.35));
      vec2 r = offset + seed - f;
      float distance2 = dot(r, r);
      second = min(second, max(first, distance2));
      first = min(first, distance2);
    }
    float gap = sqrt(second) - sqrt(first);
    return 0.62 * exp(-gap * 11.0) + 0.38 * exp(-gap * 38.0);
  }
  float bedHeight(vec2 p) {
    return -10.6 + 1.5 * (noise2(p * 0.12) - 0.5) + 0.42 * (noise2(p * 0.49) - 0.5);
  }
  vec4 gravel(vec2 p, float frequency, vec3 towardLight) {
    vec2 q = p * frequency, cell = floor(q), f = fract(q);
    vec2 nearest = vec2(0.0);
    float distance2 = 10.0, size = 0.4, hue = 0.5;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 offset = vec2(float(i), float(j));
      vec3 random = hash33(vec3(cell + offset, frequency));
      vec2 r = f - offset - (0.16 + 0.68 * random.xy);
      float candidate = dot(r, r * vec2(0.82, 1.15));
      if (candidate < distance2) {
        nearest = r; distance2 = candidate; size = 0.27 + 0.24 * random.z; hue = random.x;
      }
    }
    float radius = sqrt(distance2) / size;
    float footprint = max(length(dFdx(q)), length(dFdy(q)));
    float stone = (1.0 - smoothstep(0.76, 1.0 + footprint, radius)) * (1.0 - smoothstep(0.45, 1.2, footprint));
    float dome = sqrt(max(0.0, 1.0 - radius * radius));
    vec3 normal = normalize(vec3(nearest.x / size, max(0.13, dome), nearest.y / size));
    float shade = 0.40 + 0.65 * max(0.0, dot(normal, towardLight));
    shade *= 0.68 + 0.32 * smoothstep(0.0, 0.4, dome);
    vec3 mineral = mix(bedColor * 0.55, bedColor * 1.55, hue);
    mineral *= mix(vec3(0.81, 1.03, 0.93), vec3(1.15, 0.95, 0.80), hue);
    return vec4(mineral * shade, stone);
  }
  vec3 bottomColor(vec3 p, vec3 towardLight) {
    float sediment = noise2(p.xz * 0.23) * 0.70 + noise2(p.xz * 1.4) * 0.30;
    vec3 bottom = bedColor * (0.50 + sediment * 0.62);
    float grit = noise2(p.xz * 31.0);
    bottom *= 0.86 + 0.27 * grit;
    vec4 pebbles = gravel(p.xz, 4.8, towardLight);
    bottom = mix(bottom, pebbles.rgb, pebbles.a * 0.92);
    vec4 rocks = gravel(p.xz + 1.49, 0.78, towardLight);
    bottom = mix(bottom, rocks.rgb * (0.85 + 0.22 * grit), rocks.a * smoothstep(0.16, 0.65, sediment));
    vec2 lightEntry = p.xz - p.y * towardLight.xz / max(0.12, towardLight.y);
    float lightPattern = caustics(lightEntry);
    float solarDepth = exp(p.y * 0.115) * illumination;
    return bottom * (0.63 + solarDepth * (1.15 + lightPattern * 2.7))
      + lightColor * lightPattern * solarDepth * 0.14;
  }
  float boulderHit(vec3 origin, vec3 ray, float bedDistance, out vec3 rockNormal, out float mineral) {
    // Sparse rounded rocks project out of the visual sediment, giving genuine parallax and
    // silhouettes while leaving the original world meshes and collision system untouched.
    const float cellSize = 3.1;
    vec2 cell = floor((origin + ray * bedDistance).xz / cellSize);
    float nearest = bedDistance;
    rockNormal = vec3(0.0, 1.0, 0.0);
    mineral = 0.5;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 tile = cell + vec2(float(i), float(j));
      vec3 rnd = hash33(vec3(tile, 43.7));
      if (rnd.z < 0.36) continue;
      vec2 centerXZ = (tile + 0.20 + 0.60 * rnd.xy) * cellSize;
      vec3 center = vec3(centerXZ.x, bedHeight(centerXZ) - 0.16, centerXZ.y);
      float size = 0.38 + 0.73 * rnd.z;
      vec3 axes = size * vec3(1.08, 0.54 + 0.25 * rnd.x, 0.76 + 0.35 * rnd.y);
      vec3 offset = (origin - center) / axes, direction = ray / axes;
      float a = dot(direction, direction), b = dot(offset, direction);
      float discriminant = b * b - a * (dot(offset, offset) - 1.0);
      if (discriminant < 0.0) continue;
      float hit = (-b - sqrt(discriminant)) / a;
      if (hit > 0.0 && hit < nearest) {
        nearest = hit;
        rockNormal = normalize((origin + ray * hit - center) / (axes * axes));
        mineral = rnd.y;
      }
    }
    return nearest;
  }
  vec3 boulderColor(vec3 p, vec3 normal, float mineral, vec3 towardLight) {
    float grain = 0.64 + 0.36 * noise2(p.xz * 7.2 + p.y * 2.1);
    float stratum = 0.77 + 0.23 * sin(dot(p, vec3(6.3, 11.8, 2.1)) + 3.0 * noise2(p.xz * 1.7));
    float shade = 0.37 + 0.63 * max(0.0, dot(normal, towardLight));
    float lightPattern = caustics(p.xz - p.y * towardLight.xz / max(0.12, towardLight.y));
    float solarDepth = exp(p.y * 0.115) * illumination;
    vec3 stone = mix(bedColor * 0.60, bedColor * 1.30, mineral) * grain * stratum * shade;
    return stone * (0.75 + solarDepth * (1.0 + lightPattern * 2.9))
      + lightColor * lightPattern * solarDepth * 0.09 * max(0.0, normal.y);
  }
  vec3 waterCeiling(vec3 p, vec3 ray, vec3 towardLight) {
    vec2 slope = waterSlope(p.xz);
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 skyRay = refract(ray, -normal, 1.333);
    float facing = max(0.0, dot(ray, normal));
    float window = smoothstep(0.635, 0.688, facing);
    float ripple = focusField(p.xz * 1.7);
    // Outside Snell's window the surface acts as a dark, rippled mirror of the water below.
    vec3 reflected = waterColor * (0.83 + 0.95 * ripple + 0.32 * max(0.0, normal.y * facing));
    float reflectedLight = pow(max(0.0, 0.5 + 0.5 * slope.x / 0.25), 3.0);
    reflected += mix(waterColor, lightColor, 0.32) * reflectedLight * ripple * 0.32 * illumination;
    float skyHeight = max(0.0, skyRay.y);
    float sun = max(0.0, dot(normalize(skyRay + vec3(0.00001)), normalize(sunDirection)));
    float cloud = noise2(p.xz * 0.15 + skyRay.xz * 3.3);
    vec3 sky = mix(lightColor * 0.75, mix(waterColor * 2.2, lightColor, 0.54), skyHeight);
    sky *= (0.67 + 0.38 * cloud + 0.14 * ripple) * (0.25 + 0.75 * illumination);
    sky += lightColor * (0.42 * pow(sun, 10.0) + 1.7 * pow(sun, 120.0)) * illumination;
    float silver = pow(max(0.0, dot(normal, normalize(ray + towardLight))), 28.0);
    return mix(reflected, sky, window) + lightColor * silver * 0.09 * illumination;
  }
  float suspendedParticles(vec3 origin, vec3 ray, float limit) {
    // Traverse actual 3-D cells along the view ray. Each cell holds a stable, drifting mote;
    // the centres stay inside their cells so a particle never pops at a cell boundary.
    const float density = 1.55;
    vec3 gridOrigin = origin * density;
    vec3 cell = floor(gridOrigin);
    vec3 direction = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), ray));
    vec3 inverse = 1.0 / (max(abs(ray), vec3(0.00001)) * density);
    vec3 boundary = (direction * (cell - gridOrigin) + step(vec3(0.0), direction)) * inverse;
    float particles = 0.0;
    for (int i = 0; i < 24; i++) {
      if (i >= particleSteps) break;
      vec3 rnd = hash33(cell + vec3(19.0, 47.0, 11.0));
      vec3 drift = 0.09 * sin(vec3(0.73, 0.42, 0.65) * time + rnd * 6.283185);
      vec3 point = (cell + 0.19 + 0.62 * rnd + drift) / density;
      vec3 relative = point - origin;
      float along = dot(relative, ray);
      float radius = mix(0.0035, 0.014, rnd.z * rnd.z) + max(0.0, along) * 0.00045;
      float miss = length(relative - ray * along);
      float visible = (1.0 - smoothstep(radius * 0.30, radius * 1.7, miss));
      visible *= smoothstep(0.16, 0.45, along) * (1.0 - smoothstep(limit * 0.8, limit, along));
      visible *= step(0.64, rnd.x) * exp(-extinction * max(0.0, along));
      visible *= exp(point.y * 0.06) * (0.28 + 0.72 * rnd.y);
      particles += visible;
      float nearest = min(boundary.x, min(boundary.y, boundary.z));
      if (nearest > limit) break;
      vec3 crossed = step(boundary, vec3(nearest + 0.000001));
      boundary += crossed * inverse;
      cell += crossed * direction;
    }
    return min(1.0, particles);
  }
  void main() {
    vec2 uv = (vUv * 2.0 - 1.0) * halfFrustum;
    float sh = sin(heading), ch = cos(heading), sp = sin(pitch), cp = cos(pitch);
    vec3 right = vec3(ch, 0.0, -sh);
    vec3 up = vec3(sh * sp, cp, ch * sp);
    vec3 forward = vec3(-sh * cp, sp, -ch * cp);
    vec3 ray = normalize(forward + uv.x * right + uv.y * up);
    vec3 origin = vec3(cameraXZ.x, -depth, cameraXZ.y);
    vec3 towardLight = -refract(-normalize(sunDirection), vec3(0.0, 1.0, 0.0), 0.7502);
    const float maxRange = 34.0;
    float distanceToSurface = ray.y > 0.001 ? depth / ray.y : maxRange + 1.0;
    float distanceToBed = maxRange + 1.0;
    if (ray.y < -0.001) {
      distanceToBed = (-10.6 + depth) / ray.y;
      // Refine against a gently irregular visual seabed. Its depth exceeds the dive limit.
      for (int i = 0; i < 3; i++) {
        vec3 point = origin + ray * distanceToBed;
        distanceToBed = (bedHeight(point.xz) + depth) / ray.y;
      }
    }
    vec3 rockNormal;
    float mineral, rockDistance = distanceToBed;
    if (distanceToBed < maxRange) rockDistance = boulderHit(origin, ray, distanceToBed, rockNormal, mineral);
    float travel = min(maxRange, min(distanceToSurface, rockDistance));
    vec3 target = waterColor;
    if (distanceToSurface < maxRange) target = waterCeiling(origin + ray * distanceToSurface, ray, towardLight);
    if (rockDistance < maxRange) {
      vec3 point = origin + ray * rockDistance;
      target = rockDistance < distanceToBed
        ? boulderColor(point, rockNormal, mineral, towardLight) : bottomColor(point, towardLight);
    }
    vec3 transmission = exp(-travel * extinction * vec3(1.72, 0.84, 0.87));
    vec3 fog = waterColor * (0.53 + 0.47 * exp(-depth * 0.13));
    fog += mix(waterColor, lightColor, 0.26) * max(0.0, ray.y) * exp(-depth * 0.15) * 0.65 * illumination;
    vec3 color = fog * (1.0 - transmission) + target * transmission;
    float segment = travel / float(volumeSteps), shafts = 0.0;
    for (int i = 0; i < 12; i++) {
      if (i >= volumeSteps) break;
      float along = segment * (float(i) + 0.5);
      vec3 p = origin + ray * along;
      vec2 entry = p.xz - p.y * towardLight.xz / max(towardLight.y, 0.15);
      float beam = beamField(entry) * (0.56 + 0.44 * focusField(entry * 0.72));
      shafts += beam * exp(p.y * 0.17 - along * extinction) * segment;
    }
    float forwardScatter = 0.48 + 0.52 * pow(max(0.0, dot(ray, towardLight)), 4.0);
    color += mix(waterColor, lightColor, 0.43) * shafts * illumination * forwardScatter * 0.145;
    float motes = suspendedParticles(origin, ray, min(travel, 10.0));
    color += mix(waterColor, lightColor, 0.50) * motes * (0.12 + 0.20 * illumination);
    color *= 1.0 - 0.12 * dot(vUv - 0.5, vUv - 0.5);
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), smoothstep(0.0, 0.20, depth));
  }
`;
