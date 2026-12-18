import * as T from 'three'
import { reflectionFloor, trackLevel } from './waterline'
import { yieldPage } from './startup'
import { stationOccluders } from './occluders'

type Span={box:T.Box3, start:number, end:number, backFacing:boolean}
type Stream={mesh:T.Mesh, box:T.Box3, spans:Span[]}
const frustum=new T.Frustum()
const clip=new T.Matrix4()
const crop=new T.Matrix4()

// Include head motion and both reflected eyes, below the platform.
const eyes=new T.Box3(new T.Vector3(-4,-3,-54),new T.Vector3(4,2,54))

// Test the corner of the eye box furthest along the triangle normal.
// A negative result means even that corner only sees the back of the face.
function facesAway(p:ArrayLike<number>,a:number,b:number,c:number){
  const x=p[a],y=p[a+1],z=p[a+2]
  const ux=p[b]-x,uy=p[b+1]-y,uz=p[b+2]-z
  const vx=p[c]-x,vy=p[c+1]-y,vz=p[c+2]-z
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
  return nx*((nx>0?eyes.max.x:eyes.min.x)-x)
       + ny*((ny>0?eyes.max.y:eyes.min.y)-y)
       + nz*((nz>0?eyes.max.z:eyes.min.z)-z)<-1e-7
}

// Keep one shared set of vertex buffers. Sort only the indices so the part of
// a long platform visible to a camera is a contiguous range in each strip.
function strips(mesh:T.Mesh):Stream[]{
  const g=mesh.geometry, material=mesh.material as T.MeshStandardMaterial
  const ix=g.index!, p=g.attributes.position.array
  const n=ix.count/3, rows=129, columns=10
  const solid=material.side===T.FrontSide && material.userData.finish==='paint'
  const source=ix.array
  const counts=new Uint32Array(columns*rows)
  const order=new Uint16Array(n)
  for(let i=0;i<n;i++){
    const a=source[i*3]*3,b=source[i*3+1]*3,c=source[i*3+2]*3
    const x=(p[a]+p[b]+p[c])/3
    const z0=Math.min(p[a+2],p[b+2],p[c+2])
    const z1=Math.max(p[a+2],p[b+2],p[c+2])
    // The last row stays in the initial shadow and probe draws.
    const row=solid && facesAway(p,a,b,c)?rows-1:Math.max(0,Math.min(rows-2,64-Math.floor((z0+z1)/8)))
    const below=Math.max(p[a+1],p[b+1],p[c+1])<trackLevel-.02
    // Separate long beams and cables so they don't enlarge a 4 m cell.
    let col=0
    if(n>=50000){
      col=x < -8.4 ? 1 : x < -4.25 ? 2 : x < 0 ? 3 : x < 4.25 ? 4 : x < 8.4 ? 5 : 6
      if(below && material.userData.finish==='paint')col=x<0?7:8
      if(z1-z0>9)col=9
    }
    order[i]=col*rows+row
    counts[order[i]]+=3
  }
  const sorted=source instanceof Uint16Array?new Uint16Array(source.length):new Uint32Array(source.length)
  const offsets=new Uint32Array(counts.length+1)
  for(let i=0;i<counts.length;i++)offsets[i+1]=offsets[i]+counts[i]
  const cursor=offsets.slice()
  for(let i=0;i<n;i++){
    const tag=order[i], pos=cursor[tag]
    sorted[pos]=source[3*i]
    sorted[pos+1]=source[3*i+1]
    sorted[pos+2]=source[3*i+2]
    cursor[tag]+=3
  }
  const index=new T.BufferAttribute(sorted,1)
  const parts:Stream[]=[]
  const v=new T.Vector3()
  for(let column=0;column<columns;column++){
    const first=column*rows
    if(offsets[first]===offsets[first+rows])continue
    const geometry=new T.BufferGeometry()
    geometry.attributes=g.attributes
    geometry.setIndex(index)
    const spans:Span[]=[]
    const bounds=new T.Box3()
    for(let id=first;id<first+rows;id++){
      if(!counts[id])continue
      const box=new T.Box3()
      const start=offsets[id],end=offsets[id+1]
      for(let i=start;i<end;i++)box.expandByPoint(v.fromArray(p,3*sorted[i]))
      // Include maximum displacement of wind-driven leaves and pondweed.
      if(material.userData.organic)box.expandByScalar(.07)
      bounds.union(box)
      spans.push({box,start,end,backFacing:id===first+rows-1})
    }
    geometry.boundingBox=bounds
    geometry.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    geometry.setDrawRange(offsets[first],offsets[first+rows]-offsets[first])
    const part=new T.Mesh(geometry,material)
    part.castShadow=mesh.castShadow
    part.receiveShadow=mesh.receiveShadow
    part.matrixAutoUpdate=false
    parts.push({mesh:part,box:bounds,spans})
  }
  return parts
}

