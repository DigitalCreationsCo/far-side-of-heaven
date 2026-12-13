import * as THREE from 'three';
const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const clamp = v=>Math.max(0,Math.min(1,v));
const hand = [-1,1];
export const mounts = [];
for (const [section,z,x,y] of [[0,-840,164,7],[0,-754,164,7],[1,-215,145,0],[1,215,145,0],[2,500,156,0],[2,773,156,0]]) {
  for(const side of hand) mounts.push({section, pos:V(x*side,y,z), n:V(side,0,0)});
}
for(const z of [-215,215]) mounts.push({section:1,pos:V(0,106,z),n:V(0,1,0)});
export const turretTip = m=>m.pos.clone().addScaledVector(m.n,36).add(V(0,0,-27));
export function rig(sister) {
  const root = new THREE.Group();
  root.name = sister ? 'Hollow · Cinder' : 'Hollow · Sinter';
  const state = {heat:.64,damage:0,split:0,throttle:.77,t:0};
  const pieces = ['forecastle','citadel','reactor'].map(name=>{
    const group=new THREE.Group(); root.add(group); group.name=name; return group;
  });
  const engines = [];
  for (const y of [-1,1]) engines.push(V(-78,y*51,1100),V(78,y*51,1100),V(0,y*45,1072));
  const anchors = {
    spinal:V(0,-125,-1100), reactor:V(0,0,624), engines, bays:[],
    turrets:mounts.map(turretTip), fractures:[V(0,0,-330),V(0,0,380)],
    radiators:hand.flatMap(x=>hand.map(y=>V(x*310,y*170,640)))
  };
  const placed = {};
  for (const [k,val] of Object.entries(anchors)) placed[k]=Array.isArray(val)?val.map(v=>v.clone()):val.clone();
  const pivot=[V(0,0,-709),V(0,0,25),V(0,0,733)];
  const displacement=[V(-184,126,-363),V(257,-225,-13),V(-94,112,390)];
  const turns=[V(.305,-.36,.48),V(-.34,.13,-.79),V(.46,.56,1.08)];
  const axes=turns.map(v=>v.clone().normalize());
  const changes=[];
  const refresh = ()=>{for(const f of changes)f(state)};
  function breakup(p) {
    const t=state.split=clamp(p);
    for (let i=0;i<3;i++) {
      const g=pieces[i], a=pivot[i];
      g.quaternion.setFromAxisAngle(axes[i],turns[i].length()*t);
      g.position.copy(a).applyQuaternion(g.quaternion).negate().add(a).addScaledVector(displacement[i],t);
      g.updateMatrix();
    }
    function pose(v,u) { v.copy(u).applyMatrix4(pieces[u.z < -330 ? 0 : u.z > 380 ? 2 : 1].matrix); }
    for(const [k,val] of Object.entries(anchors)) {
      if(Array.isArray(val)) val.forEach((u,i)=>pose(placed[k][i],u));
      else pose(placed[k],val);
    }
    refresh();
  }
  root.userData = {anchors:placed, set:{
    radiatorHeat:p=>{state.heat=clamp(p);refresh()},
    damage:p=>{state.damage=clamp(p);refresh()},
    throttle:p=>{state.throttle=clamp(p);refresh()},
    breakup, spin:()=>{}, launch:()=>{}
  }};
  return {root, pieces, sister, state, changes, refresh, anchors};
}
export function fleet(f,s,escorts) {
  return {ships:{flagship:f.root,sister:s.root,escorts},update(t){
    for(const obj of [f,s]) {obj.state.t=t;obj.refresh()}
  }};
}
