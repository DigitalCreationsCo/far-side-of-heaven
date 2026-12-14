import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Vector3,
} from 'three';

const RADIUS = 22;
const HEIGHT = 28;
const PARTICLES = 760;

const vertex = /* glsl */ `
  attribute float exposed;
  uniform float snow;
  uniform float pixelRatio;
  varying float opacity;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    float distance = -viewPosition.z;
    float fade = smoothstep(0.42, 2.0, distance) * (1.0 - smoothstep(15.0, 26.0, distance));
    opacity = fade * exposed;
    gl_Position = projectionMatrix * viewPosition;
    float size = mix(132.0, 46.0, snow) / max(1.0, distance);
    gl_PointSize = clamp(size, 1.0, mix(23.0, 9.0, snow)) * pixelRatio;
  }
`;

const fragment = /* glsl */ `
  uniform float snow;
  uniform float strength;
  varying float opacity;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float streak = (1.0 - smoothstep(0.012, 0.11, abs(p.x + p.y * 0.31))) *
      (1.0 - smoothstep(0.19, 0.5, abs(p.y)));
    float flake = 1.0 - smoothstep(0.05, 0.49, length(p));
    vec3 color = mix(vec3(0.61, 0.74, 0.89), vec3(0.9, 0.96, 1.0), snow);
    float alpha = mix(streak * 0.66, flake * 0.89, snow) * opacity * strength;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function wrap(value, extent) {
  if (value < -extent / 2) return value + extent;
  if (value > extent / 2) return value - extent;
  return value;
}

function shelterContains(shelter, x, y, z) {
  return x > shelter.minX && x < shelter.maxX && z > shelter.minZ && z < shelter.maxZ &&
    y < (shelter.maxY ?? 5.8) && y > (shelter.minY ?? -0.24);
}

export function createWeatherField(scene) {
  const positions = new Float32Array(PARTICLES * 3);
  const exposed = new Float32Array(PARTICLES);
  const speed = new Float32Array(PARTICLES);
  for (let index = 0; index < PARTICLES; index++) {
    positions[index * 3] = (Math.random() - 0.5) * RADIUS * 2;
    positions[index * 3 + 1] = (Math.random() - 0.5) * HEIGHT;
    positions[index * 3 + 2] = (Math.random() - 0.5) * RADIUS * 2;
    exposed[index] = 1;
    speed[index] = 0.58 + Math.random() * 0.82;
  }
  const geometry = new BufferGeometry();
  const positionAttribute = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const exposedAttribute = new BufferAttribute(exposed, 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('exposed', exposedAttribute);
  const material = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    uniforms: { snow: { value: 0 }, strength: { value: 0 }, pixelRatio: { value: 1 } },
  });
  const field = new Points(geometry, material);
  field.name = 'Studio precipitation';
  field.visible = false;
  field.frustumCulled = false;
  scene.add(field);
  const delta = new Vector3();
  let snow = false;
  let kind = 'none';
  let shelters = [];
  let elapsed = 0;
  let visibleCount = 0;
  let suppressed = 0;

  return {
    set(nextKind, strength, dryShelters = [], pixelRatio = 1) {
      kind = nextKind;
      snow = kind === 'snow';
      const previous = field.visible;
      field.visible = strength > 0;
      shelters = dryShelters;
      material.uniforms.snow.value = Number(snow);
      material.uniforms.strength.value = strength;
      material.uniforms.pixelRatio.value = pixelRatio;
      if (!field.visible) {
        visibleCount = suppressed = 0;
      } else if (!previous) {
        visibleCount = PARTICLES;
        field.position.set(Infinity, Infinity, Infinity);
      }
    },
    step(dt, camera) {
      if (!field.visible) return;
      elapsed += dt;
      delta.subVectors(field.position, camera.position);
      if (delta.lengthSq() > RADIUS ** 2) delta.set(0, 0, 0);
      field.position.copy(camera.position);
      const fall = (snow ? 2.1 : 15.2) * dt;
      suppressed = 0;
      for (let index = 0; index < PARTICLES; index++) {
        const at = index * 3;
        const drift = snow ? Math.sin(elapsed * 1.3 + index * 0.19) * 0.64 : 2.75;
        positions[at] = wrap(positions[at] + delta.x + dt * drift, RADIUS * 2);
        positions[at + 1] = wrap(positions[at + 1] + delta.y - fall * speed[index], HEIGHT);
        positions[at + 2] = wrap(positions[at + 2] + delta.z - dt * (snow ? 1.02 : 1.64), RADIUS * 2);
        const x = positions[at] + field.position.x;
        const y = positions[at + 1] + field.position.y;
        const z = positions[at + 2] + field.position.z;
        const isDry = shelters.some(shelter => shelterContains(shelter, x, y, z));
        exposed[index] = Number(!isDry && y >= -0.25);
        suppressed += Number(isDry);
      }
      visibleCount = PARTICLES - suppressed;
      positionAttribute.needsUpdate = true;
      exposedAttribute.needsUpdate = true;
    },
    getState: () => ({ kind, visible: field.visible, particles: visibleCount, shelteredParticles: suppressed }),
    dispose() {
      field.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
