import {Quaternion,Vector3} from 'three'
import {clamp} from './route.js'
import {lineup} from './motor.js'
import {setup} from './chassis.js'
import {skinFor,uncrumple} from './crash-skin.js'
import {support,align} from './debris.js'

const {abs,min,max,sign,sqrt,atan2,exp}=Math
const v=new Vector3(),relative=new Vector3(),surface=new Vector3(),n=new Vector3()
const a=new Vector3(),b=new Vector3(),origin=new Vector3()
const restA=new Vector3(),restB=new Vector3()
const q=new Quaternion(),delta=new Quaternion()

// A rain of small chips does not need triangle queries on all six shells.
// Fit adjacent planes to each Blender bonnet, windscreen, tail and roof.
// Use the same chamfer locations as the two-body solver at bumper height.
// The three local traffic variants keep their donors' wheelbase and
// bumper positions. The estate, crossover and van have much taller cabins.
const cabins=[
  {roof:1.473,lip:.76,glass:-1.09,cowl:.951,start:-.15,end:1.68,hatch:.932,shoulder:3.21},
  {roof:1.647,lip:.891,glass:-1.19,cowl:1.083,start:-.235,end:1.73,hatch:1.017,shoulder:3.52},
  {roof:1.742,lip:.873,glass:-1.69,cowl:1.066,start:-.51,end:2.035,hatch:.983,shoulder:4.87}
]
const hulls=Array.from({length:6},(_,index)=>{
  const id=index%3,{nose,tail}=setup[id]
  const cabin=cabins[index-3]
  const width=lineup[id].edge-.011,roof=cabin?.roof??[1.313,1.251,1.274][id]
  const shoulder=[.178,.137,.091][id]
  const planes=[]
  function plane(x,y,z,d){
    const len=sqrt(x*x+y*y+z*z)
    return {x:x/len,y:y/len,z:z/len,d:d/len}
  }
  const clip=(x,y,z,d)=>planes.push(plane(x,y,z,d))
  clip(0,0,-1,nose-.027)
  clip(0,0,1,tail-.023)
  clip(0,-1,0,-[.114,.097,.119][id])
  clip(0,1,0,roof)
  // Two slopes meet at the base of the windscreen. A single convex cap
  // would turn the centre of the roof into a ramp.
  const lip=cabin?.lip??[.55,.535,.548][id]
  const slope=cabin?(cabin.cowl-lip)/(nose+cabin.glass):.181
  const incline=cabin?(roof-cabin.cowl)/(cabin.start-cabin.glass):.575
  const glass=cabin?.glass??-1.13
  const bonnet=lip+slope*nose
  const screen=plane(0,1,-incline,bonnet+glass*(slope-incline))
  screen.bonnet=plane(0,1,-slope,bonnet)
  screen.junction=glass
  planes.push(screen)
  const rear=cabin?(roof-cabin.hatch)/(tail-cabin.end):.295
  clip(0,1,rear,(cabin?.hatch??[.867,.827,.808][id])+rear*tail)
  const pillar=cabin?.shoulder??2.07
  for(const s of [-1,1]){
    clip(s,0,0,width)
    clip(s,0,-shoulder/.298,width+shoulder*((nose-.028)/.298-1))
    clip(s,0,shoulder/.232,width+shoulder*((tail-.018)/.232-1))
    clip(pillar*s,1,0,(cabin?1.025:.785)+width*pillar)
  }
  return {planes,roof}
})

// Point velocity rather than centre velocity. A spinning car can be moving
// forward while its tail sweeps across the road in the other direction.
export function pointVelocity(car,state,x,z,speed=state.vel??state.speed??0,y=.549){
  const yaw=state.rot||0,pitch=state.pitchRate||0,roll=state.rollRate||0
  return new Vector3((state.sideVel||0)-yaw*z-roll*y,(state.heaveRate||0)+roll*x-pitch*z,
    yaw*x+pitch*y-speed).applyQuaternion(car.quaternion)
}

function local(point,body,alpha,out){
  q.copy(body.fromQ).slerp(body.toQ,alpha)
  origin.lerpVectors(body.from,body.to,alpha)
  out.subVectors(point,origin).applyQuaternion(q.conjugate())
  q.conjugate()
}

function atSurface(body,point){
  v.subVectors(point,origin)
  surface.crossVectors(body.omega,v).add(body.velocity)
}

