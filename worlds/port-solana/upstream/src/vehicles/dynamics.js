import {clamp,mix} from './geometry.js';

const approach=(current,target,rate,dt)=>mix(current,target,1-Math.exp(-rate*dt));
const limit=(a,m)=>clamp(a,-m,m);

export function ground(game,v,dt,init=false){
  const {spec:s,position:p,wheels,velocity:vel}=v;
  if(s.air||s.boat)return;
  const sin=Math.sin(v.heading),cos=Math.cos(v.heading);
  let front=0,rear=0,left=0,right=0,total=0;
  const count=wheels.length;
  // At reduced detail, creeping traffic can reuse a recently sampled
  // horizontal road patch. Keep tracing every tyre near the player, on
  // slopes and after a hop. Never reuse samples across a teleport.
  const radius=init||v.playerControlled||!game.camera?0:
    game.camera.position.distanceToSquared(p)>44**2 ? .116:0;
  for(const wheel of wheels){
    const {x,z,contactPoint:cp}=wheel;
    const wx=p.x+cos*x+sin*z,wz=p.z-sin*x+cos*z;
    let y;
    if(radius&&wheel.flat&&wheel.grounded&&Math.abs(p.y-cp.y)<.041&&
      (wx-wheel.sampleX)**2+(wz-wheel.sampleZ)**2<radius*radius){
      y=cp.y;
    }else{
      const hit=game.physics?.groundAt(wx,wz,p.y+Math.max(.56,s.l*.28));
      y=hit?.y??game.city?.groundHeight(wx,wz)??v.spawnY??p.y;
      wheel.flat=(hit?.normal?.y??0)>.999999;
      wheel.sampleX=wx;wheel.sampleZ=wz;
    }
    cp.set(wx,y,wz);
    if(wheel.front)front+=y;else rear+=y;
    if(x>0)left+=y;else right+=y;
    total+=y;
  }
  const road=total/count;
  const water=road<-.04&&game.city?.isWater(p.x,p.z);
  if(water&&p.y<.06){
    v.submerged=true;v.engineRunning=false;v.parked=false;v.lights.head=false;
    vel.multiplyScalar(Math.exp(-dt*2.7));vel.y=-1.24;
  }
  if(init){
    p.y=road;
  }else{
    const gap=road-p.y;
    if(gap<-.19){vel.y-=dt*11.3;p.y=Math.max(road,p.y+vel.y*dt)}
    else{
      // Critically damped ride height, bounded droop when leaving a crest.
      const rate=27;
      const next=gap-(gap+(gap*rate-vel.y)*dt)*Math.exp(-rate*dt);
      vel.y=(vel.y+(gap*rate-vel.y)*rate*dt)*Math.exp(-rate*dt);
      p.y+=next;
      if(p.y<road-.108)p.y=road-.108;
    }
  }
  const incline=limit(-Math.atan2(2*(front-rear)/count,s.base),.49);
  const camber=s.bike?0:limit(Math.atan2((left-right)*.5,2*s.track),.31);
  v.groundPitch=init?incline:approach(v.groundPitch,incline,18,dt);
  v.groundRoll=init?camber:approach(v.groundRoll,camber,17,dt);
  const pitch=v.pitch+v.groundPitch,roll=v.groundRoll+v.roll;
  v.object.rotation.set(pitch,v.heading,roll,'YXZ');
  for(const wheel of wheels){
    const distance=wheel.contactPoint.y-p.y+wheel.z*Math.sin(pitch)-wheel.x*Math.sin(roll);
    wheel.grounded=distance>=-.175;
    const previous=wheel.compression;
    wheel.compression=limit(distance,.165);
    const speed=dt>0?limit((wheel.compression-previous)/dt,1.45):0;
    wheel.load=1+4.85*wheel.compression+.193*speed;
    v.compression[wheel.slot]=wheel.compression;
  }
  // Use both current spring lengths for the equal and opposite stabilizer
  // forces. This avoids a one-tick steering bias when crossing a curb.
  for(const wheel of wheels){
    const opposite=s.bike?wheel:wheels[wheel.slot^1];
    const rollBar=1.38*(wheel.compression-opposite.compression);
    wheel.load=wheel.grounded?clamp(wheel.load+rollBar,.07,2.45):0;
  }
}

