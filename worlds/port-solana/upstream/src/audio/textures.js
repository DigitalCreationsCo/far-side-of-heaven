import {rng,tau} from './dsp.js';

// Print only once. Different pan and decay for each drop let the sharp ones
// stand out above the ground wash. Frequencies describe pairs of panel modes.
const profiles={
  road:[620,1970,3720,.024,.69,.19],leaves:[290,1140,2480,.051,.75,.21],
  steel:[114,910,2220,.108,.34,.41],roof:[267,381,1284,.046,.8,.368],
  gutter:[82,462,769,.075,.17,.46]
};
const bank=new Map();
function rain(ctx,id){
  const random=rng(7380+id.length*17+id.charCodeAt(0));
  const [density,lo,hi,len,hiss,body]=profiles[id];
  const hz=20000,duration=4.73,b=ctx.createBuffer(2,Math.round(hz*duration),hz);
  const left=b.getChannelData(0),right=b.getChannelData(1);
  for(let n=0;n<duration*density;n++){
    const at=Math.floor(random()*b.length),power=(.14+random()**5)*.74;
    const pitch=.74+random()*.55,span=Math.floor(len*hz*(.52+random()));
    const a=random(),f1=tau*lo*pitch/hz,f2=tau*hi*pitch/hz;
    for(let i=0;i<span;i++){
      const x=i/span;
      const noise=random()*2-1;
      const f=id==='gutter'?i*(1+x*.96):i;
      const ring=Math.sin(f*f1)+.48*Math.sin(f*f2);
      const s=power*(noise*hiss*Math.exp(-12*x)+body*ring*Math.exp(-6.3*x))*Math.min(1,i/5);
      const j=(at+i)%b.length;left[j]+=s*(1-.89*a);right[j]+=s*(.11+.89*a);
    }
  }
  return b;
}
// An unintelligible conversation bed. Random glottal pulses and moving
// vowel resonances combine into distant groups without sampled voices.
function voices(ctx){
  const random=rng(19867),rate=16000,b=ctx.createBuffer(2,rate*7,rate);
  const l=b.getChannelData(0),r=b.getChannelData(1);
  for(let i=0;i<14;i++){
    const pitch=88+random()*154,pan=random();
    for(let t=random()*.6;t<7;t+=.48+random()*.81){
      const length=.09+random()*.32,low=280+random()*524,high=907+random()*1400;
      const freq=pitch*(.85+.24*random()),harm1=Math.round(low/freq),harm2=Math.round(high/freq);
      const a=.056+random()*.074;
      for(let j=0;j<rate*length;j++){
        const q=j/(rate*length),p=tau*freq*(j/rate)*(1+(i%2?-.073:.06)*q);
        const s=a*Math.sin(Math.PI*q)*(.47*Math.sin(p)+Math.sin(p*harm1)+.39*Math.sin(p*harm2)+.12*(random()-.5));
        const k=(Math.round(t*rate)+j)%b.length;
        l[k]+=s*(1-pan*.82);r[k]+=s*(.18+pan*.82);
      }
    }
  }
  return b;
}
export function texture(ctx,id){
  if(!bank.has(id))bank.set(id,id==='walla'?voices(ctx):rain(ctx,id));
  return bank.get(id);
}
export function* warmTextures(ctx){
  for(const id of [...Object.keys(profiles),'walla']){texture(ctx,id);yield}
}
