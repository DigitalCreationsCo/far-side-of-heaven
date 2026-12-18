import {proclamations} from '../ui/content.js';
import {gain,pan,source,rng,tau} from './dsp.js';

// Miniature formant synthesizer. The score spells out duration, articulation
// and contour rather than depending on a network or device speech service.
// A steady voiced excitation and aspirated noise drive a bank of three poles.
const vowels={
  a:[795,1230,2710],e:[545,1890,2530],i:[307,2270,3010],ih:[390,1980,2540],
  ae:[702,1750,2500],u:[307,830,2450],uh:[615,1220,2500],o:[479,882,2410],
  aw:[571,856,2440],er:[491,1350,1650],r:[401,1290,1520],l:[362,1050,2610],
  m:[240,1070,2070],n:[272,1570,2420],ng:[269,2020,2230],w:[285,760,2250],
  y:[292,2324,2920],b:[205,930,2180],d:[245,1740,2720],g:[260,1720,2400],
  v:[402,1280,2490],z:[412,1940,3020],dh:[389,1490,2600],
  th:[1300,3100,5400],h:[752,1540,2400],s:[2900,5350,7400],sh:[1650,2780,3880],f:[1670,3970,6100],
  t:[900,3020,4650],k:[697,1850,2560],p:[465,1280,3080],_:[100,400,1000]
};
const phrase=[
  'dh5 uh7 _3 t7 a14 ih8 d5 _4 ih8 z8 _3 h6 e18 l10 d4',
  's10 k8 a14 i7 w7 e16 i5 z7 _13 o16 u7 p9 uh8 n14',
  'uh8 _5 k9 w7 a15 ih7 uh7 t5 _5 ih10 n9 t5 er10 v8 uh6 l11',
  'm8 e15 m8 er9 i12 _7 ih7 z9 _4 p9 uh14 b6 l9 ih9 k7',
  'dh6 uh8 _5 r10 ih13 ng10 _4 ih8 z8 _6 n8 i16 er14',
  'ae14 p8 uh10 d5 sh6 i20 _25 a10 i4 ae9 m7 l8 u14 m8 i16',
  's9 t3 e15 i5 w6 ih9 dh6 uh10 s10 _20 dh6 uh10 w7 i22 v12',
  'd6 a13 u7 n8 d5 i18 p5 _20 h6 e11 i5 d5 uh8 l6 _3 b6 l8 u22',
  'w7 i8 r5 s9 t4 ih8 l6 h7 i12 er10 _19 m7 aw12 s10 r6 e10 i5 d5 i10 o16',
  'dh6 ih8 s10 _4 ih8 z6 _8 m8 uh8 r7 ih14 d6 i8 uh9 n11'
];

