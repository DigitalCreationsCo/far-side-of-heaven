import {Vector3} from 'three';
import {clamp} from './geometry.js';

const hitNormal=new Vector3(),zero=new Vector3();
const abs=Math.abs;

// Project the two chassis onto both pairs of edge normals. The shortest separating
// translation is also the normal used by the normal and tangential impulse solver.
function chassis(a,b){
  const dx=a.position.x-b.position.x,dz=a.position.z-b.position.z;
  const ac=Math.cos(a.heading),as=Math.sin(a.heading),bc=Math.cos(b.heading),bs=Math.sin(b.heading);
  let depth=Infinity;
  for(let i=0;i<4;i++){
    const c=i<2?ac:bc,s=i<2?as:bs;
    const x=i%2?s:c,z=i%2?c:-s;
    const sep=dx*x+dz*z;
    const overlap=abs(ac*x-as*z)*a.boxHalf.x+abs(as*x+ac*z)*a.boxHalf.z+
      abs(bc*x-bs*z)*b.boxHalf.x+abs(bs*x+bc*z)*b.boxHalf.z-abs(sep);
    if(overlap<=0)return 0;
    if(overlap<depth){depth=overlap;hitNormal.set(x,0,z).multiplyScalar(sep<0?-1:1)}
  }
  return depth;
}

function impact(game,a,b,normal,depth,other){
  // Monotonic count of actual chassis resolutions, including low-speed
  // overlaps below the event threshold and within the damage cooldown.
  a.contactCount++;
  if(b)b.contactCount++;
  const {x,z}=normal;
  const m=b?b.spec.mass/(a.spec.mass+b.spec.mass):1;
  const u=b?.velocity||zero;
  const vx=a.velocity.x-u.x,vz=a.velocity.z-u.z;
  const closing=-(vx*x+vz*z);
  a.position.addScaledVector(normal,(depth+.002)*m);
  if(b){b.position.addScaledVector(normal,-(depth+.002)*(1-m));b.parked=false}
  if(closing<.01)return;
  const j=closing*1.136,friction=clamp(z*vx-x*vz,-j*.378,j*.378);
  const dx=x*j-z*friction,dz=z*j+x*friction;
  a.velocity.x+=dx*m;a.velocity.z+=dz*m;
  if(b){b.velocity.x-=dx*(1-m);b.velocity.z-=dz*(1-m)}
  for(const v of b?[a,b]:[a]){
    v.speed=Math.hypot(v.velocity.x,v.velocity.z);
    v.forwardSpeed=v.velocity.x*Math.sin(v.heading)+v.velocity.z*Math.cos(v.heading);
  }
  if(closing<.95)return;
  const c=Math.cos(a.heading),s=Math.sin(a.heading);
  const xx=x*c-z*s,zz=x*s+z*c;
  const ax=a.boxHalf.x*clamp(-xx*3,-1,1),az=a.boxHalf.z*clamp(-zz*3,-1,1);
  const point=a.local(ax,Math.min(.705,a.spec.hip*.666),az);
  const torque=clamp((az*xx-ax*zz)*closing*.061,-1.04,1.04);
  a.yaw+=torque*m;
  if(b)b.yaw-=torque*(1-m);
  const resolve=(v,object,delta)=>{
    if(v.damageTimer>0)return;
    v.damageTimer=.178;
    if(delta>2.4)v.damage((delta-2.4)*11.7,point);
    game.events.emit('vehicle:collision',{vehicle:v,other:object,impulse:delta,point});
  };
  resolve(a,b||other,closing*m);
  if(b)resolve(b,a,closing*(1-m));
}

const pedCooldown=new WeakMap();
export function contacts(game,v){
  const {physics}=game,{position:p,spec:s}=v;
  if(!physics?.collideOBB||v.submerged)return;
  const center=v.boxCenter.copy(p);center.y+=v.height*.5+.068;
  const fixed=physics.collideOBB(center,v.boxHalf,v.heading);
  for(const hit of fixed)if(hit.depth>.0001)impact(game,v,null,hit.normal,hit.depth,hit.entity||hit.tag);
  if(!physics.queryDynamic)return;
  for(const other of physics.queryDynamic(p.x,p.z,s.l+.87)){
    if(v===other||!other.position)continue;
    const q=other.position;
    if(other.spec&&other.boxHalf){
      if(q.y>p.y+v.height||p.y>q.y+other.height)continue;
      const depth=chassis(v,other);
      if(depth>0)impact(game,v,other,hitNormal,depth);
    }else if(v.speed>1.95&&other.alive&&!other.vehicle&&!other.transition&&q.y<p.y+v.height&&q.y+1.62>p.y){
      const c=Math.cos(v.heading),h=Math.sin(v.heading),dx=q.x-p.x,dz=q.z-p.z;
      const side=dx*c-dz*h,along=dx*h+dz*c;
      if(abs(side)>s.w+.205||abs(along)>s.l+.19)continue;
      const now=game.uniforms.uTime.value;
      if((pedCooldown.get(other)??-1)>now)continue;
      pedCooldown.set(other,now+.86);
      const direction=side>0?1:-1,push=s.w+.287-abs(side);
      q.x+=c*push*direction;q.z-=h*push*direction;
      other.velocity?.copy(v.velocity).multiplyScalar(.766);
      game.events.emit('vehicle:hitPed',{vehicle:v,ped:other,speed:v.speed});
    }
  }

}
