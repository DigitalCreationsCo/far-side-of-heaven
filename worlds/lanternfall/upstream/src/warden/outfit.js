import {recruit} from './crew.js';
﻿import * as THREE from 'three';
import {vec,rotation} from './kit.js';

const signs=[-1,1], halfpi=Math.PI/2;
// Fit an accessory to a sloping surface without creating another draw batch.
function frame(k,origin,rot,size){
  const base=vec(origin),q=rotation(rot);
  const P=a=>vec(a).multiplyScalar(size).applyQuaternion(q).add(base);
  const Q=a=>a?q.clone().multiply(rotation(a)):q;
  const D=a=>a.map(v=>size*v);
  return {
    P,Q,
    box:(p,d,c,r,g)=>k.box(P(p),D(d),c,Q(r),g),
    chip:(p,d,c,r,g)=>k.chip(P(p),D(d),c,Q(r),g),
    ball:(p,d,c,r,g)=>k.ball(P(p),D(d),c,Q(r),g),
    cyl:(p,w,h,c,r,g)=>k.cyl(P(p),size*w,size*h,c,Q(r),g),
    pipe:(a,b,r,c,g)=>k.pipe(P(a),P(b),size*r,c,g),
    loop:(p,w,h,c,r,g)=>k.ring(P(p),size*w,size*h,c,Q(r),g)
  };
}
export function outfit(k){
  function crew(p,r=null,scale=1){recruit(k,frame,p,r,scale)}
  function drone(p,r=null,scale=1){
    k.stats.drones++;
    const {box,chip,cyl,pipe,ball}=frame(k,p,r,scale);
    box([0,.45,0],[1.31,.88,1.25],'iron');
    box([0,.56,.1],[1.43,.765,.92],'ochre');
    box([0,.54,-.538],[1.28,.61,.34],'mist');
    cyl([0,.569,-.72],.247,.26,'black');cyl([0,.569,-.865],.164,.05,'glass');
    cyl([0,.584,-.896],.084,.025,'blue');
    for(const s of signs){
      chip([s*.485,.609,-.72],[.16,.066,.025],'lamp');
      for(const t of signs){
        const joint=[s*1.177,.777,t*.828];
        pipe([s*.617,.577,t*.367],joint,.104,'silver');
        ball(joint,[.32,.32,.32],'cobalt');
        pipe(joint,[s*1.43,.149,t*1.16],.072,'ti');
        cyl([s*1.43,.113,t*1.16],.146,.184,'black',[halfpi,0,0]);
      }
      for(let i=0;i<5;i++)chip([s*.72,.627,-.196+i*.111],[.032,.37,.046],'iron');
    }
  }
  function pod(p,r=null,scale=1){
    k.stats.tracking++;
    const {P,box,cyl,ball,chip}=frame(k,p,r,scale);
    cyl([0,.41,0],4.9,.82,'iron',[halfpi,0,0]);
    cyl([0,.88,0],4.29,.69,'silver',[halfpi,0,0]);
    cyl([0,1.39,0],3.91,.52,'navy',[halfpi,0,0]);
    ball([0,1.735,0],[7.71,5.72,7.75],'mist');
    ball([0,2.21,0],[7.39,5.31,7.575],'ivory');
    box([0,3.44,-1.55],[3.66,1.64,3.53],'iron',[.121,0,0]);
    for(const s of signs){
      cyl([s*2.917,2.584,0],1.413,1.26,'cobalt',[0,halfpi,0]);
      cyl([s*3.596,2.584,0],.971,.134,'mist',[0,halfpi,0]);
      cyl([s*.832,3.599,-3.128],.655,.979,'steel',[.121,0,0]);
      cyl([s*.832,3.67,-3.67],.48,.183,'glass',[.121,0,0]);
      cyl([s*.832,3.704,-3.756],.247,.043,'aqua',[.121,0,0],.58);
      chip([s*2.052,3.023,-2.644],[.54,.16,.254],'ice');
    }
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8, x=Math.cos(a),z=Math.sin(a);
      chip([4.41*x,.867,4.41*z],[.57,.26,.75],i%5===0?'ochre':'steel',[0,-a,0]);
    }
    box([-.48,4.231,.372],[2.88,.78,3.71],'cobalt',[-.216,0,0]);
    box([-.48,4.612,.45],[2.44,.43,2.82],'mist',[-.216,0,0]);
    for(let i=0;i<5;i++)chip([-.48,4.828+i*.071,-.218+i*.326],[1.78,.093,.177],i===3?'ochre':'steel',[-.216,0,0]);
    k.anchors.turrets.push(P([0,3.71,-3.82]));
  }
  function dish(p,r=null,scale=1){
    k.stats.tracking++;
    const {P,Q,cyl,pipe,loop}=frame(k,p,r,scale);
    cyl([0,.4,0],2.37,.8,'iron',[halfpi,0,0]);
    cyl([0,.91,0],1.881,.45,'mist',[halfpi,0,0]);
    cyl([0,1.611,0],.621,1.18,'steel',[halfpi,0,0]);
    const mesh=new THREE.LatheGeometry(Array.from({length:7},(_,i)=>new THREE.Vector2(.13+3.87*i/6,1.13*(i/6)**2)),32);
    k.mesh(mesh,'silver',P([0,2.055,0]),Q());
    loop([0,3.186,0],4,.092,'ivory',[halfpi,0,0]);
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6,x=Math.cos(a),z=Math.sin(a);
      pipe([.44*x,1.795,.44*z],[3.99*x,3.13,3.99*z],.068,'navy');
      if(i%3===0)pipe([3.43*x,2.899,3.43*z],[0,5.416,0],.056,'charcoal');
    }
    cyl([0,5.3,0],.372,.713,'gold',[halfpi,0,0]);
    k.anchors.dishes.push(P([0,5.74,0]));
  }
  return {crew,drone,pod,dish};
}
