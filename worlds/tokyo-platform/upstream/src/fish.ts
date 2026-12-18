import * as T from 'three'
import { clamp, float, fract, instanceIndex, positionLocal, sin, vec3 } from 'three/tsl'
import { random } from './parts'
import { trackLevel } from './waterline'
import { breeze } from './patina'

export function undulateTSL(){
  const part=clamp(float(.46).sub(positionLocal.z),0,1)
  const id=float(instanceIndex)
  const beat=breeze.mul(float(7.4).add(fract(id.mul(.732)).mul(3.7))).add(id.mul(1.798))
  const dx=float(.014).add(part.mul(part).mul(.158)).mul(sin(beat.sub(part.mul(4.6))))
  return positionLocal.add(vec3(dx,0,0))
}

function body(){
  const p:number[]=[],ix:number[]=[],rgb:number[]=[]
  // Longitudinal sections run from the snout back to the caudal peduncle.
  const shape=[[.5,.014],[.44,.071],[.28,.093],[.052,.088],[-.16,.053],[-.314,.022]]
  for(const [z,w] of shape){
    for(let i=0;i<10;i++){
      const a=i*Math.PI*.2,c=.76-.37*Math.sin(a)
      const j=p.length/3,k=i===9?j-9:j+1
      p.push(w*Math.cos(a),1.13*w*Math.sin(a),z)
      rgb.push(c,c,c)
      if(j>=10)ix.push(j,j-10,k,k,j-10,k-10)
    }
  }
  function fin(points:number[][]){
    const n=p.length/3
    for(const v of points){p.push(...v);rgb.push(.51,.54,.58)}
    ix.push(n,n+1,n+2,n,n+2,n+3)
  }
  for(const d of [-1,1]){
    fin([[0,0,-.29],[.09*d,.025*d,-.54],[.035*d,0,-.48],[0,0,-.444]])
    fin([[.07*d,0,.245],[.169*d,-.024,.059],[.134*d,-.031,.04],[.05*d,0,.106]])
  }
  fin([[0,.058,.17],[0,.157,.021],[0,.077,-.119],[0,.041,-.161]])
  const g=new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

// The shoals follow long ellipses between the banks. Vary the radius, lag,
// depth and tail beat of each fish without losing the group's forward motion.
export function shoals(root:T.Group){
  const rng=random(903761)
  const groups=[
    [5.95,4.9,3.15,17], [6.16,-6.65,3.34,13], [-5.9,3.18,3.23,22],
    [-6.08,15,5,15], [6.19,23,4.33,9], [5.96,-32,5.2,16], [-5.96,34,3.69,16]
  ]
  const fish=groups.flatMap(([x,z,r,count],school)=>Array.from({length:count},(_,i)=>({
    x,z,rate:(school%2?-1:1)*(.137+.017*school),phi:school*2+i*.037+rng()*.56,
    rx:.47+rng()*.775,rz:r*(.72+rng()*.49),depth:.136+.316*rng(),
    size:i===0?.398:.129+.16*rng(),tint:i===0?0xee7226:rng()<.18?0x53847a:0x142e2e
  })))
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.35})
  m.userData={organic:true,swim:true}
  const school=new T.InstancedMesh(body(),m,fish.length)
  school.userData.underwater=true
  school.instanceMatrix.setUsage(T.DynamicDrawUsage)
  school.receiveShadow=true
  school.frustumCulled=false
  fish.forEach((f,i)=>school.setColorAt(i,new T.Color(f.tint)))
  root.add(school)
  const pose=new T.Object3D()
  return (t:number)=>{
    fish.forEach(({x,z,rx,rz,rate,phi,size,depth},i)=>{
      const a=rate*t+phi+.093*Math.sin(t*.81+phi)
      const dir=Math.sign(rate)
      pose.position.set(x+rx*Math.sin(a),trackLevel-depth+.047*Math.cos(.92*t+i),z+rz*Math.cos(a))
      pose.rotation.y=Math.atan2(dir*rx*Math.cos(a),-dir*rz*Math.sin(a))+.048*Math.sin(7*t+i)
      pose.scale.setScalar(size)
      pose.updateMatrix()
      school.setMatrixAt(i,pose.matrix)
    })
    school.instanceMatrix.needsUpdate=true
  }
}
