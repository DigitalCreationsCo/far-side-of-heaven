// Local colours for the four public waterfront / mainland neighbourhoods.
// Printed resonances are short samples, scheduled independently across the
// stereo field. All continuous beds pass through the exterior cabin filter.
import {gain,filter,clamp,ramp,rng,source,pan,tau} from './dsp.js';
import {texture} from './textures.js';

const samples=new Map();
function print(ctx,id){
  if(samples.has(id))return samples.get(id);
  const birds=id.startsWith('bird'),glass=id==='cup';
  const rand=rng(4821+id.charCodeAt(id.length-1)*967),hz=24000;
  const b=ctx.createBuffer(1,Math.ceil((birds?1.48:glass?.83:2.78)*hz),hz),data=b.getChannelData(0);
  if(birds){
    // A territorial phrase with a grace note, two slurs and a trill.
    const calls=id==='bird1'?[[0,.075,3860,4600],[.157,.22,2770,4050],[.46,.32,3550,1840],[.92,.17,2180,3700]]:
      [[0,.12,2200,3490],[.16,.21,3660,2340],[.51,.12,2510,3970],[.69,.13,2510,3520],[.9,.32,3010,1920]];
    for(const [start,len,a,z] of calls){
      let p=0;
      for(let i=0;i<len*hz;i++){
        const t=i/hz,u=t/len;
        const freq=a+(z-a)*u+72*Math.sin(tau*t*37)+193*Math.sin(u*Math.PI);
        p+=tau*freq/hz;
        data[Math.round(start*hz)+i]+=.32*Math.sin(u*Math.PI)**.72*(.78+.22*Math.cos(t*128))*(Math.sin(p)+.15*Math.sin(2*p));
      }
    }
  }else if(glass){
    for(const at of [0,.162]){
      const r=.9+.18*rand();
      for(let i=0;i<hz*.46;i++){
        const t=i/hz,p=tau*t*r;
        data[Math.floor(at*hz)+i]+=(at?.13:.24)*Math.exp(-t*14)*Math.min(1,t*630)*
          (.74*Math.sin(1277*p)+.31*Math.sin(2981*p)+.14*Math.sin(5461*p)+(rand()-.5)*Math.exp(-t*336));
      }
    }
  }else{
    // Foam and air pockets at two different depths along a pontoon edge.
    for(let n=0;n<880;n++){
      const u=rand(),at=Math.floor((u*2.53)*hz),f=126+rand()**2*1540;
      const size=.024+rand()*.107,level=(.004+.048*rand()**5)*Math.sin(Math.PI*u)**2;
      let p=0;
      for(let i=0;i<hz*size;i++){
        const k=i/(size*hz);
        p+=tau*f*(1+.45*k)/hz;
        data[at+i]+=level*Math.min(1,i/26)*Math.exp(-5*k)*(Math.sin(p)+.27*Math.sin(p*1.97));
      }
    }
  }
  samples.set(id,b);return b;
}
export function* warmDistricts(ctx){
  for(const id of ['bird1','bird2','cup','lap1','lap2']){print(ctx,id);yield}
}
export function districtBeds(ctx,bus,noise,speech){
  const random=rng(36171);
  function loop(out,buf,rate,hz,q){
    const channel=gain(ctx,out,0),tone=filter(ctx,channel,'bandpass',hz,q);
    const loop=source(ctx,tone,buf,rate,true);loop.start(0,random()*buf.duration);
    return {level:channel.gain,freq:tone.frequency};
  }
  const garden=loop(pan(ctx,bus,-.31),texture(ctx,'leaves'),.78,2860,.64);
  const east=pan(ctx,speech,0),table=loop(east,texture(ctx,'walla'),.94,990,.55);
  const farTable=loop(pan(ctx,speech,.46),texture(ctx,'walla'),1.15,435,.91);
  const duct=loop(pan(ctx,bus,-.51),noise.pink,.92,185,2.84);
  const whistle=loop(pan(ctx,bus,.48),noise.pink,1.32,690,5.23);
  const wake=loop(bus,noise.pink,.714,770,.84);
  const hum=gain(ctx,bus,0);
  for(const [freq,level,side] of [[86.5,.52,-.7],[129.75,.268,.09],[130.3,.24,.65],[259.5,.136,-.14]]){
    const osc=ctx.createOscillator();osc.frequency.value=freq;
    osc.connect(gain(ctx,pan(ctx,hum,side),level));osc.start();
  }
  let bird=0,plate=0,lap=0,side=1;
  function emit(name,time,level,offset,pitch){
    source(ctx,gain(ctx,pan(ctx,bus,offset),level),print(ctx,name),pitch).start(time);
  }
  function update(g,s,t){
    const day=1-s.night,dry=1-.75*s.rain;
    const cafe=s.heritage?clamp((32-s.cafeDist)/26)*clamp(1-(g.camera.position.y-6)/21):0;
    const breeze=.46+.28*Math.cos(.407*t)+.23*Math.sin(1.47*t);
    const close=s.cafe,axis=g.camera.matrixWorld.elements,p=g.camera.position;
    if(close)ramp(east.pan,clamp(((close.x-p.x)*axis[0]+(close.z-p.z)*axis[2])/Math.max(5,s.cafeDist),-.84,.84),t,.31);
    const set=(param,v,decay=.62)=>ramp(param,v,t,decay);
    set(table.level,cafe*(.39+.155*breeze));
    set(farTable.level,cafe*.215);
    if(cafe>.27&&t>plate){
      emit('cup',t+.09,.18*cafe,random()-.5,.78+random()*.49);
      plate=t+3.69+random()*5.04;
    }
    set(garden.level,s.garden*(.081+.16*breeze));
    if(s.garden>.18&&t>bird){
      const pitch=.81+random()*.37,a=random()*.8;
      emit('bird1',t+.28,.089*day*dry*s.garden,a,pitch);
      emit('bird2',t+1.59+random(),.055*day*dry*s.garden,-.85*a,pitch*.85);
      bird=t+4.3+random()*7;
    }
    set(hum.gain,s.spireWind*(.029+.013*breeze),.64);
    set(duct.level,s.spireWind*(.39+.29*breeze));
    set(whistle.level,s.spireWind*(.071+.169*breeze));
    set(whistle.freq,559+256*breeze+18*Math.sin(t*2),.3);
    set(wake.level,s.waterfront*(.24+.19*Math.sin(1.49*t)),.34);
    if(s.waterfront>.05&&t>lap){
      side=-side;
      emit(side<0?'lap1':'lap2',t+.1,s.waterfront*(.51+.48*random()),side*(.33+.47*random()),.75+.41*random());
      lap=t+1.03+random()*1.28;
    }
    s.cafeLevel=cafe;
  }
  return {update};
}