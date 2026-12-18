import * as T from 'three';
import {clamp,d2,land,point} from './common.js';
import {fragmentBatches} from './fragments.js';
import {heatPass} from './heat.js';
import {particlePool} from './particles.js';

const up=new T.Vector3(0,1,0);
export function createVFX(game) {
  const rng=game.rng('gameplay/effects'),pool=particlePool(game,game.rng('gameplay/atlas')),put=pool.put;
  const lights=[],marks=[],fires=[];
  // Avoid recompiling all lit scene materials when the first flash is triggered.
  game.render?.lights?.acquireDynamic?.(()=>0)?.release();
  const signed=()=>2*rng()-1;
  let timer=0,trackAt=0,markCursor=0;
  function decal(name,p,n,size,rot=0){
    const handle=game.materials?.decals?.add?.(name,p,n,size,rot);
    if(!handle)return;
    marks[markCursor]?.remove?.();marks[markCursor]=handle;markCursor=(markCursor+1)%370;
  }
  function light(p,power,range,life,color,source=null) {
    if(lights.length){
      if(power<=lights[0].power)return;
      lights.pop().handle.release();
    }

    const handle=game.render?.lights?.acquireDynamic?.(()=>power/(1+d2(p,game.camera.position)));
    if(!handle)return;
    const l=handle.light;
    if(color)l.color.copy(color);else l.color.setRGB(1,.31,.069);l.position.copy(p);l.intensity=power;l.distance=range;l.decay=2;
    // The launch borrows this already prewarmed point slot, so ignition
    // never increases the renderer's dynamic-light count.
    const f={handle,power,life,start:timer,source};
    lights.push(f);
    return f;
  }
  function plume(p,scale,kind){
    const soot=kind==='smoke',mist=kind==='spray';
    const size=scale*(soot?1.05:mist?.46:.78);
    const g=soot?.098:mist?.79:.64;
    put(0,p,signed()*size*.18,.12*size,signed()*size*.18,signed()*.4,.32+size*.8,signed()*.4,
      (soot?3.4:mist?.62:.9)*(.8+rng()*.55),size*.45,size*(2.2+rng()),1.1,soot?.62:.1,
      g*(mist?.88:1.05),g,g*(mist?1.1:.95),soot?.83:mist?.17:.12,signed()*1.25);
  }
  function flame(p,s) {
    for(let i=0;i<4;i++)put(1,p,signed()*.4*s,.08*s,signed()*.41*s,signed()*s,1+rng()*2,signed()*s,.53+rng()*.42,
      s*(.3+rng()*.56),s*(.5+rng()*.64),1.62,.54,1,.84,.7,.94,signed()*.93);
    plume(p,s*.95,'smoke');
  }
  function burst(p,n,s,kind,count) {
    const spark=kind==='spark',glass=kind==='glass',water=kind==='water_splash',blood=kind==='blood';
    for(let i=0;i<count;i++){
      const m=s*(.5+rng()**2*(spark?14:glass?5:water?3.5:3));
      const vx=m*(signed()+n.x*.73),vy=m*(rng()+n.y*.44),vz=m*(signed()+n.z*.73);
      const k=s*(.01+rng()*(spark?.018:glass?.064:.054));
      const t=water?.21+rng()*.44:.15+rng()*.61;
      if(spark)put(3,p,0,0,0,vx,vy,vz,t,k,k*.26,4+rng()*15,4.9,24,5+rng()*6,.43,.95);
      else if(water)put(3,p,0,0,0,vx,vy,vz,t,k,k*.6,2.2,4.9,.76,.93,1,.54);
      else if(blood)put(4,p,0,0,0,vx*.5,vy*.7,vz*.5,.29,k,k*.42,1.2,4.9,.16,.009,.005,.74,5);
      else {
        const g=glass?.32+rng()*1.18:.045+rng()*.17;
        put(4,p,0,0,0,vx,vy,vz,t,k,k*1.3,1.8,4.9,g*(glass?.69:1),g,g*(glass?1.08:.92),glass?.82:1,signed()*12);
      }
    }
  }
  const chunks=[];
  const debris=fragmentBatches(game);
  let tumbling=false;
  heatPass(game,fires);
  function debrisStep(dt){
    debris.begin();
    for(let i=chunks.length-1;i>=0;i--){
      const a=chunks[i];
      if(timer>a.until){chunks[i]=chunks.at(-1);chunks.pop();continue}
      if(!a.rest){a.velocity.y-=9.81*dt;a.position.addScaledVector(a.velocity,dt)}
      if(!a.rest&&a.position.y<a.floor){
        a.position.y=a.floor;a.velocity.y*=-.29;a.velocity.multiplyScalar(.59);
        a.spin*=.45;a.trail=false;
        if(Math.abs(a.velocity.y)<.48){a.rest=true;a.velocity.set(0,0,0);a.spin=0}
        if(a.kind===0&&a.rest)a.position.y=a.floor-.21*a.s;
      }
      if(a.trail){
        // Place smoke by distance so it stays continuous across fast and slow frames.
        const gap=a.previous.distanceTo(a.position);
        const steps=Math.min(6,Math.floor(gap/.107));
        for(let j=0;j<steps;j++){
          a.previous.lerp(a.position,1/(steps-j));
          put(0,a.previous,0,0,0,0,.41,0,.93,.21,.68,1,.24,.155,.136,.129,.47,signed()*2);
        }
      }
      debris.draw(a,dt);
    }
    tumbling=debris.end();
  }
  function fragments(p,ground,s){
    for(let i=0;i<38&&chunks.length<64;i++){
      const kind=i===0?0:i<4?1:i<11?2:3;
      const theta=i===0?1.81:i===1?4.93:i*2.4+rng()*.4;
      const speed=(kind===0?7.4:kind===1?8.4:3.8+rng()*8.6)*s;
      const scale=(kind===0?1:kind===1?.81+rng()*.32:.53+rng()*.76);
      const rise=kind===0?4.92:kind===1?6.2+i*1.04:2.81+rng()*8.2;
      const h=kind===0?.339:kind===1?.085:kind===2?.046:.011;
      chunks.push({position:p.clone(),velocity:new T.Vector3(Math.sin(theta)*speed,rise,Math.cos(theta)*speed),
        s:scale,kind,spin:(.5+rng())*(kind?10:13),rot:rng()*6.28,until:timer+(kind<2?16:4.5)+rng()*3,
        trail:kind===1||i===7,previous:p.clone(),floor:ground.y+h*scale});
    }
  }
  function explosion(p,s,vehicle) {
    const ground=new T.Vector3(p.x,land(game,p.x,p.z,p.y)+.016,p.z);
    const rotation=rng()*6.28,surface=p.y-ground.y<4.3;
    if(surface){
      decal('scorch',ground,up,9.7*s,rotation);
      decal('scorch',ground,up,[6.8*s,10.3*s],rotation+1.9);
      put(6,ground,0,.06,0,0,0,0,.69,.8,24*s,1,0,1.37,.98,.56,.42);
    }
    put(2,p,0,.82,0,0,1,0,.19,2.1*s,8*s,1,0,8,2.31,.45,.38);
    pool.balls?.add(p,s);
    for(let i=0;i<30;i++){
      const theta=(i+rng())*Math.PI/15,x=Math.sin(theta),z=Math.cos(theta),r=s*(.43+rng()*.52);
      const k=s*(1.26+rng()*1.54),height=.2+rng();
      if(!pool.balls||i%4===0)put(1,p,x*r*.34,.6*height,z*r*.34,x*r*5.6,height*4.81,z*r*5.6,
        .63+rng()*.61,k*.18,k*.71,1.17,.31,1,.66,.32,.88,signed()*1.3);
      if(i%2===0)put(0,p,x*r*.48,height*.54,z*r*.48,x*r*4.12,height*6.51,z*r*4.12,
        5.5+rng()*4,k*.28,k*1.83,1.15,1.02,.122,.118,.115,.71,signed()*1.21);
      if(surface)put(0,ground,x*r,.17,z*r,x*(8+rng()*3),.23,z*(8+rng()*3),1.4+rng()*.96,.54,k*1.77,.32,.21,.64,.51,.39,.42,signed());
    }
    fragments(p,ground,s);
    burst(p,up,1.9*s,'spark',85);burst(p,up,2.27*s,'debris',38);
    light(p,880*s,21,.61);
    game.events.emit('camera:shake',{intensity:clamp(1.25-p.distanceTo(game.camera.position)/48),duration:.65});
    if(fires.length<6&&(surface||vehicle)){
      vehicle??=game.vehicles?.list?.find(v=>v.destroyed&&d2(v.position,p)<2);
      fires.push({p,scale:s,vehicle,started:timer,until:timer+23+rng()*6,at:timer+.22,smoke:timer+.36});
    }
    game.gameplay.peds?.flee(p,78);game.gameplay.traffic?.flee(p,68);
    game.gameplay.incidents?.blast(p,s,vehicle);
  }
  function landing(p,vehicle){
    const floor=new T.Vector3(p.x,land(game,p.x,p.z,p.y)+.016,p.z);
    decal('scorch',floor,up,[5.8,7.3],vehicle.heading);
    put(6,floor,0,.04,0,0,0,0,.44,.9,13,1,0,.84,.66,.48,.24);
    for(let i=0;i<14;i++){
      const t=i*.4488+timer;
      put(0,floor,0,.2,0,Math.sin(t)*7,.14,Math.cos(t)*7,1.22+rng(),.49,2.76,.53,.19,.59,.49,.38,.38,signed());
    }
    burst(floor,up,.84,'spark',24);
    game.gameplay.incidents?.blast?.(floor,.57,vehicle);
  }
  function smolder(f) {
    const age=timer-f.started,life=f.until-timer,car=f.vehicle;
    if(car?.destroyed){
      f.p.copy(car.position);f.p.y+=car.height*.59;
    }
    const p=f.p,k=f.scale*clamp(life/6,.17,1);
    f.heat=clamp((age-.21)*2)*clamp((14-age)*.31);
    if(timer>=f.at&&age<14){
      f.at=timer+.076;
      const s=k*clamp((14-age)/6,.17,1);
      const hood=car?.local?.(0,car.height*.65,car.length*.31)||p;
      f.source=hood;
      flame(hood,s*.86);
      if(rng()<.69)flame(p,s*.58);
      if(!lights.length)light(hood,(8+10*rng())*s,5,.21);
    }
    if(timer>=f.smoke){
      f.smoke=timer+.116+age*.005;
      const size=f.scale*(.82+rng()*.39),gray=(age<13?.109:.182)*(.72+rng()*.55);
      put(0,p,signed()*.39,.31,signed()*.35,signed()*.86,2.1+rng()*1.34,signed()*.91,7+rng()*4.3,
        size*.61,size*(3.1+rng()*2.7),1.18,.96+rng()*.59,gray*1.09,gray,gray*.95,.89*clamp(life/4),signed()*1.4);
    }
  }
  function spawn(kind,pos,opts={}) {
    if(!pos)return;
    const p=point(pos),s=opts.scale??opts.size??1,n=opts.normal?point(opts.normal):up;
    if(kind==='explosion'){explosion(p,s,opts.vehicle);return}
    if(d2(p,game.camera.position)>360**2)return;
    switch(kind){
      case 'fire':flame(p,s);break;
      case 'smoke':case 'spray':case 'exhaust':plume(p,s,kind);break;
      case 'impact_metal':case 'spark':
        burst(p,n,s,'spark',opts.count??16);break;
      case 'glass':case 'blood':case 'water_splash':
        burst(p,n,s,kind,opts.count??(kind==='blood'?5:26));
        if(kind==='water_splash')plume(p,s,'spray');break;
      default:{
        const g=kind==='impact_concrete'?.48:.39;
        for(let i=0;i<(opts.count??4);i++)put(0,p,0,.03,0,n.x+signed()*.69,.25+n.y*.56,n.z+signed()*.69,
          .61+rng()*.62,.11*s,(.6+rng()*.8)*s,.94,.12,g*1.1,g,g*.79,.49,signed()*2);
        if(kind!=='dust')burst(p,n,s,'debris',9);
      }
    }
  }
  function wash(){
    if(!(game.uniforms.uWetness?.value>.4))return;
    for(const v of game.vehicles?.list||[]){
      if(!v.engineRunning||!v.spec?.flying||v.flight.agl>1.15||v.speed<6||rng()>.25)continue;
      if(v.position.distanceToSquared(game.camera.position)>75**2)continue;
      plume(v.position,clamp(v.speed/24,.36,1.4),'spray');
    }
  }
  function update(dt){
    timer+=dt;
    if(timer>trackAt){wash();trackAt=timer+.052}
    for(let i=lights.length-1;i>=0;i--){
      const f=lights[i],t=(timer-f.start)/f.life;
      if(f.source?.w>0){
        const lamp=f.handle.light;
        lamp.position.copy(f.source);lamp.intensity=f.source.w;
      }else if(f.source||t>=1){f.handle.release();lights.splice(i,1)}
      else f.handle.light.intensity=f.power*(1-t)**2;
    }
    for(let i=fires.length-1;i>=0;i--){
      const f=fires[i];
      if(timer>=f.until){fires.splice(i,1);continue}
      smolder(f);
    }
    if(chunks.length||tumbling)debrisStep(dt);

    pool.update(dt);
  }
  return {spawn,landing,update,decal,pool,lights,fires,chunks,flash:light};
}