function motor(v,dt,forward,grip){
  const {controls:c,spec:s}=v;
  if(!v.engineRunning){v.rpm=0;return 0}
  const speed=Math.abs(forward),steps=s.bus?5:6;
  const gearSpeed=s.ratios;
  const rev=s.bike?11200:s.bus?3350:s.coupe?8100:6450;
  const idle=s.bike?1250:790;
  let gear=Math.max(1,v.gear);
  v.cooldown=Math.max(0,v.cooldown-dt);
  if(!v.cooldown){
    if(speed>gearSpeed[gear]*.95&&gear<steps)gear++;
    else if(gear>1&&speed<gearSpeed[gear-1]*.69)gear--;
    if(gear!==v.gear&&v.gear>0)v.cooldown=.227;
  }
  v.gear=c.reverse?-1:gear;
  const load=clamp(speed/gearSpeed[gear]);
  v.rpm=approach(v.rpm,Math.max(idle+1300*c.throttle,load*rev),10,dt);
  if(c.reverse)return -Math.min(4,s.accel)*c.throttle*clamp(1-speed/12);
  const torque=.83+.21*Math.sin(Math.PI*load);
  return Math.min(grip*1.22,s.accel*torque*c.throttle*(v.cooldown>.09 ? .32:1)*(1-.36*(gear-1)/steps))*clamp((s.vmax-speed)/3);
}

