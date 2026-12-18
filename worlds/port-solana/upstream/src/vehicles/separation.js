import {clamp} from './geometry.js';
import {skyFleet} from './airframes.js';

// Gameplay selects the open return edge. During the vertical part of a
// diversion the normal lane probe has no tangent, so test the merge point
// against traffic swept through the descent and initial acceleration.
function crossesExit(v,exit,p,u,s,horizon){
  const x=p.x-exit.x,z=p.z-exit.z;
  if(x*x+z*z>280**2||Math.abs(p.y-exit.y)>12+Math.abs(u.y)*horizon)return false;
  const t=clamp(-(x*u.x+z*u.z)/(u.x*u.x+u.z*u.z+.001),0,horizon);
  const y=p.y+u.y*t-exit.y;
  if(y< -s.height-1.5||y>v.height+6)return false;
  // Use swept corner radii because the pilot may turn through 180 degrees.
  const space=Math.hypot(v.spec.w,v.spec.l)+Math.hypot(s.w,s.l)+2;
  return (x+t*u.x)**2+(z+t*u.z)**2<space*space;
}
export function mergeOccupied(game,v,exit){
  const horizon=clamp(.97+(v.position.y-exit.y)/8,1,2.7);
  for(const b of game.vehicles.list){
    if(b===v||b.spec.rail||b.destroyed)continue;
    if(crossesExit(v,exit,b.position,b.velocity,b.spec,horizon))return true;
  }
  const agents=game.gameplay.air.agents;
  if(agents)for(let i=0;i<agents.length;i++){
    const a=agents[i];
    // Stopped virtual agents at the return gate already yield to this
    // pilot. They have no active hull and cannot occupy the gate forever.
    if(a.vehicle||a.disabled||a.state==='landed'||a.state==='fall'||a.speed<1.5)continue;
    if(crossesExit(v,exit,a.position,a.velocity,skyFleet[a.type]||skyFleet.family_pod,horizon))return true;
  }
  return false;
}

