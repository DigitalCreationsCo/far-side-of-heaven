import {gain,filter,pan,ramp,buffer,rng} from './dsp.js';

// Duration, send, then strong early paths in milliseconds. The longer
// returns include diffusion, low-frequency bloom and high-frequency damping.
const spaces={
  street:[.92,.093,44,93,156],beach:[.39,.044,39,82],
  overpass:[2.58,.83,27,48,86,126,193],garage:[2.86,.74,16,30,43,58,92,165],
  canyon:[2.48,.56,39,67,103,173,217],skybridge:[1.76,.64,19,38,71,106,170],interior:[.76,.63,7,13,21,34,55]
};
const printed=new Map();
function response(ctx,kind){
  const key=kind+ctx.sampleRate;
  if(printed.has(key))return printed.get(key);
  const [duration,,...paths]=spaces[kind],random=rng(8868+Math.floor(duration*1e4));
  let low=0,body=0;
  const b=buffer(ctx,duration,(s,i,ch)=>{
    if(!i)low=body=0;
    if(s<paths[0]*.00076)return 0;
    low+=(random()*2-1-low)*.52;
    body+=(low-body)*.18;
    return (low*.41+body*.82)*Math.exp(-6.85*s/duration)*Math.min(1,s*30);
  },2,ctx.sampleRate);
  for(let ch=0;ch<2;ch++){
    const samples=b.getChannelData(ch);
    paths.forEach((ms,j)=>{
      const k=Math.round((ms+.6*ch+(j%2?2.1:0))*ctx.sampleRate*.001);
      const level=(j%2===ch?3.7:2.52)/(1+j*.34);
      for(let t=0;t<26;t++)samples[k+t]+=level*Math.exp(-t*.21)*Math.cos(t*.38);
    });
  }
  printed.set(key,b);return b;
}
export function* warmRooms(ctx){
  for(const name of Object.keys(spaces)){response(ctx,name);yield}
}
export function space(ctx,bus) {
  const wet=gain(ctx,null),echo=gain(ctx,null,0);
  // The three discrete returns carry only transients and emergency tones.
  for(const [delay,side,level,hz] of [[.106,-.71,.31,3870],[.166,.67,.23,2570],[.298,-.26,.136,1870]]){
    const tap=ctx.createDelay(.4);tap.delayTime.value=delay;
    echo.connect(tap).connect(filter(ctx,gain(ctx,pan(ctx,bus,side),level),'lowpass',hz));
  }
  // The first reflections are asymmetric. Delay times are fixed while
  // active so the switch between streets never bends engine pitch.
  const paths=[[.021,-.57,4580],[.043,.73,3620],[.071,-.84,2830],[.119,.62,2460]].map(([delay,side,hz])=>{
    const tap=ctx.createDelay(.2),fader=gain(ctx,pan(ctx,bus,side),0);
    tap.delayTime.value=delay;
    wet.connect(tap).connect(filter(ctx,fader,'lowpass',hz));
    return fader.gain;
  });
  let last,node,prior;
  function select(kind,t=ctx.currentTime,scene={}){
    if(kind==='tunnel')kind='overpass';
    if(!spaces[kind])kind='street';
    const bridge=kind==='skybridge',tall=kind==='canyon';
    const near=tall?Math.max(.25,1-(scene.wallMeters||0)/62):bridge?scene.skyRoof??1:0;
    if(kind!==last||Math.abs(near-prior)>.08){
      const taps=bridge?[.28,.22,.12,.089]:tall?[.074,.161,.195,.109]:[0,0,0,0];
      for(let i=0;i<4;i++)ramp(paths[i],taps[i]*near,t,.08);
      prior=near;
    }
    if(kind===last)return;
    if(node){
      const old=node;
      ramp(old.vol.gain,0,t,.23);
      if(old.bounce)ramp(old.damp.frequency,20,t,.051);
      if(!ctx.startRendering)setTimeout(()=>{
        wet.disconnect(old.reverb);old.reverb.disconnect();old.vol.disconnect();
        if(old.bounce){wet.disconnect(old.bounce);old.bounce.disconnect();old.damp.disconnect()}
      },1450);
    }
    const reverb=ctx.createConvolver();
    reverb.buffer=response(ctx,kind);
    const vol=gain(ctx,bus,0);
    wet.connect(reverb).connect(vol);
    // A hard concrete ceiling returns a distinct early copy before the
    // diffuse tail. The garage's lower ceiling makes its first bounce shorter.
    if(kind==='overpass'||kind==='garage'){
      const bounce=ctx.createDelay(.25);
      bounce.delayTime.value=kind==='overpass'?.078:.043;
      const damp=filter(ctx,gain(ctx,bus,.36),'lowpass',3410);
      wet.connect(bounce).connect(damp);
      // The printed diffuse response carries the subsequent bounces.
      node={bounce,damp};
    }else node={};
    ramp(vol.gain,spaces[kind][1],t,.14);
    ramp(echo.gain,kind==='canyon'?1:kind==='skybridge'?.72:kind==='garage'?.32:kind==='overpass'?.57:0,t,.1);
    Object.assign(node,{vol,reverb});last=kind;
  }
  return {wet,echo,select,get kind(){return last}};
}
