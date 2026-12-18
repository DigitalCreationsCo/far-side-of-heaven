import {separate,mergeOccupied} from './separation.js';
import {Vector3} from 'three';
import {clamp,mix,TAU} from './geometry.js';

const damp=(x,y,w,t)=>mix(x,y,1-Math.exp(-w*t));
const setPoint=(v,p)=>Array.isArray(p)?v.fromArray(p):v.copy(p);
const transition=speed=>{const u=clamp((speed-7)/23);return u*u*(3-2*u)};
const headingError=a=>Math.atan2(Math.sin(a),Math.cos(a));
const down=new Vector3(0,-1,0),up=new Vector3(0,1,0),origin=new Vector3();
const obstacles={dynamic:false,surfaces:false,terrain:false};
const point=new Vector3(),tangent=new Vector3(),side=new Vector3();

export function samplePath(edge,metres,out,dir){
  const {points:p,lengths:l}=edge;
  let i=1,j=l.length-1;
  while(i<j){const m=(i+j)>>1;if(l[m]<metres)i=m+1;else j=m}
  const d=l[i]-l[i-1],t=clamp((metres-l[i-1])/(d||1));
  out.fromArray(p[i-1]);dir.fromArray(p[i]).sub(out);out.addScaledVector(dir,t);dir.normalize();
}
function surface(game,f,v){
  const p=v.position;
  const g=game.physics?.groundAt?.(p.x,p.z,p.y+.45);
  f.water=(g?.y??-1)<.03&&!!game.city?.isWater?.(p.x,p.z);
  f.floor=f.water?(game.city.seaLevel??0):g?.y??0;
  f.surface=f.water?'water':g?.tag||'ground';
  const pad=f.pad;
  if(pad&&Math.hypot(pad.x-p.x,pad.z-p.z)<pad.radius&&p.y>=pad.y-.16){
    f.floor=Math.max(f.floor,pad.y);f.water=false;f.surface='pad';
  }
}
// Registry is local to each directed edge. A lane follower only examines
// the short queue on its own leg and the one it intends to enter.
const lanes=new WeakMap();
function link(v,edge){
  const f=v.flight;
  if(f.edge)lanes.get(f.edge)?.delete(v);
  f.edge=edge;f.edgeId=edge?.id??-1;
  if(edge){
    let q=lanes.get(edge);
    if(!q){q=new Set();lanes.set(edge,q)}
    q.add(v);
  }
}
function safeSpeed(v,e,travel,speed){
  const q=lanes.get(e);
  if(!q)return speed;
  for(const other of q){
    if(other===v)continue;
    const gap=other.flight.distance+travel;
    const desired=clamp(10+v.speed*(.967+.208*v.variation),30,80);
    if(gap<=0||gap>desired+38)continue;
    speed=Math.min(speed,Math.max(0,other.speed+(gap-desired)*.833),
      Math.sqrt(Math.max(0,other.speed**2+v.spec.accel*2*(gap-other.spec.l-v.spec.l-3))));
  }
  return speed;
}
export function installFlight(game,v,opts){
  const p=v.position,s=v.spec;
  function wake(){
    if(!v.destroyed){v.parked=false;v.engineRunning=true}
  }
  const f=v.flight={
    transition:transition(opts.speed||0),nozzle:.723*(1-transition(opts.speed||0)),bob:0,
    mode:'ground',altitude:p.y,agl:0,verticalSpeed:0,targetAltitude:p.y,gear:1,thrust:0,hoverHold:false,
    pad:null,padId:-1,edge:null,edgeId:-1,distance:0,goal:new Vector3(),nav:'manual',speed:0,spin:0,
    floor:0,onRoof:false,water:false,surface:'',climbing:false,descending:false,powered:true,
    laneOffset:0,targetOffset:0,nextId:-1,nextEdgeId:-1,trafficGap:Infinity,followTime:0,passingHeight:0,passTime:0,slope:0,speedLimit:0,
    manual(){this.hoverHold=false;this.climbing=this.descending=false;this.nav='manual';link(v,null);this.targetOffset=this.laneOffset=0;this.nextId=this.nextEdgeId=-1;this.followTime=this.passTime=this.passingHeight=this.speedLimit=0;this.trafficGap=Infinity;this.pad=null;this.padId=-1;this.targetAltitude=p.y},
    hold(){this.manual();this.hoverHold=true;this.goal.copy(p).addScaledVector(v.velocity,v.speed/(5*s.accel));this.goal.y=p.y;this.nav='hold';this.speed=0},
    takeoff(h=4){wake();this.manual();this.targetAltitude=Math.max(p.y,this.floor+h);this.mode='hover'},
    goTo(dest,speed=32){
      wake();if(this.nav!=='go')this.manual();this.nav='go';setPoint(this.goal,dest);this.speed=speed;
    },
    follow(edge,metres=0,speed){
      const e=typeof edge==='object'?edge:game.city?.airways?.edges[edge];
      if(!e?.points)return false;
      wake();this.manual();this.nav='lane';link(v,e);this.distance=metres;
      this.speed=speed??0;return true;
    },
    changeLane(offset=0,next){
      if(this.nav!=='lane')return false;
      const id=typeof next==='object'?next?.id:next;
      if(id!=null&&(!this.edge.next?.includes(id)||game.gameplay?.air?.closed?.has(id)))return false;
      if(id!=null)this.nextId=id;
      const width=Math.max(0,this.edge.width*.48-s.w);
      this.targetOffset=clamp(offset,-width,width);
      return true;
    },
    land(pad){
      if(typeof pad!=='object')pad=game.city?.pads?.[pad];
      if(!pad||!Number.isFinite(pad.y)||s.groundPod||v.destroyed)return false;
      wake();this.manual();this.nav='land';this.mode='landing';this.pad=pad;this.padId=pad.id;this.descending=false;return true;
    },
    fall(spin=1.6){this.manual();this.spin=spin;this.mode='fall';this.powered=false;v.engineRunning=false;v.parked=false}
  };
  surface(game,f,v);
  if(v.parked&&!opts.airborne)f.floor=Math.max(f.floor,p.y);
  p.y=s.groundPod?f.floor+(v.parked?0:.27):Math.max(p.y,f.floor);
  f.altitude=f.targetAltitude=p.y;f.agl=p.y-f.floor;
  if(opts.airborne??(f.agl>2&&!v.parked)){
    f.mode='hover';f.gear=f.agl>3?0:1;f.thrust=.46;wake();
  }
  if(opts.speed){
    v.velocity.set(Math.sin(v.heading),0,Math.cos(v.heading)).multiplyScalar(opts.speed);
    v.speed=v.forwardSpeed=opts.speed;
    if(v.speed>14)f.mode='cruise';
  }
}
function lane(game,v,f,dt){
  const detour=game.gameplay?.air?.detour?.(v);
  if(detour){
    if(detour.rejoin)f.follow(detour.edge,detour.distance,f.speed);
    else{
      f.goal.copy(detour.goal);f.speedLimit=detour.speed;
      if(detour.phase===3&&(v.playerControlled||game.player?.vehicle===v)&&mergeOccupied(game,v,f.goal)){
        // Keep the pilot above the junction until there is a gap. Never
        // mutate the shared plan or advance its rejoin flag from here.
        f.goal.y=detour.high;
        f.speedLimit=0;
      }
      return f.speedLimit;
    }
  }
  const graph=game.city.airways,closed=game.gameplay?.air?.closed;
  let e=f.edge;
  // Project onto the current leg. Only advance through the next node once
  // actually reached, so an impact never moves the route clock forward.
  samplePath(e,f.distance,point,tangent);
  const projected=side.copy(v.position).sub(point).dot(tangent);
  f.distance=clamp(f.distance+projected,0,e.length);
  let speed=safeSpeed(v,e,-f.distance,f.speed||(e.speedLimit||e.speed||32)*(.793+.206*v.variation));
  let d=f.distance+clamp(v.speed*.67,4,45);
  let next;
  let best=-Infinity;
  for(const id of e.next||[]){
    if(closed?.has(id))continue;
    const n=graph.edges[id],dir=n.direction;
    const score=id===f.nextId?3:dir[0]*tangent.x+dir[2]*tangent.z-(n.kind==='ramp'?.16:0);
    if(score>best){best=score;next=n}
  }
  f.nextEdgeId=next?.id??-1;
  if(next&&e.length-f.distance<118)speed=safeSpeed(v,next,e.length-f.distance,speed);
  if(!next)speed=Math.min(speed,Math.sqrt(2*v.spec.accel*(e.length-f.distance)));
  if(d>e.length&&next){
    d-=e.length;
    if(e.length-f.distance<Math.max(v.speed*.35,1.45)){
      link(v,next);f.nextId=-1;f.distance=0;f.targetOffset=0;
    }
    e=next;
  }
  samplePath(e,d,f.goal,tangent);
  f.laneOffset=damp(f.laneOffset,f.targetOffset,1.09,dt);
  f.goal.x+=tangent.z*f.laneOffset;
  f.goal.z-=tangent.x*f.laneOffset;
  if(v.playerControlled||game.player?.vehicle===v)speed=separate(game,v,tangent,dt,speed);
  f.speedLimit=speed;
  return speed;
}
function navigate(game,v,dt){
  const {flight:f,controls:c,spec:s,velocity:u,position:p}=v;
  let speed=f.speed,heading;
  if(f.nav==='lane')speed=lane(game,v,f,dt);
  else if(f.nav==='land'){
    const pad=f.pad,d=Math.hypot(p.x-pad.x,p.z-pad.z);
    if(d<.53&&v.speed<.83&&p.y>pad.y-.045)f.descending=true;
    if(d>2.1)f.descending=false;
    f.goal.set(pad.x,pad.y+(f.descending?-.08:Math.max(3,Math.min(14,d*.21))),pad.z);
    speed=Math.min(31,Math.sqrt(Math.max(0,d)*s.accel));
    if(d<4)heading=pad.heading||0;
  }
  const delta=side.copy(f.goal).sub(p);delta.y=0;const dist=delta.length();
  if(heading===undefined)heading=!f.hoverHold&&dist>.32?Math.atan2(delta.x,delta.z):v.heading;
  c.steer=clamp(headingError(heading-v.heading)*2.15,-1,1);c.lift=0;
  if(f.nav!=='lane')speed=Math.min(speed,dist*1.7,Math.sqrt(2*s.accel*dist));
  if(f.hoverHold)speed=Math.min(dist*1.5,8);
  delta.setLength(Math.min(s.vmax,speed));
  // Vector thrust in world space while turning towards the new leg.
  const change=Math.hypot(delta.x-u.x,delta.z-u.z);
  const a=Math.min(1,dt*s.accel*(f.hoverHold?2.5:1.65)/Math.max(.001,change));
  u.x=mix(u.x,delta.x,a);u.z=mix(u.z,delta.z,a);
  c.throttle=clamp(speed/s.vmax);c.brake=clamp((v.speed-speed)*.15);c.reverse=false;
  f.targetAltitude=f.goal.y;
}
function touchdown(game,v,f,impact){
  const p=v.position;
  if(impact>5&&!v.destroyed){
    v.damage((impact-5)*24,p);
    game.events.emit('vehicle:collision',{vehicle:v,impulse:impact,point:p.clone(),other:f.surface});
  }
  if(!f.powered||f.nav==='land'||(v.controls.lift<0&&v.speed<.4)){
    const park=f.nav==='land'||!f.powered;
    if(f.nav==='land'){
      v.heading=f.pad.heading||0;p.set(f.pad.x,f.pad.y,f.pad.z);f.nav='manual';
      game.events.emit('vehicle:landed',{vehicle:v,pad:f.pad});
    }
    v.velocity.set(0,0,0);v.speed=v.forwardSpeed=0;v.roll=v.pitch=v.yaw=0;
    f.gear=1;f.bob=0;f.transition=0;f.mode='ground';f.targetAltitude=p.y;
    if(park){v.parked=true;v.engineRunning=false;f.thrust=0;v.rpm=0;v.controls.throttle=v.controls.brake=0;v.lights.head=false}
  }else f.mode='ground';
}
export function fly(game,v,dt){
  const {flight:f,position:p,velocity:u,spec:s,controls:c}=v;
  const wasY=p.y,wasSpeed=v.forwardSpeed;
  if(f.powered){
    if(f.nav!=='manual')navigate(game,v,dt);
    const yaw=c.steer*(s.groundPod?1.53:1.81/(1+v.speed*.017));
    v.yaw=damp(v.yaw,yaw,5.71,dt);v.heading+=v.yaw*dt;
    const sin=Math.sin(v.heading),cos=Math.cos(v.heading);
    if(f.nav==='manual'){
      const gas=c.reverse?-c.throttle:c.throttle;
      const speed=u.x*sin+u.z*cos;
      const drag=c.brake*s.accel*1.91+Math.abs(speed)*(.097+.13*(1-Math.abs(gas)));
      const a=speed+gas*s.accel*dt;
      const thrust=clamp(a-clamp(a,-drag*dt,drag*dt),-s.vmax*.21,s.vmax);
      const slip=(u.x*cos-u.z*sin)*Math.exp(-dt*(s.bike?6.3:4.75));
      u.set(sin*thrust+cos*slip,u.y,cos*thrust-sin*slip);
      if(c.lift){
        f.targetAltitude=p.y+c.lift*(c.lift>0?13:10);f.climbing=true;
      }else if(f.climbing){
        f.targetAltitude=p.y+u.y*.184;f.climbing=false;
      }
      if(f.mode==='ground'&&c.throttle>.001&&!c.lift)f.targetAltitude=f.floor+(s.groundPod?.27:2.6);
    }
    v.forwardSpeed=u.x*sin+u.z*cos;
    v.speed=Math.hypot(u.x,u.z);
    if(s.groundPod)f.targetAltitude=f.floor+.27;
    const min=f.floor+((f.water||v.speed>3)&&f.nav!=='land'&&!s.groundPod?.48:0);
    f.targetAltitude=clamp(f.targetAltitude,min,6800);
    if(f.nav==='land'&&f.descending&&p.y<=f.floor+.014&&f.floor<f.pad.y-.25)f.descending=false;
    const dy=f.targetAltitude+f.bob-p.y;
    const rate=f.descending?clamp(dy*1.9,-3,2):clamp(dy*2.53,-18,23);
    const groundEffect=clamp(1-f.agl/(s.B*2.25));
    u.y+=clamp((rate-u.y)*5.7,-22,24+groundEffect*7)*dt;
    if(f.mode!=='landing')f.mode=v.speed>14?'cruise':f.agl>.025||dy>.021?'hover':'ground';
    const bank=clamp(-v.yaw*v.speed*.021,-.71,.71)*(s.bus||s.groundPod?.27:s.bike?1.34:1);
    v.roll=damp(v.roll,bank,5.5,dt);
    const accel=clamp((v.forwardSpeed-wasSpeed)/(s.accel*dt),-1,1);
    const flare=clamp(-u.y*.62)*clamp(1-f.agl/5)*clamp(f.agl/.47);
    const nose=accel*.109+c.throttle*.024-c.brake*.059-u.y*.009-.131*flare;
    v.pitch=damp(v.pitch,clamp(nose,-.23,.25),4.8,dt);
    f.transition=damp(f.transition,transition(v.speed),5.8,dt);
    f.nozzle=.723*(1-f.transition);
    // In fast flight the skimmer still vectors through climbs and turns.
    // Keep the nozzle, throat glow, exhaust and distortion on one axis.
    if(s.type==='skimmer')f.nozzle+=f.transition*clamp(.057+.31*Math.abs(v.roll)+.016*u.y+.19*v.pitch,-.145,.336);
    // The hover controller displaces the whole frame, including pilot, FX
    // and physics, by a few cm. Remove the old displacement on each step.
    const t=game.uniforms.uTime.value*1.74+v.id*1.76;
    const bob=f.mode==='hover'&&!s.groundPod?clamp(f.agl*.63)*clamp(1-v.speed/10)*
      (.031*Math.sin(t)+.014*Math.sin(t*1.71)):0;
    const heave=damp(f.bob,bob,7,dt);
    p.y+=heave-f.bob;f.bob=heave;
    const deploy=f.agl<2.7&&v.speed<10||f.nav==='land'&&f.agl<7;
    f.gear=clamp(f.gear+(deploy?1.43:-1.14)*dt);
    f.thrust=damp(f.thrust,clamp((f.mode==='ground'?.04:.457)+.36*c.throttle+.013*u.y-.054*groundEffect),7.9,dt);
  }else{
    u.y=Math.max(-83,u.y-9.81*dt);u.x*=1-dt*.16;u.z*=1-dt*.16;
    f.thrust=0;v.roll+=dt*f.spin;v.pitch+=dt*.371;v.heading+=dt*.77;
    v.speed=Math.hypot(u.x,u.z);
  }
  p.addScaledVector(u,dt);surface(game,f,v);
  // Check vertical approaches as well as the horizontal OBB sweep. Fixed
  // rooftops are not necessarily registered as walkable terrain.
  if((Math.abs(u.y)>.05||f.onRoof)&&(v.playerControlled||f.nav!=='lane')){
    const rising=u.y>0;f.onRoof=false;
    origin.set(p.x,wasY+(rising?s.height-.09:.09),p.z);
    const hit=game.physics?.raycast?.(origin,rising?up:down,Math.abs(u.y*dt)+.119,obstacles);
    if(hit&&Math.abs(hit.normal.y)>.7){
      if(rising){p.y=hit.point.y-s.height-.015;u.y=0;f.targetAltitude=p.y}
      else{f.floor=Math.max(f.floor,hit.point.y);f.onRoof=true}
    }
  }
  if(p.y<=f.floor+.014&&u.y<=0){
    const impact=-u.y;p.y=f.floor;u.y=0;
    if(f.nav!=='land'||f.descending&&Math.abs(f.floor-f.pad.y)<.21)touchdown(game,v,f,impact);
  }
  f.agl=Math.max(0,p.y-f.floor);f.altitude=p.y;f.verticalSpeed=u.y;
  v.rpm=v.engineRunning?660+f.thrust*3520:0;
  v.phase=(v.phase+dt*v.rpm*.104719755)%TAU;
  v.object.rotation.set(v.pitch,v.heading,v.roll,'YXZ');
}
