import * as T from 'three'
import {common} from './light.js'
import {bank,grade,heading,roadPoint,smooth} from './route.js'
import {bladeMap,bladeWidths,foldedBlade} from './leaf-blade.js'
import {LeafStream,stride,airLimit,litterLimit,airPool,litterPool,fillAir,fillLitter,lift} from './leaf-drift.js'

const {sin,cos,abs,floor}=Math
const nAir=16,nLitter=11,capacity=nAir*airLimit+nLitter*litterLimit
const colors=[0xa66038,0x89603b,0xb58043,0x958047,0x904933,0x77633f,0xb38847,0x82612e,0x787439]
  .map(rgb=>new T.Color(rgb).convertLinearToSRGB())

const vertex=/*glsl*/`
  attribute vec4 pigment;
  uniform float damp;
  varying vec3 P,C,N;
  varying vec3 blade;
  void main(){
    float kind=floor(pigment.w);
    float still=2.*(pigment.w-kind);
    blade=vec3(.5*(uv+vec2(mod(kind,2.),floor(.5*kind))),still);
    C=pigment.rgb;
    vec3 local=position;
    float flatten=1.-.42*still*damp;
    local.y*=flatten;
    P=(instanceMatrix*vec4(local,1.)).xyz;
    // The width varies by species. Transform normals by the cofactors
    // so a slender willow keeps its curved tip and raised midrib.
    vec3 a=instanceMatrix[0].xyz,b=instanceMatrix[1].xyz*flatten,c=instanceMatrix[2].xyz;
    N=normalize(cross(b,c)*normal.x+cross(c,a)*normal.y+cross(a,b)*normal.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }
`
const fragment=/*glsl*/common+`
  uniform sampler2D cuticle;
  uniform vec4 lampOutput[7];
  uniform float lampsOn,brakePower;
  uniform vec2 canopySample;
  uniform float damp;
  varying vec3 P,C,N;
  varying vec3 blade;
  void main(){
    // A ground leaf can be 14 pixels long but only a pixel deep.
    // Filter by footprint area instead of losing the entire silhouette.
    vec2 dx=dFdx(blade.xy)*256.,dy=dFdy(blade.xy)*256.;
    float area=abs(dx.x*dy.y-dx.y*dy.x);
    vec4 leaf=textureLod(cuticle,blade.xy,min(3.21,.5*log2(max(1.,.61*area))));
    if(leaf.a<.424+canopySample.y*.72)discard;

    vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
    vec3 eye=safeNorm(cameraPosition-P);
    float key=surfaceLight(P,vec3(0.,1.,0.));
    float settled=blade.z;
    float wet=damp*mix(.36,1.,settled);
    float back=max(0.,dot(-n,sun))*(1.-settled);
    // The thin lamina transmits warm light. Opaque ribs brighten in
    // reflection and go dark against the low sun as the blade tumbles.
    float leafLight=.29+.55*max(0.,dot(n,sun));
    float ambient=mix(.89,1.017,settled)*(.91+.14*n.y);
    vec3 transmitted=vec3(.468,.58,.673)*back*(1.-.874*leaf.g);
    vec3 direct=keyLight*(vec3(leafLight)+transmitted)*key;
    direct.r*=1.-.106*dusk*back;
    float fold=2.*fract(blade.x*2.)-1.;
    vec3 vein=vec3(.189,.172,.095)*leaf.g*(1.-1.14*back);
    vec3 lamina=C*(.49+.93*leaf.r)*(.997-.069*abs(fold)+.038*fold)+vein;
    lamina*=vec3(1.,.818+.33*leaf.r,.872+.226*leaf.r);
    lamina*=1.-.106*wet;
    vec3 c=lamina*(bounce*ambient+direct);
    float bead=smoothstep(.33,.9,leaf.b);
    float fres=sq(1.-sat(dot(n,eye)));
    float gleam=pow(sat(dot(n,safeNorm(eye+sun))),51.);
    c+=wet*(bounce*(.022+.077*fres+.118*bead)+keyLight*key*(.091*gleam+.14*bead));
    // Keep settled litter in the same footprint and lamp pools as the
    // adjacent road. A lifted blade leaves this contact shade.
    vec2 delta=P.xz-playerPos.xz;
    if(settled>.01&&dot(delta,delta)<256.){
      vec2 side=vec2(-playerDir.z,playerDir.x);
      vec2 q=vec2(dot(delta,side),dot(delta,playerDir.xz));
      vec2 edge=max(abs(q)-vec2(.17,1.21),vec2(0.));
      float contact=1.-smoothstep(.54,1.31,length(edge));
      vec2 projected=abs(q+1.66*vec2(dot(sun.xz,side),dot(sun.xz,playerDir.xz)));
      float body=(1.-smoothstep(.73,1.28,projected.x))*(1.-smoothstep(1.37,2.38,projected.y));
      float r=sq(abs(q.x)-.724);
      vec4 lamps=lampOutput[0];
      vec2 power=mix(lamps.xz,lamps.yw,smoothstep(-.55,.55,q.x));
      float rear=exp(-abs(q.y+2.25)*1.46-r*4.)*(.187+.591*brakePower)*power.y;
      float head=smoothstep(1.1,3.8,q.y)*(1.-smoothstep(6.,16.,q.y))*exp(-r/(.27+sq(q.y)*.037))*power.x;
      c+=settled*lamina*(vec3(.94,.081,.033)*rear+vec3(1.,.94,.79)*head*(.088+.56*lampsOn));
      c*=mix(1.,(1.-.927*contact)*(1.-.488*body*(1.-rainCloud)),settled);
    }
    // The optics pass treats alpha one as a stationary world surface.
    // Shorten history on tumbling leaves to prevent bright ghost trails.
    gl_FragColor=vec4(aerial(c,P),settled>.998?1.:.62);
  }
`

