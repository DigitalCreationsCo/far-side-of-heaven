import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Capture } from './webcam'
import type { Face } from './tracking.worker'
import { cameraGaze } from './gaze'
import { handRig, matchHands } from './hands'

const {clamp,damp,smoothstep}=MathUtils

// Stay still within the noise floor, then catch up faster on deliberate turns.
function stabilize(value:number,target:number,noise:number,rate:number,dt:number){
  const gap=Math.abs(target-value)
  const gain=smoothstep(gap,noise,noise*4)
  return damp(value,target,rate*gain*(.45+.55*smoothstep(gap,.05,.32)),dt)
}

export type StreamPose={capture:Capture,lens:Vector3,blend:number}

export function puppet(vrm:VRM,eyes:Vector3){
  const bone=(name:VRMHumanBoneName)=>vrm.humanoid.getNormalizedBoneNode(name)!
  const hips=bone('hips')
  const spine=bone('spine')
  const neck=vrm.humanoid.getNormalizedBoneNode('neck')
  const gaze=cameraGaze(vrm,eyes)
  const front=vrm.meta.metaVersion==='0'?-1:1
  const expressions=vrm.expressionManager
  const wink=expressions?.getExpression('blinkLeft') && expressions.getExpression('blinkRight')
  const weights=new Map<string,number>()
  function blend(name:string,target:number,dt:number){
    const value=damp(weights.get(name)??0,target,32,dt)
    weights.set(name,value)
    expressions?.setValue(name,value)
  }
  function expression(face:Face|undefined,dt:number){
    if(!expressions)return
    const s=face?.scores
    const blink=expressions.getValue('blink')??0
    const left=s?smoothstep(s.eyeBlinkRight,.28,.68):blink
    const right=s?smoothstep(s.eyeBlinkLeft,.28,.68):blink
    if(wink){
      expressions.setValue('blink',0)
      blend('blinkLeft',left,dt)
      blend('blinkRight',right,dt)
    }else blend('blink',(left+right)/2,dt)

    // Lip separation responds to quiet speech. Keep the vowel weights
    // normalized so a wide smile doesn't open the jaw twice.
    const gap=face?.opening??0
    const open=clamp(Math.max(gap*2.7,(s?.jawOpen??0)*1.9)-.045,0,1)*smoothstep(gap,.01,.06)
    const smile=s?smoothstep((s.mouthSmileLeft+s.mouthSmileRight)*.5,.18,.95):0
    const round=s?smoothstep(Math.max(s.mouthPucker,s.mouthFunnel),.12,.7):0
    const wide=open*smile*(1-round)*.6
    const rounded=open*round
    const oh=rounded*smoothstep(open,.3,.9)
    const ih=wide*(1-smoothstep(open,.2,.7))
    const vowels={ih,ee:wide-ih,ou:rounded-oh,oh}
    let aa=open
    for(const [name,value] of Object.entries(vowels)){
      if(!expressions.getExpression(name))continue
      blend(name,value,dt)
      aa-=value
    }
    blend('aa',Math.max(0,aa),dt)
    blend('happy',.32*smile*(1-.65*open),dt)
  }

  const arms=(['left','right'] as const).map((side,i)=>({
    shoulder:1-i,axis:new Vector3((i===0?1:-1)*front,0,0),
    hand:handRig(vrm,side,front),
    joints:[bone(`${side}UpperArm`),bone(`${side}LowerArm`)].map(node=>({
      node,rotation:new Quaternion(),visible:false,lost:0,weight:0
    }))
  }))
  // Gait has already posed these bones for this frame. Blend from that
  // moving pose while entering or leaving capture, including on a reversal.
  const tracked=[spine,bone('head'),...arms.flatMap(arm=>arm.joints.map(j=>j.node))]
    .map(node=>({node,base:new Quaternion()}))
  const neutralNeck=new Quaternion()
  const delta=new Vector3(),parent=new Quaternion(),target=new Quaternion()
  const angles=new Euler(),captureTurn=new Quaternion(),motion=new Quaternion()
  let pitch=0,yaw=0,roll=0,twist=0,lean=0,follow=0,active=false
  function body({pose,hands}:Capture,lens:Vector3,dt:number,influence:number,walk:number){
    // Mirror the camera. Points 11–16 alternate left/right at each joint.
    const a=pose?.[0],b=pose?.[1]
    const shoulders=a && b && Math.min(a.visibility,b.visibility)>.6 && a.x>b.x
    const turn=shoulders?Math.atan2(b.z-a.z,a.x-b.x):yaw*.22
    const tilt=shoulders?Math.atan2(a.y-b.y,a.x-b.x):roll*.25
    twist=stabilize(twist,clamp(.8*turn,-.62,.62),.025,8,dt)
    lean=stabilize(lean,clamp(.82*tilt,-.26,.26),.015,9,dt)
    // Let the shoulders trail the head. Fade out behind the avatar so
    // crossing the rear of the orbit never flips the torso.
    vrm.scene.worldToLocal(delta.copy(lens))
    const angle=Math.atan2(delta.x*front,delta.z*front)
    const assist=.29*Math.sin(angle)*(1-smoothstep(Math.abs(angle),1.55,2.55))
    follow=damp(follow,assist,5,dt)
    // Solve the captured gestures in the presenter's frame. The gait and
    // camera turn should carry the arms, not be cancelled by the solver.
    captureTurn.setFromEuler(angles.set(0,twist,lean*front,'YXZ'))
    const matched=matchHands(hands,pose)
    for(const [i,arm] of arms.entries()){
      const hand=arm.hand.sample(matched[i],dt)
      parent.copy(captureTurn)
      let index=arm.shoulder
      const shoulder=pose?.[index],elbow=pose?.[index+2],wrist=pose?.[index+4]
      // Keep a raised forearm in control even when the upper arm is down.
      const lowered=shoulder && elbow && !hand && (!wrist || wrist.visibility<.5 || wrist.y>elbow.y)
        ?smoothstep(elbow.y-shoulder.y,.13,.24):0
      for(const joint of arm.joints){
        const {node,rotation}=joint
        const from=pose?.[index],to=pose?.[index+2]
        target.copy(node.quaternion)
        // Hysteresis and a short grace period prevent flicker at the crop.
        const confidence=from && to?Math.min(from.visibility,to.visibility):0
        if(confidence>(joint.visible ? .49 : .68)){
          joint.visible=true
          joint.lost=0
        }else if((joint.lost+=dt)>.13)joint.visible=false
        if(joint.visible && from && to && confidence>.49){
          delta.set((from.x-to.x)*front,from.y-to.y,(from.z-to.z)*front)
        }else if(joint.visible){
          delta.setScalar(0)
          target.copy(rotation)
        }else if(hand){
          // A seated presenter may show a hand while the elbow is below
          // frame. Keep it near the torso and lift the forearm into view.
          if(index===arm.shoulder)delta.set(arm.axis.x*.36,-.82,.44*front)
          else delta.set((.5-hand.x)*2*front-arm.axis.x*.56,clamp(1.5-1.55*hand.y,.08,1),.36*front)
        }else delta.setScalar(0)
        if(delta.lengthSq()>.001){
          delta.normalize().applyQuaternion(parent.invert())
          parent.invert()
          target.setFromUnitVectors(arm.axis,delta)
        }
        if(!joint.weight)rotation.copy(node.quaternion)
        const error=rotation.angleTo(target)
        const rate=smoothstep(error,.048,.19)*(4+7*smoothstep(error,.12,.62))
        if(joint.visible || hand)rotation.slerp(target,1-Math.exp(-dt*rate))
        // Use the filtered capture as the next joint's reference, before
        // blending in the stride. Otherwise the elbow fights the arm swing.
        parent.multiply(rotation)
        // A relaxed arm swings with the stride. A raised hand keeps the
        // gesture, and an untracked arm uses the gait without filter lag.
        const amount=joint.visible || hand?1-.78*lowered*walk:0
        joint.weight=damp(joint.weight,amount,13,dt)
        if(joint.weight<.001)joint.weight=0
        node.quaternion.slerp(rotation,joint.weight)
        index+=2
      }
      arm.hand.apply(hand,parent,dt,influence)
    }
    // Add tracking to the existing pelvis-relative gait. Express the stride
    // rotation in the tracked chest frame for independent head stabilization.
    angles.y=clamp(twist+follow,-.76,.76)
    captureTurn.setFromEuler(angles)
    spine.quaternion.multiply(captureTurn)
    motion.copy(captureTurn).invert().multiply(hips.quaternion).multiply(spine.quaternion)
    motion.slerp(neutralNeck,.18)
  }

  return (stream:StreamPose|undefined,dt:number,walk:number)=>{
    if(!stream){
      if(active){
        gaze.reset()
        for(const arm of arms){
          arm.hand.reset()
          for(const joint of arm.joints){joint.visible=false;joint.lost=joint.weight=0}
        }
        expressions?.resetValues()
        weights.clear()
        pitch=yaw=roll=twist=lean=follow=0
        active=false
      }
      return
    }
    const {face,neutral}=stream.capture
    const influence=smoothstep(stream.blend,.38,1)
    if(influence<1)for(const joint of tracked)joint.base.copy(joint.node.quaternion)
    pitch=stabilize(pitch,face?clamp(face.pitch-(neutral?.pitch??0),-.55,.48):0,.009,18,dt)
    yaw=stabilize(yaw,face?clamp(face.yaw-(neutral?.yaw??0),-1.1,1.1):0,.01,18,dt)
    roll=stabilize(roll,face?clamp(face.roll-(neutral?.roll??0),-.7,.7):0,.009,18,dt)
    body(stream.capture,stream.lens,dt,influence,walk)
    gaze.aim(stream.lens,dt,yaw,pitch,roll,angles.y,lean,motion)
    if(influence<1){
      for(const {node,base} of tracked)node.quaternion.slerp(base,1-influence)
      neck?.quaternion.slerp(neutralNeck,1-influence)
    }
    expression(face,dt)
    active=true
  }
}