function intersects(box:T.Box3){
  return box.max.y>=reflectionFloor.value && frustum.intersectsBox(box)
}

// Only the two fixed, world-space station models use these bounds. Moving
// trains, fish and falling leaves retain their own transforms and visibility.
export async function sectionStation(root:T.Group) {
  const occluders=stationOccluders(root)
  const streams:Stream[]=[]
  const paving:T.InstancedMesh[]=[]
  const caps=[10,6,4].map(sides=>{
    const g=new T.CylinderGeometry(.0105,.013,.0055,sides)
    // The bottom cap lies inside the tile.
    g.setDrawRange(0,g.groups[2].start)
    return g
  })
  for(const o of [...root.children]){
    if(!(o instanceof T.Mesh))continue
    if(o instanceof T.InstancedMesh){
      if(o.userData.studs){
        o.computeBoundingBox()
        paving.push(o)
      }
      continue
    }
    const g=o.geometry
    if(g.index && g.index.count>24000 && !o.material.transparent){
      root.remove(o)
      for(const part of strips(o)){
        root.add(part.mesh)
        streams.push(part)
      }
      if(g.index.count>180000)await yieldPage()
    }else{
      g.computeBoundingBox()
      const box=g.boundingBox!.clone()
      if((o.material as T.Material).userData.organic)box.expandByScalar(.07)
      streams.push({mesh:o,box,spans:[]})
    }
  }
  root.add(occluders)
  root.updateMatrixWorld(true)
  root.matrixWorldAutoUpdate=false
  root.traverse(o=>{if(o instanceof T.Mesh)o.matrixWorldAutoUpdate=false})
  for(const {mesh,box} of streams){
    const m=mesh.material as T.MeshStandardMaterial
    mesh.frustumCulled=false
    ;(mesh as unknown as {static:boolean}).static=true
    // Put nearby occluders in the depth buffer before distant cutout trees
    // and the many layers of windows and equipment behind the platform.
    if(m.transparent)continue
    if(box.min.x>8.3 || box.max.x< -8.3)mesh.renderOrder=3
    else if(m.userData.finish==='floor'||m.userData.finish==='edge')mesh.renderOrder=-3
    else if(m.userData.finish==='paint')mesh.renderOrder=box.max.y<-.5?1:-2
    else if(m.userData.organic)mesh.renderOrder=2
  }
  // Install *after* the static shadow map and the reflection probe have
  // been captured. Each mirror needs its own selection, including off-screen
  // surfaces that only become visible through the water.
  return (camera:T.Camera,target:T.RenderTarget|null)=>{
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Restrict only the culling frustum to the sampled part of each mirror.
    // Leave the projection, screen coordinates and LOD of reflected objects intact.
    if(target?.scissorTest){
      const {x,y,z:w,w:h}=target.scissor
      const {width,height}=target
      crop.set(width/w,0,0,(width-2*x-w)/w,
        0,height/h,0,(2*y+h-height)/h,
        0,0,1,0, 0,0,0,1)
      clip.premultiply(crop)
    }
    frustum.setFromProjectionMatrix(clip,T.WebGPUCoordinateSystem,camera.reversedDepth)
    const scale=camera.projectionMatrix.elements[5]*Math.max(1,(target?.height??1080)/1080)
    // The mirror cameras need their own floor clipping. Leave those draws
    // to the reflection materials and prime depth only in the main view.
    const mainView=reflectionFloor.value<-500
    occluders.visible=mainView
    for(const tile of paving){
      const box=tile.boundingBox!
      tile.visible=mainView && intersects(box)
      if(!tile.visible)continue
      const size=scale/box.distanceToPoint(camera.position)
      tile.geometry=caps[size>.23?0:size>.077?1:2]
    }
    const onPlatform=eyes.containsPoint(camera.position)
    for(const {mesh,box,spans} of streams){
      mesh.visible=intersects(box)
      if(!mesh.visible || !spans.length)continue
      let lo=0,hi=spans.length-1
      if(onPlatform && spans[hi].backFacing)hi--
      while(lo<=hi&&!intersects(spans[lo].box))lo++
      if(lo>hi){mesh.visible=false;continue}
      while(hi>lo&&!intersects(spans[hi].box))hi--
      mesh.geometry.setDrawRange(spans[lo].start,spans[hi].end-spans[lo].start)
    }
  }
}
