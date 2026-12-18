import * as T from 'three'
import { yieldPage } from './startup'

type StaticMesh=T.Mesh<T.BufferGeometry,T.Material>
type AtlasSlot={atlas:T.CanvasTexture,id:number,x:number,y:number,w:number,h:number,aw:number,ah:number}
type Batch={
  meshes: StaticMesh[]
  material:T.Material
  tint:boolean
  atlasSlots?:Map<T.CanvasTexture,AtlasSlot>
  emissiveAttr?:boolean
}

const ATLAS_PAD=4
// 4160 allows two 2048px+pad (2056px) signs side-by-side on 8K-capable GPUs;
// automatically clamped to device maxTextureDimension2D (e.g. 4096 on mobile).
let atlasMax=4160
export function setMaxAtlasSize(limit:number) {
  atlasMax=Math.max(1024,Math.min(4160,limit))
}
const slotCache=new WeakMap<T.CanvasTexture,AtlasSlot>()
let nextAtlasId=1

type Rect={x:number,y:number,w:number,h:number}

function maxRectsPack(items:{tex:T.CanvasTexture,w:number,h:number}[]){
  // Best-Short-Side-Fit MaxRects across 4096x4096 pages, trimming each page
  // tightly to its used bounding box to minimize GPU texture memory.
  const sorted=[...items].sort((a,b)=>(b.w*b.h-a.w*a.h)||(Math.max(b.w,b.h)-Math.max(a.w,a.h)))
  type Placement={tex:T.CanvasTexture,x:number,y:number,w:number,h:number}
  type Page={free:Rect[],placements:Placement[],maxX:number,maxY:number}
  const pages:Page[]=[]

  const splitFree=(free:Rect[], placed:Rect)=>{
    const next:Rect[]=[]
    for(const r of free){
      if(placed.x>=r.x+r.w || placed.x+placed.w<=r.x || placed.y>=r.y+r.h || placed.y+placed.h<=r.y){
        next.push(r); continue
      }
      if(placed.x>r.x) next.push({x:r.x,y:r.y,w:placed.x-r.x,h:r.h})
      if(placed.x+placed.w<r.x+r.w) next.push({x:placed.x+placed.w,y:r.y,w:(r.x+r.w)-(placed.x+placed.w),h:r.h})
      if(placed.y>r.y) next.push({x:r.x,y:r.y,w:r.w,h:placed.y-r.y})
      if(placed.y+placed.h<r.y+r.h) next.push({x:r.x,y:placed.y+placed.h,w:r.w,h:(r.y+r.h)-(placed.y+placed.h)})
    }
    // Prune rectangles fully contained inside another free rectangle.
    const pruned:Rect[]=[]
    for(let i=0;i<next.length;i++){
      const a=next[i]
      let contained=false
      for(let j=0;j<next.length;j++){
        if(i===j)continue
        const b=next[j]
        if(a.x>=b.x && a.y>=b.y && a.x+a.w<=b.x+b.w && a.y+a.h<=b.y+b.h){
          contained=true; break
        }
      }
      if(!contained)pruned.push(a)
    }
    return pruned
  }

  for(const item of sorted){
    const pw=item.w+ATLAS_PAD*2, ph=item.h+ATLAS_PAD*2
    let bestPage:Page|null=null, bestRect:Rect|null=null
    let bestY=Infinity, bestX=Infinity
    for(const page of pages){
      for(const r of page.free){
        if(pw<=r.w && ph<=r.h){
          // Bottom-Left (lowest-Y) rule keeps each page's trimmed height minimal.
          const topY=r.y+ph
          if(topY<bestY || (topY===bestY && r.x<bestX)){
            bestY=topY; bestX=r.x; bestPage=page; bestRect=r
          }
        }
      }
    }
    if(!bestPage){
      bestPage={free:[{x:0,y:0,w:atlasMax,h:atlasMax}],placements:[],maxX:0,maxY:0}
      pages.push(bestPage)
      bestRect=bestPage.free[0]
    }
    const placed:Rect={x:bestRect!.x,y:bestRect!.y,w:pw,h:ph}
    bestPage.placements.push({tex:item.tex,x:placed.x+ATLAS_PAD,y:placed.y+ATLAS_PAD,w:item.w,h:item.h})
    if(placed.x+pw>bestPage.maxX)bestPage.maxX=placed.x+pw
    if(placed.y+ph>bestPage.maxY)bestPage.maxY=placed.y+ph
    bestPage.free=splitFree(bestPage.free,placed)
  }

  return pages.map(p=>({
    placements:p.placements,
    width:Math.min(atlasMax,Math.max(16,Math.ceil(p.maxX/16)*16)),
    height:Math.min(atlasMax,Math.max(16,Math.ceil(p.maxY/16)*16))
  }))
}

