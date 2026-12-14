import {Vector3} from 'three'
import {clamp} from './route.js'

// Parallel thin-lens samples about the optical axis. The off-axis shift keeps
// every point on the plane in focus stationary across all sub-exposures.
// The centre produces an immediate sharp preview while the player is panning.
export const apertures=['Deep focus','ƒ/2.8','ƒ/1.4']
export const stops=[Infinity,2.8,1.4]
export const focusLabels=['Car','Landscape']
export const cabinFocus=['Wheel','Landscape','Dials','Selector']
export function stillSamples(orbit,exporting=false){
  return orbit?.aperture?(exporting?24:16):8
}
const iris=[[0,0]]
for(const [r,n,phase] of [[.704,7,.217],[.376,3,.724],[.927,5,.336],[.583,3,.031],[.86,5,.911]]){
  for(let i=0;i<n;i++){
    const a=phase+i*2*Math.PI/n
    iris.push([Math.cos(a)*r,Math.sin(a)*r])
  }
}
const axis=new Vector3()
const toward=new Vector3()
export class PhotoLens{
  constructor(){
    this.origin=new Vector3()
    this.radius=0
    this.focus=0
  }
  set(cam,car,orbit,cockpit){
    this.origin.copy(cam.position)
    this.radius=0
    if(!orbit?.aperture||!stops[orbit.aperture])return
    const focal=cam.getFocalLength()*.001
    axis.set(0,0,1).applyQuaternion(car.quaternion)
    toward.set(0,0,1).applyQuaternion(cam.quaternion)
    if(orbit.seat&&cockpit){
      // Measure the actual column in the sprung chassis, including roll.
      // Focus on its optical depth, not the slant range from a side seat.
      const point=axis.copy(cockpit.pivot)
      if(orbit.focus===2)point.z-=.352
      if(orbit.focus===3)point.copy(cockpit.selector)
      point.applyQuaternion(cockpit.root.quaternion).add(cockpit.root.position)
      this.focus=orbit.focus===1?52:Math.max(.236,point.sub(cam.position).dot(toward)*-1)
      this.radius=clamp(focal/(2*stops[orbit.aperture]),.0015,.013)
      return
    }
    // Start near the midline, then bias toward the visible badge or door.
    // Approximate the support of the Verona's ellipsoid along the view axis.
    const facing=axis.dot(toward)
    const extent=Math.sqrt(.78+3.46*facing*facing)
    const range=cam.position.distanceTo(car.position)
    this.focus=orbit.focus?88:Math.max(1.34,range-extent*.78)
    this.radius=clamp(focal/(2*stops[orbit.aperture]),.0015,.032)
  }
  sample(cam,index){
    // Always return to the unshifted frustum. Never accumulate lens motion.
    cam.updateProjectionMatrix()
    if(!this.radius)return
    const point=iris[index%iris.length]
    const x=point[0]*this.radius,y=point[1]*this.radius
    cam.position.copy(this.origin)
    cam.translateX(x)
    cam.translateY(y)
    cam.updateMatrixWorld()
    const m=cam.projectionMatrix.elements
    m[8]-=m[0]*x/this.focus
    m[9]-=m[5]*y/this.focus
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
}
