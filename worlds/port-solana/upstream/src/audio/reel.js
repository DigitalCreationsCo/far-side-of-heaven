// Only the recorder loads this module. Print the acoustic foreground to a
// stereo key first, then drive the music fader from its measured envelope.
// Compressing the master here would also turn down the ignition transient.
export async function score({cuts,launchFrame,lightning}){
  const {mixer,gain,pan,filter,source,ramp}=await import('/src/audio/dsp.js');
  const {channel}=await import('/src/audio/radio.js');
  const {noiseBank,effects}=await import('/src/audio/effects.js');
  const {flyer}=await import('/src/audio/field.js');
  const {ambience}=await import('/src/audio/ambience.js');
  const rate=48000,ctx=new OfflineAudioContext(2,rate*60,rate),b=mixer(ctx);
  const noise=noiseBank(ctx),cue=effects(ctx,noise),bed=ambience(ctx,b.ambience,noise,cue);
  const {civicSounds}=await import('/src/audio/civic.js');
  const city=civicSounds(ctx,b.sfx,b.ambience,noise);
  const start=Object.fromEntries(cuts.map(c=>[c.id,c.start/60]));
  const seal=start.seal+cuts.find(c=>c.id==='seal').trigger/60;
  const depart=launchFrame!=null?launchFrame/60:start.launch+.55;
  const key=new OfflineAudioContext(2,rate*60,rate);
  const keyNoise=noiseBank(key),hit=effects(key,keyNoise),plume=gain(key,key.destination,.7);
  const launch=civicSounds(key,plume,plume,keyNoise);
  const insert=cuts.find(c=>c.source==='trip9c'),bayShot=cuts.find(c=>c.id==='bay');
  const range=(id,i)=>Math.hypot(...cuts.find(c=>c.id===id).lens[i].slice(0,3));
  const launchRange=bayShot?range('launch',0):insert?123:181;
  const arrival=depart+launch.launch(depart,launchRange,-.08);
  const releaseHold=cuts.find(c=>c.id==='launch')?.releaseHold;
  const releaseAt=releaseHold?arrival+releaseHold:null;
  let passage;
  if(bayShot){
    // Close mechanical detail leads the wave from the engine bell. The last
    // camera hears the same launch through almost six seconds of open air.
    const distance=gain(key,key.destination,0);
    const far=civicSounds(key,distance,distance,keyNoise);
    const bayRange=range('bay',1),bayDelay=far.launch(depart,bayRange,.065,false);
    const bayArrival=depart+bayDelay,snap=depart+releaseHold,bayReleaseAt=snap+bayDelay;
    passage={snap,bayRange,bayDelay,bayArrival,bayReleaseAt};
    const contour=(node,points)=>points.forEach(([t,v],i)=>{
      if(i)node.gain.linearRampToValueAtTime(v,t);
      else node.gain.setValueAtTime(v,t);
    });
    // A short bank of staggered, asymmetric catches, then the pad echo.
    const snapBank=(bus,t,farField)=>{
      const limit=filter(key,bus,'lowpass',farField?790:8150,.64);
      for(const [i,[offset,height,hz,side]] of [[0,1,3160,-.19],[.013,.58,1710,.25],
          [.044,.79,2930,.16],[.085,.43,1450,-.4],[.163,.4,830,.39],[.212,.3,580,-.3]].entries()){
        const a=t+offset,lobe=pan(key,limit,farField?.065:side);
        const gate=gain(key,filter(key,lobe,'bandpass',hz,.79),0);
        const src=source(key,gate,keyNoise.white,.97+i*.041,true);
        contour(gate,[[a,0],[a+.001,height],[a+.012,height*.48],[a+.067,0]]);
        src.start(a,1.47+i*.37);src.stop(a+.068);
      }
    };
    snapBank(plume,snap,false);
    snapBank(gain(key,distance,.17),bayReleaseAt,true);
    hit(gain(key,distance,.2),'core',bayReleaseAt,.76);
    contour(plume,[[arrival,.27],[start.launch,.45],[snap,.84],[releaseAt+.26,.91],
      [start.clearance-.09,.68],[start.clearance+.2,.55],[start.bay-.113,.46],[start.bay+.08,0]]);
    contour(distance,[[start.bay-.075,0],[start.bay+.18,1.31],[bayReleaseAt+.06,2.17],
      [start.portal-.32,1.64],[start.portal+.32,0]]);
  }
  if(releaseAt!=null){
    // Releasing the hold-down couples the bass tail to the visible ascent.
    const release=gain(key,key.destination,.36);
    hit(release,'core',releaseAt,.82);
    hit(gain(key,pan(key,key.destination,-.17),.12),'servo',releaseAt-.073,.67);
  }
  let ride=null,thunder=null;
  if(insert){
    // Use the exact 48 kHz stereo slice under the 2:2 live action. Fade
    // inside the edit boundaries so no cabin audio leaks into the flock.
    const live=await fetch('/out/uiaudio/trip9c/live.wav');
    if(!live.ok)throw Error('Live PCM unavailable');
    const pcm=await ctx.decodeAudioData(await live.arrayBuffer());
    if(pcm.sampleRate!==rate||pcm.length!==rate*120||pcm.numberOfChannels!==2)throw Error('Wrong live PCM');
    const t=insert.start/60,d=(insert.end-insert.start)/60,inPoint=insert.sourceFrame/insert.sourceRate;
    const onboard=gain(ctx,b.sfx,0);
    onboard.gain.setValueAtTime(0,t);onboard.gain.linearRampToValueAtTime(1.23,t+.14);
    onboard.gain.setValueAtTime(1.23,t+d-.22);onboard.gain.linearRampToValueAtTime(0,t+d);
    source(ctx,onboard,pcm).start(t,inPoint,d);
    ride={inPoint,duration:d,start:t,frames:Math.round(d*rate)};
  }
  if(lightning){
    thunder=lightning.frame/60+lightning.delay;
    hit(gain(key,key.destination,.65),'thunder',thunder,.94);
  }
  if(!bayShot){
    const clearPad=start.portal??start.aperture;
    plume.gain.setValueAtTime(.7,start.launch+.65);
    plume.gain.linearRampToValueAtTime(.82,arrival+1.1);
    plume.gain.linearRampToValueAtTime(.32,clearPad-.15);
    plume.gain.linearRampToValueAtTime(0,clearPad+.71);
  }
  const pulses=[[.49,.77],[start.skyline+.18,.67],[start.murmuration+.03,.76],[start.aperture+.04,1.25],
    [seal+.72,.69],[start.avatar+.14,1.18],[start.night+.12,.97],[start.title+.32,.88]];
  if(start.portal!=null)pulses.splice(3,0,[start.portal+.22,.86]);
  for(const [t,v] of pulses)hit(gain(key,key.destination,v),'core',t,1);
  const foreground=await key.startRendering();
  source(ctx,b.sfx,foreground).start();
  // RMS detector, 5 ms hops, 20 ms look-ahead, 12/260 ms attack/release.
  const span=rate/200,N=foreground.length/span;
  const left=foreground.getChannelData(0),right=foreground.getChannelData(1);
  const curve=new Float32Array(N+1),peaks=[],depth=[];
  let envelope=0;
  for(let n=0;n<=N;n++){
    let sum=0;
    for(let j=(n+4)*span,end=Math.min(j+span,foreground.length);j<end;j++)sum+=left[j]*left[j]+right[j]*right[j];
    const level=Math.sqrt(sum/(span*2));
    envelope+=(level-envelope)*(1-Math.exp(-.005/(level>envelope?.012:.26)));
    const db=2.85*(1-Math.exp(-Math.max(0,envelope-.015)*9.2));
    curve[n]=10**(-db/20);
    if(n%20===0)depth.push(Math.round(db*100)/100);
  }
  for(const [time,source] of [...pulses.map(([t])=>[t,'Core']),[arrival,'Ignition'],...(passage?[[passage.bayReleaseAt,'Bay']]:[])]){
    const sample=curve.subarray(Math.floor(time*200),Math.floor((time+1.7)*200));
    peaks.push({source,time,duckDb:+(-20*Math.log10(Math.min(...sample))).toFixed(2)});
  }
  const duck=gain(ctx,b.music,1);
  duck.gain.setValueCurveAtTime(curve,0,60);
  const music=gain(ctx,duck,0),band=filter(ctx,music,'lowpass',1120,.61);
  const station=channel(ctx,band,1);
  for(const [t,v,hz] of [[0,.19,820],[1.79,.42,2490],[3.76,.68,5940],
    [start.skyline,.77,9800],[start.spires-.31,.75,13300],[start.spires+.32,ride?.55:.92,ride?7800:15500],
    [start.murmuration,.81,13700],[start.launch-.37,.9,12900],
    ...(start.portal==null?[]:[[start.portal-.25,.82,6900],[start.portal+.18,.65,3950],[start.portal+2.9,.77,8000]]),
    [start.aperture-.15,.83,9700],[start.aperture+.38,.68,6320],
    [start.lattice,.61,3800],[start.river-.24,.74,12700],[start.river+.38,1.02,16100],
    [start.seal-1.82,.69,5600],[start.seal-.07,.86,11100],[seal+.22,1.01,15000],
    [start.avatar-.2,1.02,15600],[start.avatar+.48,.71,5700],
    [start.tide,.63,3800],[start.tide+2.86,.77,8200],
    ...(start.shadow==null?[]:[[start.shadow+.37,.65,3770],[start.shadow+1.86,.94,10500]]),
    [start.night+.23,1.06,16100],[start.title-.46,1.1,16000],
    [start.title+.4,.68,5300],[59.79,.21,1360]]){
    music.gain.linearRampToValueAtTime(v,t);band.frequency.linearRampToValueAtTime(hz,t);
  }
  city.chorus(.11,.4)(2.3);
  if(start.portal!=null)city.chorus(start.portal-.3,.47)(start.aperture+.21);
  city.chorus(start.avatar-.32,.84)(start.tide-.07);
  city.chorus(start.night,.52)(start.title+.21);
  const order=[0,1,2,3,4,5,6,7,8,9,11,12,13,14,40,42,43,44,45,46,32,33,35,48,49,50,60,63];
  order.forEach((bar,i)=>{
    for(let tick=0;tick<16;tick++)station.schedule(bar*16+tick,(i*16+tick)*station.step+.035);
  });
  const at=(name,t,v,shift=1,side=0)=>cue(gain(ctx,pan(ctx,b.sfx,side),v),name,t,shift);
  const wind=gain(ctx,b.ambience,0);
  source(ctx,filter(ctx,wind,'bandpass',1200,.68),noise.white,.94,true).start();
  const windLevel={sunrise:.024,flyby:.099,skyline:.026,spires:.109,murmuration:.077,launch:.03,clearance:.061,bay:.053,portal:.028,shadow:.068,aperture:.04,lattice:.082,river:.101,night:.057};
  for(let i=0;i<300;i++){
    const t=i/5,id=cuts.findLast(c=>c.start/60<=t).id,shore=id==='tide',bay=id==='sunrise'||id==='skyline'||id==='bay',street=['seal','avatar','optics','portal','market','terraces'].includes(id);
    bed.update({future:true,coast:shore?1:bay?.54:0,beachDistance:shore?1:30,water:shore||bay?1:0,city:street?.3:.054,night:t>=(start.market??start.river)?1:0,
      rain:id==='lattice'?.87:id==='market'?.67:0,surface:'road',windSpeed:bay||shore?6:1,crowd:street?.7:0,foliage:street?.66:0,heritage:shore||id==='river'||id==='market'},t);
    ramp(wind.gain,windLevel[id]??.002,t,.29);
  }
  function pass(kind,center,speed,distScale,side){
    const t0=center-2.65,point=pan(ctx,gain(ctx,b.sfx,1.38),-side),engine=flyer(ctx,point,noise,kind,true,t0);
    for(let i=0;i<=120;i++){
      const x=i/20-2.65,t=center+x,d=Math.hypot(x*speed,distScale),bearing=x*speed/d;
      point.pan.setTargetAtTime(side*bearing,t,.018);
      engine.update({speed,flight:{thrust:.83,verticalSpeed:1}},t,343/(343+speed*bearing),Math.min(1,8/d)*Math.min(1,i/12,(120-i)/12));
    }
    engine.stop(t0+6);
  }
  at('accord',.42,.58,.66);
  if(start.flyby!=null)pass('skimmer',start.flyby+.8,54,6.4,1);
  if(!ride){
    pass('air_bus',start.spires+.55,78,5,1);
    pass('cruiser',start.spires+4.84,66,7,-1);
  }
  const swarm=gain(ctx,b.ambience,0);
  swarm.gain.setValueAtTime(0,start.murmuration-.42);
  swarm.gain.linearRampToValueAtTime(.106,start.murmuration+.72);
  swarm.gain.linearRampToValueAtTime(.17,start.launch-.57);
  swarm.gain.linearRampToValueAtTime(0,start.launch+.21);
  for(const side of [-1,1]){
    const resonator=filter(ctx,pan(ctx,swarm,side*.77),'bandpass',272+side*26,5.6);
    resonator.frequency.setValueAtTime(272+side*26,start.murmuration);
    resonator.frequency.linearRampToValueAtTime(806+side*95,start.launch-.54);
    source(ctx,resonator,noise.pink,1+.03*side,true).start(start.murmuration-.51);
  }
  if(start.portal!=null){
    // A rising chime crosses the plaza and returns from the two portals.
    for(const [delay,level,side] of [[0,.21,-.24],[.235,.094,.46],[.394,.047,-.66]])
      at('accord',start.portal+.57+delay,level,.83,side);
  }
  if(start.shadow!=null)at('accord',start.shadow+.12,.31,1.25,-.05);
  at('accord',start.aperture+.65,.38,.61);
  pass('air_taxi',start.river+.45,61,4,1);
  pass('interceptor',start.river+(start.market!=null?Math.min(3.39,start.optics-start.river-.36):3.39),77,5,-1);
  if(start.terraces!=null){
    at('ceramic',start.terraces+.17,.16,1.3,-.53);
    at('ceramic',start.terraces+.48,.08,1.05,.44);
  }
  if(start.market!=null){
    // The thunder crosses into the stall. Answer it with two glass tones.
    at('ceramic',start.market+.72,.27,1.34,-.31);
    at('ceramic',start.market+.96,.21,1.01,.17);
  }
  if(start.optics)at('servo',start.optics+.16,.27,1.24,.24);
  at('vigil',seal-.24,.48,1.03);
  city.slab(seal,15,-.13,true,0);city.slab(seal,31,.52,true,1);
  if(start.dome!=null){
    at('accord',start.dome+.03,.57,.76);
    city.chorus(start.dome-.16,.39)(start.avatar-.38);
  }
  at('accord',start.avatar+.09,.6,.58);
  at('ceramic',start.tide+.57,.34,.8,-.24);
  at('accord',start.title+.14,.76,.995);
  b.master.gain.setValueAtTime(0,0);b.master.gain.linearRampToValueAtTime(.82,.62);
  b.master.gain.setValueAtTime(.82,57.37);b.master.gain.linearRampToValueAtTime(0,59.96);
  const mix=await ctx.startRendering(),L=mix.getChannelData(0),R=mix.getChannelData(1);
  const bytes=new ArrayBuffer(44+mix.length*4),view=new DataView(bytes);
  const chars=(s,n)=>[...s].forEach((c,i)=>view.setUint8(n+i,c.charCodeAt(0)));
  const u16=(n,v)=>view.setUint16(n,v,true),u32=(n,v)=>view.setUint32(n,v,true);
  chars('RIFF',0);u32(4,bytes.byteLength-8);chars('WAVEfmt ',8);u32(16,16);u16(20,1);u16(22,2);
  u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);chars('data',36);u32(40,bytes.byteLength-44);
  const pcm=new Int16Array(bytes,44);
  for(let i=0;i<mix.length;i++){
    pcm[2*i]=Math.round(32767*Math.min(1,Math.max(-1,L[i])));
    pcm[2*i+1]=Math.round(32767*Math.min(1,Math.max(-1,R[i])));
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));a.download='score.wav';a.click();
  return {peaks,hopSeconds:.1,attenuationDb:depth,launchFrame,launchRange,arrival,releaseAt,passage,seal,ride,thunder,masterCeiling:.855};
}