function packAtlasTextures(textures:T.CanvasTexture[]){
  const fresh=textures.filter(t=>!slotCache.has(t))
  if(!fresh.length)return
  const pages=maxRectsPack(fresh.map(tex=>{
    const img=tex.image as HTMLCanvasElement
    return {tex,w:img.width,h:img.height}
  }))
  for(const page of pages){
    const canvas=document.createElement('canvas')
    canvas.width=page.width
    canvas.height=page.height
    const ctx=canvas.getContext('2d')!
    const atlas=new T.CanvasTexture(canvas)
    atlas.colorSpace=T.SRGBColorSpace
    atlas.anisotropy=8
    const id=nextAtlasId++
    for(const {tex,x,y,w,h} of page.placements){
      const img=tex.image as HTMLCanvasElement
      const p=ATLAS_PAD
      ctx.drawImage(img,0,0,w,h,x,y,w,h)
      // Extrude border pixels into the padding to preserve ClampToEdge across mipmaps.
      ctx.drawImage(img,0,0,w,1,x,y-p,w,p)
      ctx.drawImage(img,0,h-1,w,1,x,y+h,w,p)
      ctx.drawImage(img,0,0,1,h,x-p,y,p,h)
      ctx.drawImage(img,w-1,0,1,h,x+w,y,p,h)
      ctx.drawImage(img,0,0,1,1,x-p,y-p,p,p)
      ctx.drawImage(img,w-1,0,1,1,x+w,y-p,p,p)
      ctx.drawImage(img,0,h-1,1,1,x-p,y+h,p,p)
      ctx.drawImage(img,w-1,h-1,1,1,x+w,y+h,p,p)
      slotCache.set(tex,{atlas,id,x,y,w,h,aw:page.width,ah:page.height})
    }
  }
}

function isAtlasMaterial(m:T.Material):m is T.MeshStandardMaterial{
  if(!(m instanceof T.MeshStandardMaterial))return false
  const map=m.map
  if(!(map instanceof T.CanvasTexture))return false
  if(map.colorSpace!==T.SRGBColorSpace || !map.flipY)return false
  const img=map.image as HTMLCanvasElement|undefined
  if(!img || img.width+ATLAS_PAD*2>atlasMax || img.height+ATLAS_PAD*2>atlasMax)return false
  if(m.normalMap||m.roughnessMap||m.aoMap||m.alphaMap||m.metalnessMap)return false
  if(m.transparent||m.alphaTest||m.vertexColors||m.userData.organic)return false
  if(m.emissiveMap && (m.emissiveMap!==map || m.emissive.getHex()!==0xffffff))return false
  if(!m.emissiveMap && m.emissiveIntensity>0 && m.emissive.getHex()!==0)return false
  return true
}

function hasClampedUVs(g:T.BufferGeometry){
  const uv=g.attributes.uv
  if(!uv)return false
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i), v=uv.getY(i)
    if(u<-.001||u>1.001||v<-.001||v>1.001)return false
  }
  return true
}

