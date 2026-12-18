import {Quaternion,Vector3} from 'three';

import {boardingView} from './boarding.js';
import {proxyView} from './proxyView.js';

// Distance from the eye to a hull, and from the eye-pivot segment to
// the same hull. All narrow-phase tests run in the aircraft frame. A bus
// can clip the view with a wing even when its centre is ten metres away.
const falloff=(d,a,b)=>{
  const t=Math.max(0,Math.min(1,(d-a)/(b-a)));
  return 1-t*t*(3-2*t);
};
export function flightView(game,list){
  const p=new Vector3(),d=new Vector3(),pivot=new Vector3(),centre=new Vector3();
  const inv=new Quaternion(),arm=new Vector3();
  let current=null,squeeze=0,pressure=0,span=0,coverage=1;
  const boarding=boardingView(game),proxy=proxyView(game),stats={faded:0,hidden:0,shortened:0,proxies:0};
  function player(v){
    const {debug,params}=game;
    if(!v?.flight||game.state!=='playing'||debug?.freecam||debug?.photo||debug?.fixed||params?.cam||params?.shot)return null;
    return v;
  }
  function aim(v){
    pivot.copy(game.player.position||v.position);
    pivot.y+=Math.max(1.17,v.height*.79);
    arm.subVectors(pivot,game.camera.position);span=arm.length();
  }
  function amount(pos,x,y,z,q){
    p.subVectors(game.camera.position,pos);
    if(p.lengthSq()>(span+x+y+z+5)**2)return 0;
    d.copy(arm);
    if(q){
      inv.copy(q).conjugate();
      p.applyQuaternion(inv);d.applyQuaternion(inv);
    }
    const dx=Math.max(0,Math.abs(p.x)-x),dy=Math.max(0,Math.abs(p.y)-y),dz=Math.max(0,Math.abs(p.z)-z);
    const near=falloff(dx*dx+dy*dy+dz*dz,3.24**2,4.86**2);
    if(near===1)return 1;
    // Find the point of minimum box distance. The derivative of squared
    // distance along the ray is monotone. Bisection handles parallel sides,
    // offsets, and grazing corners without a divide by the ray direction.
    let lo=0,hi=1,gap=Infinity;
    for(let i=0;i<8;i++){
      const t=(lo+hi)*.5;
      const a=p.x+t*d.x,b=p.y+t*d.y,c=p.z+t*d.z;
      const u=a-Math.max(-x,Math.min(a,x)),v=b-Math.max(-y,Math.min(b,y)),w=c-Math.max(-z,Math.min(c,z));
      gap=Math.min(gap,u*u+v*v+w*w);
      if(gap<.38**2)return 1;
      if(u*d.x+v*d.y+w*d.z<0)lo=t;else hi=t;
    }
    return Math.max(near,falloff(gap,.38**2,1.43**2));
  }
  // Virtual traffic can call this during gameplay.update after camera.update.
  function fade(position,x,y,z,q){
    const v=player(boarding.subject()||game.player?.vehicle);
    if(!v)return 0;
    aim(v);
    const f=amount(position,x,y,z,q);
    pressure=Math.max(pressure,f);
    return f;
  }
  function covered(pos,x,y,z,q){return coverage*amount(pos,x,y,z,q)}
  function update(dt){
    stats.faded=stats.hidden=stats.shortened=stats.proxies=0;
    const boardingCraft=boarding.subject();
    const v=player(boardingCraft||game.player?.vehicle);
    const transfer=v&&boardingCraft?boarding.move(v,pivot,dt):0;
    if(!v||!transfer&&!game.player?.vehicle){
      if(current){proxy.reset();for(const car of list)car.viewFade=0}
      boarding.reset();current=null;pressure=squeeze=0;return;
    }
    if(current!==v){squeeze=0;current=v}
    coverage=game.player.vehicle?1:transfer;
    if(transfer){
      arm.subVectors(pivot,game.camera.position);span=arm.length();
    }else aim(v);
    const radius2=(span+16)**2;
    pressure=Math.max(pressure,proxy.update(covered,radius2,stats));
    for(const car of list){
      car.viewFade=0;
      if(car===v||car.spec.rail||car.position.distanceToSquared(game.camera.position)>radius2)continue;
      const {w,l,height}=car.spec;
      centre.set(0,height*.5,0).applyQuaternion(car.quaternion).add(car.position);
      const f=covered(centre,w,height*.5,l,car.quaternion);
      if(f>0){
        car.viewFade=f;
        stats.faded++;if(f===1)stats.hidden++;
        pressure=Math.max(pressure,f);
      }
    }
    // The chase controller already tested the static wall ray. Pull only
    // inwards along it. Keep clearance for the pilot's tail and wing tips.
    const cruising=Math.max(v.spec.l,v.spec.w)+1.89;
    const tr=game.player.character?.transition;
    const onFoot=tr?(tr.enter?1-tr.t:tr.t):game.player.vehicle?0:transfer;
    const floor=cruising+(Math.min(3,span*.85)-cruising)*onFoot;
    const wanted=Math.min(Math.max(0,span-floor),span*.223,2.45)*pressure;
    squeeze+=(wanted-squeeze)*(1-Math.exp(-dt*(wanted>squeeze?12:4.7)));
    squeeze=Math.min(squeeze,Math.max(0,span-floor));
    if(squeeze>.001&&span>.01){
      game.camera.position.addScaledVector(arm,squeeze/span);
      stats.shortened=squeeze;
    }
    pressure=0;
  }
  return {fade,update,stats};
}
