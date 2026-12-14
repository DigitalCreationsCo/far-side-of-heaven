import {BufferAttribute,BufferGeometry,Frustum,Group,Matrix4,Mesh,Sphere} from 'three'

// Joining five 80 m packets saves four submissions per surface. Only the
// primary view uses these strips. The original packets stay individually
// addressable for rail damage, the mirror, lighting and editor cameras.
const width=5
const surfaces=['road','hill','hard','sign']
function part(mesh,name){
  const g=mesh.geometry,u=mesh.parent.userData
  const hard=name==='hard',sign=name==='sign'
  const start=hard&&u.contour?u.worksFull:0
  const size=hard?(u.contour||u.worksCount):sign?u.farCount:g.index.count
  if(!size||hard&&g.attributes.position.version!==0)return null
  return {mesh,start,size}
}

// Static road and hillside arrays have no unused vertices. Distant fittings
// and sign backs only need the indexed subset. Preserve the source winding
// and vertex order within every face, including flat material attributes.
function concatenate(pieces,compact){
  let vertices=0,count=0
  for(const p of pieces){
    const g=p.mesh.geometry
    p.offset=count
    p.base=vertices
    count+=p.size
    if(!compact){
      vertices+=g.attributes.position.count
      continue
    }
    const remap=new Int32Array(g.attributes.position.count).fill(-1)
    const idx=g.index.array
    for(let i=p.start;i<p.start+p.size;i++)if(remap[idx[i]]<0)remap[idx[i]]=vertices++
    p.remap=remap
  }
  const geo=new BufferGeometry()
  const ref=pieces[0].mesh.geometry
  const indices=vertices<65536?new Uint16Array(count):new Uint32Array(count)
  for(const p of pieces){
    const source=p.mesh.geometry.index.array
    for(let i=0;i<p.size;i++){
      const n=source[i+p.start]
      indices[p.offset+i]=compact?p.remap[n]:p.base+n
    }
  }
  geo.setIndex(new BufferAttribute(indices,1))
  for(const [key,attr] of Object.entries(ref.attributes)){
    const k=attr.itemSize,dest=new attr.array.constructor(vertices*k)
    for(const p of pieces){
      const src=p.mesh.geometry.attributes[key].array
      if(!compact)dest.set(src,p.base*k)
      else for(let j=0;j<p.remap.length;j++){
        const out=p.remap[j]
        if(out<0)continue
        for(let l=0;l<k;l++)dest[out*k+l]=src[j*k+l]
      }
    }
    geo.setAttribute(key,new BufferAttribute(dest,k,attr.normalized))
  }
  // Three also uses a sphere centre for opaque sorting. Supplying the
  // union avoids scanning all positions on the first frame of a new band.
  geo.boundingSphere=new Sphere()
  for(const p of pieces){
    geo.boundingSphere.union(p.mesh.geometry.boundingSphere)
    p.remap=null
  }
  return geo
}

function join(name,slot){
  const pieces=[]
  for(const row of slot){
    const mesh=row.getObjectByName(name)
    if(!mesh)continue
    const p=part(mesh,name)
    if(p)pieces.push(p)
  }
  if(pieces.length<2)return
  const source=pieces[0].mesh
  const strip=new Mesh(concatenate(pieces,name==='hard'||name==='sign'),source.material)
  strip.frustumCulled=false
  strip.matrixAutoUpdate=strip.matrixWorldAutoUpdate=false
  strip.name=name
  strip.renderOrder=source.renderOrder
  strip.layers.set(9)
  strip.visible=false
  return {strip,pieces}
}
function eligible(p,frustum){
  const m=p.mesh,g=m.geometry
  return m.parent.visible&&m.visible&&g.attributes.position.version===0&&
    g.drawRange.start===p.start&&Math.min(g.index.count,g.drawRange.count)===p.size&&
    frustum.intersectsSphere(g.boundingSphere)
}

export class RoadBands {
  root=new Group()
  blocks=new Map()
  frustum=new Frustum()
  matrix=new Matrix4()
  hidden=[]
  constructor(stage){
    this.root.visible=false
    this.root.name='Road strips'
    stage.add(this.root)
  }
  // Release whole blocks at chunk boundaries. A jump or quality change may
  // keep a station number while replacing the geometry it refers to.
  sync(chunks,index,reach){
    const first=Math.floor((index-2)/width)*width,last=index+reach-width+1
    for(const [start,block] of this.blocks){
      if(start>=first&&start<=last&&block.rows.every((row,k)=>chunks.get(start+k)===row))continue
      this.blocks.delete(start)
      for(const {strip} of block.bands){
        strip.removeFromParent()
        strip.geometry.dispose()
      }
    }
    for(let start=first;start<=last;start+=width){
      if(this.blocks.has(start))continue
      const rows=Array.from({length:width},(_,k)=>chunks.get(start+k))
      if(rows.includes(undefined))continue
      const bands=[]
      for(const name of surfaces){
        const band=join(name,rows)
        if(!band)continue
        this.root.add(band.strip)
        bands.push(band)
      }
      this.blocks.set(start,{rows,bands})
    }
  }
  begin(camera){
    this.root.visible=true
    const f=this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const block of this.blocks.values())for(const {strip,pieces} of block.bands){
      // Longest unchanged contiguous run. A user-damaged barrier is always
      // drawn individually, even when it is on the other side of a valley.
      let first=0,best=0,length=0
      for(let j=0;j<pieces.length;j++){
        length=eligible(pieces[j],f)?length+1:0
        if(length>best){best=length;first=j+1-best}
      }
      strip.visible=best>1
      if(!strip.visible)continue
      const start=pieces[first].offset,last=pieces[first+best-1]
      strip.geometry.setDrawRange(start,last.offset+last.size-start)
      for(let j=first;j<first+best;j++){
        const src=pieces[j].mesh
        this.hidden.push(src)
        src.visible=false
      }
    }
  }
  end(){
    for(const mesh of this.hidden)mesh.visible=true
    this.hidden.length=0
    this.root.visible=false
  }
}
