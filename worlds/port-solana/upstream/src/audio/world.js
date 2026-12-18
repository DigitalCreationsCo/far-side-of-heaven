import {districtBeds} from './district.js';
import {futureWorld,flyer,isFlyer} from './field.js';
import {shoe} from './steps.js';
import {gain,filter,clamp,ramp,rng,source,pan} from './dsp.js';
import {effects,groups,noiseBank} from './effects.js';
import {space,ambience} from './ambience.js';
import {surroundings,surfaceAt,wetSurface} from './places.js';
import {speakers} from './leak.js';
import {motors} from './motor.js';
import {bindCivic} from './civic.js';

const ui=groups.Interface;
const noSound={stop(){}};
const xyz=(p,i)=>p?.[i]??p?.['xyz'[i]]??0;
const rayOptions={surfaces:false,dynamic:false};
const echoNames=new Set(['pulse','rail','plasma','lance','siren','hi_lo','yelp','pistol','rifle','shotgun','smg']);
const footSound=(s,rain)=>s==='water'?'step_water':s==='grass'||s==='sand'||s==='wood'||s==='metal'?'step_'+s:
  rain>.34?'step_wet':s==='road'||s==='highway'||s==='crosswalk'?'step_asphalt':'step_concrete';
function exterior(ctx,output){
  const level=gain(ctx,output),lp=filter(ctx,level,'lowpass',18600);
  return {bus:lp,set(inside,closed,t){
    ramp(lp.frequency,inside?1890:closed?2450:18600,t,.12);
    ramp(level.gain,inside?.44:closed?.59:1,t,.14);
  }};
}
const radius=(p,q)=>Math.hypot(p.x-xyz(q,0),p.y-xyz(q,1),p.z-xyz(q,2));
function listener(game,ctx,t) {
  const m=game.camera.matrixWorld.elements,p=game.camera.position,a=ctx.listener;
  if(!a.positionX)return;
  ramp(a.positionX,p.x,t,.018);ramp(a.positionY,p.y,t,.018);ramp(a.positionZ,p.z,t,.018);
  ramp(a.forwardX,-m[8],t,.018);ramp(a.forwardY,-m[9],t,.018);ramp(a.forwardZ,-m[10],t,.018);
  ramp(a.upX,m[4],t,.018);ramp(a.upY,m[5],t,.018);ramp(a.upZ,m[6],t,.018);
}
function spatial(ctx,room,game,bus,position,hq=true,reference=5,reflect=false) {
  const p=ctx.createPanner();p.panningModel=hq?'HRTF':'equalpower';
  p.distanceModel='inverse';p.refDistance=reference;p.rolloffFactor=1.2;p.maxDistance=300;
  p.connect(bus);p.connect(room.wet);if(reflect)p.connect(room.echo);
  const low=filter(ctx,p,'lowpass',15500);
  const dir=[0,0,0],last=game.camera.position;
  let distance=0,changed=0,prev=-1,obstructed=false;
  function update(q,t=ctx.currentTime,initial=false) {
    const d=radius(last,q),x=xyz(q,0),y=xyz(q,1),z=xyz(q,2);
    if(initial){p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z}
    else {ramp(p.positionX,x,t,.033);ramp(p.positionY,y,t,.033);ramp(p.positionZ,z,t,.033)}
    if(t>=changed){
      dir[0]=x-last.x;dir[1]=y+1-last.y;dir[2]=z-last.z;
      obstructed=d>7&&d<100&&!!game.physics?.raycast?.(last,dir,d-2,rayOptions);
      changed=t+.32;
    }
    const cutoff=obstructed?1150:Math.max(1450,17200/(1+.00072*d*d));
    if(initial)low.frequency.value=cutoff;else ramp(low.frequency,cutoff,t,.078);
    const radial=(distance-d)/(t-prev||1);
    const doppler=prev<0||t-prev<.009||t-prev>.26||Math.abs(radial)>185?1:343/(343-clamp(radial,-126,126));
    prev=t;distance=d;return doppler;
  }
  update(position,ctx.currentTime,true);
  return {bus:low,update,get distance(){return distance},get cutoff(){return low.frequency.value}};
}

