import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Hand, Pose } from './tracking.worker'

const {clamp,damp,smoothstep}=MathUtils

// Mirror the subject. Prefer the closest visible pose wrist when the
// classifier confuses the two hands (for example, with crossed arms).
export function matchHands(hands:Hand[]|undefined,pose:Pose|undefined){
  const first=hands?.[0],second=hands?.[1]
  if(!first)return []
  function cost(hand:Hand|undefined,index:number){
    if(!hand)return 0
    const wrist=pose?.[index]
    const distance=wrist && wrist.visibility>.55
      ?Math.hypot(hand.x-wrist.screen.x,hand.y-wrist.screen.y):.16
    const sameSide=hand.left===(index===4)
    return distance+(sameSide?0:.1*hand.score)
  }
  return cost(first,5)+cost(second,4)<=cost(first,4)+cost(second,5)
    ?[first,second]:[second,first]
}

export function handRig(vrm:VRM,side:'left'|'right',front:number){
  const sign=side==='left'?1:-1
  const bone=(name:VRMHumanBoneName)=>vrm.humanoid.getNormalizedBoneNode(name)
  const wrist=bone(`${side}Hand`)!
  const elbow=bone(`${side}LowerArm`)!
  const joint=(name:VRMHumanBoneName)=>({node:bone(name),target:new Quaternion(),rotation:new Quaternion()})
  const fingers=(['Index','Middle','Ring','Little'] as const).map(name=>
    (['Proximal','Intermediate','Distal'] as const).map(segment=>joint(`${side}${name}${segment}`)))
  const thumb=(['Metacarpal','Proximal','Distal'] as const).map(segment=>joint(`${side}Thumb${segment}`))
  const joints=[...fingers.flat(),...thumb]
  const angles=new Euler()
  const x=new Vector3(),y=new Vector3(),z=new Vector3(),basis=new Matrix4()
  const palm=new Quaternion(),local=new Quaternion(),twist=new Quaternion(),bend=new Quaternion()
  const roll=new Quaternion(),swing=new Quaternion(),identity=new Quaternion()
  const points=Array.from({length:21},()=>new Vector3())
  const a=new Vector3(),b=new Vector3()
  let last:Hand|undefined,weight=0,missing=0

  function measure(hand:Hand){
    hand.points.forEach((p,i)=>points[i].set(-p.x*front,-p.y,-p.z*front))
    // In the VRM rest pose the fingers extend along X and the thumb is
    // on the forward edge of the palm. Rebuild that frame at the wrist.
    x.subVectors(points[9],points[0]).normalize().multiplyScalar(sign*front)
    z.subVectors(points[5],points[17]).normalize().multiplyScalar(front)
    y.crossVectors(z,x)
    if(y.lengthSq()<.04)return
    y.normalize()
    z.crossVectors(x,y)
    palm.setFromRotationMatrix(basis.makeBasis(x,y,z))
    const angle=(i:number,j:number,k:number)=>a.subVectors(points[j],points[i]).angleTo(b.subVectors(points[k],points[j]))
    fingers.forEach(([base,mid,tip],i)=>{
      const n=5+4*i
      const curl=clamp(angle(n,n+1,n+2)-.15,0,1.65)
      const flex=clamp(angle(0,n,n+1)-.12,0,1.38)
      const end=clamp(.55*curl+.35*(angle(n+1,n+2,n+3)-.32),0,1.05)
      // Splay open fingers in the palm plane. Close the gaps in a fist.
      a.subVectors(points[n+1],points[n]).normalize()
      const spread=clamp(a.dot(z)*front,-.35,.35)*(1-smoothstep(curl,.2,1))
      base.target.setFromEuler(angles.set(0,-sign*spread,-sign*front*flex,'YZX'))
      mid.target.setFromEuler(angles.set(0,0,-sign*front*curl))
      tip.target.setFromEuler(angles.set(0,0,-sign*front*end))
    })
    const opposition=smoothstep(angle(1,2,3),.18,.82)
    thumb[0].target.setFromEuler(angles.set(.5*front*opposition,sign*.32*opposition,-sign*front*.38*opposition))
    thumb[1].target.setFromEuler(angles.set(0,sign*clamp(angle(1,2,3)-.14,0,.95),0))
    thumb[2].target.setFromEuler(angles.set(0,sign*clamp(angle(2,3,4)-.18,0,1.15),0))
  }

  return {
    reset(){last=undefined;weight=missing=0},
    sample(hand:Hand|undefined,dt:number){
      // The worker can lose one hand even while the other remains visible.
      if(hand){
        if(hand!==last)measure(hand)
        last=hand
        missing=0
      }else if((missing+=dt)>.13)last=undefined
      return last
    },
    apply(hand:Hand|undefined,parent:Quaternion,dt:number,influence:number){
      if(!hand && weight<.001){weight=0;return}
      // Split forearm roll from wrist flexion so a raised palm doesn't
      // twist entirely at the wrist. Limit bend when the elbow is hidden.
      local.copy(parent).invert().multiply(palm)
      twist.set(local.x,0,0,local.w).normalize()
      bend.copy(twist).invert().multiply(local)
      const angle=bend.angleTo(identity)
      if(angle>1.1)bend.slerp(identity,1-1.1/angle)
      if(!weight){
        roll.copy(twist)
        swing.copy(bend)
        for(const {node,rotation} of joints)if(node)rotation.copy(node.quaternion)
      }
      const alpha=1-Math.exp(-dt*10)
      roll.slerp(twist,alpha*smoothstep(roll.angleTo(twist),.035,.2))
      swing.slerp(bend,alpha*smoothstep(swing.angleTo(bend),.035,.2))
      weight=damp(weight,hand?1:0,hand?11:7,dt)
      const amount=weight*influence
      elbow.quaternion.multiply(local.identity().slerp(roll,amount))
      wrist.quaternion.slerp(swing,amount)
      for(const {node,rotation,target} of joints){
        if(!node)continue
        const error=rotation.angleTo(target)
        rotation.slerp(target,(1-Math.exp(-dt*(6+10*smoothstep(error,.08,.55))))*smoothstep(error,.025,.10))
        node.quaternion.slerp(rotation,amount)
      }
    }
  }
}
