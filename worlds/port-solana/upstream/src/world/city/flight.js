import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {LineSegments2} from 'three/addons/lines/LineSegments2.js'
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js'
import {LineMaterial} from 'three/addons/lines/LineMaterial.js'
import {wave} from './induction.js'

const padFragment=`
 vec2 p=vCityPad.xz;
 float r=length(p);
 float angle=atan(p.y,p.x)*.15915494;
 float aa=clamp(fwidth(r),.0004,.16);
 float pulse=cityWave(vCityPosition);
 float inset=cityVein(r-.772,.042,aa);
 float rim=cityVein(r-.963,.026,aa);
 float lamp=cityVein(r-.778,.014,aa);
 float lip=cityVein(r-.885,.015,aa);
 float nick=cityVein(fract(angle*24.+.5)-.5,.026,max(.001,aa*3.));
 float bank=step(.27,fract(angle*12.+.16));
 float meridian=abs(abs(p.x)-.22)+abs(p.y)*.59;
 float chevron=cityVein(meridian-.223,.013,aa);
 float grit=cityFleck(floor(vCityPosition.xz*43.));
 float cells=step(.5,fract(12.*angle));
 float cuts=cityVein(fract(r*5.+.5)-.5,.014,aa*5.);
 vec3 base=mix(vec3(.077,.11,.126),vec3(.51,.49,.43),step(.802,r)*step(r,.94));
 base*=.92+.16*grit+.061*cells-.42*cuts-.36*nick*step(.42,r);
 base+=vec3(.24,.16,.07)*lip;
 if(vCityPad.y<-.001)base*=.33;
 diffuseColor.rgb=base;
 vec3 glow=mix(vec3(.28,.95,.91),vec3(1.,.53,.14),step(.929,r));
 totalEmissiveRadiance+=glow*((1.24+pulse)*chevron+inset*.17+bank*(lamp*3.7+rim*.81)+lamp*pulse*2.);
`
function landings(game,city){
 const disc=n=>new T.CylinderGeometry(1,.958,1,n,1,false).translate(0,-.5,0)
 // Both levels occupy the same immutable buffers. A cell switches only
 // its index range, never the instance data or the pad contact surface.
 const detail=disc(32),distant=disc(12),g=mergeGeometries([detail,distant])
 const nearCount=detail.index.count,farCount=distant.index.count
 detail.dispose();distant.dispose()
 const m=new T.MeshStandardMaterial({roughness:.32,metalness:.48})
 game.render.prepareMaterial(m,{key:'city-landing',onBeforeCompile(s){
  const io='varying vec3 vCityPad,vCityPosition;\n'
  s.vertexShader=io+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vCityPad=position;vCityPosition=(instanceMatrix*vec4(position,1.)).xyz;`)
  s.fragmentShader=io+wave+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{'+padFragment+'}\n')
  game.materials?.ground?.apply(s,'landing')
 }})
 // A single bounding sphere over the 1,130 residential pads forced
 // every landing in the Groves through every downtown pass. Retain
 // a direct id lookup while giving each sector a tight static bound.
 const cells=new Map(),lookup=[]
 for(const p of city.pads){
  const key=p.kind==='private'?Math.floor(p.x/580)*128+Math.floor(p.z/580):'public'
  if(!cells.has(key))cells.set(key,{count:0})
  const cell=cells.get(key)
  lookup[p.id]={cell,i:cell.count++}
 }
 for(const [key,cell] of cells){
  cell.private=key!=='public'
  const geo=new T.BufferGeometry()
  Object.assign(geo.attributes,g.attributes);geo.setIndex(g.index)
  geo.setDrawRange(0,nearCount)
  const mesh=cell.mesh=new T.InstancedMesh(geo,m,cell.count)
  mesh.name='Meridian · arrival discs'
  mesh.receiveShadow=true;mesh.matrixAutoUpdate=false
  city.group.add(mesh)
 }
 const transform=new T.Matrix4(),size=new T.Vector3()
 city.refreshPad=p=>{
  const {cell:{mesh},i}=lookup[p.id]
  const h=p.kind==='tower'?1.04:p.kind==='port'?.71:.32
  transform.makeRotationY(p.heading).scale(size.set(p.radius,h,p.radius)).setPosition(p.x,p.y,p.z)
  mesh.setMatrixAt(i,transform)
  mesh.boundingSphere=null
  mesh.instanceMatrix.needsUpdate=true
 }
 for(const p of city.pads)city.refreshPad(p)
 const last=new T.Vector3(Infinity,0,0)
 game.onBeforeRender(()=>{
  const p=game.camera.position
  if(last.distanceToSquared(p)<24*24)return
  last.copy(p)
  let n=0
  for(const {mesh,private:small} of cells.values()){
   if(!mesh.boundingSphere)mesh.computeBoundingSphere()
   const far=small&&(p.y>248||mesh.boundingSphere.distanceToPoint(p)>256)
   mesh.geometry.setDrawRange(far?nearCount:0,far?farCount:nearCount)
   n+=mesh.count*mesh.geometry.drawRange.count/3
  }
  city.stats.padTriangles=n
 })
 // Surface meshes are immutable snapshots. Buildings assigns deck sockets
 // during init, so bake the final transforms exactly once at the ready event.
 game.events.on('ready',()=>{
  const circle=new T.CircleGeometry(1,32).rotateX(-Math.PI/2)
  for(const {mesh} of cells.values())mesh.computeBoundingSphere()
  for(const p of city.pads){
   const {cell:{mesh},i}=lookup[p.id]
   mesh.getMatrixAt(i,transform)
   game.physics.addSurfaceMesh(circle,transform,{tag:'pad',entity:p})
  }
  circle.dispose()
 })
}

// The gate has no continuous screen across the driver's view. Its wings
// turn back in depth, with a hot pilot bar on the entry side only.
function gates(game,city){
 const pos=[],intensity=[],indices=[]
 function strip(a,b,thick,level){
  const i=pos.length/3
  for(const p of [a,b]){
   pos.push(p[0],p[1]-thick,p[2],p[0],p[1]+thick,p[2])
   intensity.push(level,level)
  }
  indices.push(i,i+1,i+2,i+1,i+3,i+2)
 }
 // Low detail still has a three-dimensional pair of pilot notches.
 // Group these first so distant cells can omit the finer arch fillets.
 for(const s of [-1,1]){
  const x=.48*s
  strip([x,-.19,-.44],[x,-.19,.41],.014,1.2)
  const i=pos.length/3
  pos.push(x-.015,-.19,-.44,x+.015,-.19,-.44,x-.015,-.19,.41,x+.015,-.19,.41)
  intensity.push(1.,1.,1.,1.)
  indices.push(i,i+1,i+2,i+1,i+3,i+2)
 }
 // Horizontal half trails, visible when the lane is seen from above.
 // Their transverse profile is soft and the ends fade before the next gate.
 for(const sign of [-1,1]){
  const i=pos.length/3
  pos.push(.224,-.19,0,.736,-.19,0,.224,-.19,3.2*sign,.736,-.19,3.2*sign)
  intensity.push(-.69,-.69,-.69,-.69)
  indices.push(i,i+1,i+2,i+1,i+3,i+2)
 }
 const pilotCount=indices.length
 for(const s of [-1,1])for(const j of [-1,1]){
  const a=[.331*s,.231*j,0],b=[.457*s,.228*j,0],c=[.515*s,.137*j,.031]
  strip(a,b,.0056,.49)
  strip(b,c,.0073,.69)
  strip(c,[.515*s,.124*j,.196],.005,.25)
  strip([.384*s,.247*j,.003],[.433*s,.247*j,.003],.0065,1.)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('power',new T.Float32BufferAttribute(intensity,1));g.setIndex(indices);g.computeVertexNormals()
 const m=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 m.forceSinglePass=true;m.name='Meridian · volumetric gate'
 m.onBeforeCompile=s=>{
  s.uniforms.uMeridianPulse=game.uniforms.uMeridianPulse
  s.uniforms.uNight=game.uniforms.uNight
  s.vertexShader='attribute float power;attribute vec3 reverseTint;varying vec3 vPilot;varying vec2 vTrail;uniform float uNight;\n'+wave+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 here=instanceMatrix[3].xyz;
   vec3 approach=here-cameraPosition;
   float dist=length(approach);
   float toward=dot(normalize(instanceMatrix[2].xyz),approach)/max(dist,.01);
   float reach=mix(510.,1410.,uNight);
   float fade=(1.-smoothstep(reach*.62,reach,dist))*mix(.48,1.,smoothstep(.08,.7,abs(toward)));
   // Slightly widen only the pilot bars at long range to cover a pixel.
   // Negative intensity tags the two trail faces.
   bool stud=power<0.;
   vTrail=vec2(3.);
   if(stud){
    vTrail=vec2((position.x-.48)/.256,position.z);
    float upper=smoothstep(42.,74.,here.y);
    float r=clamp(dist*.0018,.71,1.8)*mix(.49,1.,upper);
    transformed.x=.48+(position.x-.48)*r;
    transformed.z*=mix(.91,1.19,upper);
    fade*=smoothstep(.42,.92,uNight)*mix(.14,.69,upper)*smoothstep(.09,.31,-approach.y/max(dist,.01));
    fade*=smoothstep(94.,278.,dist);
   }else if(abs(position.y+.19)<.02&&abs(position.z)>.39){
    float footprint=1.+min(4.,dist*.0045)*uNight;
    transformed.x=sign(position.x)*.48+(position.x-sign(position.x)*.48)*footprint;
    transformed.y=-.19+(position.y+.19)*footprint;
    transformed.z*=.38+uNight*.21;
   }
   // Restrict upward glare from pedestrian level, retain skyway silhouettes.
   fade*=mix(.19,1.,smoothstep(9.,34.,cameraPosition.y));
   float viewFromAbove=smoothstep(.14,.45,-approach.y/max(dist,.01));
   vec3 hue=mix(toward>0.?instanceColor:reverseTint,instanceColor*instanceColor,viewFromAbove);
   // Less white clipping on the aqua and blue tiers at cruising height.
   if(here.y<105.)hue*=mix(vec3(1.),vec3(.17,.87,1.),viewFromAbove);
   else if(here.y>265.)hue*=vec3(.58,.41,1.);
   // At flight level a whole tier projects onto the horizon. Keep the
   // nearest gates readable, attenuating more distant edge-on glints.
   float grazing=(1.-smoothstep(.02,.14,abs(approach.y)/max(dist,.01)))*smoothstep(90.,410.,dist);
   vPilot=hue*(abs(power)*(11.+3.5*cityWave(here)))*fade*mix(.037,.94,uNight)*(1.-grazing*.78);
  `)
  s.fragmentShader='varying vec3 vPilot;varying vec2 vTrail;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   diffuseColor.rgb=vPilot;
   if(vTrail.x<2.){
    float lateral=abs(vTrail.x);
    float dotmask=1.-smoothstep(.041,.128,abs(fract(vTrail.y*.96+.5)-.5));
    float shine=exp(-28.*lateral*lateral)*(.008+dotmask);
    float haze=.008*max(0.,1.-lateral);
    diffuseColor.rgb*=(shine+haze)*(1.-smoothstep(2.84,3.2,abs(vTrail.y)));
   }`)
 }
 m.customProgramCacheKey=()=> 'city-airway-gates-1'
 game.render.holo?.(m,{haze:.32,softness:.27,rim:.37})
 const up=new T.Vector3(0,1,0),origin=new T.Vector3(),v=new T.Vector3(),matrix=new T.Matrix4(),color=new T.Color()
 const cells=new Map()
 for(const b of city.airways.beacons){
  const x=Math.floor(b.position[0]/340),z=Math.floor(b.position[2]/340),key=x*128+z
  if(!cells.has(key))cells.set(key,{x:x*340+170,z:z*340+170,items:[]})
  cells.get(key).items.push(b)
 }
 const tiles=[...cells.values()]
 for(const t of tiles){
  const geo=new T.BufferGeometry()
  Object.assign(geo.attributes,g.attributes);geo.setIndex(g.index)
  const mesh=t.mesh=new T.InstancedMesh(geo,m,t.items.length)
  const tint=new T.InstancedBufferAttribute(new Float32Array(t.items.length*3),3)
  geo.setAttribute('reverseTint',tint)
  for(let i=0;i<t.items.length;i++){
   const b=t.items[i]
   matrix.lookAt(v.fromArray(b.direction),origin,up)
   matrix.scale(v.setScalar(b.width)).setPosition(...b.position)
   mesh.setMatrixAt(i,matrix)
   mesh.setColorAt(i,color.set(b.color))
   color.set(b.reverseColor);tint.setXYZ(i,color.r,color.g,color.b)
  }
  mesh.name='Meridian · corridor beacons'
  mesh.matrixAutoUpdate=false;mesh.computeBoundingSphere();city.group.add(mesh)
 }
 const alarm=new T.Color(0xff2c15)
 let closed=new Set()
 game.events.on('air:closed',({edges})=>{
  const next=new Set(edges)
  for(const {mesh,items} of tiles){
   const tint=mesh.geometry.attributes.reverseTint
   let changed=false
   for(let i=0;i<items.length;i++){
    const b=items[i],shut=next.has(b.edgeId)
    if(shut===closed.has(b.edgeId))continue
    mesh.setColorAt(i,shut?alarm:color.set(b.color))
    const reverse=shut?alarm:color.set(b.reverseColor)
    tint.setXYZ(i,reverse.r,reverse.g,reverse.b);changed=true
   }
   if(changed){mesh.instanceColor.needsUpdate=true;tint.needsUpdate=true}
  }
  closed=next
 })
 const last=new T.Vector3(Infinity,0,0)
 let phase=-1
 game.onBeforeRender(()=>{
  const p=game.camera.position,night=game.uniforms.uNight?.value||0
  const k=Math.ceil(night*5)
  if(p.distanceToSquared(last)<32*32&&phase===k)return
  phase=k;last.copy(p)
  let tris=city.stats.padTriangles??city.pads.length*128
  for(const t of tiles){
   const {mesh}=t,depth=mesh.boundingSphere.distanceToPoint(p)
   mesh.visible=depth<557+180*k
   if(!mesh.visible)continue
   const count=depth>322?pilotCount:g.index.count
   mesh.geometry.setDrawRange(0,count)
   tris+=count*mesh.count/3
  }
  city.stats.flightTriangles=tris
 })
}
function overlay(game,city){
 const air=city.airways
 let lines,key
 function build(){
  const positions=[],colors=[]
  const tiers={40:0x27f68f,80:0x21bfff,150:0xffa020,300:0xce73ff}
  const segment=(a,b,c)=>{positions.push(...a,...b);colors.push(c.r,c.g,c.b,c.r,c.g,c.b)}
  for(const e of air.edges){
   if(e.kind==='queue'&&city.pads[e.padId].kind==='private')continue
   const color=new T.Color(e.kind==='ramp'?0xff5d62:e.kind==='queue'?0xf9faff:tiers[e.tier])
   for(let j=1;j<e.points.length;j++)segment(e.points[j-1],e.points[j],color)
   const {point:p,direction:[u,v,w]}=air.pointAt(e,.5)
   for(const side of [-1,1])segment(p,[p[0]-u*5+side*w*2,p[1]-v*5,p[2]-w*5-side*u*2],color)
  }
  const geo=new LineSegmentsGeometry().setPositions(positions).setColors(colors)
  const mat=new LineMaterial({vertexColors:true,linewidth:1.95,depthTest:false,depthWrite:false,transparent:true,opacity:.88,toneMapped:false,fog:false})
  lines=new LineSegments2(geo,mat);lines.renderOrder=3200;lines.name='Debug · air network'
  key=document.createElement('div')
  key.style.cssText='position:fixed;left:2.5vw;bottom:4vh;background:#05111fea;color:white;padding:19px 24px;z-index:9000;pointer-events:none;font:500 clamp(13px,1.01vw,21px) monospace;letter-spacing:.05em;display:flex;gap:1.25em;align-items:center'
  const title=document.createElement('strong')
  title.textContent='AIRWAYS';key.append(title)
  for(const [text,tint] of [...Object.entries(tiers),['Ramp',0xff5d62],['Pad',0xf9faff]]){
   const label=document.createElement('span')
   label.style.cssText='padding-left:.55em;border-left:.8em solid #'+tint.toString(16).padStart(6,'0')
   label.textContent=text+(tiers[text]?' m':'')
   key.append(label)
  }
  document.body.append(key)
  lines.frustumCulled=false;city.group.add(lines)
 }
 air.showDebug=on=>{
  if(on&&!lines)build()
  if(lines){lines.visible=!!on;key.style.display=on?'flex':'none'}
 }
 game.events.on('ready',()=>air.showDebug(new URLSearchParams(location.search).get('airdebug')==='1'))
 game.debug.addToggle('Air corridors',()=>air.showDebug(!lines?.visible))
}
export function flight(game,city){
 landings(game,city)
 gates(game,city)
 overlay(game,city)
}
