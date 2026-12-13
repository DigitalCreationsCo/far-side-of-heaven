import { V, local, gate, ease, unit } from './math.js';
import { buildMunitions, stack, lake } from './ordnance.js';
import { rings } from './rings/index.js';
import { volcano } from './volcano/index.js';
import {groupPath} from './wings/index.js';
import { launches } from './fleet/index.js';

export const atmosphereFraction=t=>gate(12.2,14.1,21.21,23.04,t);
export function buildEvents(actors={}){
  const {hero,enemyA,enemyB,carrier,flagship,sister}=actors;
  const {events,flights}=buildMunitions(rings);
  const add=(type,t0,duration,pos,size,props={})=>events.push({type,t0,duration,pos,size,...props});
  const attach=(actor,t0,end,team,radius,throttle,air=0)=>{
    if(!actor)return;
    actor.userData.anchors.engines.forEach((anchor,i)=>{
      add('engine',t0,end-t0,null,Array.isArray(radius)?radius[i]:radius,
        {object:actor,anchor,team,throttle,air,dir:V(0,0,1),seed:81907+i+Math.floor(t0*100)});
    });
  };
  const power=a=>()=>a?.userData.filmPower??.55;
  attach(hero,0,48,'warden',.75,power(hero),atmosphereFraction);
  attach(enemyA,5,8.02,'hollow',.83,power(enemyA));
  attach(enemyB,5,19.4,'hollow',.83,power(enemyB),atmosphereFraction);
  attach(carrier,26,41,'warden',29,.23);
  attach(flagship,26,37.26,'hollow',[42,42,22,42,42,22],t=>(.31-.21*ease(34.48,35.19,t))*(1-ease(35.26,37.1,t)));
  for(const [start,end] of [[0,5],[41,48]]){
    attach(carrier,start,end,'warden',29,.21);
    attach(sister,start,end,'hollow',[42,42,22,42,42,22],.14);
  }
  // Opposing fore/aft jets for the RCS couple. Times precede powered changes.
  for(const [t0,d,side] of [[.16,.17,0],[1.04,.31,1],[1.74,.26,3],[6.42,.21,0],[7.32,.3,1],
    [11.72,.27,1],[25.15,.22,1],[25.71,.20,0],[26.40,.18,0],[26.81,.17,1],[28.51,.21,2],[31.43,.25,2],[32.63,.32,0],[33.43,.28,1],[34.94,.33,2],
    [39.30,.26,1],[43.9,.25,3],[47.43,.44,2]]){
    for(const j of [side,15-side]){
      const a=hero?.userData.anchors;
      if(a?.rcs?.[j])add('rcs',t0,d,null,.076,{object:hero,anchor:a.rcs[j],dir:a.rcsDirs?.[j],throttle:.97});
    }
  }
  for(let i=0;i<14;i++){
    const t0=27.23+.31*(i>>1)+.09*(i%2);
    for(const side of [-1,1]){
      add('engine',t0,6,t=>local(launches(i,t),V(2.05*side,0,9.45)),.74,
        {dir:t=>V(0,0,1).applyQuaternion(launches(i,t).quat),throttle:.87});
    }
  }
  for(const i of [14,15])for(const side of [-1,1]){
    const wing=t=>groupPath(i,t,1,false);
    add('engine',27,9.35,t=>local(wing(t),V(2.05*side,0,9.45)),.74,
      {dir:t=>V(0,0,1).applyQuaternion(wing(t).quat),throttle:t=>.38+.4*gate(31.7,32.1,34.41,35.46,t)});
  }
  // A pulse from a Warden picket strikes the starboard pursuer during its dive.
  const hit=volcano(7.85).enemyA.pos, vel=V(32,-92.14,-408.57);
  add('rail',7.51,.34,V(-420,296,-1860),.19,{to:hit});
  add('impact',7.85,1.05,hit,5.5,{vel,dir:V(.3,.9,.35)});
  add('debris',7.85,1.76,hit,5,{vel,dir:V(1,.23,0)});
  add('vent',7.89,1.7,hit,6,{vel});
  add('lava',9.6,1.4,lake,48,{dir:V(.2,1,-.25)});
  for(let i=0;i<16;i++){
    const t0=5.45+i*.146;
    const shot=volcano(t0).enemyB;
    const to=volcano(t0+.13).hero.pos.add(V(-13+unit(i,61)*25,9+4*unit(i,153),-35));
    add('tracer',t0,.13,local(shot,V(0,-.18,-11)),.062,{team:'hollow',to});
  }
  add('entry',12.1,2.12,null,19,{object:hero,strength:t=>gate(12.1,12.84,13.56,14.22,t),air:atmosphereFraction});
  add('explosion',19.4,2.65,stack,19,{dir:V(-.76,.3,.31),vel:V(-11,8,-17),team:'hollow',air:1});
  add('debris',19.4,2.32,stack,9,{vel:V(-18,32,-65),air:1});
  events.sort((a,b)=>a.t0-b.t0);
  return {events,flights};
}
export default buildEvents;
