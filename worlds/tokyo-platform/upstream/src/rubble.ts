import * as T from 'three'
import { box, paint, random, rod } from './parts'

export function detritus(root:T.Group) {
  const rand=random(2416)
  const sample=(a:number,b:number)=>a+rand()*(b-a)
  const cement=[0x56534a,0x857b6d,0x585749,0x928675].map(c=>paint(c,.96,.01))
  const rust=paint(0x5d3d26,.94,.43)
  const shapes=Array.from({length:9},()=>{
    const stone=new T.DodecahedronGeometry(1)
    const p=stone.attributes.position
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
      const t=.84+.27*Math.sin((x+y*29+z*53)*12)
      p.setXYZ(j,x*t,y*t,z*t)
    }
    stone.computeVertexNormals()
    return stone
  })
  for(let j=0;j<315;j++){
    const x=sample(-4.02,4.02),z=sample(-53,53)
    if(Math.abs(x)<1.6&&z> -21&&z< -11)continue
    const stack=Math.abs(x)>3||Math.abs(x)<.62
    const scale=stack?sample(.12,.34):sample(.034,.12)
    for(let i=0;i<13;i++){
      const r=scale*sample(.12,1)*(1-i/16)
      const a=rand()*6.283
      const dr=i*.055
      const m=new T.Mesh(shapes[Math.floor(rand()*shapes.length)],cement[Math.floor(rand()*4)])
      m.rotation.set(sample(-.41,.41),a,sample(-.6,.6))
      m.position.set(x+Math.cos(a)*dr,.003+r*.17,z+Math.sin(a)*dr)
      m.scale.set(r,r*sample(.28,.73),r*sample(.46,1.54))
      root.add(m)
    }
    if(stack&&rand()<.46){
      const length=sample(.48,1.57)
      const turn=sample(-.7,.7)
      for(let j=0;j<4;j++)box(root,rust,x+j*.058,.053+j*.005,z,.061,.017,length,sample(-.056,.086),turn,j%2?.43:-.43)
    }
  }
  for(const z of [-45,-26,-6.82,2.08,18,37]){
    const side=z%2?1:-1
    box(root,rust,side*3.06,.12,z,.11,.14,2.45,.036,.28)
    rod(root,rust,side*3.29,.03,z-1.05,side*2.53,.24,z+.83,.018)
    for(let i=0;i<4;i++)box(root,cement[1],side*3.03,.106,z+.216*i,.773,.024,.213,0,.45,.22)
  }
}
