import {commons} from './commons.js'
import {gardens} from './gardens.js'
import {transit} from './transit.js'
import * as T from 'three'
import {edgePoint} from './layout.js'
const {PI,sin,cos,hypot,abs,atan2}=Math
const pearl=0xe7dfc9, carbon=0x27363f, bronze=0xbb8652, ice=0x85e3f4, honey=0xffb969
const tau=PI*2

// The collar, restraint bands, inset radiators and pale ceramic shell
// repeat at three scales, from induction bollards up to the Core approach.
function hardware({model}){
 model('archiveGate',590,({box,pole,tube,face})=>{
  // Two nested rib vaults frame the reconstructed station. They land on
  // the outermost plinths, leaving the original path and both tracks open.
  for(const s of [-1,1]){
   const x=10.9*s
   pole(x,-.18,0,.46,.86,carbon,10,12,.92)
   pole(x,.68,0,.414,.139,bronze,10,12)
   pole(x,.81,0,.41,4.85,pearl,10,12,.58)
   for(let k=0;k<4;k++){
    const p=(t)=>[s*(10.9-(7.7+.38*k)*(1-cos(t))),5.28+(.86*k)+3.79*sin(t),.48-k*.31]
    tube([x,.3,0],p(0),.083,bronze,10,6)
    for(let j=0;j<12;j++){
     const a=p(PI*j/24),b=p(PI*(j+1)/24)
     tube(a,b,k===1?.236:.095,k===1?pearl:k===2?honey:bronze,k===2?18:10,8)
    }
    const tip=p(PI*.5)
    tube(tip,[0,tip[1],tip[2]],k===1?.236:.095,k===1?pearl:k===2?honey:bronze,k===2?18:10,8)
   }
   for(const j of [0,1,2]){
    const X=x+s*(.48+.25*j)
    tube([x,3.41,0],[X,6.52,0],.097,bronze,10,8)
    pole(X,6.52,0,.102,4.03-j*.81,pearl,10)
    pole(X,10.55-j*.81,0,.102,.213,honey,18)
   }
   box(3.76*s,8.942,.414,.083,.93,.096,bronze,10)
  }
  box(0,8.095,.42,9.64,1.32,.21,bronze,10)
  face(0,8.095,.536,9.49,1.206,22)
  face(0,8.095,.301,9.49,1.206,22,[0,PI,0])
 })
 model('arcLight',341,({tube,box,oval,pole})=>{
  pole(0,-.058,0,.313,.26,carbon,10,8,.87)
  pole(0,.2,0,.248,.13,bronze,10)
  pole(0,.33,0,.203,5.84,pearl,10,8,.47)
  tube([0,6.17,0],[0,7.04,.42],.107,pearl,10,8,1.32)
  tube([0,7.04,.42],[0,7.57,1.55],.144,pearl,10,8,.68)
  tube([0,5.27,.135],[0,7.28,1.15],.051,bronze,10,6)
  tube([0,.47,.197],[0,5.62,.11],.022,ice,18,5)
  oval(0,7.52,1.81,.61,.23,1.49,carbon,10,8)
  box(0,7.43,1.85,.335,.044,.995,0xe1faff,19)
  box(0,1.67,.181,.146,.17,.035,carbon,10)
 })
 model('perch',262,({pole,tube,box,oval})=>{
  pole(0,0,0,.233,.33,carbon,10)
  pole(0,.32,0,.16,4.5,bronze,10,8,.68)
  tube([0,4.7,0],[0,5.15,.421],.128,pearl,10,8)
  pole(0,5.093,.44,.228,.22,carbon,10,10,2.42)
  pole(0,5.313,.44,.522,.069,honey,18,12)
  pole(0,5.382,.44,.576,.071,pearl,10,12)
  oval(0,5.017,.86,.38,.35,.31,carbon,10,8)
  oval(0,4.994,1.01,.131,.121,.018,honey,21,6)
  // Folded surveillance unit seated inside the two capture fingers.
  oval(0,5.813,.447,.837,.54,.784,pearl,10,12)
  oval(0,5.777,.668,.731,.365,.583,carbon,10,10)
  oval(0,5.779,.938,.213,.211,.074,bronze,10,10)
  oval(0,5.779,.975,.152,.151,.058,ice,24,8)
  for(const s of [-1,1]){
   box(.445*s,5.525,.44,.076,.16,.38,carbon,10,[0,0,-s*.24])
   tube([.218*s,5.779,.342],[.568*s,5.834,.301],.064,bronze,10,6)
   pole(.555*s,5.777,.306,.183,.101,carbon,10,10)
   pole(.555*s,5.872,.306,.122,.033,ice,24,10)
   tube([.304*s,5.64,.65],[.349*s,5.449,.645],.032,carbon,10,6)
  }
 })
 model('recharge',137,({pole,oval,box,face})=>{
  pole(0,-.08,0,.381,.24,carbon,10,10)
  pole(0,.16,0,.283,.093,ice,18,10)
  pole(0,.245,0,.29,.994,pearl,10,10,.63)
  for(const s of [-1,1])box(s*.178,1.28,0,.108,.798,.24,bronze,10,[0,0,-s*.24])
  oval(0,1.36,0,.334,.514,.31,carbon,10)
  for(let k=0;k<4;k++)box(0,1.31+k*.043,.154,.108,.023,.02,k===3?carbon:ice,18)
  face(0,.8,.249,.18,.18,20,[-.1,0,0])
 })
 model('cistern',410,({pole,tube,oval})=>{
  pole(0,-.08,0,.736,.295,pearl,10,12,.934)
  pole(0,.21,0,.627,.081,bronze,10,12)
  pole(0,.29,0,.571,3.78,carbon,10,10,.33)
  pole(0,4.07,0,.212,1.104,pearl,10,10,3.39)
  pole(0,5.17,0,.712,.166,ice,18,12,1.16)
  // Folded catch petals incline towards a shared throat.
  for(let i=0;i<7;i++){
   const a=tau*i/7,x=sin(a),z=cos(a)
   const length=i%2?3.48:2.91,h=i%2?6.42:5.89
   tube([x*.24,3.04,z*.24],[x*1.16,5.17,z*1.16],.094,bronze,10,6,.68)
   tube([x*1.15,5.14,z*1.15],[x*length,h,z*length],.076,bronze,10,6,.41)
   tube([x*.46,.45,z*.46],[x*.24,3.1,z*.24],.041,pearl,10,5)
   for(const side of [-1,1]){
    const X=x*length*.74+side*z*length*.15,Z=z*length*.74-side*x*length*.15
    tube([x*.44,5.19,z*.44],[X,h-.24,Z],.278,pearl,10,4,1.54)
   }
  }
  oval(0,5.356,0,1.41,.161,1.41,carbon,10,10)
 })
 model('railGarden',183,({box})=>{
  box(0,.18,0,3.86,.393,.91,carbon,10)
  box(0,.4,0,4.03,.17,1.03,pearl,10)
  box(0,.486,0,3.82,.04,.899,0x392c26)
  box(0,.319,.477,3.71,.044,.062,ice,18)
  for(const s of [-1,1])box(1.86*s,.266,0,.071,.468,.973,bronze,10)

 })
 model('oracle',186,({tube,box,pole,face,bevel})=>{
  pole(0,-.06,0,.526,.19,carbon,10,12)
  pole(0,.129,0,.464,.066,bronze,13,12,.95)
  pole(0,.195,0,.444,.831,pearl,13,14,.79)
  pole(0,.267,0,.446,.03,carbon,10,14)
  pole(0,.965,0,.369,.042,carbon,10,14)
  bevel(0,.716,.388,.407,.424,.065,carbon,13,[-.103,0,0])
  for(let i=-2;i<=2;i++)box(i*.047,.398,.432,.021,.054,.016,i===1?honey:carbon,i===1?18:10)
  pole(0,1.02,0,.371,.089,bronze,10,12,1.22)
  pole(0,1.11,0,.472,.113,carbon,10,12)
  pole(0,1.22,0,.433,.038,ice,21,12)
  pole(0,1.26,0,.354,.02,carbon,10,12)
  face(0,.719,.427,.358,.358,20,[-.103,0,0])
  for(const s of [-1,1]){
   tube([s*.594,1.68,-.22],[s*.809,2.86,-.25],.028,ice,18,5)
   face(0,2.973,-.25+s*.026,1.86,.704,23,[0,s>0?0:PI,0])
  }
  bevel(0,2.973,-.25,1.907,.754,.047,bronze,13)
  for(const s of [-1,1]){
   tube([s*.39,.126,-.173],[s*.602,1.71,-.225],.073,bronze,10,6,.51)
   box(s*.6,1.69,-.226,.08,.115,.09,honey,18)
  }
 })
}

