import {clamp,filter,gain,pan,ramp,rng,source} from './dsp.js';

// Flight pressure front, moving street slabs and the sky projection. Times
// use the Web Audio clock, including the wave's free-space travel time.
export function civicSounds(ctx,out,air,noise){
  function shape(p,t,points){
    for(let i=0;i<points.length;i+=2){
      const when=t+points[i];
      if(!i)p.setValueAtTime(points[i+1],when);
      else p.linearRampToValueAtTime(points[i+1],when);
    }
    return t+points.at(-2);
  }
  function tone(bus,t,freq,amp,wave='sine'){
    const stage=gain(ctx,bus,0),o=ctx.createOscillator();
    o.type=wave;shape(o.frequency,t,freq);o.connect(stage);
    const end=shape(stage.gain,t,amp);
    o.start(t);o.stop(end+.04);return o;
  }
  function rush(bus,t,kind,q,freq,amp,key='pink',rate=1,offset=0){
    const stage=gain(ctx,bus,0),f=filter(ctx,stage,kind,freq[1],q);
    const n=source(ctx,f,noise[key],rate,true);
    shape(f.frequency,t,freq);
    const end=shape(stage.gain,t,amp);
    n.start(t,offset);n.stop(end+.035);
    return stage;
  }
  function tremor(param,t,hz,depth,span){
    const o=ctx.createOscillator();o.frequency.value=hz;
    o.connect(gain(ctx,param,depth));o.start(t);o.stop(t+span);
  }
  let sparks;
  function crackle(){
    if(sparks)return sparks;
    const rate=16000,random=rng(91761);
    sparks=ctx.createBuffer(1,rate*3,rate);
    const data=sparks.getChannelData(0);
    for(let i=0;i<226;i++){
      const start=Math.floor(random()*(data.length-360)),v=.12+random()**4*.83;
      const decay=.84+.145*random();let a=v;
      for(let k=0;k<320&&a>.001;k++){
        data[start+k]+=a*(random()-.5);a*=decay;
      }
    }
    return sparks;
  }
  function horizon(t,meters,bearing,level){
    const dist=Math.max(0,meters),delay=dist/343;
    const spatial=pan(ctx,out,clamp(bearing,-.88,.88));
    const energy=gain(ctx,spatial,level/(1+dist/323)**.93);
    const bus=filter(ctx,energy,'lowpass',Math.max(560,15500/(1+dist*.009)),.66);
    return {bus,start:t+delay,delay};
  }
  function deluge(t,d=0,bearing=0){
    const {bus,start}=horizon(t,d,bearing,1);
    rush(bus,start,'bandpass',.58,[0,3640,.46,2100,2.7,730,5.5,320],
      [0,0,.048,.24,.36,.36,1.49,.21,2.98,.106,5.5,0],'white',1.22);
    rush(bus,start+.071,'bandpass',.45,[0,240,.47,620,1.25,770,3.56,182],
      [0,0,.28,.59,1.2,.4,3.63,0],'pink',1.17,2);
    for(const side of [-1,1]){
      const spread=pan(ctx,bus,.57*side);
      rush(spread,start+.12+.1*side,'highpass',.77,[0,8060,1.14,2940,4.1,4470],
        [0,0,.077,.103,.61,.138,1.72,.055,4.3,0],'white',.77+.08*side,2.5+side);
    }
  }
  function launch(t,d=0,bearing=0,water=true){
    const {bus,start:a,delay}=horizon(t,d,bearing,1);
    if(water)deluge(t,d,bearing);
    // The compressor bark precedes the sustained plume. Pressure pulses
    // and turbulent midrange decay at different rates as the ship climbs.
    tone(bus,a,[0,88,.113,41,.73,32,1.3,29],[0,0,.035,.4,.275,.26,1.4,0]);
    // Separate pressure snaps from the broad roar, especially during lift.
    const random=rng(6257);
    for(let i=0;i<14;i++){
      const time=a+.49+i*.324+random()*.27;
      const edge=pan(ctx,bus,random()*.74-.37);
      rush(edge,time,'bandpass',1.21,[0,2950,.018,841,.091,280],
        [0,0,.002,.45+random()*.39,.028,.12,.091,0],'white',.94,random()*3);
      tone(edge,time,[0,160,.046,54],[0,0,.003,.12,.106,0]);
    }
    const body=filter(ctx,bus,'highpass',29,.59);
    const pulsar=gain(ctx,body,1);
    rush(pulsar,a,'lowpass',1.23,[0,68,.7,122,2.79,182,6.1,102,13.3,42],
      [0,0,.081,1.18,.55,.96,1.7,1.36,3.5,1.14,5.27,.88,9.3,.32,14.8,0],'pink',.69,1.17);

    tremor(pulsar.gain,a,11.7,.18,14.9);tremor(pulsar.gain,a,6.16,.16,14.9);
    rush(body,a+.157,'bandpass',.61,[0,262,.9,479,2.2,302,6.17,180,11.4,108],
      [0,0,.34,.52,1.36,.76,3.1,.53,6.09,.37,12.57,0],'pink',.94,3.98);
    for(const s of [-1,1]){
      const edge=pan(ctx,bus,s*.39);
      tone(edge,a,[0,54+s,.56,41+s*.37,1.47,46+s*.6,4.12,44,11,31],
        [0,0,.47,.089,2.49,.081,4.29,.06,10.3,0]);
      const f=filter(ctx,edge,'lowpass',5738,.71),v=gain(ctx,f,0);
      shape(f.frequency,a,[0,3610,1.93,5970,7.45,1450,10,370]);
      shape(v.gain,a,[0,0,.1,.51,1.47,.82,3,.55,5.7,.35,10.83,0]);
      const n=source(ctx,v,crackle(),1+s*.127,true);
      n.playbackRate.linearRampToValueAtTime(.55+s*.072,a+10.8);
      n.start(a,.93+s*.72);n.stop(a+10.87);
    }
    return delay;
  }
  function slab(t,d=0,bearing=0,up=true,bank=-1){
    if(d>240)return;
    // Each bank travels across the road in the reverse order to its twin.
    // The hydraulic motor holds until the last head hits its detent.
    const speed=up?.459:.87,first=.036+.067*bank;
    const offset=bank<0?0:(up?first:1-first-.395-7*.071)/speed;
    const span=bank<0?(up?.794:1.053):(.395+7*.071)/speed;
    const a=t+d/343+offset,lock=a+span;
    const bus=filter(ctx,gain(ctx,pan(ctx,out,clamp(bearing,-.8,.8)),1/(1+d/24)),
      'lowpass',13600/(1+.018*d),.68);
    if(bank>=0){
      const width=Math.min(.64,5.6/Math.max(1,d));
      for(let i=0;i<8;i++){
        const start=a+i*.071/speed,stop=start+.395/speed;
        const x=(i/3.5-1)*(bank===0?1:-1)*(up?1:-1);
        const tap=pan(ctx,bus,width*x);
        tone(tap,start,[0,172+i*17,.048,92,.13,59],[0,0,.005,.061,.07,.024,.16,0]);
        rush(tap,stop,'bandpass',1.4,[0,1810+117*i,.085,473],
          [0,0,.004,.124,.083,0],'white',.94+.035*i,i*.269);
        if(i<7)tone(tap,stop,[0,87+.8*i,.117,47],[0,0,.014,.103,.174,0]);
      }
    }
    tone(bus,a,[0,101,.082,43,.24,36],[0,0,.009,.33,.076,.26,.41,0]);
    rush(bus,a,'bandpass',.54,[0,2709,.13,989,span,470],[0,0,.024,.31,.14,.15,span,.047,span+.18,0],'white');
    rush(bus,a+.06,'bandpass',1.97,up?[0,53,.39,137,span,84]:[0,164,.65,81,span,52],
      [0,0,.063,.66,span*.8,.55,span,0],'pink',.8,1.3);
    for(const [pitch,v] of [[1,.115],[2.04,.069],[4.01,.027],[7.015,.011]]){
      const o=tone(bus,a,up?[0,44*pitch,span*.66,82*pitch,span,61*pitch]:[0,81*pitch,span*.68,52*pitch,span,38*pitch],
        [0,0,.15,v,span*.77,v,span+.018,0]);
      tremor(o.detune,a,15.37,14,span);
    }
    for(let i=0;i<3;i++){
      const at=lock-.043+i*.042;
      rush(bus,at,'bandpass',.69,[0,1750,.07,378],[0,0,.004,.33,.062,0],'pink',1.1+i*.12,i*.4);
      tone(bus,at,[0,315+i*140,.08,178+i*112],[0,0,.004,.047,.22,0]);
    }
    rush(bus,lock+.038,'bandpass',1.61,[0,3190,.24,1270,.59,738],
      [0,0,.018,up?.089:.21,.141,.098,.54,0],'white',1.07,2.1);
    tone(bus,lock,[0,79,.053,45,.53,33],[0,0,.018,.39,.19,.14,.72,0]);
    rush(bus,lock,'lowpass',.9,[0,478,.75,59],[0,0,.013,.66,.19,.4,1.13,0]);
  }
  // A held open fifth with an unresolved added second. Staggered formants
  // give the projected voice breadth without synthesized spoken words.
  function chorus(t,amplitude=1){
    const layer=gain(ctx,air,0),all=[];
    const voices=[[36.71,.12,0],[73.42,.085,-.23],[109.99,.071,.33],[146.83,.049,-.66],[164.81,.039,.61],[220,.029,.04]];
    for(const [i,[hz,v,side]] of voices.entries()){
      const real=new Float32Array(28),imag=new Float32Array(28);
      for(let j=1;j<28;j++){
        const form=(center,w)=>Math.exp(-(((j*hz-center)/w)**2));
        imag[j]=j===1?1:i===0?0:(.43*form(530+i*30,153)+.26*form(1034,181)+.085*form(2480,344)+.24/j);
      }
      const o=ctx.createOscillator(),lfo=ctx.createOscillator(),breath=ctx.createOscillator();
      o.setPeriodicWave(ctx.createPeriodicWave(real,imag));
      const part=gain(ctx,pan(ctx,layer,side),v);
      lfo.frequency.value=.14+i*.024;breath.frequency.value=.28+i*.029;
      lfo.connect(gain(ctx,o.detune,i?6.5:1));breath.connect(gain(ctx,part.gain,v*.19));
      o.frequency.setValueAtTime(hz*(i===4?.92:.989),t);
      o.frequency.exponentialRampToValueAtTime(hz,t+1.5+i*.23);
      const vowel=filter(ctx,part,'peaking',470+i*42,2.75);
      vowel.gain.value=i<2?1:5.7;
      const morph=ctx.createOscillator();morph.frequency.value=.102+i*.009;
      morph.connect(gain(ctx,vowel.frequency,155));
      o.connect(vowel);
      for(const k of [lfo,breath,morph,o]){k.start(t+i*.121);all.push(k)}
    }
    ramp(layer.gain,amplitude,t,.83);
    let stopped=false;
    return end=>{
      if(stopped)return;stopped=true;
      ramp(layer.gain,0,end,.59);
      for(const k of all)k.stop(Math.max(end+4,t+.75));
    };
  }
  return {launch,deluge,slab,chorus};
}

