import {Vector4} from 'three'

const {abs,min,max}=Math
const tables=new WeakMap()
const preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const smooth=(lo,hi,x)=>{
  const t=min(1,max(0,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}

// Main beams L/R, tail clusters L/R, centre guide, high stop, and low
// running lights L/R. Match the rest coordinates used by the shader.
// Some of the cars have no centre guide or no separate running lights.
export function lightSlot(x,y,z){
  const side=x<0?0:1
  if(z<0)return y<.53?6+side:side
  return abs(x)<.245?(y>.867?5:4):2+side
}
export function lampProbes({rest,ids}){
  let slots=tables.get(rest)
  if(slots)return slots
  slots=Array.from({length:8},()=>[])
  // A holder is loaded where its light guides and emitters are mounted.
  // Passive reflectors, number plates, bright trim and paint have no fuse.
  for(let i=0,j=0;i<ids.length;i+=2,j+=3){
    if(ids[i]<8||ids[i]>10||abs(rest[j+2])<1.38)continue
    slots[lightSlot(rest[j],rest[j+1],rest[j+2])].push(j)
  }
  tables.set(rest,slots)
  return slots
}

export function lampPower(damage){return 1-smooth(.153,.832,damage)}

// The electrical fault belongs to the vehicle just like a bent hub. Apply
// it once when the impulse arrives. Geometry snapshots, late replies and
// retries of the CPU solver cannot double-count or undo the fault.
export class LampDamage {
  constructor(motion=preference){
    this.scars=Array.from({length:8},()=>new Vector4(0,0,0,0))
    this.strongest=new Float64Array(8)
    this.health=new Vector4(1,1,1,1)
    this.supply=[new Vector4(1,1,1,1),new Vector4(1,1,1,1)]
    this.motion=motion
    this.clock=null
    this.last=null
    this.intermittent=false
    this.sampleLamps=()=>this.sample()[0]
    // The body material reads all eight outputs. The road and mirror
    // reuse the first four without resampling the connector fault.
    const bank=this
    this.uniforms={lampScars:{value:this.scars},lampFault:{value:0},
      lampSupply:{get value(){return bank.sample()}}}
  }
  get active(){return this.uniforms.lampFault.value>0}
  sync(car){
    if(!car)return
    if(!car.lampHealth)car.lampHealth=new Vector4()
    car.lampHealth.copy(this.health)
    this.clock=car.params?.clock??null
    this.last=null
    car.sampleLamps=this.active?this.sampleLamps:null
  }
  detach(car){
    car.lampHealth.set(1,1,1,1)
    car.sampleLamps=null
    this.clock=null
    this.last=null
  }
  sample(){
    // A damaged connector occasionally loses part of its current for a
    // fraction of a second. Pause freezes this clock. Reduced motion keeps
    // the static fault and permanent outages with no brightness pulses.
    const t=this.intermittent&&!this.motion?.matches&&this.clock?this.clock.value:-1
    if(t===this.last)return this.supply
    this.last=t
    for(let i=0;i<8;i++){
      const {x,z,w}=this.scars[i]
      let level=lampPower(w)
      if(t>=0&&w>.22&&w<.79){
        const loose=smooth(.22,.39,w)*(1-smooth(.61,.79,w))
        const cycle=t*(.22+.013*(i%4))+.223*i+.149*z+.341*x
        const distance=abs(cycle-Math.floor(cycle)-.439)
        level*=1-.386*loose*(1-smooth(.002,.029,distance))
      }
      this.supply[i>>2].setComponent(i%4,level)
    }
    return this.supply
  }
  repair(){
    for(const scar of this.scars)scar.set(0,0,0,0)
    this.strongest.fill(0)
    this.health.set(1,1,1,1)
    this.intermittent=false
    this.last=null
    this.uniforms.lampFault.value=0
  }
  strike({px,py,pz,nx,nz,dv,severity,shear},source){
    if(dv<1.61||abs(pz)<.66)return false
    const force=smooth(1.47,10.18,dv)*(1-.31*shear)
    if(force<.032)return false
    const probes=lampProbes(source),pos=source.rest
    const width=.321+.592*severity+.186*shear
    const height=.36+.321*severity
    const depth=.458+.773*severity+.116*abs(nz)
    let changed=false
    for(let i=0;i<probes.length;i++){
      const points=probes[i],scar=this.scars[i]
      if(scar.w>=1||!points.length||pos[points[0]+2]*pz<0)continue
      // An off-centre strike should not take down the opposite lamp just
      // because a full-width strip reaches across the rear casting.
      const centre=i===4||i===5
      const share=centre?1-.56*smooth(.337,.846,abs(px)):
        1-smooth(.248,.617,(i%2===0?1:-1)*px)
      if(share<.027)continue
      let nearest=-1,pressure=0
      for(const j of points){
        const x=pos[j],dx=x-px,dz=pos[j+2]-pz
        const u=(nz*dx-nx*dz)/width,v=(pos[j+1]-py)/height,w=(nx*dx+nz*dz)/depth
        const r2=u*u+v*v+w*w
        if(r2>=1.47)continue
        const mount=(i===2||i===3) ? .38+.62*smooth(.252,.538,abs(x)) : 1
        const load=mount*(1-smooth(.059,1.47,r2))
        if(load>pressure){pressure=load;nearest=j}
      }
      const hit=pressure*force*share
      if(nearest<0||hit<.032)continue
      // Keep the dominant fracture centred on the struck optic. Lesser
      // repeat blows still increase the area of dead cells and blackening.
      if(hit>this.strongest[i]){
        this.strongest[i]=hit
        scar.set(pos[nearest],pos[nearest+1],pos[nearest+2],scar.w)
      }
      scar.w=min(1,scar.w+hit*(1-.18*scar.w))
      if(i<4)this.health.setComponent(i,lampPower(scar.w))
      changed=true
    }
    if(changed){
      this.uniforms.lampFault.value=1
      this.intermittent=this.scars.some(s=>s.w>.22&&s.w<.79)
      this.last=null
    }
    return changed
  }
}

// Work in rest space so the partial LED failures, fracture lines and
// missing flakes follow the transparent covers through a second impact.
export const lampFragment=/*glsl*/`
  uniform float lampFault;
  uniform vec4 lampScars[8];
  uniform vec4 lampSupply[2];
  void damagedOptics(inout vec4 pixel){
    if(abs(vLocal.z)<1.38)return;
    int coating=int(vFinish.x+.5);
    bool guide=coating>=7&&coating<=10;
    bool cover=vLocal.z<0.&&(coating==1||coating==11)&&abs(vLocal.x)>.287;
    bool trim=coating==0||coating==2||coating==3||coating==14;
    if(!guide&&!cover&&(!trim||vCrease.x<.025))return;
    int side=vLocal.x<0.?0:1;
    int slot=vLocal.z<0.?(vLocal.y<.53?6+side:side):
      (abs(vLocal.x)<.245?(vLocal.y>.867?5:4):2+side);
    vec4 scar=lampScars[slot];
    if(scar.w<.001)return;
    float damage=scar.w;
    vec3 delta=vLocal-scar.xyz;
    float span=length(delta*vec3(1.,.945,.84));
    float local=1.-smoothstep(.044+.025*damage,.121+.174*damage,span);
    if(guide||cover){
      float feed=lampSupply[slot/4][slot%4];
      float cell=hash21(floor(vLocal.xy*vec2(33.,15.))+float(slot)*37.);
      // Adjacent segments fail independently around the fracture.
      float lost=smoothstep(.431,.697,damage*(.62+.38*local)+.32*(cell-.5));
      feed*=1.-.97*lost;
      float failed=(coating==7||cover)?local*damage:1.-feed;
      float rim=1.-abs(dot(safeNorm(vNormal),safeNorm(cameraPosition-vWorld)));
      vec3 base=coating==10||cover?vec3(.069,.076,.085):vec3(.118,.014,.017);
      vec3 dark=base*(.29+.71*vFinish.y)*(1.-.741*local*damage);
      dark+=vec3(.086,.098,.114)*rim*rim+.006*cell;
      pixel.rgb=mix(pixel.rgb,aerial(dark,vWorld),failed);
      // The shutter pass encodes lit brake/running segments in alpha.
      if((coating==9||(coating==8&&brake>.1))&&feed<.23)pixel.a-=.116;
    }
    if(local<.002)return;
    // Wrap the crack network around a corner instead of stretching it
    // axially. The offset sample gives the split a fine, shaded lip.
    float fold=sign(vLocal.x*vLocal.z)*delta.z;
    vec2 plane=vec2(delta.x-.57*fold,delta.y+.189*delta.z);
    vec2 uv=plane*(1.84-.38*damage)+.5;
    float border=max(abs(uv.x-.5),abs(uv.y-.5));
    float weight=local*(1.-smoothstep(.436,.499,border))*smoothstep(.032,.346,damage);
    vec3 ray=cameraPosition-vWorld;
    float dist2=dot(ray,ray);
    weight*=1.-smoothstep(324.,1600.,dist2);
    if(weight<.003)return;
    float mip=max(0.,.5*log2(max(.01,dist2))-.674);
    vec4 cut=textureLod(abrasionMap,uv,mip);
    float ridge=textureLod(abrasionMap,uv+vec2(.0028,-.0031),mip).b;
    float split=smoothstep(.071,.658,cut.b);
    float lip=smoothstep(.068,.695,ridge)*(1.-split);
    float flake=smoothstep(.887,1.116,damage*.78+cut.a*.534-4.1*span);
    vec3 gap=vec3(.018,.014,.015)+.021*cut.a;
    vec3 edge=mix(vec3(.318,.326,.334),vec3(.831,.853,.847),cut.a)*(.52+.48*vFinish.y);
    float line=trim?.69:.91;
    pixel.rgb=mix(pixel.rgb,gap,weight*min(.972,(trim?split:lip)*line+flake*.79));
    pixel.rgb=mix(pixel.rgb,edge,weight*(trim?lip*.411:split*.896)*(1.-.59*flake));
  }
`
