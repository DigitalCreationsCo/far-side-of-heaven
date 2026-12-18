import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { VRMLookAtBoneApplier, VRMLookAtExpressionApplier, type VRM } from '@pixiv/three-vrm'

const {clamp,damp,lerp,radToDeg,smoothstep}=MathUtils

// Preserve small turns, then ease into the limit rather than hitting a stop.
function soften(angle:number,limit:number){
  const knee=limit*.65
  if(Math.abs(angle)<=knee)return angle
  const range=limit-knee
  return Math.sign(angle)*(knee+range*Math.tanh((Math.abs(angle)-knee)/range))
}

export function cameraGaze(vrm:VRM,eyes:Vector3){
  const head=vrm.humanoid.getNormalizedBoneNode('head')!
  const neck=vrm.humanoid.getNormalizedBoneNode('neck')
  const front=vrm.meta.metaVersion==='0'?-1:1
  const look=vrm.lookAt
  const offset=new Vector3(),rotation=new Quaternion(),counter=new Quaternion(),angles=new Euler()
  let turn=0,nod=0,tilt=0,eyeYaw=0,eyePitch=0

  function reset(){
    turn=nod=tilt=eyeYaw=eyePitch=0
    neck?.quaternion.identity()
    look?.reset()
  }

  function aim(lens:Vector3,dt:number,yaw:number,pitch:number,roll:number,twist:number,lean:number,motion:Quaternion){
    // Work in the upper body's frame, before this frame's neck rotation.
    // The actual lens position includes zoom, walking and obstacle avoidance.
    neck?.quaternion.identity()
    head.parent!.worldToLocal(offset.copy(lens)).sub(head.position)
    // Dampen deliberate turns separately from the rhythmic chest rotation.
    // Counter the latter directly so gaze does not lag a step behind.
    offset.applyQuaternion(motion)
    offset.y-=eyes.y
    const azimuth=Math.atan2(front*offset.x,front*offset.z)
    const elevation=-Math.atan2(offset.y,Math.hypot(offset.x,offset.z))
    const follow=(1-smoothstep(Math.abs(azimuth),1.2,2.15))*
                 (1-smoothstep(Math.abs(elevation),.75,1.35))

    // At the side, release eye contact gradually. Behind the avatar the
    // camera has no influence, including at the +/- pi angle discontinuity.
    const y=lerp(yaw-twist,azimuth*.91+yaw*.55,follow)
    const x=lerp(pitch,elevation*.8+pitch*.68,follow)
    const ry=soften(y,.92)
    const rx=soften(x,x<0 ? .48 : .35)
    const scale=1/Math.max(1,Math.hypot(ry/.98,rx/.53))
    turn=damp(turn,ry*scale,10,dt)
    nod=damp(nod,rx*scale,12,dt)
    tilt=damp(tilt,soften(roll-lean,.44),16,dt)
    rotation.setFromEuler(angles.set(nod*front,turn,tilt*front,'YXZ'))
    // Yield to the neck's range of motion when looking far to the side.
    const limit=Math.max(Math.abs(turn)/.92,Math.abs(nod)/(nod<0?.48:.35),Math.abs(tilt)/.44)
    counter.identity().slerp(motion,1-smoothstep(limit,.45,.95))
    rotation.premultiply(counter.invert())
    if(neck){
      neck.quaternion.slerp(rotation,.35)
      head.quaternion.identity().slerp(rotation,.65)
    }else head.quaternion.copy(rotation)

    if(!look)return
    // Only the angle left after the head turn belongs to the eyes.
    head.worldToLocal(offset.copy(lens)).sub(eyes)
    const horizontal=Math.atan2(front*offset.x,front*offset.z)
    const vertical=-Math.atan2(offset.y,Math.hypot(offset.x,offset.z))
    // Fade after limiting the angles so a distant side view doesn't keep
    // the pupils pinned to the corners. Share one budget for diagonal looks.
    const h=soften(radToDeg(horizontal),8)
    const v=soften(radToDeg(vertical)*.8,5)
    const contact=follow*(1-smoothstep(Math.hypot(horizontal,vertical),.52,1.15))
    const gaze=contact/Math.max(1,Math.hypot(h/8,v/5))
    eyeYaw=damp(eyeYaw,h*gaze,24,dt)
    eyePitch=damp(eyePitch,v*gaze,24,dt)
    const applier=look.applier
    if(applier instanceof VRMLookAtBoneApplier){
      // VRM bone maps convert input degrees into a usually much smaller
      // range. Respect the narrower eye and keep both away from the stops.
      const inner=applier.rangeMapHorizontalInner,outer=applier.rangeMapHorizontalOuter
      const verticalMap=eyePitch<0?applier.rangeMapVerticalDown:applier.rangeMapVerticalUp
      const input=Math.min(inner.inputMaxValue,outer.inputMaxValue)
      look.yaw=input*soften(eyeYaw/Math.max(1,inner.outputScale,outer.outputScale),.72)
      look.pitch=verticalMap.inputMaxValue*soften(eyePitch/Math.max(1,verticalMap.outputScale),.62)
    }else if(applier instanceof VRMLookAtExpressionApplier){
      const verticalMap=eyePitch<0?applier.rangeMapVerticalUp:applier.rangeMapVerticalDown
      look.yaw=applier.rangeMapHorizontalOuter.inputMaxValue*(eyeYaw/20)
      look.pitch=verticalMap.inputMaxValue*(eyePitch/16)
    }
  }

  return {aim,reset}
}
