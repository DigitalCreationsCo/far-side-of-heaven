import * as THREE from 'three';

const defaults = {
  engine:[.75,1], rcs:[.075,.20], missile:[.12,1.6], tracer:[.09,.45], rail:[.22,.58], pd:[.055,.34],
  laser:[.075,.56], burn:[.96,3.5], damage:[1.8,3.5], entry:[19,2.6],
  impact:[2,.9], explosion:[12,2.8], ice:[14,2.6], reactor:[260,5], vent:[30,3.6], debris:[15,3.5], lava:[32,3.5],
};
const up=[0,1,0], aft=[0,0,1], axis=[0,0,0,1], zero=[0,0,0];
export const read = (x,t) => typeof x === 'function' ? x(t) : x;
export const vec = (out,value,t,def=zero) => {
  const p = read(value,t) ?? def;
  return p.x == null ? out.fromArray(p) : out.copy(p);
};
export function hash(i) {
  i = Math.imul(i ^ i >>> 16, 0x7feb352d);
  i = Math.imul(i ^ i >>> 15, 0x846ca68b);
  return (i ^ i >>> 16) >>> 0;
}
export function eventWindow(e) {
  const d = defaults[e.type];
  return e.duration ?? e.dur ?? (e.t1 != null ? e.t1 - (e.t0??0) : d?.[1] ?? 1);
}
const v = () => new THREE.Vector3();
const scratch=v();
function fresh() {
  return { pos:v(), to:v(), vel:v(), dir:v(), quat:new THREE.Quaternion(), gas:[], tint:new THREE.Color() };
}
// Derive stable seeds from immutable cue coordinates and timing. Adding an
// unrelated salvo earlier in the cut must not reshuffle the reactor debris.
function eventSeed(e,base){
  if(e.seed!=null)return hash(e.seed);
  let k=hash(base^Math.round((e.t0??0)*1e6)^Math.round(eventWindow(e)*1e4));
  for(let j=0;j<e.type.length;j++) k=Math.imul(k^e.type.charCodeAt(j),16777619);
  const fixed=e.anchor??e.from??e.pos;
  if(fixed && typeof fixed!=='function') {
    k^=Math.round((fixed.x??fixed[0])*100);
    k^=Math.imul(Math.round((fixed.y??fixed[1])*100),728837);
    k^=Math.imul(Math.round((fixed.z??fixed[2])*100),152567);
  }
  return hash(k);
}
function sample(out,e,t,seed) {
  const type=e.type, base=defaults[type];
  const t0=e.t0??0, age=t-t0, duration=eventWindow(e);
  const plume=type==='engine' || type==='missile' || type==='rcs';
  if (!base || age<0 || age>=duration) return false;
  const {pos,to,vel,dir,quat,gas,tint}=out;
  out.type=type; out.raw=e; out.t0=t0; out.age=age; out.duration=duration; out.u=age/duration;
  out.seed=eventSeed(e,seed);
  out.team=e.team ?? 'warden';
  out.air=THREE.MathUtils.clamp(+read(e.air,t)||0,0,1);
  out.size=Math.max(.001,read(e.size??e.radius,t)??base[0]);
  out.strength=Math.max(0,read(e.strength,t)??1);
  out.throttle=Math.max(0,read(e.throttle,t)??1);
  const c=read(e.color,t);
  out.color=c==null ? null : Array.isArray(c) ? tint.fromArray(c) : tint.set(c);
  vec(vel,e.vel,t);
  vec(pos,e.pos??e.from,t); vec(to,e.to,t);
  vec(dir,e.dir,t,plume ? aft : up);
  vec(quat,e.quat,t,axis);
  const actor=e.object;
  if(actor?.isObject3D) {
    if(!actor.visible)return false;
    actor.updateWorldMatrix(true,false);
    actor.getWorldQuaternion(quat);
    vec(pos,e.anchor,t).applyMatrix4(actor.matrixWorld);
    dir.applyQuaternion(quat);
  } else if (type==='missile' && e.to!=null && !e.pos && typeof e.from!=='function') {
    if(e.dir==null) dir.subVectors(pos,to);
    pos.lerp(to,out.u);
  } else if(e.dir==null && e.to!=null) {
    if(plume) dir.subVectors(pos,to);
    else dir.subVectors(to,pos);
  } else if(e.dir==null && plume && vel.lengthSq()>0) dir.copy(vel).negate();
  if(dir.lengthSq()<1e-12) dir.set(0,1,0);
  dir.normalize();
  if(e.to==null) {
    to.copy(pos).add(vel.lengthSq() ? scratch.copy(vel).multiplyScalar(duration) : dir);
  }
  const zones=read(e.gas,t)??[];
  for (let j=0;j<zones.length;j++) {
    const g=zones[j], sphere=gas[j]??={pos:v()};
    vec(sphere.pos,g.pos??g.center,t);
    sphere.radius=read(g.radius??g.size,t)??1;
  }
  gas.length=zones.length;
  return out.strength>0;
}

export function createTimeline(seed,layers) {
  let events=[];
  const dispatch=Object.create(null), pool=[];
  for(const layer of layers){
    layer.active=[];
    for(const type of layer.types.split(' ')) (dispatch[type]??=[]).push(layer.active);
  }
  function update(t,camera){
    let count=0;
    for(const layer of layers)layer.active.length=0;
    for(let i=0; i<events.length; i++) {
      const e=events[i];
      if(!e || t<(e.t0??0) || t>=(e.t0??0)+eventWindow(e)) continue;
      const sampleEvent=pool[count]??=fresh();
      if(!sample(sampleEvent,e,t,seed)) continue;
      count++;
      for(const a of dispatch[e.type]??[])a.push(sampleEvent);
    }
    for(const layer of layers) {
      const {active,object}=layer;
      object.visible=active.length>0;
      layer.update(active,t,camera);
    }
  }
  return {setEvents(list){events=list??[];}, update};
}
