import * as T from 'three'
import { box, rod, paint, random } from './parts'
import { group } from './stationArt'

export type Point = [number,number,number]
export type Rand = () => number
export const black = paint(0x1f201e,.89,.09)
export const rust = paint(0x834125,.87,.24)
export const iron = paint(0x665345,.69,.49)
const faded = paint(0xaeab96,.73,.24)
const copper = paint(0x91704f,.66,.43)
const dark = paint(0x292928,.68,.38)
const shard = paint(0x708884,.27,.46)
const leads = [black,rust,copper,dark,paint(0x284140,.81,.14)]

export function wire(parent:T.Object3D, mat:T.Material, radius:number, ...points:Point[]) {
  const bend = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  parent.add(new T.Mesh(new T.TubeGeometry(bend,points.length*3,radius,5),mat))
}

// Keep each torn edge as geometry. It casts a real silhouette and retains the
// original ink UVs, even where a corner has curled away from the back plate.
export function torn(mesh:T.Mesh, left:number, right:number, rand:Rand, curl=.016) {
  if(!(mesh.geometry instanceof T.PlaneGeometry))return
  const {width:w,height:h}=mesh.geometry.parameters
  const n=Math.max(8,Math.round(33*w))
  const p:number[]=[], uv:number[]=[], tri:number[]=[]
  const phase=rand()*6
  for(let i=0;i<=n;i++){
    const u=i/n, x=(u-.5)*w
    const cut=T.MathUtils.lerp(left,right,u)
    const rough=(.43*Math.sin(phase+u*11)+rand()-.52)*Math.min(.14,cut*.65)
    const depth=Math.min(1,Math.max(.006,cut+rough))
    for(let j=0;j<3;j++) {
      const v=depth*j*.5
      const peel=curl*(.22+.35*Math.cos(u*17+phase)+rand()*.44)
      p.push(x,(.5-v)*h,Math.max(0,peel)*(j*.5)**3)
      uv.push(u,1-v)
      if(!i||!j)continue
      const k=i*3+j
      tri.push(k-4,k-3,k-1,k-3,k,k-1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(tri)
  geometry.computeVertexNormals()
  mesh.geometry=geometry
}

function brokenPiece(parent:T.Object3D, mat:T.Material, outline:[number,number][], z:number, depth:number) {
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)))
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false})
  const m=new T.Mesh(geo,mat)
  m.position.z=z
  parent.add(m)
  return m
}

function brokenGlazing(g:T.Group,rand:Rand) {
  // Slivers caught in the metal guides, with the centre completely gone.
  for(const side of [-1,1]) {
    const x=.554*side
    for(let i=0;i<7;i++){
      if(rand()<.32) continue
      const y=.887+i*.118
      brokenPiece(g,shard,[
        [x,y],[x,y+.117],[x-side*.017,y+.104],
        [x-side*(.026+rand()*.083),y+.026+rand()*.081],[x-side*.017,y+.023],
      ],.429,.004)
    }
  }
  for(let i=0;i<28;i++){
    const w=.009+rand()**2*.061
    const m=brokenPiece(g,i%3===0?iron:shard,[[0,0],[w,w*.21],[w*.76,w*.47],[-w*.4,w*.83]],0,.003)
    m.position.set((rand()-.5)*1.28,.004+rand()*.004,.491+rand()**3*.43)
    m.rotation.set(-Math.PI/2,.03*rand(),rand()*6)
  }
}

function stock(g:T.Group,original:T.Object3D[],ruined:boolean,rand:Rand) {
  const current=original.filter(o=>o.position.y>.895 && o.position.y<1.75 && o.position.z>.305)
  for(const part of current) if(part instanceof T.Mesh && part.material.transparent) part.visible=false
  for(let j=0;j<3;j++){
    const y=.953+.268*j
    const shelf=group(g,-.548,y,.349)
    const tilt=ruined && j===1 ? -.19 : -.028*rand()
    const missing=Array.from({length:12},()=>rand()<(ruined ? .82 : .52))
    for(const part of current) {
      const p=part.position
      if(p.y<y-.066 || p.y>y+.202 || Math.abs(p.x)>.548 || !part.visible)continue
      if(Math.abs(p.z-.367)<.001) {
        const index=Math.round((p.x/1.1)*12+5.5)
        if(missing[index] || tilt<-.1) part.visible=false
      } else if(p.z>.45 && rand()<.62) {
        part.visible=false
      } else if(part instanceof T.Mesh && part.geometry instanceof T.PlaneGeometry) {
        if(ruined && j!==2) part.visible=false
        else if(j===1) torn(part,1,.1,rand,.005)
      }
      p.sub(shelf.position)
      shelf.add(part)
    }
    shelf.rotation.set(tilt*1.46,0,tilt)
    for(let i=0;i<5;i++){
      const w=.017+rand()*.032
      box(shelf,iron,rand()*1.03+.026,.011,.037,w,.008,.06,0,rand()*.41)
    }
  }
  box(g,dark,0,1.322,.276,1.112,.856,.009)
  for(let i=-5;i<=5;i++) {
    const x=i*.102
    box(g,iron,x,1.307,.288,.009,.788,.018)
    for(const y of [1.07,1.36,1.612]) {
      box(g,black,x+.021,y,.282,.014,.057,.004)
    }
  }
  for(let i=0;i<(ruined?6:2);i++) {
    const x=rand()*.931-.47
    const end=1.63-rand()*.59
    wire(g,leads[i%5],.004+rand()*.004,[x,1.738,.386],[x+.013,1.662,.379],
      [x+.042,end+.01,.449],[x+.008,end-.065,.469],[x-.029,end-.043,.489])
    rod(g,copper,x-.029,end-.043,.489,x-.041,end-.04,.493,.003)
  }
  brokenGlazing(g,rand)
}

