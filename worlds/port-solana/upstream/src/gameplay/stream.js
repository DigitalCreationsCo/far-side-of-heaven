import {seedOf} from './common.js';

// Detach renderable rigs without destroying their geometries or skeletons.
// Keep healthy service, civilian, and Warden rigs in distinct reuse classes.
export async function streamPools(game){
  const rigs=[],fleet=new Map(),rng=game.rng('gameplay/residents');
  const stats={rigs:0,rigReuse:0,cars:0,carReuse:0,prewarmed:0,peakVehicleCreates:0};
  let made=0,limited=false;
  function beginFrame(){made=0;limited=true}
  const chars=game.characters,low=game.render?.quality==='low',total=low?54:98;
  const clothes=['tee','polo','tank','shorts','sundress','floral','tee','shorts','beach','beach','polo','suit'];
  const registration=new WeakMap();
  function release(c){
    if(!c)return;
    if(c.role!=='ped'&&c.role!=='android'&&c.role!=='warden'||!c.alive||c.health!==100||c.held||c.rag||rigs.length>=total+4||!c.rig){c.remove?.();return}
    const i=chars.peds.indexOf(c);if(i<0)return;
    chars.peds.splice(i,1);game.physics?.removeDynamic?.(c);c.object.removeFromParent();
    c.setAim(false);c.play('idle');c.setMove(0,0,0);c.velocity.set(0,0,0);
    c.vehicle=null;c.sitting=0;c.speed=c.walk=c.run=c.land=c.timer=c.progress=0;
    c.transition=c.ejection=null;c.grounded=true;c.object.visible=true;c.seat=0;
    rigs.push(c);
  }
  function take(identity,allowCreate=false){
    if(!chars?.create)return;
    if(!rigs.length){
      if(!allowCreate)return;
      stats.rigs++;return chars.create(identity);
    }
    let i=-1,match=-1;
    for(let j=rigs.length-1;j>=0;j--){
      if(rigs[j].role!==(identity.role||'ped'))continue;
      const b=rigs[j].body;
      if(i<0)i=j;

      if(b.seed===identity.seed){match=j;break}
      if(match===-1&&(identity.outfit?b.outfit===identity.outfit:b.outfit!=='beach'))match=j;
    }
    if(match>=0)i=match;
    if(i<0){if(!allowCreate)return;stats.rigs++;return chars.create(identity)}
    const c=rigs[i];rigs[i]=rigs.at(-1);rigs.pop();
    c.position.set(0,0,0);c.heading=0;c.grounded=true;c.lastFloor=1.95;
    c.rig.mesh.visible=true;
    chars.peds.push(c);game.scene.add(c.object);
    let info=registration.get(c);
    if(!info){
      info={type:'ped',radius:.34,getAABB(out){
        const p=c.position;out.min.set(p.x-.26,p.y,p.z-.26);
        out.max.set(p.x+.26,p.y+(c.alive?c.body.height:.28),p.z+.26);return out;
      }};
      registration.set(c,info);
    }
    game.physics?.addDynamic?.(c,info);stats.rigReuse++;return c;
  }
  if(chars?.create){
    for(let i=0;i<total;i++){
      const outfit=clothes[i%clothes.length];
      const c=chars.create({role:i<3?'warden':i<8?'android':'ped',variant:i<3?'warden':'service',seed:seedOf(rng),age:21+(i*17)%45,outfit,
        sex:outfit==='sundress'?'female':undefined});
      if(!c?.rig){c?.remove?.();break}
      release(c);stats.rigs++;
      if(i%6===5)await game.yieldFrame();
    }
  }
  function retire(v){
    game.vehicles.remove(v);
    if(v.health!==1000||v.destroyed||v.brokenWindows||v.driver||v.passengers?.some(Boolean)||!v.spec||v.submerged)return;
    let queue=fleet.get(v.type);
    if(!queue)fleet.set(v.type,queue=[]);
    if(queue.length<(v.type==='hover_pod'?54:22))queue.push(v);
  }
  function car(type,options){
    const v=fleet.get(type)?.pop();
    if(!v){
      stats.cars++;stats.peakVehicleCreates=Math.max(stats.peakVehicleCreates,++made);
      return game.vehicles.spawn(type,options)
    }
    const {heading,parked,position}=options;
    if(v.poolColor){v.color.copy(v.poolColor);v.poolColor=null}
    if(options.color!=null){v.poolColor=v.color.clone();v.color.set(options.color)}
    v.unlinked=0;v.riders=0;v.manualHead=undefined;v.damageTimer=v.fxTimer=v.burn=0;v.restX=v.restY=v.restZ=v.restHeading=NaN;
    v.position.fromArray(position);v.object.rotation.set(0,heading,0,'YXZ');v.velocity.set(0,0,0);
    v.parked=!!parked;v.engineRunning=v.wasRunning=!parked;v.playerControlled=false;
    v.heading=heading;v.spawnY=position[1];v.autoNight=game.uniforms.uNight.value>.23;
    v.yaw=v.accum=v.speed=v.forwardSpeed=v.phase=v.rearPhase=v.steering=v.roll=v.pitch=v.slide=v.heave=v.cooldown=v.differential=v.groundPitch=v.groundRoll=0;
    if(v.flight){
      v.flight.manual();v.flight.bob=0;v.flight.laneOffset=v.flight.targetOffset=0;v.flight.altitude=position[1];v.flight.powered=true;v.flight.spin=0;
      v.flight.mode='ground';v.flight.thrust=0;v.flight.gear=1;v.flight.agl=0;
      v.flight.climbing=v.flight.descending=v.flight.onRoof=v.flight.water=false;v.flight.verticalSpeed=0;
      v.flight.floor=game.physics?.groundAt?.(position[0],position[2],position[1]+.45)?.y??0;
      v.flight.agl=Math.max(0,position[1]-v.flight.floor);
      if(options.airborne){
        v.speed=v.forwardSpeed=options.speed||0;
        v.velocity.set(Math.sin(heading),0,Math.cos(heading)).multiplyScalar(v.speed);
        v.flight.mode=v.speed>14?'cruise':'hover';v.flight.gear=v.flight.agl>3?0:1;v.flight.thrust=.46;
      }
    }
    v.rpm=parked?0:810;v.gear=1;v.doors.fill(0);v.doorTimer.fill(0);
    for(const k in v.controls)v.controls[k]=typeof v.controls[k]==='boolean'?false:0;
    for(const k in v.lights)v.lights[k]=false;
    v.lights.head=!parked&&v.autoNight;
    game.vehicles.list.push(v);game.scene.add(v.object);
    game.physics?.addDynamic?.(v,{type:'vehicle',radius:Math.hypot(v.spec.l,v.spec.w),getAABB:out=>v.getAABB(out)});
    stats.carReuse++;return v;
  }
  if(chars&&game.vehicles?.types?.includes('skimmer')){
    // Allocate after the real fleet has loaded. No active bodies remain in
    // the scene or the broad phase during the first playable frame.
    const sizes={hover_pod:low?23:48,family_pod:low?8:16,skimmer:low?9:18,interceptor:3,air_taxi:3,cruiser:3,air_bus:2,hauler:2};
    for(const [type,n] of Object.entries(sizes))for(let i=0;i<n;i++){
      const v=game.vehicles.spawn(type,{position:[0,3,0],parked:true,heading:0,seed:seedOf(rng)});
      retire(v);stats.prewarmed++;if(stats.prewarmed%12===0)await game.yieldFrame();
    }
  }
  return {take,release,car,retire,stats,rigs,beginFrame,available:type=>!limited||!made||!!fleet.get(type)?.length};
}
