import * as T from 'three';
import { evaluate,capitals } from '../flight.js';
import { V,local } from '../math.js';
import { frames,extrema,numbers,zones,camera,project,uv } from './projection.mjs';
import { makeActors } from '../actors.js';
import * as proxy from '../../stubs/index.js';
import { makeIce } from '../../planets/ice/index.js';
import { strike } from '../../planets/layout.js';

const inverse=(a,p)=>p.clone().sub(a.pos).applyQuaternion(a.quat.clone().invert());
function box(x,y,z,w,h,d){
  const a=Math.abs(x)-w,b=Math.abs(y)-h,c=Math.abs(z)-d;
  return Math.hypot(Math.max(0,a),Math.max(0,b),Math.max(0,c))+Math.min(0,Math.max(a,b,c));
}
function clearance(name,p){
  const {x,y,z}=p;
  if(name==='flagship'||name==='sister'){
    // Union of reserved body, diagonal wings and permitted central corridor.
    return Math.min(box(x,y,z,210,165,1100),box(Math.abs(x)-322.5,Math.abs(y)-188,z-640,187.5,123,225));
  }
  if(name==='carrier')return Math.min(box(x,y,z,175,135,700),
    box(x,y,z-165,216,216,52),box(x,y,z-530,290,125,170));
  if(name==='escort')return box(x,y,z,65,66,210);
  return box(x,y,z,62,62,154);
}
function iceField(){
  const ice=makeIce({THREE:T,quality:'final',seed:73193,sun:V(1,1,1).normalize(),strike});
  const rocks=[],m=new T.Matrix4();
  for(const mesh of ice.object.children){
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      const p=V().setFromMatrixPosition(m);
      if(Math.abs(p.x)>420||Math.abs(p.y)>280||p.z>1500||p.z< -700) continue;
      rocks.push({p,r:m.getMaxScaleOnAxis(),target:mesh.name.includes('target')});
    }
  }
  return rocks;
}
export async function scanClearance(){
  const modules={fighters:await proxy.createFighters(),vfx:await proxy.createVFX(),
    hollow:await proxy.createHollow(),warden:await proxy.createWarden()};
  const packs=[];
  // Record actual pose writes. No duplicate random generator, no renderer.
  modules.fighters.swarm=(kind,count)=>{
    const object=new T.Group(),points=Array.from({length:count},()=>V(0,-9e8,0));
    packs.push({kind,count,points,object});
    return {object,setPose(i,p){if(i>=count)throw Error(kind+' pool exhausted');points[i].copy(p);}};
  };
  const actors=makeActors({modules,scenes:{near:new T.Scene()}});
  const record=extrema(),obscured=[],rock=iceField();
  const conflicts=new Map();
  let maxFighters=0,maxMissiles=0;
  const min=(name,d,t,extra)=>{if(d<(record.stats[name]?.min??Infinity))record.test(name,d,t,extra);};
  for(let i=0;i<frames.length;i++){
    const t=frames[i],s=evaluate(t),fleet=capitals(t,s);
    actors.update(t,s);
    if(!fleet)continue;
    const {hero,camera:eye}=s,cam=camera(s);
    const actorsInWorld=[];
    for(const [name,v] of Object.entries(fleet)){
      for(const pose of Array.isArray(v)?v:[v]){
        if(!pose)continue;
        const kind=Array.isArray(v)?name.slice(0,-1):name;
        actorsInWorld.push({kind,pose});
        for(const [label,pos] of [['camera',eye.pos],['hero',hero.pos]]){
          const p=inverse(pose,pos);
          min(kind+'_'+label,clearance(kind,p),t,p.toArray());
          if(kind==='flagship'&&p.z>=415&&p.z<=865){
            min('corridor_'+label,Math.min(Math.abs(p.x)-225,65-Math.abs(p.y)),t,p.toArray());
          }
        }
      }
    }
    let live=0,warheads=0;
    for(const batch of packs){
      if(!batch.object.visible)continue;
      batch.points.forEach((p,j)=>{
        if(p.y< -1e8)return;
        const missile=batch.kind==='missile',who=missile?'missile':'swarm';
        if(missile)warheads++;else live++;
        min(who+'_camera',p.distanceTo(eye.pos),t,[batch.kind,j]);
        min(who+'_hero',p.distanceTo(hero.pos),t,[batch.kind,j]);
        if(missile)return;
        for(const {pose,kind} of actorsInWorld){
          if(kind!=='flagship'&&kind!=='carrier'&&kind!=='sister')continue;
          if(p.distanceToSquared(pose.pos)>1500**2)continue;
          if(kind==='flagship'&&t>=37.25)continue;
          const lv=inverse(pose,p);
          if(kind==='carrier'&&batch.kind==='warden'&&j<14&&lv.z> -700&&s.location==='ocean')continue;
          // Deliberately use a smaller interior than the published keep-out
          // regions to avoid flagging clearances beside spars and radiators.
          if(box(lv.x,lv.y,lv.z,80,55,kind==='carrier'?590:1010)<0){
            const on=project(cam,p);
            if(on.front&&on.x>=0&&on.x<=1&&on.y>=0&&on.y<.88){
              const key=[kind,batch.kind,j].join('/');
              if(!conflicts.has(key))conflicts.set(key,{start:t,end:t,screen:uv(on),distance:p.distanceTo(eye.pos)});
              conflicts.get(key).end=t;
            }
          }
        }
      });
    }
    maxFighters=Math.max(maxFighters,live);maxMissiles=Math.max(maxMissiles,warheads);
    if(s.location==='rings'){
      const aim=t>42.5&&t<45.3?local(hero,V(0,1.62,-3.85)):hero.pos;
      const L=new T.Line3(eye.pos,aim),q=V();
      let depth=0;
      for(const {p,r,target} of rock){
        if(target&&t>=strike.t&&t<41)continue;
        if(Math.abs(p.z-eye.pos.z)>eye.pos.distanceTo(aim)+35)continue;
        min('ice_camera',p.distanceTo(eye.pos)-r,t,[...p.toArray(),r]);
        min('ice_hero',p.distanceTo(hero.pos)-r,t,[...p.toArray(),r]);
        L.closestPointToPoint(p,true,q);
        const d=p.distanceTo(q)-r;
        min('ice_sightline',d,t,[...p.toArray(),r]);depth=Math.max(depth,-d);
      }
      if(depth>0)obscured.push({i,value:depth});
    }
  }
  return {maxFighters,maxMissiles,iceSightlineBounds:zones(obscured),
    minimumMetres:Object.fromEntries(Object.entries(record.stats).map(([k,v])=>[k,[v.min,v.minTime,v.minDetail]])),
    potentialInternalSwarmCrossings:Object.fromEntries(conflicts)};
}
if(process.argv[1]?.endsWith('clearance.mjs'))console.log(JSON.stringify(await scanClearance(),numbers,2));
