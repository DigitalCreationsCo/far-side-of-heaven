import { randomStream } from '../procedural.js';
import { createBiophony } from './biophony.js';
import { createWatershed } from './watershed.js';
import { createFootsteps } from './footsteps.js';

const listeningGain=.79;

function noiseBank(ctx,seed){
  const buffers=new Map();
  return kind=>{
    if(buffers.has(kind))return buffers.get(kind);
    const color=kind==='brown'?2:kind==='pink'?1:0;
    const rng=randomStream(seed+color*1997),sr=ctx.sampleRate,n=Math.ceil(sr*6.53),overlap=Math.ceil(sr*.083);
    const raw=new Float32Array(n+overlap);
    let p0=0,p1=0,p2=0,brown=0;
    for(let i=-4096;i<raw.length;i++){
      const white=rng()*2-1;
      p0=.99765*p0+white*.099046;p1=.963*p1+white*.2965164;p2=.570*p2+white*1.0526913;
      brown=.995*brown+white*.071;
      if(i>=0)raw[i]=color===0?white:color===1?(p0+p1+p2+white*.1848)*.19:brown;
    }
    const result=ctx.createBuffer(1,n,sr),out=result.getChannelData(0);
    let energy=0;
    for(let i=0;i<n;i++){
      const f=Math.min(1,i/overlap);
      out[i]=i<overlap?raw[n+i]*Math.cos(f*Math.PI*.5)+raw[i]*Math.sin(f*Math.PI*.5):raw[i];
      energy+=out[i]*out[i];
    }
    const gain=[.38,.27,.22][color]/Math.sqrt(energy/n);
    for(let i=0;i<n;i++)out[i]=Math.max(-.99,Math.min(.99,out[i]*gain));
    buffers.set(kind,result);return result;
  };
}

function pan(x,z,state){
  const dx=x-state.x,dz=z-state.z,dist=Math.hypot(dx,dz);
  return .94*(dx*Math.cos(state.heading)-dz*Math.sin(state.heading))/Math.max(1.2,dist);
}

function level(x,z,state,reference=3){
  return reference/Math.hypot(reference,(x-state.x)*.82,(z-state.z)*.82);
}

// The live walk and the offline location recordings share this entire graph.
// Scheduling uses audio time so a delayed graphics frame cannot bend a call.
export function createSoundField(ctx,destination,{impact,birds=()=>[],isStoneAt,seed=51299}){
  const bus=ctx.createGain(),compressor=ctx.createDynamicsCompressor(),volume=ctx.createGain();
  compressor.threshold.value=-8;compressor.knee.value=8;compressor.ratio.value=3.2;
  compressor.attack.value=.007;compressor.release.value=.24;volume.gain.value=listeningGain;
  bus.connect(compressor).connect(volume).connect(destination);
  const noise=noiseBank(ctx,seed+71378);
  const birdsong=createBiophony(ctx,bus,{random:randomStream(seed+3),pan,level,noise,birds});
  const watershed=createWatershed(ctx,bus,{random:randomStream(seed+9740),pan,level,noise,impact});
  const feet=createFootsteps(ctx,bus,{random:randomStream(seed+852),noise,isStoneAt});
  return {
    schedule(from,to,state){if(to<=from)return;birdsong.schedule(from,to,state);watershed.schedule(from,to,state);},
    step(time,state){feet.step(time,state);},
    fade(value,time){volume.gain.cancelScheduledValues(time);volume.gain.setTargetAtTime(listeningGain*value,time,.027);},
    dispose(){birdsong.dispose?.();watershed.dispose?.();feet.dispose?.();bus.disconnect();compressor.disconnect();volume.disconnect();},
  };
}

export function connectSound(walker,camera,impact,wildlife,isStoneAt,nightAmount={value:0}){
  const state={s:walker.pose.s,x:camera.position.x,y:camera.position.y,z:camera.position.z,heading:walker.pose.heading,
    speed:0,night:nightAmount.value};
  let ctx,field,next=0,nextContact=0,timer,version=0,disposed=false;
  function schedule(){
    if(!ctx||ctx.state!=='running'||document.hidden)return;
    const now=ctx.currentTime;
    if(next<now)next=now+.011;
    const end=now+.22;
    while(next<end){const edge=Math.min(next+.10,end);field.schedule(next,edge,state);next=edge;}
  }
  function wake(){
    if(disposed||document.hidden)return;
    version++;
    if(!ctx){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      try {
        ctx=new Audio({latencyHint:'interactive'});
        field=createSoundField(ctx,ctx.destination,{impact,birds:()=>wildlife.birds.map(bird=>bird.position),isStoneAt});
      } catch(error) {
        ctx?.close().catch(()=>{});ctx=undefined;
        console.warn('The browser could not start jungle audio.',error);return;
      }
    }
    const token=version;
    ctx.resume().then(()=>{
      if(disposed||token!==version||document.hidden)return;
      field.fade(1,ctx.currentTime);
      if(!timer)timer=window.setInterval(schedule,65);
      schedule();
    }).catch(()=>{});
  }
  function rest(){
    if(!ctx||disposed)return;
    const token=++version;
    clearInterval(timer);timer=undefined;state.speed=0;
    field.fade(0,ctx.currentTime);
    window.setTimeout(()=>{if(token===version && !disposed)ctx.suspend().catch(()=>{});},110);
  }
  walker.onGesture(wake);
  window.addEventListener('blur',rest);
  window.addEventListener('focus',()=>{if(ctx)wake();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)rest();else if(ctx)wake();});
  window.addEventListener('pagehide',event=>{
    if(event.persisted){rest();return;}
    disposed=true;++version;clearInterval(timer);field?.dispose();ctx?.close().catch(()=>{});
  });
  return (pose,step=pose.step)=>{
    Object.assign(state,{s:pose.s,x:camera.position.x,y:camera.position.y,z:camera.position.z,
      heading:camera.rotation.y,speed:pose.speed,night:nightAmount.value});
    if(ctx?.state==='running' && step && pose.speed>.17 && !document.hidden){
      const at=Math.max(ctx.currentTime+.012,nextContact);
      field.step(at,state);nextContact=at+.31;
    }
  };
}
