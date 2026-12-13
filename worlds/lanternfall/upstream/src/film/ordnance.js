import { crossfire } from './salvos.js';
import { V, local, facing, clamp, unit } from './math.js';
import { flagship, squadron, lead, world } from './fleet/index.js';

export const targetIce=V(-19,4,-131);
export const stack=V(42,17,-1001);
export const lake=V(80,0,-1748);
const W='warden',H='hollow';
const turret=(p,j)=>local(p,V(j%2?193:-193,5,[-867,-781,-242,188,473,746][(j>>1)%6]));
// Per-flight geometry is also the source for plume direction and every intercept.
// Offsets define a bowed powered leg. The projectile leaves the rail tangent
// to its own trajectory and never turns broadside to the velocity vector.
function launch(t0,end,from,to,team,bow=V(),air=0,close=false){
  const duration=end-t0, delta=to.clone().sub(from);
  function motion(t) {
    const u=clamp((t-t0)/duration);
    const pos=from.clone().addScaledVector(delta,u).addScaledVector(bow,4*u*(1-u));
    const dir=delta.clone().addScaledVector(bow,4-8*u).normalize().negate();
    return {pos,dir,quat:facing(dir.clone().negate())};
  }
  return {t0,duration,from,to,team,air,close,motion};
}
export function buildMunitions(rings){
  const events=[],flights=[];
  const add=(type,t0,duration,pos,size,props={})=>events.push({type,t0,duration,pos,size,...props});
  const bolt=(type,t0,duration,from,to,size,team)=>events.push({type,t0,duration,from,to,size,team});
  const send=(...args)=>{
    const m=launch(...args);
    flights.push(m);
    const {motion,t0,duration,team,air}=m;
    const pos=t=>{const {pos,dir}=motion(t);return pos.addScaledVector(dir,1.8)};
    add('missile',t0,duration,pos,m.close?.16:.13,{team,air,dir:t=>motion(t).dir,throttle:.92});
    return m;
  };
  // The sister fires across the chase lane, leaving the initial image in mid-action.
  // Author in ring-local seconds, copy seam-crossing events with the same seeds.
  const sister=t=>rings(t).sister;
  send(-2,.55,local(sister(-2),V(-166,-28,-168)),V(-72,71,-275),H,V(-170,-57,535),0,true);
  const closePass=V(5.46,4.6,-7.15);
  const source=closePass.clone().lerp(targetIce,-2/.7);
  send(-2,.70,source,targetIce,H,V(),0,true);
  events.at(-1).strength=1.6;
  bolt('pd',.3,.25,V(-1270,-240,-1230),V(-72,71,-275),.38,W);
  add('impact',.55,1.07,V(-72,71,-275),5,{vel:V(3,1,86)});
  crossfire({bolt,add,send});
  for(let i=0;i<242;i++){
    const time=-6.9+11.17*unit(i,341);
    const p=sister(time),from=turret(p,(i%4)*2);
    const stream=i%3;
    const to=V(-1100-920*stream+95*unit(i,944),-110+257*stream+165*unit(i,732),-800-350*stream);
    bolt('tracer',time,.52+unit(i,671)*.11,from,to,.30,H);
  }
  for(let i=0;i<30;i++){
    const time=-.71+i*.042;
    const from=turret(sister(time),2*(i%4)),u=time+.42;
    const meet=V((i%2?-18:24)+17*unit(i,127),-5+25*unit(i,317),-155*u-49-17*unit(i,87));
    bolt('tracer',time,.65,from,from.clone().lerp(meet,.65/.42),.088,H);
  }
  const p=sister(3.35);
  const muzzle=local(p,V(0,-125,-1100));
  bolt('rail',3.35,.62,muzzle,local(p,V(0,-125,-6770)),2.25,H);
  for(let i=0;i<10;i++){
    const time=-5.8+i*.88;
    const a=V(-1600,-210,-1770),b=turret(sister(time+.55),i%6*2);
    bolt('rail',time,.55,a,b,.54,W);
    add('impact',time+.55,1.05,b,8,{team:W});
  }
  let seed=234807;
  for(const m of [...flights])if(m.t0<0)flights.push({...m,t0:m.t0+48,motion:t=>m.motion(t-48)});
  for(const e of [...events])if(e.t0<0){
    e.seed=seed++;
    const clone={...e,t0:48+e.t0};
    for(const k of ['pos','dir'])if(typeof e[k]==='function')clone[k]=t=>e[k](t-48);
    events.push(clone);
  }
  add('ice',.7,3.92,targetIce,12,{dir:V(.3,.2,.9),vel:V(1,0,3)});
  // Distant defensive fire seen through the fold from high orbit. Picket
  // hulls are a few pixels wide. Hot ejecta resolves as brief points.
  const watch=(t,i,side)=>{
    const s=squadron(t)[side?'frigates':'escorts'][i].pos;
    return s.sub(world(0,0,0)).multiplyScalar(7.5).add(V(43000,144000,-88000))
      .addScaledVector(V(-600,0,440),t-11);
  };
  for(let i=0;i<64;i++){
    const t0=11+unit(i,86)*.72, side=i%2, dt=.29+unit(i,446)*.24;
    const from=watch(t0,i%6,side),to=watch(t0+dt,Math.floor(unit(i,918)*6),!side);
    bolt('tracer',t0,dt,from,to,12,side?W:H);
    if(i%3===0)add('impact',t0+.06,.27,from,122+121*unit(i,452),{strength:1.31,team:side?W:H});
  }
  // Salvos of seeking warheads, with alternating attack vectors and parrying fire.
  for(let i=0;i<336;i++){
    const t0=26.45+Math.floor(i/14)*.417+unit(i,93)*.11;
    const duration=1.08+unit(i,597)*1.66,end=t0+duration;
    const friendly=((i>>1)%2)===0;
    const team=friendly?W:H,other=friendly?H:W;
    const start=squadron(t0),dest=squadron(end);
    const fr=i%5, es=Math.floor(unit(i,27)*6);
    const shooter=friendly?start.frigates[fr]:start.escorts[es];
    const victim=friendly?dest.escorts[es]:dest.frigates[fr];
    const hand=i%2?-1:1;
    const from=local(shooter,V(28*hand,15*(unit(i,134)-.5),-126+unit(i,614)*64));
    const goal=local(victim,V(hand*32,unit(i,243)*19,-152*unit(i,319)));
    let aimed=goal;
    // Most rounds are destroyed well outside the hull, intercepts are timed
    // against the actual endpoint of each flight.
    const intercept=i%8!==0;
    if(intercept)aimed=from.clone().lerp(goal,.54+.38*unit(i,384));
    const bow=V(96*(unit(i,136)-.5),110*(unit(i,234)-.5),80*(unit(i,263)-.5));
    const m=send(t0,end,from,aimed,team,bow);
    if(intercept){
      const gun=local(victim,V(hand*32,30,-84));
      for(let j=0;j<5;j++){
        const dt=.048*j;
        const a=m.motion(end-dt).pos;
        const b=a.add(V(j*(unit(i,714)-.5)*9,j*(unit(i,617)-.5)*9,0));
        bolt('pd',end-.24-dt,.24,gun,b,.23,other);
      }
    }
    add(intercept?'impact':'explosion',end,Math.min(40.98-end,intercept?.6:1.68),aimed,intercept?3:14,{team,strength:intercept?.67:.9});
  }
  // Tracer fire between formations. Time, source, destination and miss
  // distance vary independently. No frame-accumulating random state.
  for(let i=0;i<1700;i++){
    const t0=26.42+12.75*unit(i,33),dt=.25+.42*unit(i,654);
    const s=squadron(t0),d=squadron(t0+dt);
    const Warden=!!(i%2),fi=(i>>1)%5,ei=Math.floor(unit(i,142)*6);
    const a=Warden?s.frigates[fi]:s.escorts[ei],b=Warden?d.escorts[ei]:d.frigates[fi];
    const from=local(a,V(-35+70*(i%3===0),20,-90));
    const to=local(b,V((unit(i,42)-.5)*338,(unit(i,830)-.5)*229,(unit(i,183)-.5)*480));
    bolt('tracer',t0,dt,from,to,.286+.17*unit(i,319),Warden?W:H);
  }
  for(const t0 of [30.67,31.04]){
    const actor=lead(t0),from=local(actor,V(0,-.19,-9.65));
    const to=local(actor,V(0,-.19,-710));
    bolt('rail',t0,.18,from,to,.156,W);
    events.at(-1).vel=lead(t0+.01).pos.sub(lead(t0-.01).pos).multiplyScalar(50);
    add('impact',t0+.18,.56,to,4.5,{vel:V(20,-18,320)});
  }
  const ship=flagship(32.65);
  bolt('rail',32.65,.62,local(ship,V(0,-125,-1100)),local(ship,V(0,-125,-6890)),2.5,H);
  for(const [t0,end,pt,dx] of [[34.31,35.27,V(152,8,885),-.51],[34.56,35.41,V(132,22,982),.51]]){
    const from=local(lead(t0),V(dx,-1.26,.6)),to=local(flagship(end),pt);
    send(t0,end,from,to,W,V(-25,-9,-146),0,true);
    // The hero's paired exhaust cores must separate from the sunlit pipes.
    Object.assign(events.at(-1),{size:.25,strength:3.35});
    add('impact',end,1.25,to,25,{dir:V(-1,0,0)});
    add('vent',end+.1,1.88,to,63,{dir:V(-1,.19,0),vel:V(-23,1,-6)});
    add('damage',end,1.95,to,14,{dir:V(-1,0,0)});
  }
  for(const [t0,pos,to] of [
    [29.27,world(-310,112,3040),world(-894,-282,760)],
    [31.18,world(567,284,984),world(470,219,781)],
    [35.58,world(79,248,-892),world(105,222,-901)]]){
    const from=pos.clone().lerp(to,-1.4).add(V(-60,40,0));
    if(t0===31.18)add('impact',31.02,.69,pos,16,{vel:V(-40,12,9)});
    add('vent',t0-.22,1.62,pos,95,{dir:V(-1,.2,-.6)});
    add('laser',t0,.83,from,t0===31.18?.86:.32,{to,gas:[{pos,radius:168}]});
    add('burn',t0+.06,1.28,to,6,{dir:V(t0===31.18?1:-1,.08,.04)});
  }
  const dying=flagship(37.1);
  add('reactor',37.1,3.9,local(dying,V(0,0,624)),260,{vel:V(0,0,-5.6),quat:dying.quat,team:H});
  return {events,flights};
}
