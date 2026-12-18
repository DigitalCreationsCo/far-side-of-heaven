import {buffer,clamp,filter,gain,pan,ramp,rng,source,tau} from './dsp.js';
import {say,voicePrint,headlineVoice} from './vocal.js';

// Bearing frequency, rotor speed, number of blades, turbulence, ceiling.
// Integer partials let the phase-coherent rotors run indefinitely.
const profiles={
  skimmer:[63,49,11,.74,86],family_pod:[52,41,8,.48,58],cruiser:[42,31,13,.42,83],
  air_taxi:[59,40,9,.61,62],hauler:[33,24,7,1,49],air_bus:[37,26,6,.89,54],
  medevac:[70,44,8,.71,88],interceptor:[77,57,13,.91,105],hover_pod:[58,33,5,.58,28],
  bike:[92,64,9,.79,82],courier:[108,71,5,.88,48],observer:[95,58,6,.82,38],
  heavy_lift:[49,35,8,.98,44],maglev:[39,35,14,1,97]
};
const cache=new Map();
export const isFlyer=type=>Object.hasOwn(profiles,type);
const sin=x=>Math.sin(x*tau);
function print(ctx,key){
  if(cache.has(key))return cache.get(key);
  let value;
  if(key==='murmuration'){
    const rng0=rng(947);const voices=Array.from({length:11},()=>[66+Math.floor(rng0()*89),1+Math.floor(rng0()*7),rng0(),rng0()]);
    value=buffer(ctx,3,(t,i,ch)=>{
      let sum=0;
      for(const [f,n,b,k] of voices){
        const p=f*t+.53*sin(n*t/3+b)+ch*k;
        const loud=.52+.48*sin(b+n*t/3+ch*.14);
        sum+=loud*(sin(p)+.32*sin(4*p)+.14*sin(8*p));
      }
      return sum*.084;
    },2,16000);
  }else{
    const [field,shaft,count]=profiles[key];
    value=buffer(ctx,1,(t)=>{
      const p=field*t+.028*sin(3*t),bearing=shaft*t+.034*sin(5*t);
      const warp=sin(bearing)*.12;
      const blades=sin(count*bearing+warp)+.48*sin(2*count*bearing)+.4*sin((count+1)*bearing);
      return .34*sin(p)+.16*sin(2*p)+.105*sin(3*p+.07*sin(7*t))+
        .082*sin(2*p+t)+.11*sin(bearing)+.046*blades*(.73+.27*sin(3*t));
    },1,24000);
  }
  cache.set(key,value);return value;
}
export function* warmField(ctx){
  for(const name of [...Object.keys(profiles),'murmuration']){print(ctx,name);yield}
}
function continuous(ctx,bus,buffer0,rate,t){
  const level=gain(ctx,bus,0),s=source(ctx,level,buffer0,rate,true);s.start(t);
  return {s,level:level.gain,set(volume,pitch,time,lag=.051){
    ramp(level.gain,volume,time,lag);if(pitch)ramp(s.playbackRate,pitch,time,lag);
  },stop(time){ramp(level.gain,0,time,.034);s.stop(time+.18)}};
}
export function flyer(ctx,bus,noise,kind,detail,t=ctx.currentTime){
  const [,shaft,blades,rough,limit]=profiles[kind]||profiles.family_pod;
  const sample=print(ctx,isFlyer(kind)?kind:'family_pod');
  const main=continuous(ctx,bus,sample,1,t);
  const right=detail&&continuous(ctx,pan(ctx,bus,.36),sample,.991,t);
  const throat=filter(ctx,bus,'bandpass',shaft*blades,2);
  const wash=continuous(ctx,throat,noise.pink,1,t);
  const wind=detail&&continuous(ctx,filter(ctx,bus,'highpass',900),noise.white,.9,t);
  return {
    update(v,time,ratio=1,level=1){
      const f=v.flight,speed=clamp(Math.abs(v.speed||0)/limit),lift=clamp(Math.abs(f?.verticalSpeed||0)/13);
      const thrust=clamp(f?.thrust??v.controls?.throttle??speed);
      const load=.26+.55*thrust+.3*lift;
      const running=v.engineRunning===false||v.destroyed?0:level;
      const pitch=ratio*(.87+.41*speed+.23*load);
      main.set(running*(.154+.119*load+.047*speed),pitch,time);
      right&&right.set(running*(.045+.054*load),pitch*(.99+.016*lift+.002*sin(time*.24)),time);
      ramp(throat.frequency,shaft*blades*(1.13+load+.71*speed)*ratio,time,.065);
      wash.set(running*rough*(.13+.31*load+.25*speed),ratio*(.92+.36*load),time);
      wind&&wind.set(running*(.007+.042*speed**2+.017*lift),.87+.19*speed,time);
    },
    stop(time=ctx.currentTime){for(const a of [main,right,wash,wind])if(a)a.stop(time)}
  };
}

