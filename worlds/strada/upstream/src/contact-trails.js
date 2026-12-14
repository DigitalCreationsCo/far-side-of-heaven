import * as T from 'three'
import {quad,preserveTags} from './weather.js'
import {heading,roadPoint,random,smooth,tunnelShade,clamp} from './route.js'

const {sin,cos,min,max,abs}=Math
const count=1056, capacity=1040
const hazeVertex=/*glsl*/`
  uniform float seconds;
  uniform vec3 keyLight,bounce;
  uniform float under;
  attribute vec4 origin,impulse,profile;
  varying vec2 uv0,noiseUV;
  varying vec4 pigment;
  varying float type;
  void main(){
    float t=seconds-origin.w;
    float life=t/max(.01,impulse.w);
    if(life<0.||life>=1.||impulse.w<.01){gl_Position=vec4(3.,3.,3.,1.);return;}
    float size=profile.x;
    type=profile.y;
    float seed=profile.z;
    vec3 translation=impulse.xyz*t;
    float drag=1.-life*.34;
    vec3 center=origin.xyz+translation*drag;
    float fade=(1.-life)*(1.-life*.84);
    if(type==2.)center.y-=4.9*t*t;
    if(type==1.)center.y+=t*t*.36;
    vec4 P=viewMatrix*vec4(center,1.);
    float radius=size*(1.+life*(type==1.?4.1:2.62));
    vec2 p=position.xy;
    float a=seed*117.2+(seed-.5)*life*1.73;
    float s=sin(a),c=cos(a);
    noiseUV=mat2(c,s,-s,c)*p*(.079+seed*.062)+vec2(seed,.123*seed);
    uv0=p;
    vec3 light=(bounce*.918+.223*keyLight+.033)*mix(1.,.674,under);
    if(type==2.){
      // Bright drops separate from the water sheet and follow a short arc.
      vec3 velocity=impulse.xyz;
      velocity.y-=t*9.81;
      vec2 dir=normalize((mat3(viewMatrix)*velocity).xy+vec2(.0001));
      P.xy+=vec2(dir.y,-dir.x)*p.x*radius*.63+dir*p.y*size*4.4;
      pigment=vec4(light*1.62,profile.w*fade);
    }else{
      P.xy+=p*radius*vec2(1.13,.887);
      vec3 shade=mix(vec3(.947,1.,1.077),vec3(.846,.861,.867),type);
      pigment=vec4(light*shade,profile.w*fade);
    }
    pigment.a*=smoothstep(.475,1.311,-P.z)*(1.-smoothstep(54.,88.,-P.z));
    gl_Position=projectionMatrix*P;
  }`
const hazeFragment=/*glsl*/`
  uniform sampler2D fields;
  varying vec2 uv0,noiseUV;
  varying vec4 pigment;
  varying float type;
  void main(){
    float shape=1.-dot(uv0,uv0);
    if(shape<=0.)discard;
    float n=1.;
    if(type!=2.){
      vec4 field=texture2D(fields,noiseUV);
      n=.18+.86*field.r+.83*field.b;
      shape*=shape;
    }
    gl_FragColor=vec4(pigment.rgb,pigment.a*n*shape);
  }`
