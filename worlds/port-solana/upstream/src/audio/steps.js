import {buffer,rng,tau} from './dsp.js';

// Nearby pedestrians share a small set of sole / toe prints, varied in
// pitch and gain per step. The player uses the more detailed live effects.
const colors={step_water:438,step_wet:774,step_grass:3950,step_asphalt:1840,
  step_concrete:1240,step_sand:1300,step_wood:279,step_metal:677};
const cache=new Map();
export function shoe(ctx,id){
  if(cache.has(id))return cache.get(id);
  const f=colors[id]||1200,random=rng(f*31);
  const brittle=id==='step_metal'||id==='step_wood';
  const wet=id==='step_water'||id==='step_wet';
  const gritty=id==='step_grass'||id==='step_sand';
  let dark=0,light=0,grain=0;
  const b=buffer(ctx,.39,t=>{
    const n=random()*2-1;
    dark+=(n-dark)*.091;light+=(n-light)*Math.min(.9,f/5400);
    grain=random()<.003?random():grain*.954;
    const heel=(.79*dark+.15*Math.sin(tau*t*(116-211*t)))*Math.exp(-t*38);
    const toe=t<.056?0:Math.exp((.056-t)*(wet?15:32));
    const body=brittle?.132*Math.sin(tau*t*f)*Math.exp(-t*20):0;
    const grit=gritty?grain*.91:wet?.47:.19;
    return Math.min(1,t*550)*(heel+body+toe*(dark*.34+light*grit));
  },1,22050);
  cache.set(id,b);return b;
}
export function* warmSteps(ctx){for(const id of Object.keys(colors)){shoe(ctx,id);yield}}