// The pulse is local: each point hears it as the same 500 m/s wavefront
// crosses the material there. Read the phase directly after any pause.
export function futureWorld(g,ctx,b,air,noise,cue,stats){
  const wind=continuous(ctx,filter(ctx,air,'bandpass',1870,.48),noise.white,.77,0);
  const high=continuous(ctx,filter(ctx,air,'lowpass',560,.61),noise.pink,1.38,0);
  const flocks=continuous(ctx,air,print(ctx,'murmuration'),.83,0);
  const rail=pan(ctx,air,0),railAir=filter(ctx,rail,'lowpass',6000),railMotor=flyer(ctx,railAir,noise,'maglev',true);
  const coast=gain(ctx,air);
  let speech=null,profile={};
  // The same wave that crosses the street glass moves these two partials.
  // Keep the fundamental audible beyond the district around the Core.
  const pressure=gain(ctx,b.ambience,0);
  for(const [hz,level] of [[36.7,.112],[73.4,.036],[110.1,.012]]){
    const source=ctx.createOscillator();
    source.frequency.value=hz;source.connect(gain(ctx,pressure,level));source.start();
  }
  let oldPhase=0,lastPulse=-10,railDistance=Infinity,nearby=null,prior=0,lastDing=-10;
  const ear=g.camera.position;
  const distance=p=>Math.hypot(ear.x-p.x,ear.y-p.y,ear.z-p.z);
  const phaseAt=(t,local=true)=>{
    const p=g.uniforms?.uMeridianPulse?.value;
    const d=Math.hypot(ear.x-(p?.x??108),ear.z-(p?.z??583));
    return ((p?.w??((g.uniforms?.uTime?.value??t)/8)%1)+1-(local?d/4000:0))%1;
  };
  g.events.on('meridian:proclamation',e=>{
    const t=ctx.currentTime;
    if(t-lastDing>.5)cue(gain(ctx,b.ui,.62),'accord',t,1);
    if(speech)ramp(speech.gain,0,t,.022);
    const id=e.local?9:headlineVoice(e.id);
    const length=voicePrint(ctx,id).duration;
    const near=profile.reflector,m=g.camera.matrixWorld.elements;
    const d=clamp(profile.wallMeters??26,5,65);
    const side=near?clamp(((near.x-ear.x)*m[0]+(near.z-ear.z)*m[2])/(Math.hypot(near.x-ear.x,near.z-ear.z)||1),-.68,.68):-.28;
    const facing=profile.space==='canyon'||profile.space==='skybridge';
    const local=e.local||profile.inside;
    speech=gain(ctx,null);
    speech.connect(pan(ctx,b.dialogue,local?0:.47*side));
    if(!e.local){
      // Split direct speech and wall returns before the dialogue fader.
      // No echo leaks into SFX when the listener mutes dialogue.
      const reflections=filter(ctx,null,'highpass',260);
      speech.connect(reflections);
      for(const [lag,az,level,hz] of [[.021,-side,.29,4900],[.096,.85,.22,3200],[.177,-.88,.153,2750],[.308,.31,.086,1760],[.466,-.48,.044,1360]]){
        const tap=ctx.createDelay(1);
        tap.delayTime.value=lag+1.4*d/343;
        reflections.connect(tap).connect(filter(ctx,gain(ctx,pan(ctx,b.dialogue,az),level*(local?.27:facing?1.18:.72)),'lowpass',hz));
      }
    }
    const bed=b.radioBed?.gain;
    if(bed){
      bed.cancelScheduledValues(t);ramp(bed,.61,t,.093);ramp(bed,1,t+.42+length,.32);
    }
    stats.pa={id:e.id??null,text:e.text,time:t,seconds:length,firstReflection:.021+1.4*d/343,side};
    lastDing=t;say(ctx,filter(ctx,speech,'lowpass',local?8500:5370),id,t+.36,local?.367:.392);
  });
  g.events.on('compliance:changed',e=>{
    if(e.level>(e.previous??0)){lastDing=ctx.currentTime;cue(b.ui,'vigil',lastDing,1+e.level*.055)}
  });
  g.events.on('hack:complete',()=>cue(b.ui,'accord',ctx.currentTime,1.39));
  let chime=0;
  function update(t,scene){
    profile=scene;
    const height=clamp((ear.y-10)/82),v=g.player?.vehicle;
    const cruise=clamp((v?.speed||0)/74),phase=phaseAt(t);
    const seconds=8*(phase>.91?phase-1:phase);
    const swell=seconds<0?Math.exp(seconds*4.1):Math.exp(-seconds*1.03);
    ramp(pressure.gain,swell*(.77+.23*(scene.spireWind||0)),t,.058);
    stats.pulseLevel=swell;
    if(phase<oldPhase-.65&&t-lastPulse>4.2){
      const d=Math.hypot(ear.x-108,ear.z-583);
      cue(gain(ctx,b.ambience,.88*(1-.33*(scene.suburb||0))/(1+d/840)),'core',t,1);lastPulse=t;
      stats.pulse=t;
    }
    oldPhase=phase;
    const heritage=g.city?.isHeritage?.(ear.x,ear.z)??(scene.keyBeach>.5);
    if(heritage&&height<.3&&t>=chime){
      cue(gain(ctx,coast,.077),'ceramic',t+.18,1-.05*Math.sin(t));
      chime=t+14+5*Math.sin(t);
    }
    const sky=height*(.57+.43*cruise);
    wind.set(.128*sky,.83+.27*cruise,t,.28);
    high.set(.44*sky*(.88+.12*Math.cos(t)),.86+.12*cruise,t,.45);
    const cloud=g.gameplay?.activities?.flock?.position||g.gameplay?.air?.target;
    const focus=cloud&&Number.isFinite(cloud.x)?distance(cloud):Infinity;
    const swarm=Math.max(.14*height,.12*(scene.urban||0),clamp(1-focus/205),clamp(1-Math.hypot(ear.x-108,ear.z-583)/350));
    flocks.set(.122*swarm*(heritage?.36:1),.92+.17*Math.sin(t*.49)+.24*cruise,t,.18);
    let d=Infinity,train;
    for(const a of g.vehicles?.trains||[]){
      if(!a.position)continue;
      const q=distance(a.position);if(q<d){d=q;train=a}
    }
    if(train&&d<380){
      const pos=train.position,m=g.camera.matrixWorld.elements;
      ramp(rail.pan,clamp(((pos.x-ear.x)*m[0]+(pos.z-ear.z)*m[2])/(d||1),-.93,.93),t);
      const rel=train===nearby&&t-prior>.004?clamp((railDistance-d)/(t-prior),-108,108):0;
      ramp(railAir.frequency,Math.max(1050,13600/(1+d*d*.00071)),t,.082);
      railMotor.update(train,t,343/(343-rel),Math.min(1.3,18/(d+1)));
      if(train!==nearby||d<76&&railDistance>=76)cue(gain(ctx,railAir,Math.min(1,67/(d+1))*.4),'maglev',t,343/(343-rel));
    }else if(nearby)railMotor.update({},t,1,0);
    railDistance=d;nearby=d<380?train:null;prior=t;
    stats.rail=nearby?Math.round(d):null;stats.swarm=swarm;stats.sky=sky;
  }
  return update;
}
