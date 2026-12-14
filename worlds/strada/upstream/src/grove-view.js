// An instanced submission normally visits every vertex of every tree in
// the packet, even behind the lens. Build a compact main-view stream while
// keeping the full, stable survey for skylight, shadows and the wet road.
// No change of topology, number of plant sites or distance thresholds.
import {DynamicDrawUsage,Frustum,InstancedMesh,InstancedBufferAttribute,Matrix4,Vector3} from 'three'

const {abs,min,max}=Math
const safeStep=2.3
const safeTurn=.054
const eyePad=safeStep+.12
// Reserve an extra pixel at the shortest supported resolution for jitter.
const turnPad=safeTurn+.009
function envelope(geometry,id){
  if(!geometry.boundingBox)geometry.computeBoundingBox()
  const src=geometry.boundingBox
  // During growth the geometry passes through its base. Props have
  // an extra 43 mm of motion at the end of each articulated spray.
  const wind=id>=5&&id<11?0:.051
  const x=min(0,src.min.x)-wind,y=min(0,src.min.y),z=min(0,src.min.z)-wind
  const w=max(0,src.max.x)+wind,h=max(0,src.max.y),l=max(0,src.max.z)+wind
  // Buried rocks translate down while shrinking about their centre.
  const low=id>=5&&id<11?min(y,-.98):y
  return {x:(x+w)*.5,y:(low+h)*.5,z:(z+l)*.5,w:(w-x)*.5,h:(h-low)*.5,l:(l-z)*.5}
}
function prepare(host,id){
  // The cheap eight-triangle skyline sprites use their original stream.
  if(id===17)return null
  const count=host.instanceMatrix.count
  const mesh=new InstancedMesh(host.geometry,host.material,1)
  mesh.instanceMatrix=new InstancedBufferAttribute(new Float32Array(count*16),16).setUsage(DynamicDrawUsage)
  mesh.instanceColor=new InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage)
  mesh.layers.mask=host.layers.mask
  mesh.name=host.name
  mesh.frustumCulled=mesh.visible=mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
  mesh.renderOrder=host.renderOrder
  mesh.count=0
  host.parent.add(mesh)
  return {mesh,host,id,box:envelope(host.geometry,id),old:new Uint16Array(count)}
}

function intersects(planes,eye,box,m,k){
  const x=m[k+12]+box.x*m[k]+box.y*m[k+4]+box.z*m[k+8]
  const y=m[k+13]+box.x*m[k+1]+box.y*m[k+5]+box.z*m[k+9]
  const z=m[k+14]+box.x*m[k+2]+box.y*m[k+6]+box.z*m[k+10]
  // Plane support of the oriented placement box. Measure rotation at the
  // tested centre and grow support by a conservative bound on box radius.
  const dx=abs(x-eye.x),dy=abs(y-eye.y),dz=abs(z-eye.z)
  const pad=eyePad+turnPad*(dx+dy+dz)
  for(let n=0;n<6;n++){
    const plane=planes[n],a=plane.normal.x,b=plane.normal.y,c=plane.normal.z
    const signed=a*x+b*y+c*z+plane.constant+pad
    if(signed>=0)continue
    const support=box.w*abs(a*m[k]+b*m[k+1]+c*m[k+2])+
      box.h*abs(a*m[k+4]+b*m[k+5]+c*m[k+6])+
      box.l*abs(a*m[k+8]+b*m[k+9]+c*m[k+10])
    if(signed+support>=0)continue
    const radius=box.w*(abs(m[k])+abs(m[k+1])+abs(m[k+2]))+
      box.h*(abs(m[k+4])+abs(m[k+5])+abs(m[k+6]))+
      box.l*(abs(m[k+8])+abs(m[k+9])+abs(m[k+10]))
    if(signed+support+turnPad*radius<0)return false
  }
  return true
}

function write(batch,view,eye,planes,changed){
  const {mesh,host,id,box,old}=batch
  const m=host.instanceMatrix.array
  const tree=id<5||id>=18&&id<23,stone=id>=5&&id<=10
  // The per-tree phase and the companion shader use the same end points.
  // Never cull an instance during its visible part of the dissolve.
  const range=tree?(id<5?view.limbs:view.crown):id===23?29*view.density:0
  let size=0
  for(let j=0;j<host.total;j++){
    const k=j<<4
    if(stone&&m[k+7]>.5)continue
    const dx=m[k+12]-eye.x,dz=m[k+14]-eye.z
    const cutoff=eyePad+(tree?range-m[k+3]*(id<5?.39:1):range||abs(m[k+3]))
    if(dx*dx+dz*dz>cutoff*cutoff)continue
    if(tree&&id>=18&&m[k+7]===1){
      // These structural meshes are fully replaced by their twig mesh
      // at this distance. Keep the entire complementary fade plus travel.
      const hidden=.706*view.limbs-.39*m[k+3]-eyePad
      if(hidden>0&&dx*dx+dz*dz<hidden*hidden)continue
    }
    if(!intersects(planes,eye,box,m,k))continue
    if(old[size]!==j){old[size]=j;changed=true}
    size++
  }
  if(!changed&&mesh.count===size)return
  mesh.count=size
  if(!size)return
  const dst=mesh.instanceMatrix.array,src=host.instanceColor.array,col=mesh.instanceColor.array
  for(let i=0;i<size;i++){
    const entry=old[i],a=entry<<4,b=i<<4
    for(let k=0;k<16;k++)dst[b+k]=m[a+k]
    col[i*3]=src[entry*3]
    col[i*3+1]=src[entry*3+1]
    col[i*3+2]=src[entry*3+2]
  }
  for(const field of [mesh.instanceMatrix,mesh.instanceColor]){
    field.clearUpdateRanges()
    field.addUpdateRange(0,field.itemSize*size)
    field.needsUpdate=true
  }
}

export class GroveView{
  constructor(sets,player){
    this.player=player
    this.streams=sets.map(prepare)
    this.eye=new Vector3()
    this.projection=new Matrix4()
    this.latest=new Frustum()
    this.previous=new Frustum()
    this.active=false
    this.enabled=true
  }
  moved(position){
    if(this.eye.distanceToSquared(position)>safeStep*safeStep)return true
    for(let n=0;n<6;n++){
      const before=this.previous.planes[n],after=this.latest.planes[n]
      if(before.normal.distanceToSquared(after.normal)>safeTurn*safeTurn||
        abs(before.distanceToPoint(this.eye)-after.distanceToPoint(this.eye))>safeStep)return true
    }
    return false
  }
  update(camera,view,rebuild,relief){
    const player=this.player?.value
    if(!this.enabled||!player||!camera?.projectionMatrix||!camera?.matrixWorldInverse){
      this.active=false
      return
    }
    this.latest.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    rebuild||=!this.active
    const moved=rebuild||this.moved(player)
    if(!moved&&!relief)return
    if(moved){
      this.previous.copy(this.latest)
      this.eye.copy(player)
    }
    for(const entry of this.streams)if(entry&&(moved||entry.id>=5&&entry.id<=10))
      write(entry,view,this.eye,this.previous.planes,rebuild)
    this.active=true
  }
  select(main){
    const visible=this.active&&main
    for(const pair of this.streams)if(pair){
      pair.mesh.visible=visible&&pair.mesh.count!==0
      if(visible)pair.host.visible=false
    }
  }
}
