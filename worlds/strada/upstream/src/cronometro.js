// Intertempi / Punta Stella. Both kits are built in art/Cronometro.blend.
// Layer zero shares scene depth, the cached sun map and both reflections.
import * as T from 'three'
import {binary} from './asset.js'
import {common} from './light.js'
import {bank,heading,roadPoint,altitude,terrainHeight,smooth,STAGE,LENGTH} from './route.js'
import {cuts} from './scatter.js'

const FINISH=LENGTH/STAGE

async function archive(){
  const resource=await binary('./models/cronometro.bin')
  if(!resource.ok)throw Error('Missing course timing equipment')
  let buffer=await resource.arrayBuffer()
  if(new Uint8Array(buffer)[0]===31){
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    buffer=await new Response(stream).arrayBuffer()
  }
  const bytes=new DataView(buffer)
  if(bytes.getUint32(0,true)!==0x314e5243)throw Error('Unsupported Cronometro mesh')
  let offset=4
  function read(){
    const n=bytes.getUint32(offset,true)
    const far=bytes.getUint32(offset+4,true)
    const near=bytes.getUint32(offset+8,true)
    offset+=12
    const xyz=new Float32Array(n*3)
    const normal=new Int8Array(n*3)
    const enamel=new Uint8Array(n*4)
    for(let i=0;i<n;i++,offset+=13){
      for(let j=0;j<3;j++){
        xyz[i*3+j]=bytes.getInt16(offset+2*j,true)/4096
        normal[i*3+j]=bytes.getInt8(offset+6+j)
      }
      for(let j=0;j<4;j++)enamel[i*4+j]=bytes.getUint8(offset+9+j)
    }
    const ids=new Uint16Array(near)
    for(let i=0;i<near;i++,offset+=2)ids[i]=bytes.getUint16(offset,true)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
    geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    geometry.setAttribute('enamel',new T.BufferAttribute(enamel,4))
    geometry.setIndex(new T.BufferAttribute(ids,1))
    geometry.boundingSphere=new T.Sphere(new T.Vector3(0,2.8,-.25),6.81)
    return {geometry,datum:xyz.slice(),far,near}
  }
  const kits=[read(),read()]
  if(offset!==buffer.byteLength)throw Error('Incomplete timing data')
  return kits
}

// The left finish tower steps behind Stella's travertine bollard. Its
// partner fits the slot in front of the dry-stone terraces. Elsewhere the
// three rubber shoes seat independently, including on the San Luca paving.
function foot(d,l,t,read){
  if(d===LENGTH&&l<0)return .184
  if(d===2*STAGE)return .124+.037*(Math.abs(l)-4.616)
  const s=Math.sign(l),a=Math.abs(l),x=d+t,k=Math.floor(x/2)*2
  let j=0
  while(j<cuts.length-2&&cuts[j+1]<a)j++
  const i=s>0?j:j+1,r=i+s
  const p=(a-cuts[i])/(cuts[r]-cuts[i]),q=(x-k)*.5
  const b=read(k,s,r),e=read(k+2,s,i)
  const h=p+q<1?read(k,s,i)*(1-p-q)+b*p+e*q:
    read(k+2,s,r)*(p+q-1)+b*(1-q)+e*(1-p)
  return h-altitude(d)-bank(d)*l
}

// Surveyed in metres from the painted line. The first two columns are the
// longitudinal positions of the west and east mast sockets. The final
// column sets the east cell back from its nominal foot. Its optical axis
// remains on the line. The west flag at 16 km sits in front of a fir.
const sockets=[
  [1.326,.872,.023],
  [.714,.715,.166],
  [.634,.836,-.077],
  [-.758,1.713,-.055],
  [.596,1.433,-.272]
]
function fit(kit,d){
  const {geometry,datum}=kit
  const pos=geometry.attributes.position
  const slope=bank(d)
  const survey=sockets[d/STAGE-1]
  // Duplicate vertices on each chamfer share a handful of terrain
  // samples on three cross sections. Cache them for the whole site.
  const ground=new Float64Array(6*cuts.length).fill(NaN)
  function read(k,s,j){
    const index=(k-d+2+(s>0?1:0))*cuts.length+j
    if(Number.isNaN(ground[index]))ground[index]=terrainHeight(k,s*cuts[j])
    return ground[index]
  }
  for(let i=0;i<pos.count;i++){
    const h=datum[i*3+1]
    let x=datum[i*3],z=datum[i*3+2]
    if(survey){
      // In the Blender layout the stands end at +0.29 m. The entire
      // pennant and sector repeater start beyond +0.39 m.
      if(z<-.36)z+=.806-survey[x<0?0:1]
      else if(x>0)x+=survey[2]
    }
    // Preserve the rigid lens housings and their common optical axis.
    let y=h+slope*x
    if(h<.71)y+=foot(d,x,-z,read)*(1-smooth(.067,.71,h))
    pos.setXYZ(i,x,y,z)
  }
  pos.needsUpdate=true
}

