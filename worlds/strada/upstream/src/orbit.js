import {Vector3} from 'three'
import {limitView} from './photo-views.js'
import {roadPoint,ranges,tunnels,smooth,clamp} from './route.js'
const aim=new Vector3()
const {abs,atan,cos,max,min,sin,sqrt,tan,PI}=Math

// Place orbit cameras in road coordinates. Following the horizontal curve
// keeps the lens clear of guardrails around bends and below the tunnel roof.
export function orbitCamera(cam,s,carPosition,orbit){
  const {d,l}=s,aspect=cam.aspect
  const a=orbit.azimuth*(orbit.garage&&l<0?-1:1)
  const cross=sin(a),reach=orbit.radius*cos(orbit.pitch)
  const available=max(.182,(orbit.finish?7.2:4.023)+l*Math.sign(cross))
  const length=min(reach,available/max(.001,abs(cross)))
  const lift=orbit.radius*sin(orbit.pitch)
  const above=sqrt(max(0,3.8*3.8-length*length))
  const station=d-length*cos(a),offset=l-length*cross
  const roof=ranges(station,tunnels,14)?4.69:9.25
  let height=.61+max(lift,above)
  if(s.nearby)for(const t of s.nearby){
    const dx=t.l-offset,dz=t.d-station
    if(!t.active||abs(dz)>3.36||abs(dx)>3.36)continue
    // Rise smoothly when a passing vehicle would touch the near plane.
    const blend=1.-smooth(2.42,3.36,sqrt(dx*dx+dz*dz))
    height=max(height,2.284*blend)
  }
  roadPoint(station,offset,min(roof,height),cam.position)
  aim.copy(carPosition)
  aim.y+=orbit.height??.71
  cam.lookAt(aim)
  const scale=orbit.radius/max(cam.position.distanceTo(aim),2.71)
  const portrait=orbit.garage&&aspect<.93
  const vertical=portrait?clamp(1.19/aspect,1.56,3.3):orbit.shift?clamp(1.73/aspect,1,1.98):clamp(1.42/aspect,1,2.4)
  cam.fov=clamp(2*atan(tan(orbit.fov*PI/360)*scale*vertical)*180/PI,17,94)
  if(portrait)cam.setViewOffset(aspect,1,0,.303,aspect,1)
  else if(orbit.shift)cam.setViewOffset(aspect,1,-orbit.shift*aspect*smooth(.65,1.24,aspect),0,aspect,1)
}

// Gesture deltas are incremental. Dropping one touch from a pinch therefore
// returns directly to orbit without jumping back to the original pointer.
export class OrbitGesture {
  points=new Map()
  start(id,x,y){
    if(this.points.size>=2)return false
    this.points.set(id,{x,y})
    return true
  }
  move(orbit,id,x,y){
    const p=this.points.get(id)
    if(!p||!orbit)return false
    const dx=x-p.x,dy=y-p.y
    if(this.points.size===2){
      let q
      for(const [key,v] of this.points)if(key!==id)q=v
      const old=max(12,Math.hypot(p.x-q.x,p.y-q.y)),now=max(12,Math.hypot(x-q.x,y-q.y))
      orbit.fov=clamp(360/PI*atan(tan(orbit.fov*PI/360)*old/now),18,72)
    }
    orbit.azimuth+=dx*.006/this.points.size
    const pitch=orbit.pitch+dy*.005/this.points.size
    orbit.pitch=orbit.seat?pitch:clamp(pitch,.014,1.42)
    limitView(orbit)
    p.x=x;p.y=y
    return true
  }
  end(id){this.points.delete(id);return !this.points.size}
  clear(){this.points.clear()}
}
