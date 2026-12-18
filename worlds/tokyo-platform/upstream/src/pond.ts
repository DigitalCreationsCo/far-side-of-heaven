import * as T from 'three'
import { random } from './parts'
import { trackLevel, waterMargin } from './waterline'

const {sin,cos,abs,PI}=Math

// A single plant mesh for all the scattered colonies. Build the folds of a
// flower, the notch in each floating leaf and its raised edge in 3D so they
// are visible at grazing angles and in the mirrored view.
export function pondPlants(root:T.Group){
  const rng=random(91147)
  const range=(a:number,b:number)=>a+(b-a)*rng()
  const p:number[]=[],rgb:number[]=[],ix:number[]=[],uv:number[]=[]
  const color=new T.Color()
  function vertex(x:number,y:number,z:number,c:number,v=1,sway=0,thickness=.95){
    color.setHex(c)
    rgb.push(color.r*v,color.g*v,color.b*v)
    p.push(x,y,z)
    uv.push(thickness,sway)
    return p.length/3-1
  }

  const clusters=new Map<number,{x:number,z:number,r:number}[]>()
  function pad(x:number,z:number,r:number){
    // Keep the cut portions of adjacent leaves from slicing through one another.
    const strip=Math.floor(z*2)
    for(let i=strip-1;i<=strip+1;i++){
      const neighbours=clusters.get(i)
      if(!neighbours)continue
      for(const other of neighbours){
        const free=Math.hypot(other.x-x,other.z-z)-other.r
        r=Math.min(r,free*.97)
      }
    }
    if(r<.033)return 0
    if(!clusters.has(strip))clusters.set(strip,[])
    clusters.get(strip)!.push({x,z,r})
    const origin=6.28*rng(), y=trackLevel+range(.004,.014)
    const hue=[0x609028,0x79aa36,0x387f36,0x669232,0x347b39,0x9fac2c][Math.floor(6*rng())]
    const core=vertex(x,y,z,0xadc454,.86,0,1.65)
    const n=r>.074?42:15
    const split=range(.015,.07), oval=range(.81,.99)
    for(let i=0;i<=n;i++){
      const a=origin+(split+i/n*(2-2*split))*PI
      const torn=rng()<.026
      const w=r*(torn?.85:range(.966,1.022))
      const edge=y+r*(.047+.025*sin(5*a)+.047*cos(3*a))
      const u=cos(a)*w,v=sin(a)*w*oval
      const j=vertex(x+.62*u,y+r*(i%3?.004:-.021),z+.62*v,hue,i%3?.64:1.06)
      vertex(x+u,edge,z+v,torn?0x986b23:hue,range(.83,1.4),0,.56)
      if(i>0)ix.push(core,j,j-2,j-2,j,j-1,j-1,j,j+1)
    }
    return r
  }

  // Broad cupped petals extend along radius a. The same profile makes the
  // smaller buttercups on the bank with a shorter, flatter inner rim.
  function bloom(x:number,y:number,z:number,r:number,lily:boolean,petals:number){
    const white=rng()>.47
    const tint=lily?(white?0xfffbec:0xff9abf):(white?0xfffdf4:0xffbc16)
    const wave=lily?0:.26
    for(let i=0;i<petals;i++){
      const a=i*2.4,inner=i/petals
      const dx=cos(a)*r,dz=sin(a)*r
      const w=lily?.21:.41
      const b=lily?1-.49*inner:1
      const height=r*(lily?.32+.67*inner:.32+.14*cos(a))
      const c=vertex(x,y,z,0xffb910,.82,wave)
      for(const s of [-1,1]){
        vertex(x+dx*b*.53+dz*w*s,y+height*.36,z+dz*b*.53-dx*w*s,tint,.85,wave)
      }
      vertex(x+dx*b*.67,y+height*.26,z+dz*b*.67,tint,.62,wave)
      vertex(x+dx*b,y+height,z+dz*b,tint,1.48,wave,.36)
      ix.push(c,c+1,c+3,c,c+3,c+2,c+1,c+4,c+3,c+3,c+4,c+2)
    }
    const h=y+r*(lily?.66:.29)
    const id=vertex(x,h,z,0xffdf21,1.46,wave)
    for(let i=0;i<=7;i++){
      const a=i*2*PI/7
      const j=vertex(x+.31*r*cos(a),y+.13*r,z+.31*r*sin(a),0xf19709,.95,wave)
      if(i)ix.push(id,j,j-1)
    }
  }
  function colony(x:number,z:number,count:number,wide:boolean){
    const centre=pad(x,z,.101)
    if(centre>.065)bloom(x,trackLevel+.019,z,centre*range(.67,1.02),true,19)
    const phase=rng()*6.28
    for(let k=1;k<=count;k++){
      const t=Math.sqrt(k),a=phase+k*2.399+range(-.3,.3)
      const u=x+.153*cos(a)*t*(wide?1:.61),v=z+.219*sin(a)*t
      const r=range(.052,.159)*(1-k/count*.57)
      if(abs(u)>8.16 || abs(u)<4.29+r)continue
      const size=pad(u,v,r)
      if(size>.052&&k>4&&rng()>.927)bloom(u,trackLevel+.016,v,size*.65,true,14)
    }
  }

  for(const s of [-1,1]){
    for(let z=-53;z<53;z+=range(1.8,4.5)){
      if(s<0&&z< -1.5)continue
      colony(s*range(7.08,7.74),z,21,true)
      if(rng()<.53)colony(s*range(4.49,4.95),z+1.36,13,false)
    }
  }
  for(const [x,z] of [[-5.16,.2],[-6.96,1.06],[4.75,6.85],[6.94,3.33],[7.27,9.75]]){
    colony(x,z,18,false)
  }
  // Tangles of small summer flowers trace the wet limit of the grass.
  for(let i=0;i<1430;i++){
    const x=range(-4.17,4.17),z=range(-53,53)
    const margin=waterMargin(x,z)
    if(margin>.014 || margin<-.41)continue
    const scale=range(.47,1.32)
    for(let j=0;j<7;j++){
      const u=x+range(-.16,.16),v=z+range(-.23,.23)
      const h=range(.084,.267)*scale
      const w=u+range(-.045,.045)
      const stem=vertex(u,0,v,0x377721)
      vertex(u+.006,0,v+.003,0x599110)
      vertex(w,h,v,0x89bb21,.8,.26)
      vertex(w+.0025,h,v+.002,0x659726,.8,.26)
      ix.push(stem,stem+1,stem+2,stem+1,stem+2,stem+3)
      bloom(w,h,v,range(.011,.029)*scale,false,6)
    }
  }

  const g=new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({roughness:.56,vertexColors:true,side:T.DoubleSide})
  mat.userData={organic:true,sway:true,finish:'pond'}
  const mesh=new T.Mesh(g,mat)
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
}
