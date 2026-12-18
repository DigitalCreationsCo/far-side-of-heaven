import {clamp,filter,gain,ramp,rng,source,tau} from './dsp.js';

// Twenty crank revolutions per loop. A short pressure pulse and damped pipe
// reflections per firing, with unequal cylinders and a separate intake layer.
const profiles={
  compact:[4,119,.11,.08],sedan:[6,103,.078,.12],sports:[6,159,.06,.21],muscle:[8,71,.23,.27],
  diesel:[6,65,.16,.39],bike:[2,144,.24,.19],marine:[8,92,.08,.24],rotor:[4,44,.06,.55]
};
const classes={compact:'compact',sedan:'sedan',taxi:'sedan',police:'muscle',muscle:'muscle',pickup:'muscle',
  sports:'sports',supercar:'sports',van:'diesel',bus:'diesel',boat_speed:'marine',motorbike:'bike',helicopter:'rotor'};
// Fixed resonances belong to the silencer and airbox. The combustion
// partials move with RPM, passing through these bands on each gear change.
const tuning={
  // shift cut, pitch lag, pipe cutoff at idle, opening, intake, exhaust
  sedan: [.19,.051,285,580,.076,.95],
  sports:[.09,.024,510,1240,.128,.91],
  muscle:[.155,.045,250,785,.093,1.16],
  diesel:[.31,.072,340,690,.116,1.05],
  bike:  [.067,.019,540,1040,.097,.94]
};
const firing={
  // Accents and offsets are indexed in firing order, every two revolutions.
  muscle:[[1,.4,1.13,1.15,.51,1,.49,.51],[0,.064,.105,0,.062,0,.11,.087]],
  diesel:[[1,.77,.96,1.05,.83,.9],[0,.046,0,.083,.042,0]],
  bike:[[1,.72],[0,-.25]]
};
function printMotor(ctx,id,intake) {
  const [count,formant,irregular,grind]=profiles[id];
  const rate=24000,len=rate*.8,buf=ctx.createBuffer(1,len,rate),data=buf.getChannelData(0);
  const rnd=rng(intake?43832:102478),pitch=intake?formant*3.8:formant;
  const cylinders=Array.from({length:count},(_,j)=>1+irregular*(rnd()-.5+(j%2?1:-1)));
  for(let i=0;i<count*10;i++){
    const offsets=firing[id],jitter=irregular*(rnd()-.5)*(offsets ? .4 : 1);
    const off=Math.round(len*(i+jitter+(offsets?.[1][i%count]||0))/(count*10));
    const amplitude=cylinders[i%count]*(.96+.08*rnd())*(offsets?.[0][i%count]||1);
    const f=pitch*(.97+.06*rnd());
    let noise=0;
    for(let j=0;j<rate*.076;j++){
      const t=j/rate,a=tau*f*t;
      noise+=.51*(rnd()*2-1-noise);
      const body=Math.sin(a+.27*Math.sin(a*1.5))+.5*Math.sin(a*1.97)+.21*Math.sin(a*3.09);
      let transient=(noise*grind*4+Math.sin(a*5.15)*grind)*Math.exp(-t*410);
      if(id==='diesel')transient+=(noise*2.8+Math.sin(t*8632)*.8)*Math.exp(-t*270);
      if(id==='bike')transient+=.38*Math.sin(2.9*a)*Math.exp(-t*265);
      data[(off+j+len)%len]+=amplitude*(body*Math.exp(-t*(intake?206:85))+transient)*Math.min(1,t*1600);
    }
  }
  let rms=0;
  for(let i=0;i<len;i++){
    const phase=tau*i/len;
    if(!intake){
      const firingPhase=10*count*phase+.22*Math.sin(10*phase);
      if(id==='muscle')data[i]+=.73*Math.sin(20*phase)+.57*Math.sin(40*phase)+.19*Math.sin(firingPhase);
      else if(id==='bike')data[i]+=.55*Math.sin(10*phase)+.4*Math.sin(30*phase);
      else data[i]+=.24*Math.sin(20*phase)+.56*Math.sin(firingPhase);
    }
    data[i]=Math.tanh(data[i]);rms+=data[i]**2;
  }
  const level=.35/Math.sqrt(rms/len);
  for(let i=0;i<len;i++)data[i]*=level;
  return buf;
}