function tyres(game,v,dt,publish){
  const {velocity:vel,controls:c,spec:s}=v;
  const sin=Math.sin(v.heading),cos=Math.cos(v.heading);
  let f=sin*vel.x+cos*vel.z,u=cos*vel.x-sin*vel.z;
  const speed=Math.abs(f),wet=game.uniforms.uWetness.value;
  const grip=(s.coupe?11.5:s.bus?7.05:9.66)*(1-.25*wet)*(1+(s.coupe ? .000045:0)*speed*speed);
  const maxLock=(s.bus ? .51:.612)/(1+.0048*speed*speed);
  const target=clamp(c.steer,-1,1)*maxLock;
  v.steering=approach(v.steering,target,Math.abs(target)<Math.abs(v.steering)?9.5:6.9,dt);
  const braking=c.brake*10.4+(c.handbrake?5.76:0);
  const traction=motor(v,dt,f,grip);
  const steerLoad=s.bike?v.wheels[0].load:(v.wheels[0].load+v.wheels[1].load)*.5;
  const driveLoad=s.bike?v.wheels[1].load:(v.wheels[2].load+v.wheels[3].load)*.5;
  const contact=steerLoad+driveLoad>.01;
  const thrust=limit(traction,grip*driveLoad);
  const drag=.136+.008*speed+.51*s.accel*(speed/s.vmax)**2;
  const before=f;
  f+=thrust*dt;
  if(contact)f-=limit(f,(drag+Math.min(braking,grip*(steerLoad+driveLoad)*.56))*dt);
  const acceleration=(f-before)/dt;
  // Bicycle model with front/rear slip angles and load-sensitive lateral saturation.
  const denominator=Math.max(3,speed);
  const alphaF=Math.atan2(u+v.yaw*s.front,denominator)-v.steering*clamp(f/3,-1,1);
  const alphaR=Math.atan2(u+v.yaw*s.rear,denominator);
  const load=clamp(.54-.014*acceleration,.36,.72);
  const frontForce=-grip*load*clamp(steerLoad,0,1.075)*Math.sin(1.39*Math.atan(alphaF*8.9));
  const rearForce=-grip*(1-load)*clamp(driveLoad,0,1.075)*Math.sin(1.39*Math.atan(alphaR*10.1))*(c.handbrake ? .235:1);
  const yawRate=f*Math.tan(v.steering)/s.base;
  const angular=(frontForce*s.front+rearForce*s.rear)/(.235*s.base*s.base);
  const dynamic=clamp((speed-2)/6);
  v.yaw+=angular*dt*(contact?1:0);
  const desired=limit(yawRate,grip/Math.max(2,speed)*(c.handbrake?2.05:1.19));
  v.yaw=approach(v.yaw,contact?desired:0,contact?mix(19,c.handbrake?1.95:4.6,dynamic):.35,dt);
  if(!c.handbrake&&speed>5)v.yaw+=limit(u/f,.49)*2.65*dt;
  v.yaw=limit(v.yaw,s.bus ? .78:1.63);
  u+=(frontForce+rearForce-f*v.yaw)*dt;
  u*=Math.exp(-dt*mix(17,c.handbrake ? .344:1.62,dynamic));
  v.heading+=v.yaw*dt;
  const a=Math.sin(v.heading),b=Math.cos(v.heading);
  vel.x=f*a+u*b;vel.z=f*b-u*a;
  v.speed=Math.hypot(f,u);v.forwardSpeed=f;v.slide=u;
  v.position.x+=vel.x*dt;v.position.z+=vel.z*dt;
  const roll=s.bike?limit(-Math.atan2(v.yaw*f,10.4),.814):limit(v.yaw*f*(s.coupe ? .0036:s.suv ? .0074:.0055),.078);
  v.roll=approach(v.roll,roll,s.bike?5.65:8.2,dt);
  v.pitch=approach(v.pitch,limit(-acceleration*(s.coupe ? .0028:.0044),.054),7.65,dt);
  const wheelSpeed=f/s.r;
  const spinout=Math.max(0,traction-thrust);
  v.phase=(v.phase+wheelSpeed*dt)%(2*Math.PI);
  if(!c.handbrake)v.rearPhase=(v.rearPhase+(wheelSpeed+4*spinout)*dt)%(2*Math.PI);
  v.differential=(v.differential-v.yaw*s.track*dt/s.r)%(2*Math.PI);
  // Wheels are driven from the axle phases. Publish telemetry once after
  // integration, even when several solver steps are needed on a long frame.
  if(!publish)return;
  const tan=Math.tan(v.steering);
  for(const w of v.wheels){
    w.slipAngle=w.front?alphaF:alphaR;
    const locked=c.handbrake&&!w.front;
    w.angularSpeed=locked?0:wheelSpeed-v.yaw*w.x/s.r+(w.front?0:4*spinout);
    w.slipRatio=locked?clamp(speed/2):w.front?0:clamp(spinout*1.36/Math.max(2,speed));
    w.slip=clamp((Math.abs(w.slipAngle)-.058)*3.32+w.slipRatio)*clamp(speed/3);
    if(!locked)w.spin=((w.front?v.phase:v.rearPhase)+Math.sign(w.x)*v.differential)%(2*Math.PI);
    w.steer=w.front?Math.atan(tan*s.base/(s.base-w.x*tan)):0;
  }
}
function waterAndFlight(game,v,dt){
  const {spec:s,velocity:vel,position:p,controls:c}=v;
  const sea=game.city?.seaLevel??0;
  const ground=game.physics?.groundAt(p.x,p.z,p.y+1)?.y??sea;
  const throttle=v.engineRunning?c.throttle:0;
  const afloat=!game.city||game.city.isWater(p.x,p.z);
  const power=throttle*(c.reverse?-.31:1);
  const speed=v.speed;
  const turn=clamp(c.steer,-1,1)*(s.air?1.12:clamp(speed*.21,.25,1)*.936);
  v.yaw=approach(v.yaw,turn*(v.engineRunning?1:0),2.85,dt);v.heading+=v.yaw*dt;
  const x=Math.sin(v.heading),z=Math.cos(v.heading);
  let goal=s.vmax*power;
  if(s.air){
    const climb=v.engineRunning?clamp(c.lift||0,-1,1)*9.8:-13.4;
    vel.y=approach(vel.y,climb,2.8,dt);
    p.y=Math.max(ground,Math.min(494,p.y+vel.y*dt));
    if(p.y<=ground+.03){vel.y=0;goal=0}
    v.phase=(v.phase+dt*(v.engineRunning?34:1))%(2*Math.PI);
    v.pitch=approach(v.pitch,power*.204,3.4,dt);
  }else{
    const planing=clamp(speed*.061);
    const h=game.nature?.heightAt?.(p.x,p.z)??sea;
    const y=afloat?h+.143*planing:ground+.4;
    p.y=approach(p.y,y,6.92,dt);
    if(!afloat)goal=0;
    v.pitch=approach(v.pitch,-.092*planing-.047*power+.024*Math.sin(game.uniforms.uTime.value*1.74),5,dt);
  }
  const rate=s.air ? .938:1.489;
  const drive=v.forwardSpeed+limit(goal-v.forwardSpeed,dt*(goal<v.forwardSpeed?9.5:s.accel));
  vel.x=approach(vel.x,x*drive,rate,dt);vel.z=approach(vel.z,z*drive,rate,dt);
  p.x+=vel.x*dt;p.z+=vel.z*dt;
  v.forwardSpeed=drive;v.speed=Math.hypot(vel.x,vel.z);
  v.rpm=v.engineRunning?960+Math.abs(power)*4690:0;
  v.roll=approach(v.roll,-turn*clamp(speed*.033)*.38,3.3,dt);
  v.object.rotation.set(v.pitch,v.heading,v.roll,'YXZ');
}
export function simulate(game,v,dt){
  if(v.parked&&!v.playerControlled&&!v.controls.throttle)return;
  v.parked=false;
  if(v.spec.air||v.spec.boat){waterAndFlight(game,v,dt);return}
  // A stopped car with settled suspension stays in the dynamic collision
  // index. An impact changes velocity immediately and wakes it on the next step.
  if(!v.playerControlled&&!v.controls.throttle&&v.speed===0&&!v.submerged&&
    v.velocity.lengthSq()<1e-7&&Math.abs(v.pitch)+Math.abs(v.roll)+Math.abs(v.yaw)<.0001&&
    v.wheels.every(grounded)&&v.restX===v.position.x&&v.restY===v.position.y&&
    v.restZ===v.position.z&&v.restHeading===v.heading){
    v.rpm=v.engineRunning?(v.spec.bike?1250:790):0;
    return false;
  }
  const n=Math.ceil(dt*(v.playerControlled||v.speed>22?90:56));
  for(let i=0;i<n;i++)tyres(game,v,dt/n,i===n-1);
  ground(game,v,dt);
  if(v.speed===0){
    v.restX=v.position.x;v.restY=v.position.y;v.restZ=v.position.z;v.restHeading=v.heading;
  }
}
function grounded(wheel){return wheel.grounded}
