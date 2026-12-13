import * as THREE from 'three';
import {field} from './emission.js';
import {streamVertex, streamFragment, prismVertex, prismFragment} from './shaders.js';

// One immutable set of emission records. No particle buffers change when
// scrubbing, resetting or re-sampling the timeline with another shutter.
const fields = [
  ['jet',     6100,  9300, 11, 'Plasma blowdown'],
  ['veil',   10900, 17100,  7, 'Ice filaments'],
  ['prisms',  1050,  1660,  8, 'Fractured prisms'],
  ['glitter',15400, 26900, 10, 'Crystal glints']
];

function slot(geometries) {
  const group = new THREE.Group();
  group.name = 'Hollow • bulkhead decompression';
  const uniforms = {
    uAge: {value:0}, uScale: {value:1}, uPower: {value:1},
    uPhase: {value:0}, uHeight: {value:1350}
  };
  for (const [kind,,,order,label] of fields) {
    const chips = kind === 'prisms';
    const material = new THREE.ShaderMaterial({
      name: label, uniforms,
      defines: {[kind.toUpperCase()]:1},
      vertexShader: chips ? prismVertex : streamVertex,
      fragmentShader: chips ? prismFragment : streamFragment,
      blending: chips ? THREE.NormalBlending : THREE.AdditiveBlending,
      transparent: true, depthWrite: false
    });
    const mesh = new THREE.Mesh(geometries[kind], material);
    mesh.name = label;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
  }
  return {group, uniforms};
}

export function createLayer({seed=73193, quality='preview', renderer}={}) {
  const object = new THREE.Group();
  const geometries = {};
  const resolution = new THREE.Vector2(1080,1350);
  const pool = [];
  object.name = 'Reactor • flash freeze';
  for (const [kind,preview,final] of fields) {
    const n = quality === 'final' ? final : preview;
    const energy = kind === 'glitter' ? Math.sqrt(final / n) : final / n;
    geometries[kind] = field(kind,n,seed,energy);
  }
  function allocate() {
    const s = slot(geometries);
    object.add(s.group);
    pool.push(s);
    return s;
  }
  allocate();

  function update(active, t, camera) {
    object.visible = active.length > 0;
    if (object.visible) renderer?.getDrawingBufferSize?.(resolution);
    for (let i=0; i<active.length; i++) {
      const {group, uniforms} = pool[i] || allocate();
      const e = active[i];
      const scale = e.size / 260;
      group.visible = true;
      group.position.copy(e.pos).addScaledVector(e.vel,e.age);
      group.quaternion.copy(e.quat);
      group.scale.setScalar(scale);
      uniforms.uAge.value = e.age;
      uniforms.uPower.value = e.strength * (1. - THREE.MathUtils.smoothstep(e.u,.86,1));
      uniforms.uScale.value = scale;
      uniforms.uPhase.value = e.seed * (2 * Math.PI / 4294967296);
      uniforms.uHeight.value = Math.max(1,resolution.y);
    }
    // One reactor in the film. Allow simultaneous test cases without retaining
    // extra material instances or reallocating geometry between seeks.
    if (!active.length) pool[0].group.visible = false;
    while (pool.length > Math.max(1,active.length)) {
      const {group} = pool.pop();
      object.remove(group);
      for (const mesh of group.children) mesh.material.dispose();
    }
  }
  return {object, update};
}