// Untextured paint carries its two surface parameters in the unused UV slot.
// Consolidate materials without quantizing across the original BRDF buckets.
async function combine(batch:Batch) {
  const {meshes,material,tint,atlasSlots,emissiveAttr}=batch
  let vertices=0,indices=0
  for(const {geometry:g} of meshes){
    vertices+=g.attributes.position.count
    indices+=g.index?.count??g.attributes.position.count
  }
  const positions=new Float32Array(vertices*3)
  const normals=new Int16Array(vertices*3)
  const uv=tint?new Uint8Array(vertices*2):new Float32Array(vertices*2)
  const colors=tint?new Uint16Array(vertices*3):material.vertexColors?new Float32Array(vertices*3):null
  const emissiveGain=emissiveAttr?new Float32Array(vertices):null
  const index=vertices>65535?new Uint32Array(indices):new Uint16Array(indices)
  const v=new T.Vector3(), nm=new T.Matrix3()
  let base=0,offset=0,nextPause=100000
  for(const {geometry:g,matrixWorld:m,material:source} of meshes){
    // The painted station alone contains over a million vertices. Split
    // CPU work between source meshes, keeping the same final draw call.
    if(base>=nextPause){
      await yieldPage()
      nextPause=base+100000
    }
    if (!g.attributes.normal)g.computeVertexNormals()
    const {position:p,normal:n,uv:st,color:c}=g.attributes
    const srcMat=source as T.MeshStandardMaterial
    const {color,roughness,metalness}=srcMat
    const slot=atlasSlots?.get(srcMat.map as T.CanvasTexture)
    const r=Math.round(roughness*10), metal=Math.round(metalness*10)
    nm.getNormalMatrix(m)
    for(let j=0;j<p.count;j++) {
      const idx=(base+j)*3
      v.fromBufferAttribute(p,j).applyMatrix4(m).toArray(positions,idx)
      v.fromBufferAttribute(n,j).applyNormalMatrix(nm)
      normals[idx]=Math.round(v.x*32767)
      normals[idx+1]=Math.round(v.y*32767)
      normals[idx+2]=Math.round(v.z*32767)
      if(tint) {
        if(emissiveAttr){
          uv[(base+j)*2]=Math.round(roughness*255)
          uv[(base+j)*2+1]=Math.round(metalness*255)
        }else{
          uv[(base+j)*2]=Math.round(r*25.5)
          uv[(base+j)*2+1]=Math.round(metal*25.5)
        }
      } else if(st && slot) {
        const u0=Math.max(0,Math.min(1,st.getX(j)))
        const v0=Math.max(0,Math.min(1,st.getY(j)))
        uv[(base+j)*2]=(slot.x+u0*slot.w)/slot.aw
        uv[(base+j)*2+1]=(slot.ah-slot.y-slot.h+v0*slot.h)/slot.ah
      } else if(st) {
        uv[(base+j)*2]=st.getX(j)
        uv[(base+j)*2+1]=st.getY(j)
      }
      if(emissiveGain) emissiveGain[base+j]=srcMat.emissiveIntensity
      if(colors) {
        if(tint) {
          colors[idx]=Math.round(color.r*65535)
          colors[idx+1]=Math.round(color.g*65535)
          colors[idx+2]=Math.round(color.b*65535)
        }
        else if(c)v.fromBufferAttribute(c,j).toArray(colors,idx)
        else colors.fill(1,idx,idx+3)
      }
    }
    const length=g.index?.count??p.count
    const reversed=m.determinant()<0
    for(let j=0;j<length;j+=3) {
      index[offset++]=base+(g.index?.getX(j)??j)
      const b=base+(g.index?.getX(j+1)??j+1)
      const d=base+(g.index?.getX(j+2)??j+2)
      index[offset++]=reversed?d:b
      index[offset++]=reversed?b:d
    }
    base+=p.count
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(index,1))
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.BufferAttribute(normals,3,true))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2,tint))
  if(colors) geo.setAttribute('color',new T.BufferAttribute(colors,3,tint))
  if(emissiveGain) geo.setAttribute('emissiveGain',new T.BufferAttribute(emissiveGain,1))
  return new T.Mesh(geo,material)
}

