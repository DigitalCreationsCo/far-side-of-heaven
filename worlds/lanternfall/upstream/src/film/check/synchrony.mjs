import * as THREE from 'three';
import { evaluate,capitals } from '../flight.js';
import { buildEvents } from '../events.js';
import { cues } from '../cues.js';
import { launches } from '../fleet/index.js';
import { V,local,wrapped } from '../math.js';
import { camera,project,uv,frames,deg,numbers,fps,extrema } from './projection.mjs';

const at=(v,t)=>typeof v==='function'?v(t):v;
const point=(e,t)=>at(e.pos??e.from,t);
const visible=q=>q.front&&q.x>=0&&q.x<=1&&q.y>=0&&q.y<.88;
function screen(t,p){
  const q=project(camera(evaluate(wrapped(t))),p);
  return {uv:uv(q),visible:visible(q)};
}
const speed=(f,t,dt=.001)=>f(t+dt).sub(f(t-dt)).divideScalar(dt*2);
const main=t=>evaluate(t).hero.pos;
const delta=(a,b)=>a.distanceTo(b);
export function scanEvents(){
  const hero={userData:{anchors:{engines:[V(-2.05,0,9.45),V(2.05,0,9.45)],rcs:Array.from({length:16},()=>V())}}};
  const {events,flights}=buildEvents({hero});
  const invalid=[],counts={};
  const strikeSamples=[];
  for(const e of events){
    if(!(e.duration>0)||!isFinite(e.t0)||!isFinite(e.duration))invalid.push([e.type,e.t0,e.duration]);
    if(e.t0>=27&&e.t0<41)counts[e.type]=(counts[e.type]??0)+1;
  }
  const cueMisses=[];
  for(const c of cues){
    const k={spinal:'rail',incoming:'missile',enemyHit:'impact',fireball:'explosion',driveHit:'impact'}[c.type]??c.type;
    if(!['rail','missile','impact','ice','rcs','lava','explosion','reactor','entry'].includes(k))continue;
    const d=Math.min(...events.filter(e=>e.type===k).map(e=>Math.abs(c.t-wrapped(e.t0))));
    if(d>.5/fps+1e-6)cueMisses.push({type:c.type,t:c.t,offsetSec:d});
  }
  const cueOffClock=cues.filter(c=>Math.abs(c.t*fps-Math.round(c.t*fps))>1e-7);
  const track=[];
  const unmatched=[];
  let intersections=0,visibleRounds=0,visibleMissiles=0;
  const measures=extrema();
  const sample=(t,p,tag)=>track.push({tag,t,...screen(t,p)});
  const countVisible=(t0,duration,fn)=>{
    let hits=0;
    for(let i=Math.ceil(t0*fps-1e-8);i<(t0+duration)*fps;i++){
      const t=i/fps;
      if(screen(t,fn(t)).visible)hits++;
    }
    return hits;
  };
  for(const m of flights){
    const end=m.t0+m.duration;
    if(m.t0<0)continue;
    for(const [t,p] of [[m.t0,m.from],[end,m.to]]){
      if(m.motion(t).pos.distanceTo(p)>.001)invalid.push(['flight endpoint',m.t0,t]);
    }
    const mate=events.find(e=>Math.abs(e.t0-wrapped(end))<1e-4&&['impact','explosion','ice'].includes(e.type)&&point(e,e.t0).distanceTo(m.to)<1e-3);
    if(!mate)unmatched.push(m.t0);
    else if(events.some(e=>e.type==='pd'&&Math.abs(e.t0+e.duration-end)<1e-6&&e.to.distanceTo(m.to)<1e-3))intersections++;
    if(m.close){
      sample(m.t0,m.from,'release');
      if(m.t0<40){
        measures.test('bayFraction',evaluate(m.t0).hero.doors,m.t0);
        const total=Math.ceil(end*fps)-Math.ceil(m.t0*fps);
        const seen=countVisible(m.t0,m.duration,t=>m.motion(t).pos);
        strikeSamples.push({release:m.t0,seen,total});
      }
      for(const q of [.25,.5,.75,.95,1]){
        const t=m.t0+m.duration*q;
        sample(t,m.motion(t).pos,q===1?'strike':'flight');
      }
      if(m.t0>=46)sample(48,m.motion(48).pos,'thumbnail projectile');
    }
    if(m.t0>=27&&m.t0<41&&countVisible(m.t0,m.duration,t=>m.motion(t).pos)>0)visibleMissiles++;
  }
  for(const e of events){
    const t=e.t0;
    if(t<0)continue;
    if(e.type==='rail'){
      const sharp=e.size>=2,actor=evaluate(t);
      if(sharp){
        const ship=u=>capitals(u)?.[t<5?'sister':'flagship'];
        measures.test('muzzleError',delta(point(e,t),local(ship(t),V(0,-125,-1100))),t);
        const dv=speed(u=>ship(u).pos,t+.1).sub(speed(u=>ship(u).pos,t-.1));
        measures.test('recoilAgainstTrack',dv.dot(point(e,t).clone().sub(e.to).normalize()),t);
        sample(t,point(e,t),'spinal muzzle');
        const start=point(e,t);
        measures.test('spinalMissDistance',new THREE.Line3(start,e.to).closestPointToPoint(actor.hero.pos,true,V()).distanceTo(actor.hero.pos),t);
      }
      if(t>=30&&t<=32){
        measures.test('noseRailError',delta(point(e,t),local(actor.hero,V(0,-.19,-9.65))),t);
        sample(t+e.duration,e.to,'rail impact');
      }
    }
    if(e.type==='laser'){
      const beam=new THREE.Line3(point(e,t),e.to);
      const gas=e.gas.find(g=>beam.closestPointToPoint(g.pos,true,V()).distanceTo(g.pos)<g.radius);
      if(!gas)invalid.push(['gas miss',t]);
      else sample(t+.23,gas.pos,'laser scatter');
    }
    if(t>=27&&t<41&&['tracer','pd'].includes(e.type)){
      const seen=countVisible(t,e.duration,u=>point(e,u).clone().lerp(e.to,(u-t)/e.duration));
      if(seen>0)visibleRounds++;
    }
    if(e.type==='reactor'){
      const core=local(capitals(t).flagship,V(0,0,624));
      measures.test('coreError',delta(core,point(e,t)),t);
      sample(t+.2,point(e,t),'reactor peak');
    }
    if(e.type==='lava'||e.type==='explosion'&&e.air){
      const actor=evaluate(t)[e.type==='lava'?'enemyA':'enemyB'];
      const p=point(e,t);
      measures.test(e.type+'ContactError',delta(actor?.pos??evaluate(t-.0001)[e.type==='lava'?'enemyA':'enemyB'].pos,p),t);
      sample(t,p,e.type);
    }
  }
  for(let i=0;i<14;i++){
    let lo=27.1,hi=31;
    for(let j=0;j<24;j++){
      const t=(lo+hi)/2,ship=capitals(t).carrier;
      const l=launches(i,t).pos.sub(ship.pos).applyQuaternion(ship.quat.clone().invert());
      if(l.z<=-268)hi=t;else lo=t;
    }
    const ship=capitals(hi).carrier,p=launches(i,hi).pos;
    const q=p.clone().sub(ship.pos).applyQuaternion(ship.quat.clone().invert());
    if(i<2)sample(hi,p,'first bay exit');
    measures.test('launchRailError',Math.hypot(Math.abs(q.x)-128,q.y),hi);
  }
  for(const t of frames){
    const flip=t>1.045&&t<1.995||t>25.16&&t<25.9;
    if(flip){
      const h=evaluate(t).hero;
      measures.test('coldFlipThrottle',h.throttle,t);
      measures.test('coldFlipAcceleration',speed(x=>speed(main,x),t).length(),t);
    }
    if(t>=20&&t<26.4){
      measures.test('ascentSpeed',speed(main,t).length(),t);
      measures.test('ascentG',speed(x=>speed(main,x),t).length()/9.81,t);
    }
    if(t>27&&t<40.99){
      const h=evaluate(t).hero;
      const accel=speed(x=>speed(main,x),t);
      measures.test('fleetAcceleration',accel.length(),t);
      if(t>=29&&t<=33.25&&Math.min(Math.abs(t-30.67),Math.abs(t-31.04))>.003)
        measures.test('approachAcceleration',accel.dot(speed(main,t).normalize()),t);
      if(accel.length()>50)measures.test('angleOfPoweredAcceleration',accel.angleTo(V(0,0,-1).applyQuaternion(h.quat))*deg,t);
    }
  }
  const layerHeights=[21.37,22.88,23.98,24.27,25.4,27].map(t=>[t,main(t).y]);
  return {invalid,counts,unmatched,cueMisses,cueOffClock,strikeSamples,
    orbitalFiringProjections:{visibleRounds,visibleMissiles,intersections},
    layerHeights,measurements:measures.stats,track};
}
if(process.argv[1]?.endsWith('synchrony.mjs'))console.log(JSON.stringify(scanEvents(),numbers,2));
