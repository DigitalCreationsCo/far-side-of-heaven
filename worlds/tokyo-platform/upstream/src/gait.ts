import { MathUtils, Quaternion, Vector3 } from 'three'
import type { Object3D } from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { FootPlant, type StepCycle } from './steps'

const {clamp,lerp,smoothstep}=MathUtils
const {PI,sin,cos}=Math

// Solve in normalized avatar space. Neither the pelvis rotation nor its
// sideways travel should pull a planted foot away from its target.
function legSolver(thigh:Object3D,shin:Object3D,foot:Object3D,front:number,sign:number){
  const upper=shin.position.length(),lower=foot.position.length()
  if(!(upper>0 && lower>0))throw new Error('Invalid VRM leg lengths')
  const thighAxis=shin.position.clone().normalize(),shinAxis=foot.position.clone().normalize()
  const ankle=thigh.position.clone().add(shin.position).add(foot.position)
  const axis=new Vector3(),knee=new Vector3(),hip=new Vector3()
  const upperQ=new Quaternion(),lowerQ=new Quaternion(),legFrame=new Quaternion()
  const up=new Vector3(0,1,0)

  function solve(pelvis:Quaternion,x:number,y:number,z:number,pitch:number,yaw:number,legYaw:number,tracking:number){
    hip.copy(thigh.position).applyQuaternion(pelvis)
    // Solve in the leg's walking plane. Carry the turn through the thigh
    // and shin so the ankle doesn't have to absorb the entire twist.
    legFrame.setFromAxisAngle(up,-legYaw)
    axis.set(x,y,z).sub(hip).applyQuaternion(legFrame)
    legFrame.invert()
    // Soften extension earlier on the trailing leg as the heel lifts.
    const reach=upper+lower
    const soft=(.015+.047*smoothstep(-front*(x*sin(legYaw)+z*cos(legYaw))/reach,.24,.5))*reach
    const distance=Math.max(axis.length(),Math.abs(upper-lower)+.0001)
    const d=distance>reach-soft?reach-soft*Math.exp((reach-soft-distance)/soft):distance
    axis.normalize()
    const along=(upper*upper-lower*lower+d*d)/(2*d)
    const bend=Math.sqrt(Math.max(0,upper*upper-along*along))
    // Keep the bend in the sagittal plane even with the heel tucked up.
    // Projecting a fixed pole along a folded leg amplifies sideways drift.
    knee.set(0,axis.z*front,-axis.y*front).normalize()
    knee.applyAxisAngle(axis,sign*tracking-.18*sin(yaw-legYaw))
    knee.multiplyScalar(bend).addScaledVector(axis,along)
    axis.multiplyScalar(d).sub(knee)
    upperQ.setFromUnitVectors(thighAxis,knee.normalize()).premultiply(legFrame)
    lowerQ.setFromUnitVectors(shinAxis,axis.normalize()).premultiply(legFrame)
    thigh.quaternion.copy(pelvis).invert().multiply(upperQ)
    shin.quaternion.copy(upperQ).invert().multiply(lowerQ)
    foot.rotation.set(pitch*front,yaw,0,'YXZ')
    foot.quaternion.premultiply(lowerQ.invert())
  }
  return {ankle,length:upper+lower,solve}
}

