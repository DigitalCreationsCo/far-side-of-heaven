import { MathUtils } from 'three'
import type { Object3D } from 'three'

const {clamp,damp,smoothstep}=MathUtils
const {PI,sin,cos,abs}=Math
export const walkSpeed=1.69,runSpeed=3.12

// Shorten the stride and the distance travelled together when walking
// across the camera. Keep the same footfall rhythm as ordinary walking.
export const paceScale=(lateral:number)=>1-.32*lateral*lateral

export class StepCycle {
  cycle=PI/2
  stride=.77
  weight=0
  run=0
  turn=0
  pivot=0
  direction=0
  lateral=0
  forward=1
  heading=0
  private backing=false

  reset(){
    this.cycle=PI/2
    this.weight=this.run=this.turn=this.pivot=this.direction=0
    this.lateral=this.heading=0
    this.backing=false
    this.forward=1
  }

  // The inside foot opens first when setting off sideways. A reversal
  // takes several short steps even if there's very little translation.
  steer(dt:number,angle:number){
    if(!this.weight && !this.turn && angle>.3)this.cycle=1.5*PI
    // Integrate a critically damped spring on the remaining yaw. Limit
    // its input for large turns so a reversal starts with the same ease
    // as a quarter turn and settles without swinging back.
    const frequency=14,maxRate=6.25
    const limit=2*maxRate/frequency
    const offset=clamp(angle,-limit,limit)
    const rate=this.turn*maxRate
    const change=(frequency*offset-rate)*dt
    const decay=Math.exp(-frequency*dt)
    this.turn=(rate+frequency*change)*decay/maxRate
    // Keep short steps through a change of turn direction.
    this.pivot=damp(this.pivot,abs(this.turn),15,dt)
    return offset-(offset+change)*decay
  }

  advance(dt:number,distance:number,speed:number,crouch:number,rotation:number){
    const lateral=sin(this.direction),forward=cos(this.direction)
    if(!this.weight){
      if(abs(lateral)>.3)this.cycle=lateral>0?1.5*PI:.5*PI
      this.lateral=lateral
      this.forward=forward
    }else{
      this.lateral=damp(this.lateral,lateral,17,dt)
      this.forward=damp(this.forward,forward,17,dt)
    }
    const pace=speed/paceScale(lateral)
    this.weight=damp(this.weight,Math.min(pace/walkSpeed,1),14,dt)
    // Turn the stride underneath the presenter, not the camera rig.
    // Walk backwards on rear diagonals. Hysteresis avoids flipping the
    // stance when the camera or a wall nudges the direction sideways.
    this.backing=forward<(this.backing?-.18:-.38)
    const heading=this.backing?Math.atan2(-lateral,-forward):Math.atan2(lateral,Math.max(0,forward))
    this.heading=damp(this.heading,this.heading+clamp(heading-this.heading,-.86,.86),11,dt)
    // Keep the running posture through a cut, even as the player brakes.
    this.run=damp(this.run,smoothstep(pace,walkSpeed,runSpeed),10-9.5*abs(this.turn),dt)
    const step=.77+.29*this.run
    this.stride=step*paceScale(this.lateral)*(1-.38*crouch)
    if(this.weight<.001 && this.pivot<.001 && abs(this.turn)<.001)this.reset()
    const old=Math.floor(this.cycle/PI)
    // Use the faster of the linear and angular cadences, never add them.
    this.cycle+=PI*Math.max(distance/this.stride,abs(rotation)/1.68)
    return Math.floor(this.cycle/PI)!==old
  }
}

// Cache the sole's contact point before applying the heel/toe roll. During
// a turn the planted foot stays in station coordinates until it pushes off.
export class FootPlant {
  private worldX=0
  private worldZ=0
  private heading=0
  private grounded=false
  private locked=false
  x=0
  z=0
  yaw=0

  update(root:Object3D,scale:number,x:number,z:number,yaw:number,swing:number,steps:StepCycle){
    if(!steps.weight && !steps.turn){
      this.locked=false
      this.x=this.z=this.yaw=0
    }
    if(swing>0){
      // Release the last correction gradually as the foot lifts.
      this.grounded=this.locked=false
      return 1-smoothstep(swing,0,.52)
    }
    const angle=root.rotation.y
    const s=sin(angle),c=cos(angle)
    const {x:px,z:pz}=root.position
    if(this.grounded && (abs(steps.turn)>.055 || abs(steps.heading)>.03))this.locked=true
    this.grounded=true
    if(!this.locked){
      this.worldX=px+scale*(x*c+z*s)
      this.worldZ=pz+scale*(z*c-x*s)
      this.heading=angle+yaw
      this.x=this.z=this.yaw=0
      return 0
    }
    const dx=this.worldX-px,dz=this.worldZ-pz
    // Limit reach when rapidly reversing input and let the sole pivot
    // rather than twisting the knee through the entire change of heading.
    const limit=.28/scale
    this.x=clamp((dx*c-dz*s)/scale-x,-limit,limit)
    this.z=clamp((dz*c+dx*s)/scale-z,-limit,limit)
    this.yaw=.4*Math.tanh((this.heading-angle-yaw)/.4)
    return 1
  }
}
