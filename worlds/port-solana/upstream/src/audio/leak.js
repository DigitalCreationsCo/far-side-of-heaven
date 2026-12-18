import {channel} from './radio.js';
import {filter,gain,ramp} from './dsp.js';

// One dominant external programme. Cars and patios all advance against the
// same unbroken broadcast clock even when they do not have an audible voice.
export function speakers(ctx,destination,positioned) {
  let current,program,slot=-1,step=0,path,fader;
  const start=ctx.currentTime-8*16*15/108;
  function choose(cars,scene,t,camera){
    let emitter=scene.cafe&&scene.cafeDist<22?scene.cafe:null;
    let distance=emitter?scene.cafeDist*.74:15,ch=3,patio=!!emitter;
    for(const [v,s] of cars){
      if(s.own||!v.engineRunning||v.lights?.siren||['bus','motorbike','police','boat_speed','helicopter'].includes(v.type))continue;
      if((v.seed??v.id)%3!==1)continue;
      const d=Math.hypot(camera.x-v.position.x,camera.z-v.position.z);
      if(d>distance*(current===v?1.24:1))continue;
      distance=d;emitter=v;ch=Math.abs(v.seed??v.id)%4;patio=false;
    }
    if(current===emitter)return;
    // Adjacent chairs share a speaker. Don't rebuild the rack when the
    // listener passes from one side of a table to the other.
    if(current&&!current.position&&patio&&Math.hypot(current.x-emitter.x,current.z-emitter.z)<10)return;
    current=emitter;
    if(fader)ramp(fader.gain,0,t,.09);
    if(program)program.fade(t);
    program=null;
    if(!emitter)return;
    path=positioned(destination,emitter.position||emitter,patio?4.7:3.7);
    fader=gain(ctx,path.bus,0);
    const lp=filter(ctx,fader,'lowpass',patio?5250:1670);
    const hp=filter(ctx,lp,'highpass',patio?120:94);
    ramp(fader.gain,patio?.495:.397,t,.19);
    slot=ch;program=channel(ctx,hp,slot);
    step=Math.ceil((t-start)/program.step);
  }
  function update(t){
    if(!program)return;
    if(current.position)path.update(current.position,t);
    step=Math.max(step,Math.ceil((t-start)/program.step));
    while(start+program.step*step<t+.34){
      program.schedule(step,start+program.step*step);
      step++;
    }
  }
  return {choose,update,get source(){return program?(current.position?'vehicle':'cafe'):null}};
}