const bank=new Map();
function sample(ctx,id,intake) {
  const key=id+intake;
  if(!bank.has(key))bank.set(key,printMotor(ctx,id,intake));
  return bank.get(key);
}
export function* warmMotors(ctx) {
  for(const id of Object.keys(profiles)){
    sample(ctx,id,false);yield;
    sample(ctx,id,true);yield;
  }
}
export function motors(ctx,noise,cue){
  return function create(bus,type='sedan',near=true,t=ctx.currentTime,echo) {
    const id=classes[type]||'sedan',sport=id==='sports'||id==='bike';
    const [cutTime,lag,idleCut,openCut,intakeGain,pipeGain]=tuning[id]||[.132,.039,365,810,.105,1];
    const sources=[];
    const out=gain(ctx,bus,0);ramp(out.gain,1,t,.072);
    function layer(buf,freq,q,filterType='lowpass',port=out) {
      const v=gain(ctx,port,0),f=filter(ctx,v,filterType,freq,q);
      const s=source(ctx,f,buf,1,true);
      s.start(t);sources.push(s);
      return {level:v.gain,pitch:s.playbackRate,cut:f.frequency};
    }
    function whistle(f,type='sine',reflect=false) {
      const v=gain(ctx,out,0),s=ctx.createOscillator();
      s.frequency.value=f;s.type=type;s.connect(v);if(reflect&&echo)v.connect(echo);s.start(t);sources.push(s);
      return {level:v.gain,pitch:s.frequency};
    }
    const pipe=near&&tuning[id]?filter(ctx,out,'peaking',({sedan:235,sports:820,muscle:164,diesel:121,bike:1260})[id],1.6):out;
    if(pipe!==out)pipe.gain.value=id==='muscle'?4:2.4;
    const exhaust=layer(sample(ctx,id,false),600,.73,'lowpass',pipe);
    const intake=near&&layer(sample(ctx,id,true),1420,.74);
    const rush=near&&layer(noise.pink,560,1.3,'bandpass');
    const road=near&&layer(noise.pink,810,.82,'bandpass');
    const skid=near&&layer(noise.white,1400,5,'bandpass');
    const whine=near&&sport&&whistle(380,'triangle');
    let lastGear=0,lastLoad=0,shift=-2,slap=-2,pop=-2,down=false,airBrake=false,horns,siren;
    function update(v,time,doppler=1,level=1,surface='road',wet=0) {
      const on=v.engineRunning!==false && !v.destroyed,controls=v.controls||{};
      const speed=Math.abs(v.speed||0),load=clamp(controls.throttle??v.throttle??0);
      const rpm=Math.max(650,v.rpm||800),gear=v.gear||1;
      if(near&&on&&gear!==lastGear&&lastGear>0&&gear>0&&speed>3){
        down=gear<lastGear;
        shift=time;
        if(!down&&load>.78&&id==='sports')cue(out,'compressor',time,1.08);
        else if(!down&&id==='diesel')cue(out,'clutch',time,.77);
      }
      if(near&&on&&type==='bus'){
        if(controls.brake>.3&&speed>3)airBrake=true;
        if(airBrake&&(speed<.3||controls.brake<.05)){
          cue(out,'air_release',time);airBrake=false;
        }
      }
      if(near && on && (sport||id==='muscle') && lastLoad>.68 && load<.24 && rpm>3700 && time-pop>.6){
        cue(out,'backfire',time+.047,id==='muscle' ? .67 : id==='bike' ? 1.31 : .98);pop=time;
      }
      lastGear=gear;lastLoad=load;
      const phase=clamp((time-shift)/cutTime),dip=phase*phase*(3-2*phase);
      const blip=down?Math.sin(Math.PI*phase)*(sport ? .62 : .36):0;
      const pull=Math.max(load*dip,blip);
      const clutch=down?1+.098*blip:1-(sport ? .12 : .077)*(1-dip);
      const rev=(id==='rotor'?1.02:rpm/1500)*clutch*doppler*(1+.006*Math.sin(41*time)+.005*Math.sin(23*time));
      const amp=on?level:0;
      ramp(exhaust.pitch,rev,time,lag);
      ramp(exhaust.cut,Math.min(4600,idleCut+rpm*(id==='muscle' ? .113 : .206)+pull*openCut),time);
      ramp(exhaust.level,(.105+.183*pull+clamp(speed/28)*.042)*amp*pipeGain,time,lag*1.14);
      if(near) {
        ramp(intake.pitch,rev*1.002,time,lag*.92);
        ramp(intake.level,(.025+intakeGain*pull)*amp,time,lag);
        ramp(intake.cut,770+rpm*.38,time);
        ramp(rush.cut,224+rpm*.14,time,.068);
        ramp(rush.level,(.04+pull*(sport ? .54 : .39))*amp,time,.074);
        if(whine){
          ramp(whine.level,clamp((rpm-2750)/4700)*pull*.044*amp,time,.093);
          ramp(whine.pitch,id==='bike'?170+rev*425:306+rev*331,time,.084);
        }
        let slip=v.slip||0;
        if(v.wheels)for(const w of v.wheels)if(w.grounded!==false)slip=Math.max(slip,w.slip||0);
        const soft=surface==='grass'||surface==='sand',bridge=surface==='bridge'||surface==='metal';
        const roll=clamp(speed/32),spray=clamp(wet)*roll;
        ramp(skid.level,(clamp((slip-.21)*1.37)*clamp(speed/7)*(soft?.19:.64)+.19*spray)*level,time,.055);
        ramp(skid.cut,(soft?700:1290)+speed*17+Math.sin(time*61)*132+spray*1290,time);
        const joints=bridge?1+.38*Math.sin(time*speed*.79):1;
        ramp(road.level,(roll*(id==='marine'?.63:soft?.54:bridge?.424:.32)*joints+.26*spray)*level,time,.12);
        ramp(road.cut,(soft?174:bridge?623:330)+speed*(soft?10:19)+spray*940,time,.15);
        if(id==='marine'&&speed>5&&time-slap>.58+.18*Math.sin(time*8)){cue(out,'hull',time,.8+.2*Math.sin(time*13));slap=time}
      }
      if(controls.horn&&!horns)horns=[whistle(392,'triangle'),whistle(493,'sawtooth')];
      if(horns)horns.forEach((o,i)=>ramp(o.level,controls.horn?(i?.064:.127)*level:0,time,.023));
      if(v.lights?.siren&&!siren)siren=[whistle(716,'triangle',true),whistle(1432,'sine',true)];
      if(siren){
        const mode=Math.floor(time/6)%3;
        const f=mode===2?(time%.92<.46?755:943):895-Math.cos(time*tau/(mode===0?2.15:.365))*265;
        for(let i=0;i<2;i++){
          ramp(siren[i].level,v.lights?.siren?(i?.068:.215)*level:0,time,.04);
          ramp(siren[i].pitch,f*doppler*(i+1),time,.034);
        }
      }
    }
    return {update,stop(time=ctx.currentTime){ramp(out.gain,0,time,.037);for(const s of sources)s.stop(time+.24)}};
  };
}