// Pronunciation scores for the facade headlines. Word breaks breathe.
// Keys are the actual sign strings so a changed edition cannot inherit
// the speech of the previous edition by accident.
const headers={
  'RAIN BY REQUEST':'r e i n / b a i / r ih k w e s t',
  'REST ASSURED':'r e s t / uh sh u r d',
  'A SMALL CORRECTION':'uh / s m aw l / k uh r e k sh uh n',
  'THE SEA REMEMBERS':'dh uh / s i / r ih m e m b er z',
  'ROOM FOR ONE MORE':'r u m / f aw r / w uh n / m aw r',
  'GENTLE DESCENT':'d sh e n t uh l / d ih s e n t',
  'MORNING EXTENDED':'m aw r n ih ng / ih k s t e n d ih d',
  'A PRIVATE HOUR':'uh / p r a i v uh t / a u er',
  'CHILDREN AT PLAY':'t sh a i l d r uh n / ae t / p l e i',
  'THE ORCHARD CALLS':'dh uh / aw r t sh er d / k aw l z',
  'WEATHER RESTORED':'w e dh er / r ih s t aw r d',
  'IN GOOD COMPANY':'ih n / g u d / k uh m p uh n i',
  'FOUND PROPERTY':'f a u n d / p r a p er t i',
  'DEEP WATER':'d i p / w aw t er',
  'CAREFUL HANDS':'k e r f uh l / h ae n d z',
  'TRAVEL LIGHT':'t r ae v uh l / l a i t',
  'A NAME IS FREE':'uh / n e i m / ih z / f r i',
  'PLEASE BE SEATED':'p l i z / b i / s i t ih d',
  'SLEEPING QUARTER':'s l i p ih ng / k w aw r t er',
  'WITNESS':'w ih t n e s',
  'YOUR TURN':'y aw r / t er n',
  'FORGIVEN':'f er g ih v uh n',
  'THE LIFT IS NEAR':'dh uh / l ih f t / ih z / n i er',
  'WILD CROSSING':'w a i l d / k r aw s ih ng',
  'ABSENCE APPROVED':'ae b s uh n s / uh p r u v d',
  'PLEASE LOOK UP':'p l i z / l u k / uh p',
  'NEW NEIGHBOURS':'n u / n e i b er z',
  'TWO MINUTES':'t u / m ih n ih t s',
  'GLASS AT REST':'g l ae s / ae t / r e s t',
  'HOME AGAIN':'h o u m / uh g e n',
  'AN HONEST MISTAKE':'ae n / a n ih s t / m ih s t e i k',
  'ONE MORE VERSE':'w uh n / m aw r / v er s',
  'THE BEFORE':'dh uh / b ih f aw r',
  'INHERITANCE':'ih n h e r ih t uh n s',
  'WATER FOR ALL':'w aw t er / f er / aw l',
  'A CLEAR PATH':'uh / k l i er / p ae th',
  'ACCENT PRESERVED':'ae k s e n t / p r ih z er v d',
  'TIDAL LIBRARY':'t a i d uh l / l a i b r e r i',
  'A KINDER ROUTE':'uh / k a i n d er / r u t',
  'LATE BLOOM':'l e i t / b l u m',
  'STILL HERE':'s t ih l / h i er',
  'CLOUD HARVEST':'k l a u d / h a r v ih s t',
  'LOOKING WEST':'l u k ih ng / w e s t',
  'VISITING HOURS':'v ih z ih t ih ng / a u er z',
  'SOFT LANDING':'s aw f t / l ae n d ih ng',
  'OPEN CHANNEL':'o u p uh n / t sh ae n uh l',
  'NO FURTHER ACTION':'n o u / f er dh er / ae k sh uh n',
  'FIELD REPAIR':'f i l d / r ih p e r',
  'CROSSING GRANTED':'k r aw s ih ng / g r ae n t ih d',
  'A MOMENT APART':'uh / m o u m uh n t / uh p a r t',
  'FAMILY REUNION':'f ae m ih l i / r i y u n y uh n',
  'ORBITAL NIGHT':'aw r b ih t uh l / n a i t',
  'FAULT CORRECTED':'f aw l t / k uh r e k t ih d',
  'A WARM RETURN':'uh / w aw r m / r ih t er n',
  'UNTIL TOMORROW':'uh n t ih l / t uh m a r o u'
};
const lengths={a:15,ae:14,aw:14,u:13,o:14,e:13,i:13,ih:8,uh:8,er:11,l:9,ng:9,sh:11,s:10,t:6,g:5,d:5,b:5,k:7,p:7};
const vowelUnit=/^(a|ae|aw|u|o|e|i|ih|uh|er)$/;
for(const {text,id} of proclamations.slice(5)){
  const phones=headers[text]?.split(' ');
  if(!phones)continue;
  phrase[id+5]=phones.map((p,i)=>{
    if(p==='/')return '_5';
    const off=vowelUnit.test(p)&&vowelUnit.test(phones[i-1]);
    const sustain=i>phones.length-4&&vowelUnit.test(p)&&!off;
    return p+(off?6:(lengths[p]||7)+(sustain?4:0));
  }).join(' ');
}
export const headlineVoice=id=>Number.isInteger(id)&&id>=0&&id<proclamations.length?(id<5?id:id+5):9;