export async function batchScene(root:T.Group) {
  const batches=new Map<string,Batch>()
  const world=new T.Group()
  const candidates:StaticMesh[]=[]
  const atlasCandidates=new Set<T.CanvasTexture>()
  const disqualified=new Set<T.CanvasTexture>()
  root.updateMatrixWorld(true)
  root.traverseVisible(o=>{
    if(!(o instanceof T.Mesh))return
    const m=o.material
    if(o instanceof T.InstancedMesh || Array.isArray(m)){
      const instance=o.clone(false)
      instance.matrix.copy(o.matrixWorld)
      instance.matrixAutoUpdate=false
      world.add(instance)
      return
    }
    candidates.push(o as StaticMesh)
    if(isAtlasMaterial(m)){
      const tex=m.map as T.CanvasTexture
      if(hasClampedUVs(o.geometry)) atlasCandidates.add(tex)
      else disqualified.add(tex)
    }
  })
  for(const tex of disqualified) atlasCandidates.delete(tex)
  packAtlasTextures([...atlasCandidates])

  for(const o of candidates){
    const m=o.material
    const tint=m instanceof T.MeshStandardMaterial && !m.map && !m.emissiveIntensity &&
      !m.transparent && !m.vertexColors && !m.normalMap && !m.alphaMap && !m.userData.finish && !m.userData.organic
    const slot=isAtlasMaterial(m) && atlasCandidates.has(m.map as T.CanvasTexture)
      ? slotCache.get(m.map as T.CanvasTexture) : undefined
    if(slot){
      const sm=m as T.MeshStandardMaterial
      const hasEm=!!(sm.emissiveMap && sm.emissiveIntensity>0)
      const key=[
        'atlas',slot.id,sm.userData.finish||'',sm.side,sm.polygonOffset,sm.polygonOffsetUnits,
        sm.roughness,sm.metalness,sm.color.getHex(),hasEm?1:0
      ].join('/')
      if(!batches.has(key)){
        const material=new T.MeshStandardMaterial({
          map:slot.atlas,
          color:sm.color.clone(),
          roughness:sm.roughness,
          metalness:sm.metalness,
          side:sm.side,
          polygonOffset:sm.polygonOffset,
          polygonOffsetFactor:sm.polygonOffsetFactor,
          polygonOffsetUnits:sm.polygonOffsetUnits,
          emissiveMap:hasEm?slot.atlas:null,
          emissive:hasEm?0xffffff:0x000000,
          emissiveIntensity:hasEm?1:0
        })
        material.userData={...sm.userData,atlasEmissive:hasEm}
        batches.set(key,{meshes:[],material,tint:false,atlasSlots:new Map(),emissiveAttr:hasEm})
      }
      const b=batches.get(key)!
      b.atlasSlots!.set(sm.map as T.CanvasTexture,slot)
      b.meshes.push(o)
      continue
    }
    const paintEm=m instanceof T.MeshStandardMaterial && !m.map && m.emissiveIntensity>0 &&
      m.emissive.getHex()===m.color.getHex() && !m.emissiveMap &&
      !m.transparent && !m.vertexColors && !m.normalMap && !m.alphaMap && !m.userData.finish && !m.userData.organic
    if(paintEm){
      const key='paintEm/'+m.side
      if(!batches.has(key)){
        const material=new T.MeshStandardMaterial({side:m.side,vertexColors:true,emissive:0xffffff,emissiveIntensity:1})
        material.userData={finish:'paint',paintEmissive:true}
        batches.set(key,{meshes:[],material,tint:true,emissiveAttr:true})
      }
      batches.get(key)!.meshes.push(o)
      continue
    }
    const key=tint ? 'paint/'+m.side : m.uuid
    if(!batches.has(key)) {
      const material=tint?new T.MeshStandardMaterial({side:m.side,vertexColors:true}):m
      if(tint)material.userData.finish='paint'
      batches.set(key,{meshes:[],material,tint})
    }
    batches.get(key)!.meshes.push(o)
  }
  await yieldPage()
  let last=performance.now()
  for(const batch of batches.values()){
    world.add(await combine(batch))
    if(performance.now()-last>16){
      await yieldPage()
      last=performance.now()
    }
  }
  world.traverse(o=>{
    if (!(o instanceof T.Mesh))return
    o.castShadow=!o.material.transparent
    o.receiveShadow=true
    o.matrixAutoUpdate=false
  })
  return world
}
