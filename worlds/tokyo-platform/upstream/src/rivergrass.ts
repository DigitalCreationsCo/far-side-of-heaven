import * as T from 'three'
import { cos, positionLocal, sin, uv, vec3 } from 'three/tsl'
import { random } from './parts'
import { yieldPage } from './startup'
import { breeze } from './patina'

// Flexible leaves of pondweed growing between the sleepers. Bend the tips
// along the track, keep the root end tucked below the uneven ballast.
export function currentTSL(){
  const t=uv().y.mul(uv().y)
  const phase=positionLocal.z.mul(2.1).add(breeze.mul(1.66)).add(positionLocal.x.mul(.71))
  return positionLocal.add(vec3(t.mul(.032).mul(sin(phase)),0,t.mul(.046).mul(cos(phase.mul(.75)))))
}

export async function riverGrass(root:T.Group){
  const rng=random(401238)
  const range=(a:number,b:number)=>a+rng()*(b-a)
  const {sin,cos,PI}=Math
  const p:number[]=[],rgb:number[]=[],uv:number[]=[],ix:number[]=[]
  const colors=[0x718f24,0xb7c951,0x6f9221,0x99b630,0x458b34,0x98bc42].map(c=>new T.Color(c))
  function clump(x:number,z:number,height:number){
    const base=colors[Math.floor(rng()*colors.length)]
    const leafCount=7+Math.floor(7*rng())
    const drift=sin(z*1.72)+.52*cos(x*2.1)
    const flow=range(.14,.58)
    const width=range(.014,.046)
    for(let j=0;j<leafCount;j++){
      const a=j*2.4+z,dx=cos(a),dz=sin(a)
      const h=height*range(.65,1.17)
      const w=width*range(.57,1.37)
      const radius=range(.006,.053)
      const curl=range(.22,.87)
      const twist=range(-2.74,2.74)
      const brightness=range(.7,1.3)
      const sections=h>.27?6:4
      for(let k=0;k<=sections;k++){
        const t=k/sections
        const span=radius+curl*h*t*(1-.48*t)
        const b=a+twist*t
        const u=x+dx*span+.12*drift*h*t*t
        const v=z+dz*span-flow*h*t*t
        const y=-1.391+h*t*(1-.68*curl*t*t)
        const size=w*(.4+.64*sin(PI*t))*(1-t**5)
        const start=p.length/3
        for(const edge of [-1,1]){
          p.push(u-sin(b)*size*edge,y,v+cos(b)*size*edge)
          const f=brightness*(.18+1.21*t)*(.91+.16*edge)
          rgb.push(base.r*f,base.g*f,base.b*f)
          uv.push(edge,t)
        }
        if(k)ix.push(start-2,start,start-1,start-1,start,start+1)
      }
    }
  }

  for(const side of [-1,1]){
    if(side===1)await yieldPage()
    for(let j=0;j<196;j++){
      const z=range(-57,57)
      if(side<0 && z< -2.5)continue
      const outer=rng()<.49
      const x=outer?range(6.96,7.89):range(4.44,5.06)
      const h=range(.22,.71)
      for(let i=0;i<8;i++){
        clump(side*(x+range(-.15,.15)),z+range(-.42,.42),h*range(.56,1))
      }
    }
    for(let j=-86;j<87;j++){
      if(side<0&&j< -4)continue
      // The centres of the sleepers lie half a pitch away from each joint.
      if(rng()<.49)continue
      const x=5.99+range(-.35,.35),z=j*.625
      const h=range(.13,.38)
      for(let i=0;i<4;i++)clump(side*(x+range(-.105,.105)),z+range(-.087,.087),h*range(.58,1))
    }
  }
  await yieldPage()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(ix)
  g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.8,vertexColors:true})
  mat.userData={organic:true,finish:'riverGrass'}
  const plants=new T.Mesh(g,mat)
  plants.receiveShadow=true
  root.add(plants)
}