export function bindCivic(g,ctx,out,air,noise,stats){
  const sounds=civicSounds(ctx,out,air,noise);
  let wet=-Infinity,last=-Infinity,previous=0,descending=false,release=null;
  const camera=g.camera,ear=camera.position;
  function at(p){
    const x=(p.x??p[0])-ear.x,y=(p.y??p[1])-ear.y,z=(p.z??p[2])-ear.z;
    const d=Math.hypot(x,y,z),m=camera.matrixWorld.elements;
    return [d,(m[0]*x+m[1]*y+m[2]*z)/(d||1)];
  }
  g.events.on('port:deluge',({position})=>{
    wet=ctx.currentTime;sounds.deluge(wet,...at(position));
  });
  g.events.on('port:launch',({position})=>{
    const t=ctx.currentTime;if(t-last<.32)return;last=t;
    const [d,s]=at(position);
    stats.launch={time:t,meters:d,delay:sounds.launch(t,d,s,t-wet>8)};
  });
  return t=>{
    const slabs=g.meridian?.walls,h=slabs?.height??0;
    if((h>0&&previous===0)||(h<previous&&!descending)||(h>previous&&descending)){
      descending=h<previous;
      let bank=0;
      for(const w of slabs.walls||[])sounds.slab(t,...at(w.position),!descending,slabs.district?bank++:-1);
      stats.slab=descending?'lowering':'rising';
    }
    previous=h;
    const visible=!!g.characters?.avatar?.sky?.visible;
    if(visible&&!release)release=sounds.chorus(t,.75);
    if(!visible&&release){release(t);release=null}
    stats.chorus=visible;
  };
}