const vertex=/*glsl*/`
  attribute vec4 enamel;
  varying vec3 P,N,C;
  flat varying float finishCode;
  uniform int digits[8];
  uniform float flagClock,wind;

  void main(){
    vec3 p=position;
    vec3 n=normal;
    C=enamel.rgb*(1./255.);
    finishCode=enamel.w;
    if(enamel.w>31.5){
      int lamp=int(enamel.w)-32;
      int address=lamp/7;
      int bit=1<<(lamp-7*address);
      finishCode=(digits[address]&bit)!=0 ? 7. : 10.;
    }
    if(enamel.w==4.||enamel.w==5.){
      // A stiff feather spar anchors the sleeve. The print and folded
      // fabric share the same displacement on the free edge.
      float rise=clamp((p.y-2.428)/2.037,0.,1.);
      float u=clamp((abs(p.x)-4.945-.087*rise*rise)*1.54,0.,1.);
      float phase=p.y*2.7+sign(p.x)*1.81-flagClock*3.18;
      float breeze=.028+.015*clamp(wind,0.,2.);
      float wave=sin(phase)+.27*sin(2.13*phase+1.4);
      p.z+=u*breeze*wave;
      p.y+=u*.011*cos(phase*.93);
      n.y-=u*breeze*2.7*(cos(phase)+.575*cos(2.13*phase+1.4));
      n.x-=sign(p.x)*breeze*1.54*wave;
    }
    N=mat3(modelMatrix)*n;
    P=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.));
  }
`

const fragment=common+/*glsl*/`
  varying vec3 P,N,C;
  flat varying float finishCode;
  uniform float damp;
  uniform vec3 gateSignal;
  void main(){
    float k=finishCode;
    vec3 v=safeNorm(cameraPosition-P);
    vec3 n=safeNorm(N);
    if(dot(n,v)<0.)n=-n;
    float rim=1.-abs(dot(n,v));
    float ndl=dot(n,sun);
    float shade=surfaceLight(P,n);
    float cloth=float(k==4.||k==5.);
    float metal=float(k==1.);
    float glass=float(k==3.);
    vec3 diffuse=ambientLight(n,P)+vec3(.035,.032,.029);
    float direct=.074+.82*max(0.,ndl);
    direct+=cloth*(.47*max(0.,-ndl)+.18*sunShaft(-v));
    vec3 colour=C*(diffuse+keyLight*(direct*shade));
    vec3 halfRay=safeNorm(v+sun);
    float lobe=pow(sat(dot(n,halfRay)),24.+metal*39.+glass*56.);
    float gloss=.025+metal*.39+glass*.19+.051*damp;
    colour+=keyLight*(shade*lobe*gloss);
    vec3 ray=reflect(-v,n);
    colour+=mix(vec3(.045,.037,.026),mist,smoothstep(-.044,.32,ray.y))*
      (glass*.117+metal*.129+gloss*.43*sq(rim));
    if(k==5.||k==2.)colour+=C*.053;
    if(k==6.)colour=gateSignal;
    if(k==7.)colour=vec3(1.69,.55,.069)*(.94+.132*dusk+.087*rainCloud);
    if(k==8.)colour=vec3(1.24,1.04,.763)*(.61+.51*dusk+.31*rainCloud);
    if(k==10.)colour=vec3(.086,.048,.026)*(.731+.183*shade);
    gl_FragColor=vec4(aerial(colour,P),1.);
  }
`

// Segment order follows each Blender lamp face, starting at twelve
// o'clock, clockwise around the perimeter and then the centre stroke.
const numeral=[63,6,91,79,102,109,125,7,127,111]
function clock(digits,seconds){
  const ms=Math.min(59999999,Math.max(0,Math.floor(seconds*1000+1e-6)))
  const minutes=Math.floor(ms/60000)
  digits[0]=minutes>=100?numeral[Math.floor(minutes/100)]:0
  digits[1]=numeral[Math.floor(minutes/10)%10]
  digits[2]=numeral[minutes%10]
  digits[3]=numeral[Math.floor(ms/10000)%6]
  digits[4]=numeral[Math.floor(ms/1000)%10]
  digits[5]=numeral[Math.floor(ms/100)%10]
  digits[6]=numeral[Math.floor(ms/10)%10]
  digits[7]=numeral[ms%10]
}

export async function loadTiming(u){
  const kits=await archive()
  const digits=new Int32Array(8)
  const signal=new T.Vector3()
  const material=new T.ShaderMaterial({
    name:'Cronometro / printed canvas, aluminium, live cells',
    uniforms:{...u,digits:{value:digits},gateSignal:{value:signal},flagClock:{value:0}},
    side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment
  })
  const root=new T.Group()
  root.name='Cronometro / Passo Sera'
  const mesh=new T.Mesh(kits[0].geometry,material)
  mesh.name='Time trial / intertempo'
  root.add(mesh)
  root.visible=false
  let current=0
  function update(s){
    const place=Math.round(s.d/STAGE)
    const d=place*STAGE
    const gap=d-s.d
    if(!(s.racing||s.competing)||place<1||d>LENGTH||gap< -273||gap>(d===LENGTH?591:398)){
      root.visible=false
      return
    }
    const finish=d===LENGTH
    const kit=kits[finish?1:0]
    if(current!==place){
      current=place
      fit(kit,d)
      mesh.geometry=kit.geometry
      mesh.name=finish?'Punta Stella / Arrivo':'Intertempo / 0'+place
      roadPoint(d,0,0,root.position)
      root.rotation.y=-heading(d)
    }
    root.visible=true
    kit.geometry.setDrawRange(0,Math.abs(gap)<79?kit.near:kit.far)
    const time=s.time||0
    material.uniforms.flagClock.value=time%2048
    if(!s.started)signal.set(.301,.103,.015)
    else if(s.sector>=place){
      const fired=1.-smooth(0,5,-gap)
      signal.set(.097+fired*.243,.963+fired*.434,.48+fired*.221)
    }else{
      const armed=.9+Math.sin(time*4.3)*.1
      signal.set(1.273*armed,.419*armed,.045)
    }
    if(place===FINISH)clock(digits,s.started?s.timing||0:0)
    else {digits[0]=numeral[0];digits[1]=numeral[place]}
  }
  return {root,update}
}