export function soundscape(game,ctx,buses) {
  const random=rng(443),noise=noiseBank(ctx),cue=effects(ctx,noise),motor=motors(ctx,noise,cue);
  const effectsOut=exterior(ctx,buses.sfx),air=exterior(ctx,buses.ambience),broadcast=exterior(ctx,buses.music);
  const room=space(ctx,effectsOut.bus),bed=ambience(ctx,air.bus,noise,cue,buses.ambience);
  const districts=game.city?.airways?districtBeds(ctx,air.bus,noise,bed.speech):null;
  const ownDrive=gain(ctx,buses.sfx);
  const early=gain(ctx,room.wet,.49);ownDrive.connect(early);
  const radios=speakers(ctx,broadcast.bus,(bus,p,ref)=>spatial(ctx,room,game,bus,p,false,ref));
  const stats={space:'street',inside:false,traffic:0,steps:0,source:null,thunderDelay:0,doppler:1};
  stats.flyby={nearest:999,cutoff:0,low:1,high:1,closePasses:0};
  const field=game.city?.airways||game.meridian?futureWorld(game,ctx,buses,air.bus,noise,cue,stats):null;
  const civic=field?bindCivic(game,ctx,effectsOut.bus,air.bus,noise,stats):null;
  const drive=(bus,key,detail,time,echo)=>isFlyer(key)?flyer(ctx,bus,noise,key,detail,time):motor(bus,key,detail,time,echo);
  const walkers=new WeakMap(),doors=new WeakMap();
  let scene={},clock=ctx.currentTime,signal=null;
  const loops=new Set(),cars=new Map(),near=[],lastHit=new WeakMap(),priority=new WeakMap();
  let footsteps=0,nextTraffic=0,nextBed=0,nextListen=0,nearShots=0,lastShot=0;
  const camera=game.camera.position;
  function play(name,{position,volume=1,pitch=1,delay=0,bus}={}) {
    const t=Math.max(clock,ctx.currentTime),dist=position?radius(camera,position):0;
    const isUI=ui.includes(name);
    if(!isUI && dist>185 && name!=='thunder' && name!=='explosion')return noSound;
    const destination=buses[bus]||(isUI?buses.ui:position||name==='thunder'?effectsOut.bus:buses.sfx);
    let node=destination;
    if(position&&!isUI) {
      if(t-lastShot>.18){nearShots=0;lastShot=t}
      const hq=dist<26 && nearShots++<4;
      node=spatial(ctx,room,game,destination,position,hq,name==='explosion'?17:6,echoNames.has(name)).bus;
    }
    const vol=gain(ctx,node,volume);
    if(!isUI&&!position){vol.connect(room.wet);if(echoNames.has(name))vol.connect(room.echo)}
    return cue(vol,name,t+delay,pitch*(isUI?1:.96+random()*.08));
  }
  const on=(key,fn)=>game.events.on(key,fn);
  on('weapon:fired',e=>play(e.id,{position:e.shooter===game.player?.character?null:e.position}));
  on('vehicle:collision',({impulse,vehicle,point})=>{
    const t=Math.max(clock,ctx.currentTime);
    if(!vehicle||impulse<1.2||t-(lastHit.get(vehicle)??-1)<.19)return;
    lastHit.set(vehicle,t);
    const mass=clamp((vehicle.spec?.mass||1550)/1550,.22,8);
    play('collision',{position:point||vehicle.position,volume:clamp(impulse*Math.sqrt(mass)/9,.125,1.19),
      pitch:clamp((1.17-impulse*.028)*mass**(-.146),.54,1.39)});
  });
  on('vehicle:destroyed',({vehicle})=>play('explosion',{position:vehicle.position}));
  on('vehicle:hitPed',({vehicle,speed})=>play('punch',{position:vehicle.position,volume:clamp(speed/8)}));
  on('player:enteredVehicle',()=>{play('door_open',{volume:.65});play('door_close',{delay:.35,volume:.65})});
  on('player:exitedVehicle',({vehicle}={})=>{
    if(vehicle)doors.set(vehicle,true);
    play('door_open',{volume:.65});
    if(!vehicle?.doors)play('door_close',{delay:.51,volume:.65});
  });
  on('env:lightning',({position,intensity,travelMetres,thunderDelay})=>{
    const ear=game.player?.position||camera;
    const d=Number.isFinite(travelMetres)&&travelMetres>=0?travelMetres:position?radius(ear,position):700;
    stats.thunderDelay=Number.isFinite(thunderDelay)&&thunderDelay>=0?thunderDelay:d/343;
    play('thunder',{delay:stats.thunderDelay,volume:clamp((intensity||1)/(1+d*.00051),.27,1),
      pitch:clamp(1.12-d/5800,.66,1.13)});
  });
  on('game:start',()=>play('start'));
  on('radio:changed',()=>play('tune'));
  function scan(own,t) {
    near.length=0;
    if(own&&!own.spec?.rail)near.push(own);
    let passes=0;
    const traffic=game.vehicles?.list||[],fleet=game.gameplay?.air?.agents||[];
    const limit=traffic.length;
    for(let j=0;j<limit+fleet.length;j++){
      const v=j<limit?traffic[j]:fleet[j-limit];
      if(!v.position||v.spec?.rail||j>=limit&&(v.vehicle||v.disabled||v.health<=0))continue;
      if(j>=limit&&((camera.x-v.position.x)**2+(camera.y-v.position.y)**2+(camera.z-v.position.z)**2)>132**2)continue;
      if(v!==own&&v.doors&&radius(camera,v.position)<27){
        const opening=v.doors[0]+v.doors[1]>.27;
        if(opening!==(doors.get(v)??false)){
          doors.set(v,opening);play(opening?'door_open':'door_close',{position:v.position,volume:.59});
        }
      }
      if(v===own || j<limit&&!v.engineRunning&&!v.lights?.siren&&!v.controls?.horn)continue;
      const dist=radius(camera,v.position);
      if(dist>(v.lights?.siren?155:isFlyer(v.type)?132:71))continue;
      // Give a vehicle closing from behind a voice before the crossing.
      // The distance cutoff on this path follows the actual 3-D range.
      const fly=isFlyer(v.type);
      const imminent=fly&&dist<38;
      if(imminent)passes++;
      const weight=imminent?dist*.033:dist*(v.lights?.siren?.14:v.controls?.horn?.36:fly?.84:1);
      priority.set(v,weight);
      let i=own?1:0;
      while(i<near.length){
        const a=near[i];
        if(weight<priority.get(a))break;
        i++;
      }
      near.splice(i,0,v);
    }
    near.length=Math.min(near.length,Math.max(8,passes+(own?1:0)));
    for(const [v,s] of cars){
      const rank=near.indexOf(v);
      // Promote a distant traffic voice as it approaches. Leave one rank of
      // hysteresis so adjacent cars don't continually trade detailed layers.
      if(rank<0||v.type!==s.kind||s.own!==(own===v)||!s.detail&&rank<2||s.detail&&rank>4&&v.type!=='boat_speed'){
        s.motor.stop(t);cars.delete(v);
      }
    }
    for(const v of near){
      if(cars.has(v))continue;
      const close=v===own;
      const detail=close||v.type==='boat_speed'||near.indexOf(v)<3;
      const pos=!close&&spatial(ctx,room,game,effectsOut.bus,v.position,detail,5.4);
      const echo=close?room.echo:gain(ctx,room.echo,0);
      const engine=drive(close?ownDrive:pos.bus,v.type,detail,t,echo);
      cars.set(v,{motor:engine,kind:v.type,own:close,pos,echo,detail});
    }
  }
  function attachLoop(name,object,paramsFn=()=>({})) {
    const q=object?.position||object||camera;
    const layer=({surf:[1050,.73,.35],wind:[440,.71,.23],rain:[2200,.5,.145],crowd:[720,2.3,.23],traffic:[235,.58,.33],ambience:[840,.81,.15]})[name];
    const pos=spatial(ctx,room,game,layer?air.bus:effectsOut.bus,q);
    const v=gain(ctx,pos.bus,0);
    const params=()=>typeof paramsFn==='function'?paramsFn()||{}:paramsFn;
    const engine=name==='engine'?drive(v,params().type||object?.type||'skimmer',true,ctx.currentTime):null;
    let next=0,handle,bedLoop;
    if(layer){
      const f=filter(ctx,v,'bandpass',layer[0],layer[1]);
      bedLoop=source(ctx,f,name==='rain'?noise.white:noise.pink,1,true);bedLoop.start();
    }
    const loop={
      update(t){
        const a=params(),d=pos.update(object?.position||q,t);
        ramp(v.gain,(a.volume??1)*(layer?.[2]??1),t);
        if(bedLoop)ramp(bedLoop.playbackRate,(a.pitch||1)*d,t);
        else if(engine)engine.update(a,t,d);
        else if(t>=next) {
          handle=cue(v,name,t,(a.pitch||1)*d);
          next=t+(a.interval||({horn:.48,siren:3.42,yelp:3.42,hi_lo:3.42,skid:.71})[name]||1);
        }
      },
      stop(){if(loops.delete(loop)){engine?.stop();bedLoop?.stop(ctx.currentTime+.16);handle?.stop();ramp(v.gain,0,ctx.currentTime)}}
    };
    loops.add(loop);return loop;
  }
  function pedestrians(t){
    let count=0;
    for(const a of game.characters?.peds||[]){
      if(a===game.player?.character||!a.position||a.vehicle||a.grounded===false||a.alive===false)continue;
      const q=a.position,d=radius(camera,q);
      if(d>14)continue;
      let w=walkers.get(a);
      if(!w){w={x:q.x,z:q.z,at:t,beat:random()};walkers.set(a,w);continue}
      const interval=t-w.at,travel=Math.hypot(w.x-q.x,w.z-q.z);
      w.x=q.x;w.z=q.z;w.at=t;
      if(interval>.5||travel<.043||travel>2.1||count>=3)continue;
      w.beat+=travel/(.7+travel*.38);
      if(w.beat<1)continue;
      w.beat%=1;count++;stats.steps++;
      const axes=game.camera.matrixWorld.elements;
      const side=((q.x-camera.x)*axes[0]+(q.z-camera.z)*axes[2])/Math.max(1,d);
      const azimuth=pan(ctx,effectsOut.bus,clamp(side,-1,1));
      azimuth.connect(room.wet);
      const step=gain(ctx,azimuth,.255*clamp(1.28-d*.076,.14,1));
      if(a.role==='warden'||a.outfit?.role==='warden')cue(step,'servo',t,.93+.09*random());
      const sample=shoe(ctx,footSound(surfaceAt(game,q),wetSurface(game,q.x)));
      source(ctx,step,sample,.89+.24*random()).start(t+.12*random());
    }
  }
  function tick(dt,at=ctx.currentTime){
    const t=clock=at,p=game.player,v=p?.vehicle;
    if(t>=nextBed){
      scene=surroundings(game,p?.position||camera);
      bed.update(scene,t);room.select(scene.space,t,scene);
      if(scene.district)districts?.update(game,scene,t);
      stats.area=scene.district;
      stats.cafe=scene.cafeLevel||0;stats.water=scene.waterfront||0;
      stats.garden=scene.garden||0;stats.canyon=scene.spireWind||0;stats.skyRoof=scene.skyRoof||0;
      stats.rain=scene.rain||0;
      stats.rainSurface=scene.rain>.02?(scene.inside?'cockpit':scene.shelter>.42?'canopy':scene.foliage>.52?'leaves':'street'):'dry';
      if(buses.dialogue)ramp(bed.speech.gain,buses.dialogue.gain.value,t);
      const closed=scene.space==='interior';
      for(const b of [effectsOut,air,broadcast])b.set(scene.inside,closed,t);
      stats.space=scene.space;stats.inside=!!scene.inside;
      pedestrians(t);
      nextBed=t+.17;
    }
    if(t>=nextListen) {
      listener(game,ctx,t);field?.(t,scene);civic?.(t);nextListen=t+.027;
      if(t>=nextTraffic || v&&!v.spec?.rail&&!cars.get(v)?.own) {
        scan(v,t);nextTraffic=t+.113;
        for(const [car,s] of cars){
          s.surface=s.own?scene.surface:surfaceAt(game,car.position);
          if(!s.own)ramp(s.echo.gain,Math.min(1,5.4/(radius(camera,car.position)||1)),t,.09);
        }
        radios.choose(cars,scene,t,camera);stats.source=radios.source;
        stats.traffic=cars.size-(v&&!v.spec?.rail?1:0);
        if(!stats.traffic)stats.doppler=1;
      }
      const fly=stats.flyby;
      fly.nearest=999;fly.low=fly.high=1;fly.cutoff=0;
      for(const [car,state] of cars){
        if(!state.detail&&t<state.nextSound&&state.pos.distance>44)continue;
        state.nextSound=t+.071;
        const ratio=state.pos?state.pos.update(car.position,t):1;
        if(state.pos){
          const d=state.pos.distance;
          if(d<fly.nearest){
            stats.doppler=ratio;fly.nearest=d;fly.cutoff=state.pos.cutoff;
          }
          fly.low=Math.min(fly.low,ratio);fly.high=Math.max(fly.high,ratio);
          if(d<29&&!state.passed){state.passed=true;fly.closePasses++}
          if(d>53)state.passed=false;
        }
        state.motor.update(car,t,ratio,state.own?1:.69,state.surface,wetSurface(game,car.position.x));
      }
      if(v&&(v.lights?.indicatorL||v.lights?.indicatorR)){
        const lit=((game.uniforms?.uTime?.value??t)*1.57)%1>=.48;
        if(lit!==signal){cue(buses.sfx,'indicator',t,lit?1.03:.81);signal=lit}
      }else signal=null;
      radios.update(t);
      for(const loop of loops)loop.update(t);
    }
    if(!p||v||!p.velocity||!p.position||p.character?.grounded===false||p.health<=0||Math.abs(p.velocity.y)>1.2||game.debug?.photo)return;
    const speed=Math.hypot(p.velocity.x,p.velocity.z);
    if(speed<.34){footsteps=0;return}
    footsteps+=dt*Math.min(3.56,1.18+.415*speed);
    if(footsteps>=1){
      footsteps%=1;
      play(footSound(surfaceAt(game,p.position),wetSurface(game,p.position.x)),{pitch:.9+random()*.2,volume:.49+speed*.037});
    }
  }
  return {tick,play,attachLoop,stats};
}