// Segment clipping in a moving local frame catches a fast passing car
// even when neither endpoint lies inside its bumper. A newly shed piece
// embedded in a panel exits via the nearest face without an extra kick.
function deflect(p,body,dt){
  let entry=0,exit=1,face=null,near=null,least=Infinity
  const r=p.radiusHit
  const first=body.skin?uncrumple(body.skin,a,restA):a
  const last=body.skin?uncrumple(body.skin,b,restB):b
  for(const profile of body.planes){
    const plane=profile.bonnet&&last.z<profile.junction?profile.bonnet:profile
    const {x,y,z,d}=plane
    const reach=p.q&&y>.65?support(p,n.set(x,y,z).applyQuaternion(q)):r
    const start=d+reach-(x*first.x+y*first.y+z*first.z)
    const end=d+reach-(x*last.x+y*last.y+z*last.z)
    if(start<0){
      if(end<0)return false
      const t=start/(start-end)
      if(t>entry){entry=t;face=plane}
    }else if(end<0)exit=min(exit,start/(start-end))
    if(entry>exit)return false
    if(end<least){least=end;near=plane}
  }
  if(!face){
    if(least<0)return false
    face=near
    entry=1
  }
  n.set(face.x,face.y,face.z).applyQuaternion(q)
  const top=p.q&&face.y>.65
  const gap=top?support(p,n):r
  p.p.lerpVectors(a,b,entry).applyQuaternion(q).add(origin)
  p.p.addScaledVector(n,.0012+(entry===1?least:0))
  atSurface(body,p.p)
  relative.subVectors(p.v,surface)
  const vn=relative.dot(n)
  if(vn<0){
    if(vn< -3.2)p.glance?.(n,-vn,p.p,gap)
    relative.addScaledVector(n,-vn)
    if(top&&vn>-.83){
      // A plate resting on a moving bonnet carries its surface velocity.
      // It slides free when the pitch or deceleration exceeds friction.
      const speed=relative.length()
      if(speed>0)relative.multiplyScalar(max(0,1+p.friction*vn/speed))
      align(p,n,1-exp(-26*dt))
      p.p.addScaledVector(n,support(p,n)-gap)
      p.spin*=exp(-12*dt)
    }else{
      const e=p.q?p.elastic*.73:.338
      relative.multiplyScalar(.802).addScaledVector(n,-vn*e)
      if(p.q)p.spin*=-.72
    }
    p.v.copy(surface).add(relative)
    p.trail=0
    if(p.q)p.sliding=false
  }
  // Integrate only the relative remainder. The transformed contact point
  // is already at the *end* of the sweep, including the car's translation.
  if(entry<1)p.p.addScaledVector(relative,(1-entry)*dt)
  return true
}

function wheelPickup(p,body){
  if(p.wakeDelay>0||min(a.y,b.y)>.184||max(a.y,b.y)<-.16)return false
  const dz=b.z-a.z
  for(const hub of body.hubs){
    const f=abs(dz)<.00001?1:clamp((hub.z-a.z)/dz,0,1)
    const x=a.x+(b.x-a.x)*f-hub.x
    if(abs(x)>.143+p.radiusHit)continue
    const y=a.y+(b.y-a.y)*f-hub.y,z=a.z+dz*f-hub.z
    if(y*y+z*z>(hub.r+p.radiusHit+.019)**2)continue
    const speed=max(abs(hub.roll),body.speed)
    if(speed<1.6)continue
    // At ground level the tread travels backwards relative to the hub.
    // The chip gets a fraction of that velocity plus a sideways impulse
    // away from the contact strip. The tyre remains kinematic.
    const side=sign(x)||sign(hub.x),kick=min(5.8,.51+.129*speed)
    v.set(side*kick,.43+kick*.61,.135*hub.roll).applyQuaternion(q)
    p.v.multiplyScalar(.28).addScaledVector(body.velocity,.32).add(v)
    p.settled=p.sliding=false
    p.spin=side*(11+kick*4.9)
    p.bounces=0
    p.wakeDelay=.226
    p.trail=0
    return true
  }
  return false
}

