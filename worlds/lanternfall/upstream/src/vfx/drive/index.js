import * as THREE from 'three';
import { vertexShader, fragmentShader } from './volume.js';

const { smoothstep, clamp } = THREE.MathUtils;
const fields = ['nozzle', 'spin', 'shape', 'tint', 'pulse'];
const Z = new THREE.Vector3(0,0,1);
const coldGas = new THREE.Color(.57,.79,1);
const ions = new THREE.Color(.086,.47,1);
const copper = new THREE.Color(1,.268,.065);
const rocket = new THREE.Color(.245,.635,1);
const amber = new THREE.Color(1,.402,.099);

// A single channel of periodic, trilinearly filtered value noise. Filtering in
// hardware keeps the cost of sampling the plume independent of its screen size.
function noiseMap(seed) {
  let state = (seed | 0) || 73193;
  const texels = new Uint8Array(64 * 64 * 64);
  for (let j=0; j<texels.length; ++j) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    texels[j] = state >>> 24;
  }
  const tex = new THREE.Data3DTexture(texels,64,64,64);
  tex.name = 'Propellant • density perturbations';
  tex.wrapR = tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.format = THREE.RedFormat;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function hulls(n) {
  // A convex volume per drive. The vertex shader tapers this box to the
  // expansion angle and length. Only the back intersection rasterises.
  const base = new THREE.BoxGeometry(2,2,1).translate(0,0,.5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position',base.attributes.position);
  g.setIndex(base.index);
  for (const field of fields) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);
    g.setAttribute(field,attr.setUsage(THREE.DynamicDrawUsage));
  }
  g.instanceCount = 0;
  return g;
}

export function createLayer({quality='final',seed=73193}={}) {
  const object = new THREE.Group();
  object.name = 'Propulsion • fusion, missile and attitude jets';
  const material = new THREE.ShaderMaterial({
    name:'Optically thin exhaust',
    uniforms:{ gasNoise:{value:noiseMap(seed)} },
    defines:{ SAMPLES:quality==='preview'?10:18 },
    vertexShader, fragmentShader,
    side:THREE.BackSide, depthWrite:false, transparent:true,
    blending:THREE.AdditiveBlending, toneMapped:false
  });
  let capacity = 512;
  const plume = new THREE.Mesh(hulls(capacity),material);
  plume.frustumCulled = false;
  plume.name = 'Exhaust volumes';
  plume.renderOrder = 8;
  object.add(plume);

  const aim = new THREE.Quaternion(), inv = new THREE.Quaternion();
  const local = new THREE.Vector3(), p = new THREE.Vector3();
  function update(active,t,camera) {
    if (active.length > capacity) {
      while (capacity < active.length) capacity *= 2;
      plume.geometry.dispose();
      plume.geometry = hulls(capacity);
    }
    const g = plume.geometry, a = g.attributes;
    // CPU-side difference preserves millimetres even at the 350 km fleet altitude.
    if (camera) camera.getWorldPosition(object.position);
    else object.position.set(0,0,0);
    let i = 0;
    for (const e of active) {
      const rcs = e.type==='rcs', missile = e.type==='missile';
      const gas = e.air, hollow = e.team==='hollow';
      const color = e.color || (rcs ? coldGas : missile ? (hollow ? amber : rocket) : (hollow ? copper : ions));
      const load = clamp(e.throttle,0,1);
      const power = Math.sqrt(load);
      let envelope = 1;
      if (rcs) {
        envelope = smoothstep(e.u,0,.23) * (1-smoothstep(e.u,.47,1));
      } else {
        // Long engine cues are live at the loop seam. Ramp individual ignitions.
        if (e.t0 > 0 && e.t0 < 47.9) envelope = smoothstep(e.age,0,Math.min(e.duration*.23,.064));
        if (e.t0+e.duration < 47.98) envelope *= smoothstep(e.duration-e.age,0,Math.min(e.duration*.22,.062));
      }
      if (envelope*load*e.strength <= 0) continue;

      p.subVectors(e.pos,object.position);
      // Spread unresolved drives over a subpixel footprint and reduce radiance
      // with distance. Don't grow a missile exhaust into a capital-size cone.
      const d = p.length()/e.size;
      const spread = Math.sqrt(1 + (d*.00039)**2);
      const resolved = 1-smoothstep(d,105,590);
      const phase = e.seed / 4294967296;
      const scale = rcs ? .13 : missile ? .23 : Math.min(1.1,Math.sqrt(e.size/10));
      const speed = Math.round(24-16*scale);
      const flow = phase + (t/48-Math.floor(t/48))*speed;
      const drive = (.24+.76*power) * (.72+.28*envelope);
      const reach = rcs ? 14*(.63+.55*e.u) : missile ? 32-6*gas : 18-2*gas;
      const length = reach * drive / Math.pow(spread,.74);
      const slope = THREE.MathUtils.lerp(rcs ? .56 : missile ? .30 : .43,rcs ? .19 : .047,gas);
      const gain = Math.min(4,e.strength) * envelope * power * (.36+.64*load)
        * (rcs ? .69 : missile ? 1.64 : 1) / Math.pow(spread,.76);
      if (e.quat) {
        local.copy(e.dir).applyQuaternion(inv.copy(e.quat).invert());
        aim.setFromUnitVectors(Z,local).premultiply(e.quat);
      } else {
        aim.setFromUnitVectors(Z,e.dir);
      }
      a.nozzle.setXYZW(i,p.x,p.y,p.z,e.size*spread);
      a.spin.setXYZW(i,aim.x,aim.y,aim.z,aim.w);
      a.shape.setXYZW(i,length,slope,gas,load);
      a.tint.setXYZW(i,color.r,color.g,color.b,gain);
      a.pulse.setXYZW(i,flow,phase,rcs ? e.u : -1,resolved);
      i++;
    }
    g.instanceCount = i;
    plume.visible = i>0;
    if (i>0) for (const field of fields) {
      a[field].clearUpdateRanges();
      a[field].addUpdateRange(0,i*4);
      a[field].needsUpdate = true;
    }
  }
  return {object,update};
}
