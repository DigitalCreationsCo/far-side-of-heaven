import {Vector3,Vector4} from 'three'
import {measureParts} from './damage-components.js'

const {abs,min,max,sign,cos,sin}=Math
const tables=new WeakMap()
const smooth=(a,b,x)=>{
  const t=min(1,max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

function cache(rest,components){
  const found=tables.get(rest)
  if(found)return found
  const ranges=components.map(part=>part&&({...part,
    center:new Vector3().fromArray(part.center),
    half:new Vector3().fromArray(part.half)}))
  tables.set(rest,ranges)
  return ranges
}

export function prepareTrim(source,components){
  return tables.get(source.rest)??cache(source.rest,components??measureParts(source))
}

export class TrimDamage{
  constructor(geometry,source){
    this.geometry=geometry
    this.source=source
    this.load=new Float32Array(3)
    this.hinges=new Int32Array(3)
    this.folds=Array.from({length:3},()=>new Vector4(0,0,1,0))
    this.pivots=Array.from({length:3},()=>new Vector3())
    this.shifts=Array.from({length:3},()=>new Vector3())
    this.uniforms={trimFault:{value:0},partFold:{value:this.folds},partPivot:{value:this.pivots},
      partShift:{value:this.shifts}}
    this.detached=0
  }
  get active(){return !!(this.detached||this.uniforms.trimFault.value)}
  // Hero shells have over 100k triangles. Piggyback on the existing worker
  // source transfer to prepare their removable mounts just once per model.
  get needsSurvey(){return this.source.rest.length>60000&&!tables.has(this.source.rest)}
  remember(components){return cache(this.source.rest,components)}
  repair(){
    this.load.fill(0)
    if(this.detached){
      const index=this.geometry.index
      index.array.set(this.source.idx)
      index.needsUpdate=true
    }
    for(const fold of this.folds)fold.set(0,0,1,0)
    for(const shift of this.shifts)shift.set(0,0,0)
    this.detached=0
    this.uniforms.trimFault.value=0
  }
  strike(f){
    if(f.load<.62||f.pz<-1.92)return null
    if(f.pz<1.46&&(abs(f.px)<.446||abs(f.nx)<.176))return null
    if(f.pz>1.46&&(abs(f.px)>=.71||f.load<=3.84))return null
    const pieces=prepareTrim(this.source)
    let released=null
    for(const part of pieces){
      if(!part)continue
      const {slot,side,center}=part
      if(this.detached&(1<<slot))continue
      const dz=abs(f.pz-center.z)
      const dx=abs(f.px-center.x)
      let dose
      if(side){
        if(f.px*side<.46)continue
        const reach=.62+.65*f.shear+.48*f.severity
        const proximity=(1-smooth(.172,reach,dz))*(1-smooth(.23,.66,dx))
        const scrape=smooth(.41,2.4,f.load)*smooth(8,29,abs(f.slip))*.587
        const hit=smooth(1.48,9.82,f.load)*(1-.18*f.shear)
        dose=proximity*max(hit,scrape)*(.89+.41*abs(f.nx))
      }else{
        const pressure=(1-smooth(.151,.706,dx))*(1-smooth(.124,.639,dz))
        dose=pressure*smooth(3.84,16.3,f.load)*(1-.36*f.shear)*1.21
      }
      if(!(dose>.042))continue
      const prev=this.load[slot]
      this.load[slot]=min(1,prev+dose*(1-.19*prev))
      // First yield leaves one mounting intact. A later impact may shear
      // the second one. Detach from the current angle, not a pristine pose.
      if(!prev)this.anchor(part,f)
      this.refresh(slot)
      if(this.load[slot]>.956){
        if(!released)released=[]
        const fold=this.folds[slot]
        const angle=Math.atan2(fold.w,fold.z)
        const pivot=this.pivots[slot]
        const origin=center.clone().sub(pivot).applyAxisAngle(side?up:aft,angle).add(pivot).add(this.shifts[slot])
        released.push({part,origin,angle})
        this.remove(part)
      }else{
        const amount=smooth(.034,.952,this.load[slot])
        const angle=side?side*(f.slip*side>0?1:-1)*amount*1.196:
          sign(this.pivots[slot].x)*amount*.436
        this.folds[slot].set(part.start,part.end,cos(angle),sin(angle))
      }
    }
    this.uniforms.trimFault.value=Number(this.folds.some(fold=>fold.y>0))
    return released
  }
  anchor(part,f){
    const {slot,center,side,half}=part
    const pivot=this.pivots[slot].copy(center)
    if(side){
      pivot.x-=side*.67*half.x;pivot.y-=.53*half.y
    }else{
      pivot.x=(f.px>.001?-1:1)*.169;pivot.y+=.046
    }
    const a=this.source.rest
    let best=Infinity
    for(let i=part.start;i<part.end;i++){
      const j=3*i,d=(a[j]-pivot.x)**2+(a[j+1]-pivot.y)**2+(a[j+2]-pivot.z)**2
      if(d<best){best=d;this.hinges[slot]=j}
    }
  }
  refresh(slot){
    const j=this.hinges[slot],rest=this.source.rest,a=this.geometry.attributes.position.array
    this.shifts[slot].set(a[j]-rest[j],a[j+1]-rest[j+1],a[j+2]-rest[j+2])
  }
  update(){
    if(!this.uniforms.trimFault.value)return
    for(let i=0;i<3;i++)if(this.folds[i].y>0)this.refresh(i)
  }
  remove(part){
    const index=this.geometry.index
    const a=index.array
    // Collapse triangles in a private index buffer without renumbering
    // vertices. The aero actuators and ongoing worker use the original IDs.
    for(const i of part.triangles)a[i+1]=a[i+2]=a[i]
    index.needsUpdate=true
    this.detached|=1<<part.slot
    this.folds[part.slot].set(0,0,1,0)
  }
}
const up=new Vector3(0,1,0),aft=new Vector3(0,0,1)

export const trimVertex=/*glsl*/`
  uniform float trimFault;
  uniform vec4 partFold[3];
  uniform vec3 partPivot[3],partShift[3];
  void hingeTrim(){
    int k=restPoint.z>1.6?2:(restPoint.x<0.?0:1);
    vec4 hinge=partFold[k];
    if(float(gl_VertexID)<hinge.x||float(gl_VertexID)>=hinge.y)return;
    vec3 n=normal,p=restPoint-partPivot[k];
    if(k==2){
      mat2 m=mat2(hinge.z,hinge.w,-hinge.w,hinge.z);
      p.xy=m*p.xy;
      n.xy=m*n.xy;
      p.z+=abs(hinge.w)*(.024+.072*abs(p.x));
    }else{
      mat2 m=mat2(hinge.z,-hinge.w,hinge.w,hinge.z);
      p.xz=m*p.xz;
      n.xz=m*n.xz;
    }
    p+=partPivot[k]+partShift[k];
    vNormal=mat3(modelMatrix)*n;
    vWorld=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.));
  }
`
