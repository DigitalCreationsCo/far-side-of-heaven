import * as T from 'three';
import { evaluate } from '../flight.js';
import { local } from '../math.js';
import { silhouette } from './silhouette.mjs';
import { createFighters } from '../../fighters/index.js';

export const fps=60,N=2880,deg=180/Math.PI;
export const round=x=>+x.toFixed(5);
export const numbers=(k,v)=>typeof v==='number'?round(v):v;
export const uv=p=>[p.x,p.y].map(round);
export const frames=Array.from({length:N},(_,i)=>i===N-1?0:i/fps);
export function camera(s){
  const c=s.camera,cam=new T.PerspectiveCamera(c.fov,.8,.058,2e7);
  cam.position.copy(c.pos);cam.up.copy(c.up);cam.lookAt(c.target);cam.updateMatrixWorld();
  return cam;
}
export function project(cam,p){
  const q=p.clone().project(cam);
  return {x:.5+.5*q.x,y:.5-.5*q.y,front:q.z>=-1&&q.z<=1};
}
export function zones(samples){
  const out=[];
  for(const {i,value} of samples){
    const prev=out.at(-1);
    if(!prev||prev.i+1!==i)out.push({i,start:i/fps,end:i/fps,peak:value,t:i/fps});
    else{
      prev.i=i;prev.end=i/fps;
      if(value>prev.peak){prev.peak=value;prev.t=i/fps;}
    }
  }
  return out.map(({start,end,peak,t})=>[start,end,peak,t].map(round));
}
export function extrema(){
  const stats={};
  return {stats,test(key,value,t,detail){
    const s=stats[key]??={min:Infinity,max:-Infinity};
    if(value<s.min){s.min=value;s.minTime=t;s.minDetail=detail;}
    if(value>s.max){s.max=value;s.maxTime=t;s.maxDetail=detail;}
  }};
}
export function joins(){
  const rows=[];
  for(const t of [20,27,48]){
    const h=1e-5;
    const a=evaluate(t-h),b=evaluate(t),c=evaluate(t+h);
    const A=camera(a),B=camera(b),C=camera(c);
    const change=(x,y,z)=>x.clone().add(z).addScaledVector(y,-2).length()/h;
    const diff=(x,y,z)=>Math.abs((z-y)-(y-x))/h;
    rows.push({t,heroJump:a.hero.pos.distanceTo(b.hero.pos),eyeJump:A.position.distanceTo(B.position),
      pitchDelta:a.hero.quat.angleTo(b.hero.quat)*deg,headingDelta:A.quaternion.angleTo(B.quaternion)*deg,
      fovDelta:Math.abs(A.fov-B.fov),focusDelta:Math.abs(a.camera.focus-b.camera.focus),
      heroVelocityDelta:change(a.hero.pos,b.hero.pos,c.hero.pos),eyeVelocityDelta:change(A.position,B.position,C.position),
      fovRateDelta:diff(A.fov,B.fov,C.fov),focusRateDelta:diff(a.camera.focus,b.camera.focus,c.camera.focus)});
  }
  return rows;
}
export async function scanProjection(){
  const model=(await createFighters({seed:73193,quality:'final'})).makeWarden({seed:73193});
  const mesh=silhouette(model);
  const flags={},metrics=extrema(),regions={},peak={};
  const warn=(i,k,v)=>(flags[k]??=[]).push({i,value:v});
  let prev;
  for(let i=0;i<N;i++){
    const t=frames[i],s=evaluate(t),cam=camera(s),hero=s.hero;
    const gate=mesh(hero,cam),centre=project(cam,hero.pos);
    const cockpit=project(cam,local(hero,model.userData.anchors.cockpit));
    const close=t>=42.5&&t<=45.25;
    const track=close?cockpit:centre;
    const key=[0,5,11,14,20,27,30,33,35,37,41,42.5,45.25].filter(x=>t>=x).at(-1);
    const zone=regions[key]??={bottom:-Infinity,top:1,left:1,right:-1,centre:0};
    for(const side of ['bottom','top','left','right']){
      if((side==='bottom'||side==='right')?gate[side]>zone[side]:gate[side]<zone[side]){
        zone[side]=gate[side];zone[side+'At']=t;
      }
    }
    zone.centre=Math.max(zone.centre,track.y);
    if(!track.front||track.y<0||track.y>2/3||track.x<0||track.x>1)warn(i,'tracked point outside upper two thirds',track.y);
    if(!close&&gate.bottom>.88)warn(i,'hero enters reserved footer',gate.bottom);
    if(!close&&gate.bottom>2/3)warn(i,'hull edge below two thirds',gate.bottom);
    const overshoot=Math.max(-gate.top,-gate.left,gate.right-1,gate.bottom-1);
    if(!close&&overshoot>0)warn(i,'hull edge clipped',overshoot);
    metrics.test('cockpitDistance',cam.position.distanceTo(local(hero,model.userData.anchors.cockpit)),t);
    if(t>16&&t<20.3)metrics.test('seaCameraHeight',cam.position.y,t);
    for(const k of ['enemyA','enemyB'])if(s[k]){
      const x=s[k].pos;
      metrics.test('cameraTo'+k,x.distanceTo(cam.position),t);
      metrics.test('heroTo'+k,x.distanceTo(hero.pos),t);
    }
    if(prev&&![5,11,41].includes(t)){
      const spin=prev.cam.quaternion.angleTo(cam.quaternion)*fps*deg;
      if(!peak[key]||peak[key].speed<spin)peak[key]={speed:spin,t};
    }
    prev={cam};
  }
  const issues=Object.fromEntries(Object.entries(flags).map(([k,samples])=>[k,zones(samples)]));
  return {joins:joins(),regions,peakViewDegreesPerSec:peak,metrics:metrics.stats,issues};
}
if(process.argv[1]?.endsWith('projection.mjs'))console.log(JSON.stringify(await scanProjection(),numbers,2));
