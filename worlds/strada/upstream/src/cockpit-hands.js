import * as T from 'three'

const {sin,cos,abs,exp}=Math
const c0=cos(.164),s0=sin(.164),c1=cos(.257),s1=sin(.257)
const heelSpan=Math.hypot(.171*(1-c0),.178*s0,.003*s0)
const indexSpan=Math.hypot(.171*(1-c1),.178*s1,.003*s1)

// Same neutral hoop curves as rim_center() in art/cockpit.py. Coordinates
// are in the rotating wheel's frame, with positive Z toward the driver.
function hoop(id,u,v,out){
  if(id===1){
    const height=v<0?.135:.149
    const r=(abs(u/.166)**3.52+abs(v/height)**3.52)**(-1/3.52)
    return out.set(r*u,r*v+(v<0?.008:.015)*v*v,.002*v)
  }
  let y=.178*v
  if(id===0&&y<-.126)y=-.126-(1-exp((y+.126)/.018))*.018
  return out.set((id===0?.171:.178)*u,y,(id===0?-.003:-.006)*v)
}

// Palm and sleeve bones share a pivot just inside the cuff. Steering rotates
// the palm with the hoop, but the sleeve always leads back toward the driver.
export function makeGrip(){
  const palms=[new T.Quaternion(),new T.Quaternion()]
  const axis=new T.Vector3(0,0,1),rotation=new T.Quaternion(),turn=new T.Quaternion()
  const wrists=[new T.Vector3(),new T.Vector3()]
  const sleeves=[new T.Quaternion(),new T.Quaternion()]
  const gripShade=new T.Vector4(1,1,1,1)
  const wrist=new T.Vector3(),elbow=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  const centre=new T.Vector3(),heel=new T.Vector3()
  // Chord from the little finger to the index. It stays continuous through
  // a yoke corner even when a tangent at the palm centre would turn sharply.
  function chord(id,s,u,v,out){
    hoop(id,c0*u+s*s0*v,c0*v-s*s0*u,heel)
    hoop(id,c1*u-s*s1*v,c1*v+s*s1*u,out)
    if(id===0&&(heel.y<-.126||out.y<-.126)){
      // On the Corsa's flattened lower arc, equal angular intervals shorten
      // the fingers' contact span. Correct each end by its measured length
      // before fitting the palm, easing the change at the rounded shoulder.
      const t=T.MathUtils.smoothstep(-Math.min(heel.y,out.y),.126,.133)
      const lo=.164*(1+t*(heelSpan/heel.distanceTo(centre)-1))
      const hi=.257*(1+t*(indexSpan/out.distanceTo(centre)-1))
      const a=cos(lo),b=sin(lo),c=cos(hi),d=sin(hi)
      hoop(id,a*u+s*b*v,a*v-s*b*u,heel)
      hoop(id,c*u-s*d*v,c*v+s*d*u,out)
    }
    return out.sub(heel).normalize()
  }
  const rest=[0,1,2].map(id=>[-1,1].map(s=>{
    const tangent=chord(id,s,s,0,new T.Vector3())
    const arc=heel.x-hoop(id,s,0,centre).x
    return {tangent,arc}
  }))
  const gripCurve=new T.Vector2()
  function pose(id,angle){
    // Ease into a sliding grip near lock. Each hand follows the local
    // direction of the rim, including the Corsa's flattened lower section.
    const theta=abs(angle)<.8?angle:Math.sign(angle)*(.8+.286*(1-exp((.8-abs(angle))/.286)))
    const residual=theta-angle,c=cos(residual),q=sin(residual)
    rotation.setFromAxisAngle(axis,theta)
    turn.setFromAxisAngle(axis,angle)
    for(let i=0;i<2;i++){
      const s=i?1:-1,u=s*c,v=s*q
      hoop(id,u,v,centre)
      gripShade.setComponent(i*2,centre.x)
      gripShade.setComponent(i*2+1,centre.y)
      if(residual===0){
        palms[i].copy(rotation)
        gripCurve.setComponent(i,0)
      }else{
        const ref=rest[id][i]
        a.copy(ref.tangent).applyQuaternion(rotation)
        chord(id,s,u,v,b).applyQuaternion(turn)
        palms[i].setFromUnitVectors(a,b).multiply(rotation)
        // The chord fixes orientation. Its radial offset from the palm
        // controls finger flex around a tight corner or a flat bottom.
        a.set(1,0,0).applyQuaternion(palms[i])
        const curve=heel.sub(centre).applyQuaternion(turn).dot(a)-ref.arc
        gripCurve.setComponent(i,T.MathUtils.clamp(curve*.86,-.009,.009))
      }
      // Rotate about the grip contact. Anchoring the wrist itself would
      // pull the fingertips off the rim during an overhand slide.
      wrist.set(s*.214,-.054,.074)
      elbow.set(s*.294,-.29,.138)
      const goal=wrists[i].set(s*.043,-.054,.074).applyQuaternion(palms[i])
      goal.add(centre.applyQuaternion(turn))
      a.subVectors(elbow,wrist).normalize()
      b.subVectors(elbow,goal).normalize()
      sleeves[i].setFromUnitVectors(a,b)
    }
  }
  function release(){gripShade.setScalar(1)}
  return {uniforms:{gripCurve:{value:gripCurve},palms:{value:palms},sleeves:{value:sleeves},wrists:{value:wrists},gripShade:{value:gripShade}},pose,release}
}