class Sweep {
  constructor(){
    this.from=new Vector3();this.to=new Vector3()
    this.fromQ=new Quaternion();this.toQ=new Quaternion()
    this.velocity=new Vector3();this.omega=new Vector3()
    this.hubs=Array.from({length:4},()=>new Vector3())
  }
  sample(car,state,dt){
    const tracked=this.car===car&&this.state===state&&dt>0
    this.car=car
    this.state=state
    const variant=car.data.variant>=3?car.data.variant:car.data.id
    const hull=hulls[variant]??hulls[car.data.id]??hulls[0]
    this.planes=hull.planes
    this.roof=hull.roof
    const shell=car.shell
    this.skin=skinFor(shell.geometry)
    shell.updateWorldMatrix(true,false)
    this.from.copy(this.to)
    this.fromQ.copy(this.toQ)
    this.to.setFromMatrixPosition(shell.matrixWorld)
    this.toQ.setFromRotationMatrix(shell.matrixWorld)
    // Pool reassignments, route jumps and a newly visible actor must never
    // create a kilometre-long sweep or a spurious impulse.
    const continuous=tracked&&this.to.distanceToSquared(this.from)<(.085+dt*144)**2
    if(continuous){
      this.velocity.subVectors(this.to,this.from).multiplyScalar(1/dt)
      if(this.velocity.lengthSq()>122*122)this.velocity.setLength(122)
      delta.copy(this.fromQ).conjugate().premultiply(this.toQ)
      this.omega.set(delta.x,delta.y,delta.z)
      const length=this.omega.length()
      if(length>1e-8){
        const rate=min(7,2*atan2(length,abs(delta.w))/dt)
        this.omega.multiplyScalar((delta.w<0?-rate:rate)/length)
      }
    }else{
      this.from.copy(this.to)
      this.fromQ.copy(this.toQ)
      this.velocity.set(state.sideVel||0,0,-(state.vel??state.speed??0)).applyQuaternion(car.quaternion)
      this.omega.set(0,-(state.rot||0),0)
    }
    this.speed=min(122,this.velocity.length())
    this.moving=this.speed>1.5
    this.left=min(this.from.x,this.to.x)-2.94
    this.right=max(this.from.x,this.to.x)+2.94
    this.front=min(this.from.z,this.to.z)-2.94
    this.rear=max(this.from.z,this.to.z)+2.94
    this.low=min(this.from.y,this.to.y)-.96
    this.high=max(this.from.y,this.to.y)+this.roof+.838
    q.copy(this.toQ).conjugate()
    const wheels=car.rims
    this.hubs.length=wheels.length
    for(let i=0;i<wheels.length;i++){
      const wheel=wheels[i],hub=this.hubs[i]??(this.hubs[i]=new Vector3())
      hub.copy(wheel.position).applyMatrix4(car.matrixWorld).sub(this.to).applyQuaternion(q)
      hub.r=wheel.userData.radius-(wheel.userData.pressureDrop||0)
      const roll=continuous&&hub.angle!==undefined?(hub.angle-wheel.rotation.x)*hub.r/dt:state.vel??state.speed??0
      hub.roll=clamp(roll,-119,119)
      hub.angle=wheel.rotation.x
      if(abs(hub.roll)>1.5)this.moving=true
    }
  }
  touch(p,last,t0,t1,dt){
    const at=p.p
    if((at.x<this.left&&last.x<this.left)||(at.x>this.right&&last.x>this.right)||
       (at.z<this.front&&last.z<this.front)||(at.z>this.rear&&last.z>this.rear)||
       (at.y<this.low&&last.y<this.low)||(at.y>this.high&&last.y>this.high))return
    if(p.settled&&!this.moving)return
    local(last,this,t0,a)
    local(at,this,t1,b)
    if(p.q&&this.moving&&wheelPickup(p,this))return
    if(p.settled||min(a.y,b.y)>this.roof+.34||max(a.y,b.y)<.036)return
    deflect(p,this,dt)
  }
}

// Only build sweeps while there is something that can hit them. The
// traffic list is ordered by distance. Three nearby bodies plus the
// player cover a pileup without scanning the entire stream per particle.
export class MotionField {
  constructor(){
    this.items=Array.from({length:4},()=>new Sweep())
    this.clear()
  }
  clear(){
    for(const body of this.items)body.car=body.state=body.skin=null
    this.count=0
    this.moving=false
  }
  add(car,state,dt){
    const i=this.count++
    if(this.items[i].car!==car){
      for(let j=i+1;j<this.items.length;j++)if(this.items[j].car===car){
        const old=this.items[i]
        this.items[i]=this.items[j];this.items[j]=old
        break
      }
    }
    this.items[i].sample(car,state,dt)
    this.moving||=this.items[i].moving
  }
  sample(car,state,lookup,dt){
    this.count=0
    this.moving=false
    this.add(car,state,dt)
    if(lookup&&state.nearby){
      for(const other of state.nearby){
        if(this.count>=this.items.length||abs(other.d-state.d)>84)break
        if(other.active===false)continue
        const mesh=lookup(other)
        if(mesh&&mesh!==car)this.add(mesh,other,dt)
      }
    }
    for(let i=this.count;i<this.items.length;i++)this.items[i].car=this.items[i].state=this.items[i].skin=null
  }
  touch(p,last,t0,t1,dt){
    for(let i=0;i<this.count;i++)this.items[i].touch(p,last,t0,t1,dt)
  }
}
