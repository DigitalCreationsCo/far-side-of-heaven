import {V,rot,ease,gate,ramp} from './math.js';
import { groupPath } from './wings/index.js';
import { capitals } from './flight.js';
import { buildEvents } from './events.js';
const off=V(0,-9e8,0),identity=rot();

function place(actor,pose){
  actor.visible=!!pose;
  if(!pose)return;
  actor.position.copy(pose.pos);
  actor.quaternion.copy(pose.quat);
}
function craft(actor,pose){
  place(actor,pose);
  if(!pose)return;
  const set=actor.userData.set;
  actor.userData.filmPower=pose.throttle;
  set.wings(pose.wings);
  set.throttle(pose.throttle);
  set.bayDoors(pose.doors??0);
  set.damage(pose.damage??0);
}
function pack(fighters,scene,kind,count){
  const batch=fighters.swarm(kind,count);
  scene.add(batch.object);
  return {batch,count};
}
export function makeActors({scenes,modules}){
 const {fighters,hollow,warden,vfx}=modules;
 const {flagship,sister,escorts}=hollow.ships;
 const {carrier,frigates}=warden.ships;
 const hero=fighters.makeWarden({seed:73193}), enemyA=fighters.makeHollow({seed:3521}),enemyB=fighters.makeHollow({seed:327});
 hero.userData.isHero=true;
 const ships={hero,enemyA,enemyB,flagship,sister,carrier,frigates,escorts};
 const {events,flights}=buildEvents(ships);
 vfx.setEvents(events);
 const close=[fighters.makeMissile({}),fighters.makeMissile({})];
 scenes.near.add(hero,enemyA,enemyB,carrier,flagship,sister,...frigates,...escorts,...close);
 const formations=[['warden',52,1],['hollow',44,-1],['drone',44,1]].map(([kind,n,side],index)=>({
   ...pack(fighters,scenes.near,kind,n),side,index
 }));
 // Four pilots grow to 12?78% of the gate. Give them the full hull,
 // fasteners and cockpit in these intervals. The transitions all occur
 // outside the camera frustum. Their poses and VFX use the same tracks.
 const leader=fighters.makeWarden({seed:9123,wings:.14,throttle:.86});
 const inserts=new Map([[3,28.4,30.1],[5,28.4,30.1],[14,26.4,33],[15,26.4,36.85]].map(([id,start,end])=>{
   const model=id===3?leader:leader.clone(true);
   model.userData.isHero=false;
   model.name='Kestrel flight '+id;
   scenes.near.add(model);
   return [id,{model,start,end}];
 }));
 const missiles=pack(fighters,scenes.near,'missile',108);
 function update(t,shot){
   const p=capitals(t,shot);
   craft(hero,shot.hero);craft(enemyA,shot.enemyA);craft(enemyB,shot.enemyB);
   const ring=shot.location==='rings';
   if(p){
     warden.update(t);hollow.update(t);
     flagship.userData.set.breakup(ring?0:ramp(37.25,41,t));
     flagship.userData.set.radiatorHeat(.62+.38*gate(28,33,37,40.97,t));
     flagship.userData.set.damage(ease(35.27,37.68,t));
     flagship.userData.set.throttle((.32-.21*ease(34.48,35.19,t))*(1-ease(35.27,37.3,t)));
     sister.userData.set.radiatorHeat(.66+.27*gate(0,2,3.55,5,t));
     sister.userData.set.breakup(0);
     sister.userData.set.throttle(.14);
   }
   place(flagship,p?.flagship);
   place(sister,p?.sister);place(carrier,p?.carrier);
   frigates.forEach((o,i)=>place(o,p?.frigates[i]));
   escorts.forEach((o,i)=>place(o,p?.escorts[i]));
   for(const {model} of inserts.values())model.visible=false;
   for(const {batch,count,side,index} of formations){
     batch.object.visible=!!p;
     if(!p)continue;
     for(let i=0;i<count;i++){
       const state=groupPath(i+(index===2?84:0),t,side,ring);
       const slot=index===0&&inserts.get(i);
       const detailed=slot&&t>=slot.start&&t<slot.end&&state.show;
       if(detailed)place(slot.model,state);
       batch.setPose(i,state.show&&!detailed?state.pos:off,state.quat);
     }
   }
   let live=0,detail=0;
   for(const m of flights){
     if(t<m.t0||t>=m.t0+m.duration)continue;
     const q=m.motion(t);
     if(m.close)place(close[detail++],q);
     else missiles.batch.setPose(live++,q.pos,q.quat);
   }
   for(let i=detail;i<close.length;i++)close[i].visible=false;
   missiles.batch.object.visible=live>0;
   if(live>0)for(let i=live;i<missiles.count;i++)missiles.batch.setPose(i,off,identity);
 }
 return {...ships,events,flights,update};
}