function compressor(g:T.Group,rand:Rand) {
  box(g,black,0,.496,.278,1.192,.807,.011)
  for(const s of [-1,1]) {
    box(g,iron,.596*s,.478,.349,.028,.805,.185)
    box(g,rust,.579*s,.478,.437,.048,.819,.021)
    for(let i=0;i<6;i++)box(g,black,.58*s,.146+i*.126,.448,.018,.048,.006)
  }
  box(g,iron,0,.105,.351,1.18,.037,.152)
  box(g,iron,0,.858,.408,1.164,.042,.038)
  for(let i=0;i<17;i++) {
    const x=-.504+i*.026
    box(g,dark,x,.536,.307,.017,.477,.04)
  }
  for(let i=0;i<10;i++){
    const y=.339+i*.044
    rod(g,iron,-.521,y,.342,-.075,y,.342,.012)
    const s=i%2?.448:0
    if(i!==9)wire(g,copper,.009,[s-.521,y,.342],[s-.541+i%2*.04,y+.023,.342],[s-.521,y+.044,.342])
  }
  const fan=group(g,.257,.554,.309)
  rod(fan,dark,0,0,-.015,0,0,.007,.214,32)
  for(let i=0;i<7;i++) {
    if(i===5)continue
    const blade=group(fan,0,0,.022)
    blade.rotation.z=i*Math.PI*2/7
    box(blade,iron,.098,.014,0,.167,.055,.012,.41,0,.17)
  }
  rod(fan,rust,0,0,0,0,0,.061,.051,14)
  for(let i=1;i<=6;i++) {
    const rim = new T.Mesh(new T.TorusGeometry(i*.035,.0036,5,28,i===6 ? Math.PI*1.63:Math.PI*2),iron)
    rim.position.z=.064+i*.001
    fan.add(rim)
  }
  for(let i=0;i<5;i++) {
    const a=i*2*Math.PI/5
    rod(fan,iron,0,0,.071,.21*Math.cos(a),.21*Math.sin(a),.071,.005)
  }
  box(g,dark,.048,.216,.31,.846,.128,.048)
  for(let i=0;i<5;i++){
    const x=.453-i*.037
    box(g,copper,x,.217,.347,.013,.041,.026)
    wire(g,leads[i],.007,[x,.22,.348],[x,.186,.39],[x-.044,.125,.414],
      [x-.108,.137,.391],[x-.112,.211+rand()*.12,.369])
  }
  for(let i=0;i<7;i++) {
    const x=.539-i*.013
    wire(g,leads[i%5],.005,[x,.84,.329],[x-.033,.795,.389],[x-.19,.789-rand()*.07,.445],
      [x-.41,.45+rand()*.24,.499],[x-.467,.434+rand()*.19,.475])
  }
}

function door(g:T.Group,body:T.Material,rand:Rand) {
  const d=group(g,-.602,.087,.45,-.103)
  d.rotation.z=-.064
  brokenPiece(d,body,[
    [0,0],[1.181,0],[1.175,.064],[.9,.079],[.885,.055],[.821,.116],[.786,.082],[.69,.093],
    [.603,.1],[.52,.119],[.434,.226],[.423,.163],[.336,.275],[.343,.231],[.243,.352],
    [.24,.498],[.201,.524],[.214,.598],[.174,.611],[.15,.78],[0,.78],
  ],0,.021)
  for(const y of [.14,.684]){
    rod(d,rust,0,y-.052,.015,0,y+.05,.015,.016)
    box(d,rust,.038,y,.027,.071,.041,.01)
    rod(d,dark,.055,y,.029,.055,y,.04,.008)
  }
  for(let i=0;i<9;i++){
    const x=.132+i*.083
    box(d,black,x,.046,.023,.062,.009,.003)
  }
  for(let i=0;i<10;i++){
    const y=.2+rand()*.37
    const s=.005+rand()*.017
    box(d,rust,.053+rand()*.112,y,.022,s,.011,.006,0,0,rand()*1.6)
  }
  // Detached grille buckled against the remaining bottom hinge.
  const grille=group(g,.231,.099,.543)
  grille.rotation.set(-.51,-.13,-.105)
  for(let i=-3;i<=3;i++) {
    box(grille,iron,0,i*.018,0,.578,.006,.012,0,rand()*.04)
  }
  for(let i=-2;i<=2;i++)box(grille,rust,i*.131,0,.004,.013,.134,.018)
}

