import {Quaternion,Vector3} from 'three'
import {Ground,verge} from './crash-road.js'

const {abs,ceil,exp,max,min,sqrt}=Math
const previous=new Vector3(),face=new Vector3(),arm=new Vector3()
const spinQ=new Quaternion(),inverse=new Quaternion(),tilt=new Quaternion()

// The support calculation and the drawable use the very same bent chip.
// Distances here are in half widths and half lengths. A fragment lands on
// the actual lowest vertex, not on a sphere floating above its shadow.
export const chipVertices=[
  -.975,0,-.619, .277,.131,-1, .928,-.106,-.071, .279,.11,.853, -.725,-.083,.424,
  -.197,-.017,.992, .67,.067,-.635, -.826,-.01,-.164, .051,.163,.019
]
export function ballistic(){
  return {p:new Vector3(),v:new Vector3(),ground:new Ground()}
}

// Closed form linear drag with a constant gravitational acceleration. This
// is also used for buoyant smoke, where gravity is negative.
export function integrate(p,t){
  const k=p.drag
  if(k<1e-6){
    p.p.addScaledVector(p.v,t)
    p.p.y-=p.gravity*t*t*.5
    p.v.y-=p.gravity*t
    return
  }
  const decay=exp(-k*t),travel=(1-decay)/k
  p.p.addScaledVector(p.v,travel)
  p.p.y-=p.gravity*(t-travel)/k
  p.v.multiplyScalar(decay)
  p.v.y-=p.gravity*travel
}

export function support(p,normal){
  face.copy(normal).applyQuaternion(inverse.copy(p.q).conjugate())
  // An actual body part uses its authored silhouette. Reuse its small
  // convex support set for the ground, car roofs and tumbling torque.
  if(p.contour){
    const points=p.contour
    let best=Infinity,index=0
    for(let i=0;i<points.length;i+=3){
      const d=points[i]*face.x+points[i+1]*face.y+points[i+2]*face.z
      if(d<best){best=d;index=i}
    }
    arm.fromArray(points,index)
    return .0013-best
  }
  const x=face.x*p.width,y=face.y*p.width*p.bend,z=face.z*p.length
  let distance=Infinity,id=0
  for(let i=0;i<chipVertices.length;i+=3){
    const value=chipVertices[i]*x+chipVertices[i+1]*y+chipVertices[i+2]*z
    if(value<distance){distance=value;id=i}
  }
  arm.set(chipVertices[id]*p.width,chipVertices[id+1]*p.width*p.bend,chipVertices[id+2]*p.length)
  return .0013-distance
}

export function release(p,d,fromCar=true){
  p.bounces=0
  p.wakeDelay=0
  p.trail=.003
  p.sliding=p.settled=false
  if(p.q){
    p.reach=sqrt(p.width*p.width+p.length*p.length+(p.thickness||0)**2)
    p.radiusHit=.003+min(.069,.325*p.reach)
    p.inertia=.325*p.reach*p.reach
  }else{
    p.radiusHit=p.clearance=.006+.41*p.radius
    p.reach=p.clearance
  }
  const g=p.ground
  g.locate(p.p,d)
  // Contact patches extend beyond a corner on a sideswipe. Start on
  // the correct side of the beam, even when the mesh is already crushed.
  if(fromCar)verge(p,g.l,g.y,true)
  if(p.q)p.clearance=support(p,g.up)
  if(!g.drop&&g.h<p.clearance){
    p.p.addScaledVector(g.up,p.clearance-g.h)
    g.locate(p.p,g.d)
  }
}

export function align(p,n,weight){
  const normal=face.set(0,1,0).applyQuaternion(p.q)
  if(normal.dot(n)<0)normal.negate()
  tilt.setFromUnitVectors(normal,n).multiply(p.q)
  p.q.slerp(tilt,weight).normalize()
}

function land(p,g,t){
  const n=g.up,vel=p.v
  if(g.h>p.reach+.003){p.sliding=false;return}
  const gap=p.q?support(p,n):p.clearance
  if(g.h>gap+.0001){p.sliding=false;return}
  const vn=vel.dot(n)
  if(!p.q){
    p.p.addScaledVector(n,gap-g.h)
    g.y+=(gap-g.h)*n.y
    g.h=gap
    if(vn>=0)return
    p.bounces++
    p.trail=0
    vel.addScaledVector(n,-vn).multiplyScalar(.737).addScaledVector(n,-.504*vn)
    p.luminance*=.824-(p.wet||0)*.397
    if(p.bounces>=3)p.age=max(p.age,p.life*.865)
    return
  }

  // The lowest corner acts through a lever about the current tumble axis.
  // Local impulse transfer conserves tangential momentum until friction,
  // so a flat chip slides while a leading corner can flip it over.
  let impulse=0
  const lever=arm.cross(face).dot(p.axis)
  const approaching=vn+lever*p.spin
  if(!p.sliding&&approaching<0){
    if(vn< -1.6&&g.road)p.glance?.(n,-vn,g.origin)
    const bounce=approaching<-.63?p.elastic:0
    impulse=-(1+bounce)*approaching/(1+lever*lever/p.inertia)
    p.spin=(p.spin+impulse*lever/p.inertia)*.718
    p.bounces++
  }
  const normalSpeed=max(0,vn+impulse)
  const slide=p.sliding||normalSpeed<.298
  vel.addScaledVector(n,-vn)
  const speed=vel.length()
  const mu=g.road?p.friction:.681
  const friction=mu*max(impulse,-vn,slide?9.81*t:0)
  if(speed>0)vel.multiplyScalar(max(0,1-friction/speed))
  if(slide){
    p.sliding=true
    p.spin*=exp(-10*t)
    const stop=speed<.128&&abs(p.spin)<2.57
    align(p,n,stop?1:1-exp(-27*t))
    if(stop){
      p.spin=0
      vel.set(0,0,0)
      p.settled=true
    }
  }else vel.addScaledVector(n,normalSpeed)
  p.clearance=support(p,n)
  g.y+=(p.clearance-g.h)*n.y
  p.p.addScaledVector(n,p.clearance-g.h)
  // Keep the contact patch directly beneath the final supported position.
  // Tiny tangential offsets from the normal correction are immaterial.
  g.origin.copy(p.p).addScaledVector(n,-p.clearance)
  g.h=p.clearance
}

// elapsed may be shorter than the frame on a delayed flash. Match the
// moving surface to the corresponding final portion of that frame.
export function advance(p,elapsed,field,frame=elapsed){
  if(p.wakeDelay>0)p.wakeDelay=max(0,p.wakeDelay-elapsed)
  if(elapsed<=0||p.age>=p.life||(p.settled&&!field?.moving))return
  const g=p.ground,steps=min(18,max(1,ceil(elapsed*60-1e-8)))
  const t=elapsed/steps,part=t/frame
  for(let i=0;i<steps;i++){
    const t1=1-(steps-1-i)*part
    previous.copy(p.p)
    if(!p.settled){
      p.trail+=t
      integrate(p,t)
      if(p.q){
        p.q.multiply(spinQ.setFromAxisAngle(p.axis,p.spin*t))
        p.spin*=exp(-.235*p.drag*t)
      }
    }
    field?.touch(p,previous,t1-part,t1,t)
    if(p.settled)continue
    const l=g.l,y=g.y
    g.locate(p.p,g.d,l)
    if(g.vault||max(abs(l),abs(g.l))+p.radiusHit>4.35)verge(p,l,y)
    if(abs(g.l)>10.4||g.drop&&g.y<-.32){
      p.age=p.life
      return
    }
    if(!g.drop)land(p,g,t)
    if(p.settled)return
  }
}
