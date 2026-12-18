// A small, soft contact shadow, independent of any world's lighting or shadow-map settings.
// It writes no depth and is attached only during the player's colour render.
import * as THREE from '../vendor/three/three.module.js';

export function createPlayerShadow() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
    pixels[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - r * r) ** 2);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.needsUpdate = true;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, opacity: 0.35,
    toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Player contact shadow';
  mesh.userData.coverageExclude = true;
  mesh.renderOrder = 1;
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3();

  function configure(shadow, instance) {
    if (!shadow || !instance || shadow.clearance >= 5) return false;
    if (instance.shadowGroundAt === false) return false;
    const groundAt = instance.shadowGroundAt ? (x, z) => instance.shadowGroundAt(x, z, shadow.floor) : instance.groundAt;
    if (typeof groundAt !== 'function') return false;
    const { x, z, floor, clearance, unitsPerMeter: scale } = shadow;
    const center = typeof instance.shadowGroundAt === 'function' ? groundAt(x, z) : floor;
    if (!Number.isFinite(center)) return false;
    const radius = (0.48 + clearance * 0.055) * scale;
    const a = groundAt(x - radius, z), b = groundAt(x + radius, z);
    const c = groundAt(x, z - radius), d = groundAt(x, z + radius);
    // A shadow cannot span a ledge, the edge of a floor, or water.
    if (![a, b, c, d].every(h => Number.isFinite(h) && Math.abs(h - center) < radius)) return false;
    normal.set((a - b) / (2 * radius), 1, (c - d) / (2 * radius)).normalize();
    mesh.quaternion.setFromUnitVectors(up, normal);
    mesh.position.set(x, center, z).addScaledVector(normal, 0.025 * scale);
    mesh.scale.set(radius, 1, radius);
    material.opacity = 0.42 * (1 - clearance / 5) ** 2;
    return true;
  }

  return {
    mesh, configure,
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); texture.dispose(); },
  };
}