export function derelictVendor(g:T.Group,rand:Rand) {
  const wreck=g.position.z===4.55
  const original=g.children.slice()
  let enamel:T.Material=faded
  // Keep the chassis and rear service panel. Work on components in cabinet
  // coordinates so fittings stay aligned on the machine facing the other way.
  for(const part of original) {
    if(!(part instanceof T.Mesh))continue
    const {x,y,z}=part.position
    if(part.geometry instanceof T.PlaneGeometry && Math.abs(x)>.6) {
      if(y<1 || wreck) part.visible=false
      else torn(part,.32,.85,rand,.004)
    }
    if(y===.481) enamel=part.material
    if(y>.112 && y<.89 && z>.3) {
      if(wreck || (part.geometry instanceof T.PlaneGeometry && y>.665)) part.visible=false
      if(!wreck && y===.421) part.rotation.x=.89
      if(!wreck && Math.abs(y-.619)<.008)part.visible=false
    }
    if(y===1.794) {
      if(wreck) part.visible=false
      else torn(part,.92,.39,rand,.005)
    }
  }
  stock(g,original,wreck,rand)
  if(wreck) {
    compressor(g,rand)
    door(g,enamel,rand)
    box(g,iron,0,1.793,.462,1.165,.101,.012)
    box(g,black,0,1.793,.471,.924,.059,.008)
    for(let i=0;i<22;i++) box(g,rust,i*.039-.417,1.793,.478,.006,.062,.007,0,0,rand()-.5)
  } else {
    box(g,dark,.266,.692,.534,.155,.209,.005)
    for(let i=0;i<3;i++) {
      wire(g,leads[i],.005,[.437,.626,.501],[.438,.564,.551],
        [.45-i*.024,.425,.559],[.442-i*.029,.36+rand()*.12,.512])
    }
    box(g,iron,-.214,.709,.447,.645,.208,.011)
    for(let i=0;i<7;i++)box(g,dark,-.212,.631+i*.024,.454,.505,.009,.007)
  }
}

export function derelictBin(bin:T.Group,rand:Rand) {
  const near=bin.position.z>0
  const lip=group(bin,-.309,.127,.302,near?-.145:-.074)
  for(const child of bin.children.slice()) {
    if(!(child instanceof T.Mesh)) continue
    const {x,y,z}=child.position
    if(child.geometry instanceof T.PlaneGeometry) {
      torn(child,near?.78:.24,.12,rand,.009)
    } else if(y===.376||y===.598) {
      child.position.sub(lip.position)
      lip.add(child)
    } else if(y===.909 && x>0) child.visible=false
    else if(y===.552) child.visible=false
    else if(y===.58) {
      child.scale.y=.43
      child.position.y=.852
    }
    if(y===.651) child.rotation.z=.098
    if(Math.abs(x)>.324 && y<.69 && near && x<0)child.visible=false
  }
  // The cabinet has lost its near skirt. Looking along the platform reveals
  // the rolled flange, an empty liner and cans at the very back of the bin.
  box(bin,dark,0,1.042,0,.64,.058,.553)
  box(bin,dark,0,.533,-.266,.64,1.005,.028)
  box(bin,dark,.307,.527,0,.031,.994,.542)
  box(bin,iron,-.307,.83,0,.034,.39,.552)
  box(bin,rust,-.311,.526,.25,.022,.986,.039)
  box(bin,iron,-.31,.52,-.239,.026,.958,.068)
  box(bin,dark,0,.542,.014,.53,.197,.477)
  rod(bin,black,.141,.908,.284,.141,.908,.289,.084,24)
  wire(bin,rust,.012,[.219,.956,.299],[.125,.999,.319],[.052,.904,.336],[.102,.836,.345],[.181,.842,.358])
  if(!near) box(bin,iron,-.307,.361,0,.032,.557,.547)
  else {
    const side=group(bin,-.318,.077,-.217,-.15)
    brokenPiece(side,iron,[[0,0],[.436,0],[.436,.067],[.32,.144],[.296,.112],
      [.166,.23],[.128,.216],[.04,.329],[0,.293]],0,.008).rotation.y=-Math.PI/2
  }
  for(let i=0;i<10;i++){
    const x=rand()*.335-.216,z=rand()*.265-.149,y=.132+Math.floor(i/4)*.071
    const shell=group(bin,x,y,z,rand()*2)
    rod(shell,i%2?rust:iron,-.052,0,0,.047,0,0,.034,10)
    rod(shell,faded,-.057,0,0,-.052,0,0,.032,10)
    rod(shell,black,-.059,.014,0,-.057,.014,0,.009,8)
  }
  lip.rotation.z=-.1
  lip.rotation.x=.06
}