export function gait(vrm:VRM){
  const bone=(name:VRMHumanBoneName)=>{
    const node=vrm.humanoid.getNormalizedBoneNode(name)
    if(!node)throw new Error(`Missing VRM bone: ${name}`)
    return node
  }
  const hips=bone('hips'),spine=bone('spine'),head=bone('head')
  const rest=hips.position.clone()
  const front=vrm.meta.metaVersion==='0'?-1:1
  const limbs=(['left','right'] as const).map(side=>{
    const sign=side==='left'?1:-1
    const leg=legSolver(bone(`${side}UpperLeg`),bone(`${side}LowerLeg`),bone(`${side}Foot`),front,sign)
    const size=leg.length/.8
    const toes=vrm.humanoid.getNormalizedBoneNode(`${side}Toes`)
    const toe=clamp(Math.abs(toes?.position.z??.13*size)+.045*size,.13*size,.22*size)
    const height=clamp(rest.y+leg.ankle.y,.065*size,.15*size)
    const fingers:{node:Object3D,curl:number}[]=[]
    for(const finger of ['Index','Middle','Ring','Little'] as const){
      for(const joint of ['Proximal','Intermediate','Distal'] as const){
        const node=vrm.humanoid.getNormalizedBoneNode(`${side}${finger}${joint}`)
        if(node)fingers.push({node,curl:-sign*front*(joint==='Intermediate'?.38:.21)})
      }
    }
    return {
      ...leg,sign,toe,height,fingers,plant:new FootPlant(),
      thumb:vrm.humanoid.getNormalizedBoneNode(`${side}ThumbMetacarpal`),
      thumbJoint:vrm.humanoid.getNormalizedBoneNode(`${side}ThumbProximal`),
      thumbTip:vrm.humanoid.getNormalizedBoneNode(`${side}ThumbDistal`),
      arm:bone(`${side}UpperArm`),elbow:bone(`${side}LowerArm`),hand:bone(`${side}Hand`),
      shoulder:vrm.humanoid.getNormalizedBoneNode(`${side}Shoulder`)
    }
  })
  const size=limbs[0].length/.8
  const inverse=new Quaternion()
  return (t:number,steps:StepCycle,crouch:number,root:Object3D,portrait=0)=>{
    const {cycle,weight,direction,lateral,forward,heading}=steps
    const side=lateral*lateral
    const scale=vrm.scene.scale.y
    const stride=steps.stride/scale
    const tps=1-portrait
    const steer=tps*steps.turn
    const pivoting=tps*steps.pivot
    const travel=Math.min(weight/(1-.58*crouch),1)
    const walk=lerp(travel,1,pivoting)
    const drive=steps.run*walk
    const run=drive*(1-.68*pivoting)
    const idle=tps*(1-walk)*(1-crouch)
    const breath=sin(1.62*t+.22*sin(.58*t))
    const balance=idle*Math.tanh(1.8*sin(.71*t+.8)+.48*sin(1.24*t))
    // A single alternating gait in two parallel lanes. Shorten the
    // reach through a reversal while the legs turn under the chest.
    const bearing=heading*travel
    const across=sin(bearing),along=cos(bearing)
    const progress=forward*along+lateral*across
    const sway=walk*sin(cycle+.53*run)
    const hipYaw=.29*bearing
    const strideWave=(offset:number)=>walk*progress*cos(cycle+offset)
    const twist=strideWave(.61*run)
    const sit=.11*crouch*size
    // Walk over the support leg. At a run the knee compresses under
    // load and the pelvis reaches its high point during flight instead.
    const walking=.045+.029*cos(2*cycle-.26)
    const running=.056+.041*cos(2*cycle-1.82)
    // Soften the vertical excursion in a close shot without losing the
    // compression on landing or the transfer from hip to hip.
    const pivotBounce=.045+.006*cos(2*cycle)
    const strideBounce=lerp(lerp(walking,running,run),pivotBounce,pivoting)
    const bounce=lerp(lerp(strideBounce,.059+.36*(strideBounce-.05),portrait),
      .015+.011*cos(2*cycle-.26)+.027*run,side)
    const drop=size*(.009+.31*crouch+.0025*breath+walk*bounce)
    const transfer=lerp(.026-.015*run,.012,pivoting)*sway
    const bias=size*.023*lateral*travel
    const shift=size*(.039*balance+transfer*along)+bias
    const depth=sit+size*transfer*across
    hips.position.set(rest.x+front*shift,rest.y-drop,rest.z-front*depth)
    const turn=hipYaw-.115*twist-.046*balance-.045*steer
    const roll=.052*balance+.028*sway
    hips.rotation.set(0,turn,front*roll,'YXZ')

    // Counter-rotate the ribcage and let the head stay nearly level.
    const lean=.028+(.063*walk+.22*drive)*lerp(1,.34+.52*forward,portrait)+.52*crouch+.012*breath
    const chest=(.094+.054*run)*twist*(1-.59*side)+.031*balance
    const tilt=lerp(.015,-.024,portrait)*sway+.032*balance+steer*(.012+.025*travel)
    spine.rotation.set(lean*front,chest+.095*steer,-tilt*front,'YXZ')
    spine.quaternion.premultiply(inverse.copy(hips.quaternion).invert())
    const glance=idle*(.083*sin(.88*t)+.047*sin(1.54*t+.5))
    head.rotation.set(front*(-.8*lean+.018*idle*sin(1.14*t)),glance-.84*chest+.12*steer,front*.72*tilt,'YXZ')

    // Feet pass under their respective hip sockets, between the
    // orientation of the pelvis and the direction of travel.
    const laneYaw=.66*bearing
    const legYaw=.84*bearing
    const support=lerp(1.1,.65,run)-.12*pivoting
    const strike=lerp(.49,.17,run)
    for(const {sign,ankle,toe,height,solve,arm,elbow,hand,shoulder,fingers,thumb,thumbJoint,thumbTip,plant} of limbs){
      // One unit is the distance between successive footfalls. During
      // support the foot moves exactly against the avatar's translation.
      const phase=(cycle/PI+(sign<0?1:0))%2
      const swing=clamp((phase-support)/(2-support),0,1)
      const arc=sin(PI*swing)
      // Fold the heel under the hips before driving the knee forward.
      // The foot sweeps back beneath the body just before touchdown.
      const step=stride*travel*(1-.65*pivoting)*(strike-phase+2*smoothstep(swing,0,1)-.145*run*arc*arc)
      const recovery=arc*arc*(.046+run*(.297+.17*cos(PI*swing))+.018*pivoting)
      const lift=recovery+.034*(1-run)*sin(PI*smoothstep(swing,.54,1))
      const clearance=size*walk*lift*(1-.28*side)
      // Rotate about the heel on contact, then the toes on push-off.
      const heel=(.19-.16*run)*(1-smoothstep(phase,0,.19)+smoothstep(swing,.71,.96))
      const push=(.58+.19*run)*smoothstep(phase,support-.45,support)*(1-smoothstep(swing,.14,.79))
      const pitch=(push-heel+.33*run*arc*arc)*progress*travel*(1-.55*crouch)*(1-.6*pivoting)*(1-.24*side)
      const pivot=pitch>0?toe:-.055*size
      const rise=pivot*sin(pitch)+height*(cos(pitch)-1)
      const rollForward=pivot*(1-cos(pitch))+height*sin(pitch)
      // As one foot passes the other, keep them separated in depth
      // even when both legs overlap in the camera's front projection.
      const lane=lerp(.052-.009*run,.071,pivoting)+(.048+.014*run)*side
      const offset=lerp(front*ankle.x+sign*size*.016*idle,sign*size*lane,walk)
      let x=bias+offset*cos(laneYaw)+step*progress*across
      let z=step*progress*along-offset*sin(laneYaw)+.045*size*sign*idle
      let yaw=legYaw+sign*(.023-.02*run+.135*idle)+.12*steer
      const lock=plant.update(root,scale,x,z,yaw,swing,steps)*Math.min(1,walk*3)
      if(tps && !direction && Math.abs(bearing)<.001){
        x+=plant.x*lock
        z+=plant.z*lock
        yaw+=plant.yaw*lock
        // Let the sole pivot when the old footprint moves too far from
        // the hip. Keep the passing foot clear of the supporting ankle.
        x=sign*(clamp(sign*x,.042*size,.11*size)+size*.016*pivoting*arc*arc)
      }else if(lock){
        // Hold the support foot through the first step and direction
        // changes. Allow it to pivot without crossing the opposite lane.
        const correction=lock*Math.min(1,.115*size/Math.hypot(plant.x,plant.z))
        const reach=(plant.x*across+plant.z*along)*correction
        const width=sign*(plant.x*along-plant.z*across)*correction
        const margin=Math.max(0,Math.abs(offset)*cos(bearing-laneYaw)-.059*size)
        const adjust=sign*clamp(width,-margin,.035*size)
        x+=reach*across+adjust*along
        z+=reach*along-adjust*across
      }
      const y=ankle.y+drop+clearance+rise
      const tracking=(.027*walk+.016*run)*(1-crouch)-.04*idle-.11*side*walk
      solve(hips.quaternion,front*(x-shift+rollForward*sin(yaw)),y,front*(depth+z+rollForward*cos(yaw)),pitch,yaw,legYaw,tracking)

      // The elbow trails the shoulder, folding more as the hand comes forward.
      const pump=sign*strideWave(-.16+.79*run)*(1-.34*side)
      const trail=sign*strideWave(-.49+.79*run)
      const spread=side*(.07*walk-sign*pump*lateral*.15)
      const swingArm=.11+.045*walk-.155*drive+(.34+.4*run)*pump-.45*crouch
      const bend=.26+.19*walk+1.04*drive-(.13+.14*run)*trail+.44*crouch
      if(shoulder)shoulder.rotation.set(0,.066*twist,front*(sign*(tps*.025*breath-.035*idle)+.017*side*sway))
      arm.rotation.set(front*(swingArm+.032*idle*sin(1.39*t+sign)),-sign*.14*run,-sign*front*(1.4-.05*run-.08*crouch-spread),'YXZ')
      elbow.rotation.set(0,-sign*(bend+.028*idle*sin(1.73*t+sign)),0)
      hand.rotation.set(0,-tps*sign*(.07+.055*trail),tps*sign*front*.062)
      for(const {node,curl} of fingers)node.rotation.set(0,0,curl*(1+1.44*drive))
      if(thumb)thumb.rotation.set(.52*front*drive,.34*sign*drive,-.3*sign*front*drive)
      if(thumbJoint)thumbJoint.rotation.set(0,.54*sign*drive,0)
      thumbTip?.quaternion.identity()
    }
    const blink=(t+.3*sin(1.12*t)+.19*sin(.54*t))%4.35
    vrm.expressionManager?.setValue('blink',smoothstep(blink,4.13,4.21)*(1-smoothstep(blink,4.22,4.35)))
  }
}
