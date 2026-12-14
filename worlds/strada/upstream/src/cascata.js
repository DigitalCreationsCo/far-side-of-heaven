// Cascata dei Faggi. The mesh contains a physical travel time along each
// ribbon, so foam accelerates over the lip and stretches during the drop.
import * as T from 'three'
import {binary} from './asset.js'
import {roadPoint,heading,creekHead,random} from './route.js'
import {FALL,IMPACT} from './falls-site.js'
import {common} from './light.js'

const headers=/*glsl*/`
varying vec3 P,N;
varying vec4 wet;
varying vec3 localPos;
`
const vertex=headers+/*glsl*/`
attribute vec4 flow;
uniform float clock;
void main(){
  localPos=position;
  wet=flow;
  vec3 p=position;
  #ifdef CURTAIN
  // These perturbations vanish at the rock lip.
  float t=flow.y;
  float motion=t-clock;
  float spread=max(0.,t);
  float wave=sin(flow.z*2.7+flow.x*8.+motion*9.);
  float chop=sin(position.z*9.44+flow.z+motion*21.);
  if(flow.w>2.5)p.y+=.027*wave+.022*chop;
  else{
    p.x+=spread*(.077*wave+.043*chop);
    p.z+=spread*(.054*wave-.031*chop);
  }
  #endif
  P=(modelMatrix*vec4(p,1.)).xyz;
  N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const rock=headers+/*glsl*/`
