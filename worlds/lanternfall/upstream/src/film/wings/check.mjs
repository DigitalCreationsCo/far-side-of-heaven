import {V} from '../math.js';
import {groupPath} from './index.js';
import {evaluate,capitals} from '../flight.js';

import {pathToFileURL} from 'node:url';

export const ships=Array.from({length:140},(_,n)=>({name:n<52?'W'+n:n<96?'H'+(n-52):'D'+(n-96),i:n<52?n:n<96?n-52:n-12,side:n<52?1:n<96?-1:1}));
function box(frame,size,pos=V()){
  const inv=frame.quat.clone().invert();
  return {centre:frame.pos.clone().add(pos.applyQuaternion(frame.quat)),inv,size};
}
export function frame(time){
  const t=time<0?time+48:time,shot=evaluate(t),ring=shot.location==='rings';
  const p=capitals(t,shot),c=shot.camera;
  const right=c.target.clone().sub(c.pos).normalize().cross(c.up).normalize(),front=c.target.clone().sub(c.pos).normalize(),up=right.clone().cross(front);
  const aperture=Math.tan(c.fov*Math.PI/360);
  const project=pos=>{
    const x=pos.clone().sub(c.pos),z=x.dot(front),u=.5+x.dot(right)/(1.6*aperture*z),v=.5-x.dot(up)/(2*aperture*z);
    return {u,v,z,visible:z>0&&u>=0&&u<=1&&v>=0&&v<=.88};
  };
  const hero=shot.hero.pos, hp=project(hero);
  const hull=p.flagship??p.sister;
  const colliders=[
    ...(hull?[
    ['keel',box(hull,V(210,165,1100))],
    ...[1,-1].map(sign=>['radiator',box(hull,V(255,105,225),V(0,170*sign,640))]),
    ...[1,-1].flatMap(x=>[1,-1].map(y=>['radiator',box(hull,V(198,105,225),V(320*x,170*y,640))])),
    ]:[]),
    ...(p.carrier?[
    ['carrier',box(p.carrier,V(160,135,700))],
    ['spin',box(p.carrier,V(200,200,48),V(0,0,165))],
    ['drive',box(p.carrier,V(290,125,190),V(0,0,510))],
    ]:[]),
    ...p.frigates.map((q,i)=>['frigate'+i,box(q,V(62,58,154))]),
    ...p.escorts.map((q,i)=>['escort'+i,box(q,V(78,66,202))])
  ];
  const local=V();
  function test(pos,launch=false){
    let dist=Infinity,hit;
    for(const [id,b] of colliders){
      local.subVectors(pos,b.centre).applyQuaternion(b.inv);
      if(launch&&id==='carrier'&&Math.abs(local.x)>102&&local.z< -160)continue;
      const d=Math.max(Math.abs(local.x)-b.size.x,Math.abs(local.y)-b.size.y,Math.abs(local.z)-b.size.z);
      if(d<dist){dist=d;hit=id;}
    }
    return {dist,hit};
  }
  return {time,t,ring,c,hp,hero,front,up,right,aperture,project,test};
}

export function testFlight(){
 const minima={},onscreen={},hits=new Map();
 function check(id,name,d,t,tol){
   if(!(id in minima)||minima[id].d>d)minima[id]={name,d,t};
   if(d<tol){
     if(!hits.has(name+' '+id)||hits.get(name+' '+id).d>d) hits.set(name+' '+id,{d,t});
   }
 }
 const periods=[[-420,300],[660,780],[1455,2460]];
 let readable=[];
 for(const [start,end] of periods)for(let f=start;f<end;f++){
    const s=frame(f/60),positions=[],members=[];
    let now=0;
    for(const {name,i,side} of ships){
      const a=groupPath(i,s.t,side,s.ring);if(!a.show)continue;
      const pos=a.pos, radius=name.startsWith('D')?4:11;
      const {dist,hit}=s.test(pos,!s.ring&&side===1&&i<14);
      check('hull',name+' '+hit,dist,s.time,radius);
      check('hero',name,s.hero.distanceTo(pos),s.time,radius+12);
      check('camera',name,s.c.pos.distanceTo(pos),s.time,Math.max(20,radius*2));
      const {u,v,z,visible}=s.project(pos);
      if(visible){
         now++;
         const rad=radius/(s.aperture*2*z);
         const separation=Math.hypot(.8*(u-s.hp.u),v-s.hp.v)-rad-8/(s.aperture*2*s.hp.z);
         if(z<s.hp.z)check('obstruction',name,separation,s.time,0);
         if(rad>.003)onscreen[name]=1+(onscreen[name]||0);
         if(name==='W14'||name==='W15')members.push([name,Math.round(u*100),Math.round(v*100),Math.round(z)]);
      }
      for(const p of positions) {
        if(Math.abs(p.pos.y-pos.y)>55||Math.abs(p.pos.z-pos.z)>55)continue;
        check('swarm',name+' '+p.name,pos.distanceTo(p.pos),s.time,radius+p.radius+1);
      }
      positions.push({name,pos,radius});
    }
    if(s.time>=26&&f%15===0&&process.argv.includes('--detail'))console.log(s.time.toFixed(2),now,members);
    if(s.time>=27&&s.time<35.6&&members.length===2)readable.push(s.time);
 }
 console.log('Near points',minima);
 console.log('Pair visible',readable.length,'frames:',readable[0],readable.at(-1));
 console.log('Appearing ships',Object.keys(onscreen).length);
 console.log('Issues',hits.size);
 if(hits.size){console.log([...hits].slice(0,60));process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)testFlight();