// A single instanced draw contains airborne leaves, the resting drift and
// those same blades in the transient wake. Cells roll through fixed pools.
export class Leaves{
  constructor(scene,u){
    const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
      uniforms:{...u,cuticle:{value:bladeMap()}},side:T.DoubleSide})
    const mesh=this.mesh=new T.InstancedMesh(foldedBlade(capacity),mat,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.pigment=mesh.geometry.attributes.pigment
    this.matrixRange={start:0,count:0}
    this.colorRange={start:0,count:0}
    mesh.name='Under the canopy | leaves'
    mesh.frustumCulled=false
    mesh.layers.set(7)
    mesh.renderOrder=12
    mesh.count=0
    mesh.visible=false
    scene.add(mesh)
    this.m=new T.Matrix4()
    this.slope=new T.Matrix4()
    this.p=new T.Vector3()
    this.spin=new T.Euler()
    this.scale=new T.Vector3()
    this.stream=new LeafStream()
    this.air=Array.from({length:nAir},airPool)
    this.litter=Array.from({length:nLitter},litterPool)
    this.reset()
  }
  reset(){
    this.last=NaN
    this.time=NaN
    this.lateral=0
    for(let i=0;i<nLitter;i++)this.litter[i].id=Infinity
  }
  place(q,m,rest){
    const i=this.mesh.count++,c=colors[q.tone],shade=q.shade
    this.mesh.setMatrixAt(i,m)
    this.pigment.setXYZW(i,c.r*shade,c.g*shade,c.b*shade,q.kind+.5*rest)
  }
  fall(q,t,strength,cam){
    const cycle=t*q.rate+q.start
    const life=cycle-floor(cycle),a=q.p+t*q.swirl
    const flutter=sin(a)*.394+.28*cos(a*.535)
    const b=q.p+t*1.72
    const h=q.h*(1-life)+.17*flutter
    const l=q.l+1.14*cos(b)+flutter*.527
    const d=q.d+.737*sin(b)+.633*cos(a*.571)
    const p=roadPoint(d,l,h-.00117*l*l,this.p)
    const size=strength*q.size*smooth(0,.15,life)*smooth(.08,.526,h)*smooth(1.69,5.64,cam.distanceToSquared(p))
    if(size<.007)return
    const m=this.m.makeRotationFromEuler(this.spin.set(flutter,2.4*b,1.43*sin(a*.69),'XYZ'))
    m.scale(this.scale.set(size*bladeWidths[q.kind],size,size)).setPosition(p)
    this.place(q,m,0)
  }
  flutter(q,phase,scale){
    const f=phase*(2-phase),lifted=4*phase*(1-phase)
    const d=q.d0+(q.d-q.d0)*f,l=q.l0+(q.l-q.l0)*f
    const h=q.height*lifted*(.908+.092*sin(phase*13.8+q.turn))
    const p=roadPoint(d,l,h-.00117*l*l+.002,this.p)
    const yaw=q.p-(1-f)*q.turn
    const spread=smooth(.001,.069,h)
    const m=this.slope.makeRotationFromEuler(this.spin.set(Math.atan(grade(d)),-heading(d),Math.atan(bank(d)-.00234*l),'YXZ'))
    m.multiply(this.m.makeRotationFromEuler(this.spin.set(1.15*sin(phase*13.8)*spread,yaw,spread*cos(phase*9.67),'YXZ')))
    const size=scale*q.size
    m.scale(this.scale.set(size*bladeWidths[q.kind],size*(q.curl+(1-q.curl)*spread),size)).setPosition(p)
    this.place(q,m,1-spread)
  }
  update(s,cam){
    const mesh=this.mesh,t=s.time,d=s.d
    if(t<this.time||abs(this.last-d)>13)this.reset()
    mesh.count=0
    // A trackside lens can stay planted by the stream as the car passes
    // through an entire bend. Centre the rolling litter pool on its eye
    // and keep the air column between the camera and the moving car.
    let station=d
    for(let i=0;i<2;i++){
      const anchor=roadPoint(station,0,0,this.p),a=heading(station)
      const along=(cam.x-anchor.x)*sin(a)-(cam.z-anchor.z)*cos(a)
      station+=along
      if(abs(along)<8)break
    }
    const dry=1-smooth(.16,.88,s.rain)
    if(dry>.01){
      const base=Math.min(station,d),cell=floor(base/stride)
      for(let j=cell-3;j<=cell+12;j++){
        const list=this.air[j&(nAir-1)]
        if(list.id!==j)fillAir(list,j,this.stream)
        for(let i=0;i<list.count;i++){
          const q=list.items[i],z=q.d-base
          const att=dry*smooth(-19,-8,z)*(1-smooth(62,95,z))
          if(att>.05)this.fall(q,t,att,cam)
        }
      }
    }
    const strength=d>this.last&&t>this.time&&!s.wrecked?
      smooth(8,31,s.vel)*(1-.59*s.wetness)*(1-smooth(.075,.43,s.rain)):0
    const cell=floor(station/stride)
    for(let j=cell-5;j<=cell+5;j++){
      const list=this.litter[(j%nLitter+nLitter)%nLitter]
      if(list.id!==j)fillLitter(list,j,this.stream)
      for(let i=0;i<list.count;i++){
        const q=list.items[i]
        if(strength&&q.start===Infinity&&q.d>this.last+2.18&&q.d<=d+2.18){
          lift(q,s,this.last,this.lateral,this.time,strength)
        }
        const e=q.matrix.elements
        const range=(e[12]-cam.x)**2+(e[13]-cam.y)**2+(e[14]-cam.z)**2
        if(range>=729)continue
        const scale=1-smooth(256,729,range)
        if(scale<.077)continue
        if(t-q.start>=0&&t-q.start<q.duration){
          this.flutter(q,(t-q.start)/q.duration,scale)
        }else if(scale===1)this.place(q,q.matrix,1)
        else this.place(q,this.m.copy(q.matrix).scale(this.scale.setScalar(scale)),1)
      }
    }
    this.last=d
    this.lateral=s.l
    this.time=t
    mesh.visible=mesh.count>0
    if(!mesh.visible)return
    this.matrixRange.count=mesh.count*16
    this.colorRange.count=mesh.count*4
    mesh.instanceMatrix.updateRanges[0]=this.matrixRange
    this.pigment.updateRanges[0]=this.colorRange
    mesh.instanceMatrix.needsUpdate=this.pigment.needsUpdate=true
  }
}