// A two-axis armillary envelopes the hollow surveillance lens. All kiosk
// projections in a cell share one draw and the renderer's depth attenuation.
function projections(game,city,items){
 if(!items.length)return
 const pos=[],normal=[],idx=[]
 const shapes=[
  new T.TorusGeometry(.445,.012,4,36,PI*1.72).rotateY(.59),
  new T.TorusGeometry(.35,.016,4,32,PI*1.87).rotateX(-1.135),
  new T.TorusGeometry(.226,.013,4,24).rotateY(-.2),
  new T.SphereGeometry(.132,8,5),
  new T.CylinderGeometry(.01,.25,.46,10,1,true).translate(0,-.494,0)
 ]
 for(const s of shapes){
  const i=pos.length/3
  pos.push(...s.attributes.position.array);normal.push(...s.attributes.normal.array)
  for(const n of s.index.array)idx.push(n+i)
  s.dispose()
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));geo.setIndex(idx)
 const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:new T.Color(.62,2.79,3.7)})
 mat.onBeforeCompile=s=>{
  s.uniforms.cityTime=game.uniforms.uTime
  s.vertexShader='uniform float cityTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float a=cityTime*.74+instanceMatrix[3].z;
   transformed.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.xz;
  `)
 }
 game.render.holo?.(mat,{softness:.23,rim:.77,haze:1.4})
 const matrix=new T.Matrix4(),bins=new Map()
 const cell=p=>Math.floor(p.x/208)*128+Math.floor(p.z/208)
 for(const p of items){
  const key=cell(p)
  if(!bins.has(key))bins.set(key,[])
  bins.get(key).push(p)
 }
 const groups=[],core=bins.get(cell(city.core))
 for(const sites of bins.values()){
  const mesh=new T.InstancedMesh(geo,mat,sites.length)
  mesh.name='Meridian · civic projections';mesh.matrixAutoUpdate=false
  let range=0
  for(let j=0;j<sites.length;j++){
   const p=sites[j]
   matrix.makeScale(p.scale,p.scale,p.scale).setPosition(p.x,p.y,p.z)
   mesh.setMatrixAt(j,matrix);range=Math.max(range,p.scale*154+18)
  }
  mesh.computeBoundingSphere();groups.push({mesh,range})
  city.group.add(mesh)
  // All cells share this program and vertex layout. Bind the actual Core
  // instance buffer once in the first HDR pass, before the loader drops.
  if(sites===core){
   const after=mesh.onAfterRender
   function finish(renderer,scene,camera){
    if(scene!==game.scene||camera!==game.camera)return
    mesh.frustumCulled=true
    mesh.visible=mesh.boundingSphere.distanceToPoint(camera.position)<range
    mesh.onAfterRender=after
   }
   function prime(){
    mesh.frustumCulled=false;mesh.visible=true
    mesh.onAfterRender=finish
   }
   prime()
   game.render.uploads?.mesh(mesh)
   game.events?.on('render:restored',prime)
  }
 }
 const last=new T.Vector3(Infinity,0,0)
 game.onBeforeRender(()=>{
  const p=game.camera.position
  if(last.distanceToSquared(p)<16*16)return
  last.copy(p)
  for(const g of groups)g.mesh.visible=!g.mesh.frustumCulled||g.mesh.boundingSphere.distanceToPoint(p)<g.range
 })
}
export function boulevard(game,city,kit,add,light,pole){
 const {put}=kit,oracles=[]
 hardware(kit)
 const art=gardens(game,city,add,kit,light,pole),stops=transit(game,city,kit,art,light,pole)
 const project=(x,y,z,a,scale=1)=>{
  put('oracle',x,y,z,a,oracles.length%13,oracles.length%16,scale)
  oracles.push({x,y:y+scale*1.968,z,scale})
  pole(x,y,z,1.32*scale,.51*scale,'oracle')
  light(x,y+scale*1.8,z,0x67dce9,9*scale,7*scale)
 }
 function panel(x,z,w,d,y){
  const p=(s,t)=>[x+s*w*.5,y,z+t*d*.5]
  add('atrium',p(-1,-1),p(1,-1),p(1,1),p(-1,1))
 }
 for(const e of city.roads.edges){
  if(e.heritage||e.kind==='ramp'||e.kind==='highway'||e.kind==='alley'||e.levee)continue
  const bridge=e.kind==='causeway'
  if(!e.sidewalk.left||e.elevated&&!bridge)continue
  const lo=e.start,hi=e.length-e.end,half=e.width*.5
  const major=e.kind==='avenue',pitch=bridge?42:major?32:39
  if(bridge){
   const d=e.length-27.5,p=edgePoint(e,d)
   put('archiveGate',p.x,p.y+.15,p.z,-PI*.5)
   for(const s of [-1,1]){
    const a=edgePoint(e,d,s*10.9)
    pole(a.x,a.y+.15,a.z,6.3,.406,'station')
    light(a.x,a.y+4.8,a.z,0xffdbac,81,18)
   }
  }
  for(const s of [-1,1]){
   const spots=(s>0?e.cuts.right:e.cuts.left).map(c=>[c.d,c.r+.28])
   for(const tree of e.trees)if(tree.offset*s>0)spots.push([tree.d,1.12])
   function seat(dest,radius=.43,shift=.96){
    for(const delta of [0,1.65,-1.65,3.4,-3.4,5.3,-5.3]){
     const d=dest+delta
     if(bridge&&abs(d-e.length+27.5)<5)continue
     if(d<lo+4||d>hi-4||spots.some(([b,r])=>abs(b-d)<radius+r))continue
     const p=edgePoint(e,d,s*(half+shift))
     if(abs(p.x+700)<13||abs(p.z-200)<12&&p.x<213&&p.x> -540)continue
     if(e.portal&&abs(d-e.portal)<18)continue
     spots.push([d,radius])
     return {...p,a:atan2(p.dx,p.dz)+s*PI*.5,y:p.y+.15}
    }
   }
   stops(e,s,lo,hi,seat)
   for(let d=lo+6+(s<0?pitch*.52:0);d<hi-4;d+=pitch){
    const p=seat(d,.37,bridge?2.15:.92)
    if(!p)continue
    put('arcLight',p.x,p.y,p.z,p.a)
    pole(p.x,p.y,p.z,6.4,.182)
    light(p.x+sin(p.a)*1.85,p.y+7.37,p.z+cos(p.a)*1.85,0xcdefff,92,23,{direction:[sin(p.a)*.23,-1,cos(p.a)*.23],angle:1.37,penumbra:.42})
   }
   if(bridge||hi-lo<21)continue
   const n=city.roads.nodes[s===1?e.to:e.from]
   const phase=e.id+(s>0?0:5)
   if(n.links.length>2&&(phase%3===1||e.podInterchange&&s<0)){
    const p=seat(s===1?hi-7:lo+7)
    if(p){
     put('perch',p.x,p.y,p.z,p.a);pole(p.x,p.y,p.z,5.4,.158)
     city.perches.push({edgeId:e.id,nodeId:n.id,x:p.x+sin(p.a)*.44,y:p.y+5.453,z:p.z+cos(p.a)*.44})
    }
   }
   if(major||phase%4===0){
    const p=seat(lo+(hi-lo)*.284,.65)
    if(p)project(p.x,p.y,p.z,p.a)
   }
   if(phase%2===1||major){
    const p=seat(hi-(hi-lo)*.25,.385)
    if(p){put('recharge',p.x,p.y,p.z,p.a);pole(p.x,p.y,p.z,1.59,.285,'charger')}
   }
   if(major||phase%3===2){
    const p=seat(lo+(hi-lo)*.48,2.4,1.14)
    if(p){
     const tree=phase%4===0&&e.sidewalk.left>3.65
     put(tree?'cistern':'railGarden',p.x,p.y,p.z,p.a)
     if(tree)pole(p.x,p.y,p.z,4.8,.545,'cistern')
     else game.physics.addBox({center:[p.x,p.y+.25,p.z],half:[2,.25,.52],rotY:p.a,tag:'planter'})
    }
   }
  }
 }
 // A procession on the Core's west approach. The apron stops short of
 // the 82 m radius reserved by Buildings for the base of the monolith.
 panel(19.5,583,12.98,135,1.959)
 panel(108,676.45,120,20.94,1.958)
 for(const s of [-1,1]){
  for(const [x,z,a,scale] of [[18.6,583+s*11,-PI*.5,2.25],[108+s*14,679,0,2.62]])project(x,1.96,z,a,scale)
  for(let i=0;i<4;i++){
   const x=20.25,z=583+s*(19+i*14)
   put('cistern',x,1.958,z,PI*.5,0,'',1.54);pole(x,1.96,z,7.7,1.07,'cistern')
   put('railGarden',x-3,1.956,z-s*4.47,PI*.5,0,'',1.49)
   const u=108+s*(23+i*11)
   put('cistern',u,1.958,682,0,0,'',1.36);pole(u,1.96,682,7.34,.928,'cistern')
  }
 }
 for(const site of city.civicSites){
  const {x,z,w,d}=site
  if(city.isHeritage(x,z))continue
  const wild=city.districtAt(x,z)==='wild'
  if(!wild)panel(x,z,w,d,1.83)
  for(let i=-1;i<=1;i++){
   const X=x+i*w*.296
   if(!i&&!wild)project(X,1.83,z,0,1.57)
   else{
    put('cistern',X,wild?1.76:1.83,z,i*2.52)
    pole(X,1.79,z,5.47,.58,'cistern')
   }
   for(const s of [-1,1])put('railGarden',X,wild?1.76:1.83,z+s*d*.32,0)
  }
 }
 for(const {x,z} of city.smallDocks){
  const p=(u,v)=>[x+u,1.96-u*.05,z+v]
  add('atrium',p(0,-1.22),p(10.81,-1.22),p(10.81,1.22),p(0,1.22))
  add('atrium',p(10.81,-6.52),p(13.59,-6.52),p(13.59,6.52),p(10.81,6.52))
  for(const s of [-1,1]){
   put('recharge',x+12.2,1.35,z+5.4*s,-PI*.5)
   add('shell',p(10.81,s*6.4),p(13.59,s*6.4),[x+13.59,-3,z+s*6.4],[x+10.81,-3,z+s*6.4])
  }
 }
 commons(game,city,kit,art,add,light,pole)
 projections(game,city,oracles)
 city.stats.oracles=oracles.length
}
