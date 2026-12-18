import {merchants} from './merchants.js'
import {plant} from './planting.js'
import {drawBrand,brands,proclamations} from '../../ui/content.js'
import * as T from 'three'
import {wave} from './induction.js'
import {drawSigil} from '../../ui/meridian.js'
import {regulation} from './curbside.js'

// A machined arris. Three points per original corner make a flat panel,
// twelve edge bevels, and eight small triangular corner facets. Normals
// blend across the rolled edge while the main panels stay planar.
function milled(w,h,d,lip){
 const half=[w,h,d].map(v=>v*.5),bezel=Math.min(lip,...half.map(v=>v*.69))
 const pos=[],norm=[],uv=[],index=[]
 for(let mask=0;mask<8;mask++)for(let a=0;a<3;a++){
  for(let j=0;j<3;j++){
   const sign=mask&(1<<j)?1:-1
   pos.push(sign*(half[j]-(j===a?0:bezel))/(half[j]*2))
   norm.push(j===a?sign:0)
  }
  uv.push(mask&1,mask&2?1:0)
 }
 const v=(i,a)=>i*3+a
 function tri(i,j,k){
  const at=n=>new T.Vector3().fromArray(pos,3*n)
  const p=at(i),q=at(j),r=at(k)
  if(q.sub(p).cross(r.sub(p)).dot(p)<0)index.push(i,k,j)
  else index.push(i,j,k)
 }
 function quad(i,j,k,l){tri(i,j,k);tri(k,l,i)}
 for(let i=0;i<8;i++)tri(v(i,0),v(i,1),v(i,2))
 for(let a=0;a<3;a++){
  const b=(a+1)%3,c=(a+2)%3,t=1<<a
  for(const i of [0,t])quad(v(i,a),v(i|1<<b,a),v(i|1<<b|1<<c,a),v(i|1<<c,a))
  for(let i=0;i<8;i++)if(!(i&t))quad(v(i,b),v(i,c),v(i|t,c),v(i|t,b))
 }
 const g=new T.BufferGeometry()
 for(const [name,arr,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(arr,n))
 g.setIndex(index)
 return g
}

// Distant sun cascades keep the silhouette. An index prefix avoids drawing
// thousands of sub-texel bolts, insulators and lamp lenses four times.
function shadowPrefix(renderer,scene,camera,sun,geometry){
 geometry.drawRange.count=Math.min(geometry.userData.mainCount,geometry.userData.shadowCounts[Math.min(3,1+(sun.userData.psCascade??0))])
}
function resetPrefix(renderer,scene,camera,sun,geometry){
 geometry.drawRange.count=geometry.userData.mainCount
}

// All furnishings share one standard shader and one procedural atlas.
// Constant attributes travel with the model, phase and street name with the pole.
export function fixtures(game,city){
 const sheet=document.createElement('canvas');sheet.width=sheet.height=2048
 const paint=sheet.getContext('2d'),labels=new Map()
 const clock={value:0},atlas=new T.CanvasTexture(sheet) 
 // Reserve the last tile of the existing atlas for the surveillance seal.
 drawSigil(paint,1536,1536,512,'#c7fcff')
 // Sixteen feed cards occupy an unused band of the sign sheet. Switching
 // between brands and civic bulletins is a UV lookup, never a canvas upload.
 for(let i=0;i<16;i++){
  const civic=i%2===0,b=brands[i*7%brands.length],p=proclamations[i*11%proclamations.length]
  const ink=civic?'#acf7ff':b.color
  paint.save();paint.translate(i%4*512,768+Math.floor(i/4)*192)
  paint.fillStyle=civic?'#102733':'#22202e';paint.fillRect(0,0,512,192)
  paint.strokeStyle=ink;paint.lineWidth=2;paint.strokeRect(6,6,500,180)
  if(civic)drawSigil(paint,42,26,140,ink)
  else drawBrand(paint,b,42,26,140,ink)
  // Keep the top and pole side graphic-only. Near the market canopy the
  // lower right is the part of the glass visible to a pedestrian.
  paint.fillStyle=ink
  for(let j=0;j<45;j++){
   const h=3+Math.abs(Math.sin(j*.29+i)*Math.sin(j*.72)*Math.sin(j*Math.PI/44))*56
   paint.fillRect(205+j*5,62-h*.5,3,h)
  }
  const headline=civic?p.text:b.name.toUpperCase(),copy=civic?p.line:b.tagline
  const center=316,column=164,lines=[],words=copy.split(' ')
  for(let size=17;size>=13;size--){
   paint.font=size+'px Arial'
   lines.length=0
   let row=''
   for(const word of words){
    const next=row?row+' '+word:word
    // At the minimum size keep the last row intact. Canvas maxWidth
    // handles an unusually wide word without spilling into the next tile.
    if(row&&(size>13||lines.length<2)&&paint.measureText(next).width>column){lines.push(row);row=word}
    else row=next
   }
   lines.push(row)
   if(lines.length<=2||(size<=14&&lines.length<=3))break
  }
  paint.textAlign='center'
  const dense=lines.length===3,step=dense?15:18
  const bottom=lines.length===1?164:173
  lines.forEach((line,j)=>paint.fillText(line,center,bottom-(lines.length-1-j)*step,column))
  paint.fillStyle='#fbf8eb'
  const width=dense?126:152
  for(let size=dense?18:21;size>=15;size--){
   paint.font='bold '+size+'px Arial'
   if(paint.measureText(headline).width<=width)break
  }
  paint.fillText(headline,center,dense?129:137,width)
  paint.restore()
 }
 // Glazed wayfinding panel in the conserved wing of each ribbon station.
 paint.save();paint.translate(0,1536)
 paint.fillStyle='#162e35';paint.fillRect(0,0,1512,192)
 drawSigil(paint,22,24,144,'#ffdc99')
 paint.strokeStyle='#cea661';paint.lineWidth=3
 paint.strokeRect(6,6,1500,180)
 paint.beginPath();paint.moveTo(199,26);paint.lineTo(199,165);paint.stroke()
 paint.fillStyle='#fff1d4';paint.textBaseline='middle';paint.textAlign='center'
 paint.font='500 102px Arial';paint.letterSpacing='8px'
 paint.fillText('HERITAGE QUARTER',851,86,1184)
 paint.fillStyle='#a4cdc8';paint.letterSpacing='12px'
 paint.font='600 24px Arial';paint.fillText('MUSEUM   OF   THE   BEFORE      /      ARRIVALS',862,155,1184)
 paint.restore()
 merchants(paint)
 atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=8
 function sign(label){
  if(labels.has(label))return labels.get(label)
  const i=labels.size;labels.set(label,i)
  if(i>=48)throw Error('Street sign atlas capacity exceeded')
  paint.save();paint.translate(i%4*512,Math.floor(i/4)*64);paint.scale(1,2/3)
  const narrow=['STOP','YIELD','25','35','45','NO PARKING','PAY','ACCESS'].includes(label)
  const ad=label[0]==='*'
  paint.fillStyle=ad?'#eba26d':label==='STOP'?'#ac2222':narrow?'#e2dfcf':'#0a5d49'
  paint.fillRect(0,0,512,96)
  paint.strokeStyle=ad?'#692736':'#f2e9cd';paint.lineWidth=4;paint.strokeRect(5,5,502,86)
  paint.font='bold 62px Arial';paint.textAlign='center';paint.textBaseline='middle'
  paint.fillStyle=ad?'#722638':label==='NO PARKING'?'#a12a29':narrow&&label!=='STOP'?'#191c1f':'#f6f2db'
  if(['ONE WAY R','ONE WAY L','NO PARKING','LOADING','CROSSING','TRANSIT','VOLTAGE'].includes(label)){
   regulation(paint,label)
  }else if(ad){
   paint.fillStyle='#0d5459'
   paint.fillRect(0,0,512,96)
   paint.fillStyle=i%2?'#e89d69':'#d88071';paint.beginPath();paint.ellipse(255,38,183,29,0,0,Math.PI*2);paint.fill()
   paint.fillStyle='#f4ddba';paint.font='italic bold 19px Arial'
   paint.save();paint.translate(256,39);paint.scale(4,1);paint.fillText(label.slice(1),0,0,106);paint.restore()
   paint.fillStyle='#d3ebdb';paint.fillRect(0,65,512,2);paint.fillRect(0,71,512,1)
   paint.font='bold 10px Arial';paint.save();paint.translate(256,83);paint.scale(5,1);paint.fillText('SOLANA KEY',0,0);paint.restore()
  }else if(['25','35','45'].includes(label)){
   paint.save();paint.scale(4.5,1);paint.font='bold 18px Arial';paint.fillText('SPEED LIMIT',57,21,94)
   paint.font='bold 56px Arial';paint.fillText(label,57,62);paint.restore()
  }else{
   if(narrow){paint.translate(256,48);paint.scale(2,1);paint.fillText(label,0,3,225)}
   else paint.fillText(label,256,50,466)
  }
  paint.restore()
  return i
 }
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.08,side:T.DoubleSide})
 mat.name='Port Solana · civic hardware'
 game.render.prepareMaterial(mat,{wetness:true,key:'cityFixtures-v3',onBeforeCompile(shader){
  Object.assign(shader.uniforms,{cityClock:clock,cityAtlas:{value:atlas},cityNight:game.uniforms.uNight})
  shader.vertexShader=`
    attribute float finish;
    attribute vec2 schedule;
    varying vec3 cityPart;
    varying vec2 cityUV;
    varying vec3 cityVertex;
  `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   cityPart=vec3(finish,schedule);cityUV=uv;
   #ifdef USE_INSTANCING
    cityVertex=(instanceMatrix*vec4(position,1.)).xyz;
   #else
    cityVertex=position;
   #endif
   `)
  shader.fragmentShader=wave+`
    varying vec3 cityPart;
    varying vec2 cityUV;
    varying vec3 cityVertex;
    uniform float cityClock,cityNight;
    uniform sampler2D cityAtlas;
    float cityDigits(float num,vec2 uv){
     float n=floor(num+.01);
     vec2 t=abs(uv-.5);
     float x=step(.29,t.x),y=step(.37,t.y);
     float side=step(.11,t.y)*(1.-y)*x;
     float bar=(1.-x)*max(y,1.-step(.075,t.y));
     if(n==1.)return side*step(.5,uv.x);
     if(n==0.)return side+bar*y;
     if(n==2.||n==5.)return bar+side*step(0.,(uv.x-.5)*(uv.y-.5)*(n==2.?1.:-1.));
     if(n==3.)return bar+step(.5,uv.x)*side;
     if(n==4.)return (1.-y)*bar+side*step(.5,max(uv.x,uv.y));
     if(n==6.)return bar+side*(1.-step(.5,min(uv.x,uv.y)));
     if(n==7.)return step(.5,uv.x)*side+bar*y*step(.5,uv.y);
     if(n==9.)return bar+side*step(.5,max(uv.x,uv.y));
     return bar+side;
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float cityType=floor(cityPart.x+.5);
    float cityPhase=mod(cityClock+cityPart.y,64.);
    float cityPower=0.;
    vec3 cityColor=diffuseColor.rgb;
    vec3 cityScuff=fract(floor(cityVertex*57.)*.1031);
    float cityGrain=fract((cityScuff.x+cityScuff.z)*cityScuff.y*18.37);
    diffuseColor.rgb*=.939+.115*cityGrain;
    if(cityType==12.||cityType==13.){
     // Finger polish on exposed edges, streaked laminate on the seats,
     // and fine spots on the satin-finished castings.
     float rib=sin(cityVertex.y*331.+sin(cityVertex.z*70.+cityVertex.x*43.)*1.8);
     float wear=max(0.,cityGrain-.79)*.34;
     diffuseColor.rgb*=.94+.155*cityGrain+.073*rib;
     diffuseColor.rgb+=vec3(.53,.42,.27)*wear;
    }
    if(cityType>=18.){
     float signal=cityWave(cityVertex);
     if(cityType==18.)cityPower=1.05+cityNight*.89+signal;
     if(cityType==19.)cityPower=1.4+cityNight*29.+signal;
     if(cityType==20.){
      float stamp=texture2D(cityAtlas,vec2(.751,.001)+cityUV*.248).a;
      cityPower=stamp*(1.36+signal);cityColor=vec3(.41,.95,1.);
      diffuseColor.rgb=mix(vec3(.023,.048,.056),cityColor,stamp);
     }
     if(cityType==21.)cityPower=3.1+signal;
     if(cityType==23.){
      float card=mod(floor(cityPart.z+.5)+floor(cityPhase/16.),16.);
      vec2 origin=vec2(mod(card,4.)*512.+1.,1089.-floor(card/4.)*192.);
      cityColor=texture2D(cityAtlas,(origin+cityUV*vec2(510.,190.))/2048.).rgb;
      diffuseColor.rgb=cityColor;cityPower=1.29+signal*.66+.53*cityNight;
     }
     if(cityType==26.){
      float shop=mod(floor(cityPart.z+.5),6.);
      vec2 origin=vec2(mod(shop,3.)*504.+1.,161.-floor(shop/3.)*160.);
      cityColor=texture2D(cityAtlas,(origin+cityUV*vec2(502.,158.))/2048.).rgb;
      diffuseColor.rgb=cityColor;cityPower=.74+.63*cityNight+.18*signal;
     }
     if(cityType==24.)cityPower=.36+10.*step(.87,fract(cityPhase*.82+cityVertex.x*.16));
     if(cityType==22.){
      cityColor=texture2D(cityAtlas,(vec2(1.,321.)+cityUV*vec2(1510.,190.))/2048.).rgb;
      diffuseColor.rgb=cityColor;cityPower=.32+1.7*cityNight;
     }
    }else if(cityType==11.){
     vec2 p=cityUV*vec2(40.,21.);
     vec2 cage=abs(fract(vec2(p.x+p.y,p.x-p.y))-.5);
     float aa=min(.09,fwidth(p.x)*.3);
     if(min(cage.x,cage.y)>.038+aa)discard;
     diffuseColor.rgb=vec3(.216,.231,.225);
    }else if(cityType==1.||cityType==2.){
      float n=floor(cityPart.z+.5);
      vec2 px=vec2(mod(n,4.)*512.+2.+508.*cityUV.x,2048.-64.*floor(n/4.)-62.+60.*cityUV.y);
      cityColor=texture2D(cityAtlas,px/2048.).rgb;
      diffuseColor.rgb=cityColor;
      cityPower=cityType==2.?1.65*cityNight:.095*cityNight;
    }else if(cityType==3.){
     if(cityPart.y>.5)cityColor*=vec3(1.,.59,.245);
     cityPower=cityNight*64.;
    }
    else if(cityType>=4.&&cityType<=6.){
     bool turning=cityPart.y>=128.&&cityPhase<5.;
     bool on=cityType==4.?(cityPhase>=30.||turning):(cityType==5.?cityPhase>=27.&&cityPhase<30.:cityPhase<27.&&!turning);
     diffuseColor.rgb*=on?.63:.054;
     cityPower=on?mix(6.5,13.,cityNight):.003;
    }else if(cityType==7.){
     vec2 q=vec2(cityUV.x*2.,cityUV.y);
     float remaining=ceil(32.-mod(cityPhase,32.));
     float num=q.x<1.?floor(remaining*.1):mod(remaining,10.);
     float lit=cityDigits(num,vec2(fract(q.x),q.y));
     cityColor=cityPhase>=32.&&remaining>5.?vec3(.31,.91,.62):vec3(1.,.13,.015);
     diffuseColor.rgb*=lit*.47;cityPower=lit*3.;
    }else if(cityType==8.)cityPower=cityNight*2.3;
    else if(cityType==9.)cityPower=cityPhase<5.?7.:0.;
    totalEmissiveRadiance+=cityColor*cityPower;
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp((cityType==10.||cityType>=18.?.31:roughnessFactor)+.27*(cityGrain-.5),.18,.91);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    if(cityType==10.)metalnessFactor=.67;else if(cityType==13.)metalnessFactor=.44;`)
 }})
 const prim=new Map(),tints=new Map(),types=new Map(),tiles=new Map()
 const up=new T.Vector3(0,1,0),vec=new T.Vector3(),quat=new T.Quaternion(),rot=new T.Euler()
 const temp=new T.Matrix4(),normalMatrix=new T.Matrix3(),tr=new T.Vector3(),scale=new T.Vector3()
 function model(name,radius,build,casts=true) {
  const pos=[],norm=[],uv=[],col=[],code=[],groups=[[],[],[],[]]
  function part(key,make,xyz,dimensions,tint,type,orientation){
   if(!prim.has(key))prim.set(key,make())
   const g=prim.get(key),n=pos.length/3
   tr.fromArray(xyz);scale.fromArray(dimensions)
   if(!orientation)quat.identity()
   else if(orientation.isQuaternion)quat.copy(orientation)
   else quat.setFromEuler(rot.set(...orientation))
   temp.compose(tr,quat,scale);normalMatrix.getNormalMatrix(temp)
   if(!tints.has(tint))tints.set(tint,new T.Color(tint))
   const rgb=tints.get(tint)
   for(let i=0;i<g.attributes.position.count;i++){
    vec.fromBufferAttribute(g.attributes.position,i).applyMatrix4(temp)
    pos.push(vec.x,vec.y,vec.z)
    vec.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(normalMatrix)
    norm.push(vec.x,vec.y,vec.z);code.push(type||0)
    uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i))
    col.push(rgb.r,rgb.g,rgb.b)
   }
   const [w,h,d]=dimensions,largest=Math.max(w,h,d)
   const span=Math.max(Math.min(w,h),Math.min(w,d),Math.min(h,d))
   const tier=largest>=3.5||span>=1?3:largest>=1.1||span>=.38?2:largest>=.36||span>=.095?1:0
   for(const j of g.index.array)groups[tier].push(n+j)
  }
  const bevel=(x,y,z,w,h,d,c,k,r,lip=.023)=>part(['m',w,h,d,lip].join('/'),()=>milled(w,h,d,lip),[x,y,z],[w,h,d],c,k,r)
  const box=(x,y,z,w,h,d,c,k,r)=>part('b',()=>new T.BoxGeometry(),[x,y,z],[w,h,d],c,k,r)
  const tube=(a,b,r,c,k=0,N=8,t=1)=>{
   const v=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)),L=v.length()
   const q=new T.Quaternion().setFromUnitVectors(up,v.normalize())
   part('c'+N+':'+t,()=>new T.CylinderGeometry(t,1,1,N),a.map((x,i)=>(x+b[i])/2),[r,L,r],c,k,q)
  }
  const oval=(x,y,z,w,h,d,c,k,N=10)=>part('s'+N,()=>new T.SphereGeometry(.5,N,Math.ceil(N*.6)),[x,y,z],[w,h,d],c,k)
  const face=(x,y,z,w,h,t=1,angles)=>part('f',()=>new T.PlaneGeometry(),[x,y,z],[w,h,1],0xe9e8e0,t,angles)
  const pole=(x,y,z,r,h,c,k,N,t)=>tube([x,y,z],[x,y+h,z],r,c,k,N,t)
  const sweep=(points,r,c,k,closed=false,steps=24,sides=6)=>{
   const spine=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed)
   part(Symbol(),()=>new T.TubeGeometry(spine,steps,r,sides,closed),[0,0,0],[1,1,1],c,k)
  }
  build({bevel,box,tube,oval,face,pole,sweep})
  const g=new T.BufferGeometry()
  for(const [k,a,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',col,3],['finish',code,1]])g.setAttribute(k,new T.Float32BufferAttribute(a,n))
  const indices=[],counts=[]
  for(let i=3;i>=0;i--){
   indices.push(...groups[i])
   counts[i]=indices.length
  }
  g.setIndex(indices)
  g.userData.shadowCounts=counts
  types.set(name,{name,g,radius,casts,capacity:0})
 }
 function put(name,x,y,z,angle=0,phase=0,label='',size=1){
  if(name==='railGarden'){
   plant(city,'rimBed',[x,y+size*.49,z],angle,size*3.89,size*.85,size*.92)
   plant(city,'lily',[x,y+size*.49,z],angle,size*.94)
  }
  const definition=types.get(name)
  if(!definition)throw Error('Unknown city model '+name)
  const tx=Math.floor(x/200),tz=Math.floor(z/200),key=tx*128+tz
  if(!tiles.has(key))tiles.set(key,{x:tx*200+100,z:tz*200+100,items:[]})
  definition.capacity++
  if(definition.radius>760)tiles.get(key).long=true
  const id=typeof label==='number'?label:label?sign(label):0
  tiles.get(key).items.push({definition,x,y,z,c:Math.cos(angle)*size,s:Math.sin(angle)*size,size,phase,id})
 }
 // Pack infrequent, lightweight fittings into a single immutable mesh per
 // block. Repeated forms retain one shared set of model attributes plus
 // static instance transforms, so neither path does per-frame buffer work.
 function bake(items){
  let vertices=0
  for(const it of items)vertices+=it.definition.g.attributes.position.count
  const out=new T.BufferGeometry(),levels=[[],[],[],[]]
  const attr=(name,n)=>{
   const a=new T.BufferAttribute(new Float32Array(vertices*n),n)
   out.setAttribute(name,a);return a
  }
  const pos=attr('position',3),norm=attr('normal',3),col=attr('color',3),uv=attr('uv',2)
  const code=attr('finish',1),schedule=attr('schedule',2)
  let start=0
  for(const it of items){
   const {g}=it.definition,{position:p,normal:n}=g.attributes
   const {c,s,size}=it
   for(let i=0;i<p.count;i++){
    pos.setXYZ(start+i,it.x+c*p.getX(i)+s*p.getZ(i),it.y+size*p.getY(i),it.z+c*p.getZ(i)-s*p.getX(i))
    norm.setXYZ(start+i,(c*n.getX(i)+s*n.getZ(i))/size,n.getY(i),(c*n.getZ(i)-s*n.getX(i))/size)
    schedule.setXY(start+i,it.phase,it.id)
   }
   for(const a of ['color','uv','finish']){
    const dest=out.attributes[a]
    dest.array.set(g.attributes[a].array,start*dest.itemSize)
   }
   const counts=g.userData.shadowCounts
   for(let j=0;j<4;j++)for(let i=counts[j+1]||0;i<counts[j];i++)levels[j].push(g.index.array[i]+start)
   start+=p.count
  }
  const indices=[],counts=[]
  for(let j=3;j>=0;j--){
   for(const i of levels[j])indices.push(i)
   counts[j]=indices.length
  }
  out.setIndex(indices);out.userData.shadowCounts=counts;out.computeBoundingSphere()
  return new T.Mesh(out,mat)
 }
 function repeat(t,items){
  const g=new T.BufferGeometry()
  Object.assign(g.attributes,t.g.attributes);g.setIndex(t.g.index)
  g.userData.shadowCounts=t.g.userData.shadowCounts
  const o=new T.InstancedMesh(g,mat,items.length)
  const schedule=new T.InstancedBufferAttribute(new Float32Array(2*items.length),2)
  g.setAttribute('schedule',schedule)
  for(let i=0;i<items.length;i++){
   const it=items[i]
   temp.makeRotationY(0)
   const a=temp.elements
   a[0]=it.c;a[2]=-it.s;a[5]=it.size;a[8]=it.s;a[10]=it.c
   a[12]=it.x;a[13]=it.y;a[14]=it.z
   o.setMatrixAt(i,temp);schedule.setXY(i,it.phase,it.id)
  }
  o.computeBoundingSphere()
  return o
 }
 function finish(){
  let merged=0,instances=0
  const list=[...tiles.values()]
  for(const tile of list){
   const batches=new Map()
   tile.draws=[]
   for(const it of tile.items){
    const t=it.definition
    const key=t.casts&&t.capacity<235&&t.g.index.count<558&&t.radius<=240?'fittings':t.name
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(it)
   }
   for(const [name,items] of batches){
    const t=items[0].definition,combined=name==='fittings'
    if(combined)merged+=items.length
    else instances+=items.length
    const mesh=combined?bake(items):repeat(t,items)
    const sphere=combined?mesh.geometry.boundingSphere:mesh.boundingSphere
    mesh.name='Street · '+name
    mesh.matrixAutoUpdate=false;mesh.visible=false;mesh.receiveShadow=true
    if(t.casts){mesh.onBeforeShadow=shadowPrefix;mesh.onAfterShadow=resetPrefix}
    const radius=combined?187:t.radius
    // A sphere around 200 m of pavement can reach 140 m into the air.
    // Bound vertical extent separately and retain the silhouette with
    // the same immutable prefix used by the light's middle cascade.
    if(combined)mesh.geometry.computeBoundingBox()
    else mesh.computeBoundingBox()
    const {min,max}=combined?mesh.geometry.boundingBox:mesh.boundingBox
    mesh.geometry.userData.mainCount=mesh.geometry.index.count
    const cutoff=({bistro:72,goods:53,bench:96,bollard:74,oracle:133,perch:148,mailpad:72,recharge:85,railGarden:131,courier:78,bazaar:131})[t.name]??radius
    tile.draws.push({mesh,radius,cutoff,sphere,top:max.y,bottom:min.y,casts:t.casts,scale:(combined?1:items.length)/3})
    city.group.add(mesh)
   }
   tile.items.length=0
  }
  city.stats.signs=labels.size;city.stats.mergedFixtures=merged;city.stats.instancedFixtures=instances
  atlas.needsUpdate=true
  // All labels are baked now. Queue the final revision before the first draw.
  game.render.uploads?.texture(atlas)
  game.render.onRestore?.(()=>game.renderer.initTexture(atlas))
  const last=new T.Vector3(Infinity,0,0)
  return ()=>{
   clock.value=city.roads.clock
   const p=game.camera.position
   if(p.distanceToSquared(last)<12*12)return
   last.copy(p)
   let triangles=0,calls=0
   const quality=game.render.quality==='low'?.75:1
   for(const tile of list){
    const dx=tile.x-p.x,dz=tile.z-p.z,far=dx*dx+dz*dz>810*810
    if(far&&tile.hidden)continue
    tile.hidden=far
    for(const row of tile.draws){
     const {mesh,sphere}=row
     const distance=far?Infinity:sphere.distanceToPoint(p)
     const elevation=Math.max(0,p.y-row.top,row.bottom-p.y)
     mesh.visible=distance<row.radius*quality&&elevation<row.cutoff*quality
     if(!mesh.visible)continue
     const near=Math.max(elevation,distance)
     mesh.castShadow=row.casts&&near<85
     const g=mesh.geometry,prefix=g.userData.shadowCounts
     const count=near>115&&prefix[2]?prefix[2]:near>64?prefix[1]:prefix[0]
     g.drawRange.count=g.userData.mainCount=count
     calls++;triangles+=count*row.scale
    }
   }
   Object.assign(city.stats,{fixtureTriangles:triangles,fixtureCalls:calls})
  }
 }
 return {model,put,finish}
}
