import * as T from 'three'
import { random } from './parts'

const sources = new Map<string,T.Texture>()
export async function loadSurfaces(load:(name:string)=>Promise<T.Texture>) {
  const pbr=['asphalt_02','concrete_floor','concrete_floor_worn_001','corrugated_iron','ballast']
  const names=[...pbr,...pbr.map(key=>key+'-normal'),'concrete_moss','forest_floor','rusty_metal_04']
  await Promise.all(names.map(async name=>sources.set(name,await load(name))))
}

export function surface(name:string) {
  const texture=sources.get(name)
  if(!texture)throw Error('未読込のテクスチャ '+name)
  return texture
}

export function concrete(name: string, tone: T.ColorRepresentation, roughness: number, strength: number, kind='') {
  const m=new T.MeshStandardMaterial({
    color:tone, roughness, map:surface(name), roughnessMap:surface(name),
    normalMap:surface(name+'-normal'), normalScale:new T.Vector2(strength,strength)
  })
  m.userData.finish=kind
  return m
}

// Supply UVs in metres so that separate sections share one continuous surface.
export function paving(parent:T.Object3D, mat:T.Material, x:number, z:number,
                       width:number, depth:number, scale:number, height=0) {
  const plane=new T.PlaneGeometry(width,depth)
  const uv=plane.attributes.uv
  for (let i=0;i<uv.count;i++) {
    uv.setXY(i,(x+(uv.getX(i)-.5)*width)/scale,(-z+(uv.getY(i)-.5)*depth)/scale)
  }
  const m=new T.Mesh(plane,mat)
  m.rotation.x=-Math.PI/2
  m.position.set(x,height,z)
  parent.add(m)
  return m
}

// Long skid arcs, dragged luggage, old tape marks, oily footprints and dark aggregate.
let scuffs:T.Texture
export function setScuffMap(texture:T.Texture) {
  scuffs=texture
}
export function scuffMap() {
  if(scuffs)return scuffs
  const c=document.createElement('canvas')
  const n=c.width=c.height=2048
  const draw=c.getContext('2d')!
  const rand=random(912)
  draw.fillStyle='white'
  draw.fillRect(0,0,n,n)
  for(let i=0;i<760;i++) {
    const x=rand()*n,y=rand()*n
    const angle=rand()*6.28, radius=rand()*350+18
    draw.beginPath()
    draw.arc(x,y,radius,angle,angle+rand()*.47)
    draw.strokeStyle='rgba(20,15,5,'+(.04+rand()*.17)+')'
    draw.lineWidth=.4+rand()*3
    draw.stroke()
  }
  for(let i=0;i<100;i++) {
    draw.save()
    draw.translate(rand()*n,rand()*n)
    draw.rotate(rand()*.8-.4)
    draw.fillStyle='rgba(40,25,10,'+(.015+rand()*.05)+')'
    for(let j=0;j<11;j++) draw.fillRect(-7,j*4,(j>6?13:17)*(.8+rand()*.2),rand()*3)
    draw.restore()
  }
  for(let i=0;i<3700;i++) {
    draw.fillStyle='rgba(20,15,0,'+rand()*.6+')'
    draw.fillRect(n*rand(),n*rand(),.5+rand()**4*4,.8+rand()**3*4)
  }
  const tex=new T.CanvasTexture(c)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=8
  scuffs=tex
  return scuffs
}
