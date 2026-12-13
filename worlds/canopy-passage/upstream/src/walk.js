import * as THREE from 'three';
import { pathX, terrainY, trailWidth } from './world/trail.js';

export function createWalker(camera, canvas, query, toggleLight=()=>{}) {
  const clamp=THREE.MathUtils.clamp;
  function number(name, fallback, min, max) {
    const value=query.has(name) ? Number(query.get(name)) : fallback;
    return Number.isFinite(value) ? clamp(value,min,max) : fallback;
  }
  let s=number('s',0,0,96), offset=number('offset',0,-3,3);
  let lookYaw=number('yaw',0,-Math.PI,Math.PI), pitch=number('pitch',-.065,-1.38,1.38);
  let manualPitch=query.has('pitch'),gazeRise=0;
  let along=0, sideways=0, distance=0, stepPhase=0, sway=0, previousStep=0;
  const keys=new Set(), contacts=new Map(), inputActions=new Set();
  const movementKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown'];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dragged=false, joyX=0, joyY=0, tapPair, lastPair;
  const wake=()=>{for(const fn of inputActions) fn();};
  function takePitch(){
    if(manualPitch)return;
    pitch=clamp(pitch+gazeRise,-1.38,1.38);gazeRise=0;manualPitch=true;
  }
  const rotate=(x,y,scale)=>{
    if(y)takePitch();
    lookYaw=THREE.MathUtils.euclideanModulo(lookYaw-x*scale+Math.PI,Math.PI*2)-Math.PI;
    pitch=clamp(pitch-y*scale,-1.38,1.38);
  };
  function clear() {keys.clear(); contacts.clear(); joyX=joyY=along=sideways=0; dragged=false;tapPair=lastPair=null;}
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  document.addEventListener('keydown',event=>{
    if(event.code==='KeyN' && !event.altKey && !event.ctrlKey && !event.metaKey){
      event.preventDefault();
      if(!event.repeat){toggleLight();wake();}
      return;
    }
    if(!movementKeys.includes(event.code))return;
    if(event.code==='PageUp'||event.code==='PageDown')takePitch();
    event.preventDefault(); keys.add(event.code); if(!event.repeat)wake();
  });
  document.addEventListener('keyup',event=>keys.delete(event.code));
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    wake(); canvas.focus({preventScroll:true});
    if(event.pointerType==='mouse') {
      dragged=true;
      if(document.pointerLockElement!==canvas && canvas.requestPointerLock) {
        try {const result=canvas.requestPointerLock(); result?.catch(()=>{});}catch {}
      }
    } else {
      const isMove=event.clientX<canvas.clientWidth*.5;
      const contact={isMove,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,
        time:event.timeStamp,touch:event.pointerType==='touch',moved:false};
      contacts.set(event.pointerId,contact);
      if(contacts.size===2 && !tapPair){
        const [a,b]=contacts.values();
        if(a.touch&&b.touch&&!a.moved&&b.time-a.time<180){
          tapPair={start:a.time,x:(a.x+b.x)/2,y:(a.y+b.y)/2};
        } else lastPair=null;
      } else if(contacts.size>1)tapPair=lastPair=null;
      canvas.setPointerCapture(event.pointerId);
    }
  });
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse') {
      if(dragged || document.pointerLockElement===canvas)rotate(event.movementX,event.movementY,.0021);
      return;
    }
    const contact=contacts.get(event.pointerId);
    if(!contact)return;
    if(!contact.moved && Math.hypot(event.clientX-contact.startX,event.clientY-contact.startY)>10){
      contact.moved=true;tapPair=lastPair=null;
    }
    if(contact.isMove) {
      const span=Math.min(canvas.clientWidth,canvas.clientHeight)*.13;
      joyX=clamp((event.clientX-contact.startX)/span,-1,1);
      joyY=clamp((contact.startY-event.clientY)/span,-1,1);
    } else rotate(event.clientX-contact.x,event.clientY-contact.y,.004);
    contact.x=event.clientX; contact.y=event.clientY;
  });
  function release(event) {
    if(event.pointerType==='mouse')dragged=false;
    if(contacts.get(event.pointerId)?.isMove)joyX=joyY=0;
    const contact=contacts.get(event.pointerId);
    contacts.delete(event.pointerId);
    if(!contact)return;
    if(event.type==='pointercancel'||Math.hypot(event.clientX-contact.startX,event.clientY-contact.startY)>10){
      tapPair=lastPair=null;return;
    }
    if(tapPair && !contacts.size){
      if(event.timeStamp-tapPair.start<310){
        if(lastPair && tapPair.start-lastPair.end<490 &&
           Math.hypot(tapPair.x-lastPair.x,tapPair.y-lastPair.y)<54){
          toggleLight();lastPair=null;
        } else lastPair={...tapPair,end:event.timeStamp};
      } else lastPair=null;
      tapPair=null;
    } else if(!contacts.size)lastPair=null;
  }
  window.addEventListener('pointerup',release); window.addEventListener('pointercancel',release);
  document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)dragged=false;});
  const pose={s,offset,speed:0,step:false,heading:0,distance:0};
  let surfaceAt=terrainY, widthAt=trailWidth;
  let eye=terrainY(pathX(s)+offset,-s)+1.58;
  function update(dt) {
    const priorS=s, priorX=pathX(s)+offset;
    const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))+joyY;
    const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+joyX;
    const length=Math.max(1, Math.hypot(f,side));
    lookYaw+=(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))*dt*1.42;
    pitch=clamp(pitch+(Number(keys.has('PageUp'))-Number(keys.has('PageDown')))*dt*.77,-1.38,1.38);
    const gain=1-Math.exp(-dt*(f||side?6.8:11));
    along+=(((Math.cos(lookYaw)*f+Math.sin(lookYaw)*side)/length)*1.85-along)*gain;
    sideways+=(((-Math.sin(lookYaw)*f+Math.cos(lookYaw)*side)/length)*1.85-sideways)*gain;
    const tangent=(pathX(s+.8)-pathX(s-.8))/1.6;
    s=clamp(s+along*dt/Math.hypot(1,tangent),0,96);
    const available=widthAt(s)-.28;
    offset=clamp(offset+sideways*dt,-available,available);
    const x=pathX(s)+offset;
    const traveled=Math.hypot(s-priorS,x-priorX);
    distance+=traveled;
    const speed=dt?traveled/dt:0;
    sway+=(Math.min(1,speed/1.75)-sway)*(1-Math.exp(-dt*6));
    stepPhase=distance*Math.PI/.80;
    const heading=-Math.atan2(pathX(s+4)-pathX(s-1),5)+lookYaw;
    // On the keyboard-only walk the gaze follows the rising sightline beyond
    // the arch. The first deliberate vertical look transfers it to the player.
    if(!manualPitch)gazeRise=.445*THREE.MathUtils.smoothstep(s,83.2,95.6)*
      THREE.MathUtils.smoothstep(Math.cos(lookYaw),.31,.91);
    const stride=reduced?0:sway;
    eye+=(surfaceAt(x,-s)+1.58-eye)*(1-Math.exp(-dt*12));
    camera.position.set(x+Math.cos(heading)*Math.sin(stepPhase)*.014*stride,eye+Math.sin(stepPhase*2)*.016*stride,-s);
    camera.rotation.set(pitch+gazeRise+Math.cos(stepPhase*2)*.0018*stride,heading,-Math.sin(stepPhase)*.0022*stride,'YXZ');
    Object.assign(pose,{s,offset,speed,step:Math.floor(distance/.80)>previousStep,heading,distance});
    previousStep=Math.floor(distance/.80);
    return pose;
  }
  update(0);
  function setNavigation(navigation){
    surfaceAt=navigation.floorAt; widthAt=navigation.halfWidthAt;
    const limit=widthAt(s)-.28;offset=clamp(offset,-limit,limit);
    eye=surfaceAt(pathX(s)+offset,-s)+1.58;update(0);
  }
  return {update,pose,onGesture:fn=>inputActions.add(fn),setNavigation,reduced};
}