uniform sampler2D slate,schist;
uniform float damp;
void main(){
  vec3 view=normalize(cameraPosition-P);
  vec3 face=normalize(cross(dFdx(P),dFdy(P)));
  vec3 n=normalize(N);
  if(dot(n,view)<0.)n=-n;
  n=normalize(mix(n,face,.553));
  vec3 t=abs(n);t*=t;t*=t;t/=max(.001,t.x+t.y+t.z);
  vec3 p=P*vec3(.183,.171,.172);
  p.y+=p.x*.22+p.z*.131;
  vec4 a=texture2D(slate,p.zy);
  vec4 b=texture2D(slate,p.xz);
  vec4 c=texture2D(slate,p.xy);
  vec4 stone=a*t.x+b*t.y+c*t.z;
  vec4 fine=texture2D(schist,vec2(p.x+p.z,p.y)*4.37);
  vec4 scale=texture2D(fields,vec2(p.z-p.x,p.y)*.482);
  float water=max(wet.z*.76,damp*.52);
  float moss=smoothstep(.331,.63,n.y*.48+scale.r*.391+stone.a*.481+fine.g*.334-.479);
  vec3 base=mix(vec3(.308,.324,.345),vec3(.519,.451,.378),scale.g);
  float val=max(.061,stone.b*.84+fine.b*.422-.116);
  base*=val*1.846+.207*(stone.a-.5);
  vec3 tuft=mix(vec3(.117,.158,.056),vec3(.324,.364,.134),fine.a);
  base=mix(base,tuft,max(moss*.917,wet.w));
  base*=1.-water*.32;
  float shadow=surfaceLight(P,n);
  vec3 bend=vec3(0.,a.g-.5,a.r-.5)*t.x+vec3(b.r-.5,0.,b.g-.5)*t.y+vec3(c.r-.5,c.g-.5,0.)*t.z;
  n=normalize(n+bend*1.46+vec3(fine.r-.5,fine.g-.5,stone.g-.5)*.381);
  float halo=pow(sat(dot(n,safeNorm(sun+view))),43.);
  vec3 diffuse=ambientLight(n,P)+keyLight*(sat(dot(n,sun))+.043)*shadow;
  base*=diffuse*wet.x*wet.y*(.717+.491*scale.a);
  base+=keyLight*(halo*shadow*water*.399);
  gl_FragColor=vec4(aerial(base,P),1.);
}`
const curtain=headers+/*glsl*/`
uniform float rain;
void main(){
  vec3 v=normalize(cameraPosition-P);
  vec3 n=normalize(N);
  if(dot(v,n)<0.)n=-n;
  // Parametrisation in time makes a 20 cm pattern at the lip stretch
  // with the accelerating sheet. Thin, fast-moving filaments peel away.
  float flow=wet.y-clock;
  bool basin=wet.w>2.5;
  float t=sat(wet.y*.832);
  float q=wet.x;
  vec2 uv=vec2(localPos.z*.319+wet.z*.927,flow*.416);
  vec4 warp=texture2D(fields,uv*vec2(.773,.783)+wet.z);
  vec2 drift=(warp.gb-.5)*vec2(.147,.061)*(.714+.637*t);
  vec4 fine=texture2D(fields,uv*vec2(2.917,.969)+drift);
  vec4 foam=texture2D(fields,uv*vec2(4.44,2.184)+drift*1.731);
  vec4 fleck=texture2D(fields,uv*vec2(6.32,4.059)+.38*drift+.08*fine.ga);
  float froth=smoothstep(.193,.855,.387*warp.g+.343*fine.b+.32*foam.a);
  float core=.198+froth*.536;
  float opacity=1.;
  float pearling=1.-smoothstep(.007,.106,abs(fine.g*.634+foam.b*.366-.48));
  if(!basin){
    float edge=abs(q-.5)*2.;
    float ragged=edge+(.164+.268*t)*(warp.a+foam.g-1.);
    float strand=wet.w>1.5?1.:0.;
    float breakup=smoothstep(.039,.804,wet.y);
    // Air is entrained as the coherent ribbon falls. Preserve the thin
    // window of clear water curling around the brink of each pool.
    float full=.367*fine.r+.48*foam.y+.153*warp.b;
    float rim=smoothstep(.326,1.027,ragged);
    float shear=(.186+.189*strand+.169*rim)*breakup-.034*rain;
    float torn=smoothstep(shear-.102,shear+.203,full);
    float bloom=smoothstep(.36,1.29,wet.y);
    opacity=(.934-.254*strand-.337*rim)*torn*(.764+.236*warp.b);
    opacity*=.686+.314*smoothstep(-.037,.317,wet.y);
    core+=(.061+.266*full)*t+.117*strand+.044*pearling;
    core*=.413+.618*smoothstep(-.217,.46,wet.y+.316*(froth-.5));
    core+=.018+.187*bloom*fleck.g;
  }else{
    float rim=length(vec2(localPos.x-3.49,localPos.z*.52));
    opacity=1.-smoothstep(1.957,2.394,rim-.146*warp.b);
    core*=.694+.473*(1.-smoothstep(.41,2.,rim));
  }
  if(opacity<.052)discard;
  n=normalize(n+vec3(warp.z-.5,foam.r-.5,fine.g-.5)*.57);
  float sh=surfaceLight(P,n);
  vec3 bed=mix(vec3(.103,.217,.227),vec3(.269,.372,.398),warp.g);
  float rim=1.-sat(dot(v,n));
  vec3 c=mix(bed,vec3(.932,.97,1.),sat(core+.137*rim));
  // Limit broad specular washout in sunlight. Keep the brightest white
  // concentrated on fine aerated ridges, not the entire vertical sheet.
  vec3 scattered=bounce*(.946+.316*core);
  vec3 transmitted=keyLight*(sh*(.172+.187*abs(dot(n,sun))));
  c*=scattered+transmitted;
  float glint=pow(sat(dot(n,safeNorm(v+sun))),77.);
  c+=keyLight*(sh*(glint*.552+.092*pearling*fleck.r));
  c+=bounce*(.123*pearling+.104*fleck.b)*core;
  gl_FragColor=vec4(aerial(c,P),opacity);
}`

// A small instanced pool of droplets, plus slow, spreading clouds of mist.
// Origins are in the same local basis as the two landing pools.
const dustVert=/*glsl*/`
attribute vec4 origin;
attribute vec4 launch;
uniform float clock;
varying vec3 P;
varying vec2 vUV;
varying vec3 particle;
void main(){
  float age=fract((clock+launch.w)/origin.w);
  float t=age*origin.w;
  vec3 p=origin.xyz+t*launch.xyz;
  bool mist=origin.w>1.;
  float size;
  if(mist){
    size=.434+age*1.816;
    p.y+=age*(1.-.581*age);
  }else{
    size=.008+.016*fract(launch.w);
    p.y-=4.905*t*t;
  }
  P=(modelMatrix*vec4(p,1.)).xyz;
  vec4 clip=viewMatrix*vec4(P,1.);
  vec2 extent=mist?vec2(1.22,1.):vec2(.593,1.+abs(launch.y-9.81*t)*.46);
  clip.xy+=position.xy*size*extent;
  particle=vec3(age,launch.w,mist?1.:0.);
  vUV=uv;
  gl_Position=projectionMatrix*clip;
}`
const dustFrag=/*glsl*/`
varying vec2 vUV;
varying vec3 P,particle;
void main(){
  vec2 p=vUV*2.-1.;
  float strength=1.-smoothstep(.018,1.,dot(p,p));
  float age=particle.x;
  strength*=smoothstep(.0,.112,age)*(1.-smoothstep(.423,1.,age));
  float sh=surfaceLight(P,vec3(0.,.751,0.));
  if(particle.z>.5){
    float noise=texture2D(fields,p*.324+vec2(particle.y,age*.178)).b;
    strength*=.207*smoothstep(.177,.776,noise);
  }else strength*=.82;
  vec3 c=(bounce*1.253+keyLight*(.084+sh*.461))*vec3(.955,.969,1.);
  gl_FragColor=vec4(aerial(c,P),strength);
}`

function spray(u){
  const g=new T.InstancedBufferGeometry()
  const q=new T.PlaneGeometry(2,2)
  g.setIndex(q.index)
  g.setAttribute('position',q.attributes.position)
  g.setAttribute('uv',q.attributes.uv)
  const origin=[],launch=[],rng=random(7328137)
  const size=768
  for(let i=0;i<size;i++){
    const upper=i%2===0,mist=i<64
    const h=upper?7.04:.089
    const x=upper?3.31:.043
    const phase=rng()*8
    const y=1.89*(rng()*2-1)
    const v=1.09+3.377*rng(),time=2*v/9.81
    origin.push(x+.366*(rng()-.5),h+rng()*.213,y,mist?1.26+rng()*.93:time)
    if(mist)launch.push(-.26-rng()*.577,.11+rng()*.347,rng()-.5,phase)
    else launch.push(-2.688*rng()+.429,v,2.77*(rng()-.5),phase)
  }
  g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origin),4))
  g.setAttribute('launch',new T.InstancedBufferAttribute(new Float32Array(launch),4))
  g.instanceCount=size
  const mat=new T.ShaderMaterial({vertexShader:dustVert,fragmentShader:common+dustFrag,
    uniforms:u,transparent:true,depthWrite:false,side:T.FrontSide})
  const veil=new T.Mesh(g,mat)
  veil.name='Waterfall • spray'
  veil.layers.set(7)
  veil.renderOrder=10
  veil.frustumCulled=false
  return veil
}

export async function loadCascata(u){
  const req=await binary('./models/cascata.bin')
  if(!req.ok)throw Error('Missing cascade meshes')
  const buf=await req.arrayBuffer()
  if(new Uint32Array(buf,0,1)[0]!==0x31534143)throw Error('Unknown waterfall format')
  let pos=4
  function group(name,shader,sheet){
    const [n,i]=new Uint32Array(buf,pos,2);pos+=8
    const v=new T.InterleavedBuffer(new Float32Array(buf,pos,n*10),10)
    pos+=n*40
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0))
    g.setAttribute('normal',new T.InterleavedBufferAttribute(v,3,3))
    g.setAttribute('flow',new T.InterleavedBufferAttribute(v,4,6))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf,pos,i),1));pos+=i*2
    g.computeBoundingSphere()
    const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,
      transparent:sheet,forceSinglePass:true,
      vertexShader:vertex,fragmentShader:common+shader,defines:sheet?{CURTAIN:1}:{}})
    const mesh=new T.Mesh(g,mat)
    mesh.name=name
    mesh.layers.set(sheet?4:0)
    mesh.renderOrder=sheet?2:0
    return mesh
  }
  const root=new T.Group()
  root.name='Cascata dei Faggi'
  const rockFace=group('Strata and moss',rock,false)
  const veils=group('Falling water',curtain,true)
  const veil=spray(u)
  if(pos!==buf.byteLength)throw Error('Incomplete waterfall archive')
  root.add(rockFace,veils,veil)
  roadPoint(FALL,IMPACT,0,root.position)
  root.position.y=creekHead(FALL)
  root.rotation.y=.39-heading(FALL)
  root.updateMatrixWorld(true)
  function update(d,density=1){
    const gap=Math.abs(d-FALL)
    root.visible=gap<187
    veil.visible=gap<83
    veil.geometry.instanceCount=density<.834?394:768
  }
  return {root,update,rockFace,veils,veil}
}