// New facade copy can land before its pronunciation has been scored.
// An unmapped line still gets the Meridian station identification.
export function* warmSpeech(ctx){
  for(let i=0;i<phrase.length;i++)if(phrase[i]){voicePrint(ctx,i);yield}
}
const clips=new Map();
export function voicePrint(ctx,index){
  if(!Number.isInteger(index)||!phrase[index])index=9;
  if(clips.has(index))return clips.get(index);
  const seq=phrase[index].split(' ').map(s=>s.match(/^([a-z_]+)(\d+)$/).slice(1));
  const rate=22050,count=seq.reduce((v,[,n])=>v+Math.floor(+n*.0105*rate),0);
  const buf=ctx.createBuffer(1,count,rate),data=buf.getChannelData(0);
  const key=[149,157,152,147,156,177,134,106,139,152][index]??(148+(index%4)*2);
  const timbre=index===7?.86:index===8?1.021:index===5?1.17:1.072;
  const vowel=v=>['a','e','i','ih','ae','u','uh','o','aw','er'].includes(v);
  const pirate=index===8;
  const close=v=>['g','d','b','p','t','k'].includes(v);
  const rand=rng(5132+index),q=[0,0,0],prev=[0,0,0],coef=[0,0,0],radius=[.987,.98,.969];
  let phase=0,open=0,head=0,last=0,peak=0,offset=0;
  for(let j=0;j<seq.length;j++){
    const [v,len]=seq[j],n=Math.floor(+len*.0105*rate),form=vowels[v];
    const prevV=j===0||seq[j-1][0]==='_'?v:seq[j-1][0];
    const nextV=seq[j+1]?.[0]||'_';
    const fric=['h','th','s','sh','f','t','k','p'].includes(v),stop=close(v);
    const hiss=fric?1:v==='z'||v==='v'||v==='dh'?.32:stop?.5:0;
    const amp=v==='_'?0:stop?.6:fric?.68:['m','n','ng','l','r','w'].includes(v)?.59:['g','d','b'].includes(v)?.25:1;
    const target=rand()*(pirate?.055:.027)+(vowel(v)&&len>=13?(pirate?.159:.065):0);
    for(let i=0;i<n;i++,head++){
      const u=i/n,progress=head/count;
      if(!(i%32)){
        const k=fric||stop?1:Math.min(1,i/(rate*(vowel(prevV)?.061:.028)));
        for(let h=0;h<3;h++)coef[h]=2*radius[h]*Math.cos(tau*timbre*(form[h]*k+vowels[prevV][h]*(1-k))/rate);
      }
      const f0=key*(1.066-.18*progress+.063*Math.sin(4*Math.PI*progress)+.012*Math.sin(26*progress)+.008*Math.sin(99*progress)+(pirate?.017:.0023)*rand()+(pirate?.069*Math.sin(4.9*Math.PI*progress):0)+offset+(target-offset)*u);
      phase=(phase+f0/rate)%1;
      const noise=2*rand()-1;
      // Asymmetric glottal flow with a short closing phase. Excite the
      // resonators with its derivative, then vary the tilt with aspiration.
      const flow=phase<.48?.5-.5*Math.cos(Math.PI*phase/.48):phase<.66?Math.cos((phase-.48)*Math.PI/.36):0;
      const glottis=(flow-open)*rate/f0*.145;open=flow;
      const burst=stop&&u>.5?Math.exp(-8*(u-.5)):0;
      const pulse=fric||v==='_'?0:(glottis+(pirate?.048:.016)*noise)*(stop?.09:1);
      const breath=(noise-last*(v==='h'?.05:.71))*hiss*(stop?burst:1);last=noise;
      const gate=Math.min(1,(head+1)/175,(count-head)/300,j===0||seq[j-1]?.[0]==='_'?(i+1)/136:1,nextV==='_'?(n-i)/224:1);
      let y=0;
      for(let h=0;h<3;h++){
        const r=radius[h],out=coef[h]*q[h]-r*r*prev[h]+(pulse+breath*.87)*(1-r);
        prev[h]=q[h];q[h]=out;
        y+=out*(h===0?.32:h===1?.75:.68);
      }
      const sample=Math.tanh(2.25*y+.117*pulse+breath*(stop?1.7:v==='h'?.116:.17))*amp*gate;
      data[head]=sample;peak=Math.max(peak,Math.abs(sample));
    }
    offset=target;
  }
  for(let i=0;i<count;i++)data[i]*=.87/Math.max(.01,peak);
  clips.set(index,buf);return buf;
}
export function say(ctx,bus,index,time,level=.25){
  const buf=voicePrint(ctx,index);
  // Three voices in very close unison for Meridian, a single dry voice for
  // the independent transmitter. Pitch and arrival differ in each ear.
  const party=index===8?[[1,0,1.27,0]]:[[1,0,.94,0],[.985,-.83,.32,.016],[1.013,.83,.32,.027]];
  for(const [pitch,place,g,lag] of party)source(ctx,gain(ctx,pan(ctx,bus,place),level*g),buf,pitch).start(time+lag);
}