// A traffic probe is shared by successive synchronous calls to lane(). It
// never substitutes for collision detection. It only sets navigation targets.
let own,tx,tz,nominal,request,limit,headway,clearance,leadSpeed,threat,overhead,occupied,verticalLimit,passFloor;
function sense(p,u,s,route,distance){
  const dx=p.x-own.position.x,dz=p.z-own.position.z;
  const r2=dx*dx+dz*dz;
  const radius=clamp(own.speed*2.7+72,90,278);
  if(r2>radius*radius)return;
  const dy=p.y-nominal;
  if(Math.abs(dy)>15+Math.abs(u.y)*2)return;
  const f=own.flight,along=dx*tx+dz*tz,across=dx*tz-dz*tx;
  const forward=u.x*tx+u.z*tz;
  const combined=own.spec.w+s.w+1.18;
  const nose=own.spec.l+s.l;
  const speed=Math.hypot(u.x,u.z);
  const track=route?.id===f.edgeId||route?.id===f.nextEdgeId;
  const lateral=forward<speed*.61&&speed>1.1;
  const dvx=u.x-own.velocity.x,dvz=u.z-own.velocity.z;
  const soon=clamp(-(dx*dvx+dz*dvz)/(dvx*dvx+dvz*dvz+.01),0,2.14);
  const projected=dy+(u.y-f.slope*own.speed)*soon;
  const closest=(dx+dvx*soon)**2+(dz+dvz*soon)**2;
  const buffer=Math.max(combined,nose)+2.25;
  const nearPath=Math.abs(projected)<s.height+1.18&&closest<buffer*buffer;
  // Crossing traffic can already be riding above the lane datum. Clear
  // the actual roof, including the broad wing corners of a turning bus.
  if(closest<(buffer+8)**2&&projected<4.1&&projected+s.height>3.9)
    passFloor=Math.max(passFloor,projected+s.height+1.35);
  if(Math.abs(dy)<s.height+1.6&&r2<(buffer+7)**2)occupied=true;
  const rising=u.y-f.slope*own.speed;
  const passing=f.passingHeight>0;
  if(closest<(buffer+2)**2){
    if(projected>3.7&&projected<8.38)overhead=true;
    if(Math.abs(rising)>1.3&&along>0){
      // A ramp or departing shuttle sweeps through one or both flight
      // levels. Yield before the crossing, even while completing a pass.
      const lower=Math.min(projected,dy),upper=Math.max(projected,dy);
      if(upper>-s.height-2&&lower<(passing?8.2:3.7)){
        verticalLimit=Math.min(verticalLimit,Math.max(0,(along-buffer-4)*.77));
      }
    }
  }
  if(Math.abs(dy)>s.height+1.5&&!nearPath)return;
  if(lateral||along<=0){
    // At converging nodes the two directions share a point. Braking cannot
    // resolve an oncoming or rear-end conflict, so use the upper lane.
    const approaching=forward<-.3&&along>0&&along<(own.speed-forward)*1.68+buffer;
    const entering=approaching&&Math.abs(across)<combined+5.5&&Math.abs(dy)<s.height+1;
    if(entering||(nearPath&&(soon>.01||r2<buffer*buffer)))threat=true;
    return;
  }
  const station=route?.id===f.edgeId?distance-f.distance:route?.id===f.nextEdgeId?f.edge.length-f.distance+distance:along;
  const gap=track?Math.min(station,along):along;
  if(gap<0||(!track&&Math.abs(across)>combined&&!nearPath))return;
  const target=clamp(nose+6+1.07*own.speed,30,80);
  const pace=Math.max(0,forward);
  const decel=own.spec.accel*1.49;
  const room=gap-nose-2.7;
  // Pace the lead aircraft before entering the emergency braking envelope.
  const braking=Math.sqrt(Math.max(0,pace*pace+2*decel*room));
  const desired=Math.max(0,pace+.77*(gap-target));
  const cap=Math.min(braking,desired);
  if(cap<limit){limit=cap;leadSpeed=pace}
  if(gap<headway)headway=gap;
  if(nearPath&&(room<2.9||own.speed>braking+.12))threat=true;
  if(nearPath&&request>pace+2.4)clearance=true;
}
export function separate(game,v,dir,dt,speed){
  const f=v.flight;
  own=v;request=limit=leadSpeed=speed;headway=Infinity;
  const inv=1/(Math.hypot(dir.x,dir.z)||1);
  tx=dir.x*inv;tz=dir.z*inv;
  f.slope=dir.y*inv;
  nominal=f.goal.y-f.slope*clamp(v.speed*.67,4,45);
  threat=occupied=clearance=overhead=false;verticalLimit=speed;passFloor=5.25;
  // Native transforms have authority. Virtual traffic is scanned before
  // the 76 m promotion radius, including the actual exit of the next edge.
  for(const other of game.vehicles.list){
    if(other===v||other.spec.rail||other.parked||other.destroyed)continue;
    sense(other.position,other.velocity,other.spec,other.flight?.edge,other.flight?.distance);
  }
  const agents=game.gameplay?.air?.agents;
  if(agents)for(let i=0;i<agents.length;i++){
    const a=agents[i];
    if(a.vehicle||a.disabled||a.state==='landed'||a.state==='fall')continue;
    if(Math.abs(a.position.y-nominal)>29||Math.abs(a.position.x-v.position.x)>278)continue;
    sense(a.position,a.velocity,skyFleet[a.type]||skyFleet.family_pod,a.route,a.distance);
  }
  f.trafficGap=headway;
  f.followTime=limit<speed*.84&&leadSpeed<speed*.86?f.followTime+dt:0;
  if(threat||!overhead&&f.followTime>1.87)f.passTime=1.32;
  else if(f.passTime>0&&(occupied||clearance))f.passTime=Math.max(.74,f.passTime-dt);
  else f.passTime=Math.max(0,f.passTime-dt);
  f.passingHeight=f.passTime>0?Math.max(f.passingHeight,Math.min(8.5,passFloor)):0;
  if(f.passingHeight){
    f.goal.y+=f.passingHeight;
    // Maintain matching speed until the entire keel clears the tallest bus.
    if(v.position.y-nominal>f.passingHeight-1.04)limit=speed;
  }
  own=null;
  return Math.min(limit,verticalLimit);
}