const tracesVertex=/*glsl*/`
  attribute vec4 startEdge,endEdge,sideways,density;
  uniform float seconds;
  varying vec3 rubber;
  void main(){
    float r=position.x;
    float f=position.y*.5+.5;
    float age=seconds-startEdge.w;
    if(age<0.||age>endEdge.w||endEdge.w<.01){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vec3 p=mix(startEdge.xyz,endEdge.xyz,f);
    p.xz+=mix(sideways.xy,sideways.zw,f)*r;
    float a=mix(density.x,density.y,f)*(1.-smoothstep(.12,1.,age/endEdge.w));
    rubber=vec3(r,mix(density.z,density.w,f),a);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const tracesFragment=/*glsl*/`
  varying vec3 rubber;
  uniform sampler2D chip;
  void main(){
    float x=rubber.x;
    float s=abs(x);
    float seam=sin(14.86*x);
    float channel=smoothstep(.72,.989,seam)*.319;
    float edge=1.-smoothstep(.71,.99,s);
    float grain=texture2D(chip,rubber.xy*vec2(.117,.149)).b;
    gl_FragColor=vec4(.036,.039,.045,rubber.z*edge*(1.-channel)*(.76+grain*.415));
  }`

// Two dynamic buffers are reused throughout the drive. New entries replace
// old ones circularly. Upload only the part touched during this simulation step.
class Pool {
  constructor(scene,u,label,n,attributes,vert,frag,order){
    this.limit=n
    const g=quad()
    this.g=g
    this.attributes=attributes.map(name=>{
      const a=new T.InstancedBufferAttribute(new Float32Array(4*n),4).setUsage(T.DynamicDrawUsage)
      g.setAttribute(name,a)
      return a
    })
    const mat=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms:u,side:T.DoubleSide,...preserveTags})
    mat.forceSinglePass=true
    const m=this.mesh=new T.Mesh(g,mat)
    m.frustumCulled=false
    m.layers.set(7)
    m.renderOrder=order
    m.name=label
    scene.add(m)
    this.clear()
  }
  clear(){
    this.cursor=0;this.saved=0;this.expire=-1
    this.mesh.visible=false
    this.g.instanceCount=0
  }
  allocate(time){
    this.expire=max(this.expire,time)
    return this.cursor++%this.limit
  }
  submit(t){
    this.mesh.visible=this.expire>t
    if(this.saved===this.cursor)return
    const start=this.saved%this.limit
    const n=min(this.cursor-this.saved,this.limit)
    const head=min(n,this.limit-start)
    this.g.instanceCount=min(this.limit,this.cursor)
    for(const a of this.attributes){
      a.clearUpdateRanges()
      a.addUpdateRange(start*4,head*4)
      if(head<n)a.addUpdateRange(0,(n-head)*4)
      a.needsUpdate=true
    }
    this.saved=this.cursor
  }
}
function footprint(){
  return {p:new T.Vector3(),across:0,depth:0,water:0,strength:0,d:0,valid:false}
}
export class ContactTrails{
  constructor(scene,u){
    this.u={...u,seconds:{value:0}}
    // Deposit rubber before reflected fire, airborne dirt and sparks.
    // These are transparent passes. A late decal otherwise cuts through
    // a nearer plume because the plume never writes the depth buffer.
    this.tracks=new Pool(scene,this.u,'Contact patches',capacity,['startEdge','endEdge','sideways','density'],tracesVertex,tracesFragment,78)
    this.spray=new Pool(scene,this.u,'Tyre mist',count,['origin','impulse','profile'],hazeVertex,hazeFragment,186)
    this.prints=Array.from({length:4},footprint)
    this.rnd=random(75422)
    this.previousTime=-1
    this.p=new T.Vector3()
    this.sample=null
  }
  reset(){
    for(const a of this.prints)a.valid=false
    this.tracks.clear()
    this.spray.clear()
    this.previousTime=-1
  }
  puff(time,p,vx,vy,vz,size,lifetime,alpha,type){
    const i=this.spray.allocate(time+lifetime)
    const [a,b,c]=this.spray.attributes
    a.setXYZW(i,p.x,p.y+.046,p.z,time)
    b.setXYZW(i,vx,vy,vz,lifetime)
    c.setXYZW(i,size,type,this.rnd(),alpha)
  }
  mark(t,old,p,dx,dz,weight,d,life){
    const [a,b,c,g]=this.tracks.attributes,i=this.tracks.allocate(t+life)
    a.setXYZW(i,old.p.x,old.p.y,old.p.z,t)
    b.setXYZW(i,p.x,p.y,p.z,life)
    c.setXYZW(i,old.across,old.depth,dx,dz)
    g.setXYZW(i,old.strength,weight,old.d,d)
  }
  wheel(s,data,time,dt,f,sign,rear,player,traffic){
    const vel=player?s.vel:s.speed
    const speed=abs(vel)
    const side=player?1:s.sign
    const x=(data.offset+.034)*sign,z=rear?data.rear:data.front
    const a=cos(s.yaw),b=sin(s.yaw)
    const d=s.d-side*(z*a+x*b)
    const l=s.l+side*(x*a-z*b)
    const p=roadPoint(d,l,.015-.00117*l*l,this.p)
    const h=heading(d)+s.yaw
    const c=cos(h)*side,v=sin(h)*side
    const wet=(traffic?this.u.damp.value:s.wetness)*(1-.64*tunnelShade(d))
    const puddle=wet*(this.sample?.(l,d)??.28)
    const slip=player?max(s.hand*(rear?1:0),smooth(.084,.278,abs(rear?s.rearSlip:s.frontSlip)),s.scrape*.56):min(1,abs(s.sideVel)*.4)
    const rolling=smooth(2,15,speed)
    const lock=slip*rolling
    const spray=rolling*(.173*wet+.637*puddle+.153*this.u.rain.value)*smooth(1,31,speed)
    const smoke=lock*(1-.84*wet)
    if(player){
      const amount=min(.89,(.087+.176*puddle)*wet*rolling+lock*(.76-wet*.314))
      const steering=rear?0:s.steer
      const w=rear?.15:.128
      const dx=cos(h+steering)*w,dz=sin(h+steering)*w
      const reach=f.p.distanceToSquared(p)
      // Keep the start of a print until the hub has travelled far enough
      // for a continuous ribbon. High-refresh displays and slow motion
      // advance by much less than a tread block per exposure.
      if(!f.valid||reach>=.046||amount<=.02&&f.strength>.02){
        if(f.valid&&reach<36&&reach>.00018&&(amount>.02||f.strength>.02)){
          this.mark(time,f,p,dx,dz,amount,d,lock>.103?28:2.931)
        }
        f.across=dx;f.depth=dz;f.strength=amount;f.d=d
        f.valid=true;f.p.copy(p)
      }
    }
    if(dt<=0||spray<.012&&smoke<.053)return
    const rnd=this.rnd
    const emissions=((player?1:traffic)*(rear?1:.595)*dt*(45+95*spray+57*smoke)+rnd())|0
    const back=vel>0?1:-1
    for(let i=0;i<emissions;i++){
      const lateral=sign*(.39+rnd()*2.38+spray*1.36)+s.sideVel*.16
      const drift=back*(.911+speed*.059+rnd()*2.46)
      const vx=c*lateral-v*drift,vz=c*drift+v*lateral
      const delay=rnd()*dt
      const jitter=vel*delay
      const ox=p.x,oz=p.z
      p.x+=sign*c*.086-v*jitter;p.z+=sign*v*.086+c*jitter
      if(spray>.011){
        const scale=.124+spray*.163+rnd()*.113
        const rise=.483+rnd()*1.34+.87*spray
        this.puff(time-delay,p,vx,rise,vz,scale,.324+.32*rnd(),(.093+spray*.187)*(player?1:1.55),0)
        if(player&&rnd()<.17+spray*.847){
          this.puff(time-delay,p,vx*1.3,1.23+rnd()*2.67,vz*1.32,.006+rnd()*.007,.23+rnd()*.276,min(.68,.21+spray),2)
        }
      }
      if(smoke>.053){
        this.puff(time-delay,p,vx*.43,.47+rnd()*.973,vz*.428,.154+rnd()*.176,.791+.68*rnd(),.35*smoke,1)
      }
      p.x=ox;p.z=oz
    }
  }
  update(s,car,cars){
    const t=s.time
    if(t<this.previousTime||t-this.previousTime>1.3||this.id!==s.carId||abs(s.d-this.lastD)>39)this.reset()
    const dt=this.previousTime<0?0:clamp(t-this.previousTime,0,.117)
    this.u.seconds.value=t
    this.previousTime=t
    this.lastD=s.d
    this.id=s.carId
    const driving=abs(s.vel)>1.11||abs(s.sideVel)>1
    if(!driving)for(const f of this.prints)f.valid=false
    if(dt>0){
      if(driving){
        for(let i=0;i<4;i++)this.wheel(s,car.data,t,dt,this.prints[i],(i&1)?1:-1,i<2,true,0)
      }
      for(const [a,mesh] of cars){
        if(abs(a.speed)<3||abs(a.d-s.d)>85)continue
        const n=.847-.436*smooth(22,76,abs(a.d-s.d))
        for(const sign of [-1,1])this.wheel(a,mesh.data,t,dt,null,sign,true,false,n)
      }
    }
    this.tracks.submit(t)
    this.spray.submit(t)
  }
}
