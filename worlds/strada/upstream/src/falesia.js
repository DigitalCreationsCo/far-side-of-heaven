// Passo • Falesia
// A per-instance exchange of the existing boulders for their sculpted
// shape keys. The mesh is already at its exact rest position at the switch.
// The same coarse mesh still carries the roots, contact survey and shadows.
import * as T from 'three'
import {binary} from './asset.js'
import {stoneBounds,streamRange,uploadStone} from './stone-view.js'

export function parseFalesia(buf){
  const read=new DataView(buf)
  if(read.getUint32(0)!==0x46414c31)throw Error('Incorrect cliff relief format')
  let start=4
  const list=[]
  for(let id=0;id<6;id++){
    const n=read.getUint32(start,true),count=read.getUint32(start+4,true)
    if(!n||n>65535||!count||count%3)throw Error('Missing outcrop patches')
    const vertices=new Float32Array(buf,start+8,n*16)
    const index=new Uint16Array(buf,start+8+n*64,count)
    const group=new T.BufferGeometry()
    const block=new T.InterleavedBuffer(vertices,16)
    for(const [name,size,offset] of [
      ['position',3,0],['normal',3,3],['uv',2,6],
      ['erosion',3,8],['reliefNormal',3,11],['quartz',2,14]
    ])group.setAttribute(name,new T.InterleavedBufferAttribute(block,size,offset))
    group.setIndex(new T.BufferAttribute(index,1))
    group.computeBoundingSphere()
    group.boundingSphere.radius+=.18
    list.push(group)
    start+=8+n*64+count*2
  }
  if(start!==buf.byteLength)throw Error('Incomplete alpine archive')
  return list
}
export async function falesiaData(){
  const resource=await binary('./models/falesia.bin')
  if(!resource.ok)throw Error('Missing Falesia geometry')
  return parseFalesia(await resource.arrayBuffer())
}

// The coarse, far and mirror passes share the existing boulders. Keep
// their original survey order. An unused slot in a 3x4 transform marks
// each close replacement for the main camera only.
export class Falesia{
  constructor(geos,material,depth){
    this.occluders=[]
    this.hulls=geos.map(stoneBounds)
    this.updates=geos.map(streamRange)
    this.dirtyMask=0
    this.root=new T.Group()
    this.root.name='Falesia • near outcrops'
    this.layers=geos.map((geo,id)=>{
      const mesh=new T.InstancedMesh(geo,material,id<4?47:168)
      mesh.name='Falesia • '+['Naso','Gola','Corno','Muro','Ciottolo','Macigno'][id]
      mesh.frustumCulled=false
      mesh.layers.set(3)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,new T.Color())
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
      mesh.count=0
      this.root.add(mesh)
      if(depth){
        // Reuse the same matrices, erosion weights and position shader.
        // Overlapping blocks must agree down to the last depth bit.
        const z=new T.InstancedMesh(geo,depth,1)
        z.name='Crag depth'
        z.layers.set(9);z.renderOrder=-4
        z.instanceMatrix=mesh.instanceMatrix;z.instanceColor=mesh.instanceColor
        z.frustumCulled=false;z.visible=false
        z.count=0
        this.occluders[id]=z
        this.root.add(z)
      }
      return mesh
    })
  }
  populate(nature,eye,fx,fz,aperture,around,cut=null){
    // Use the stone centre rather than a vertex distance. Otherwise a
    // large slab can change topology across its silhouette.
    const density=nature.density
    const refresh=!cut||cut.changed!==false
    this.dirtyMask=0
    for(let id=0;id<6;id++){
      const host=nature.sets[id+5],mesh=this.layers[id]
      const src=host.instanceMatrix.array,dst=mesh.instanceMatrix.array
      const colors=host.instanceColor.array
      const small=id>=4
      const range=(small?11.2:19.2)*density
      const r2=(range+(cut?cut.pad:7.13))**2
      // Nature puts all guides inside the much larger mirror range
      // first. The remaining guides cannot reach the replacement band.
      const total=small?host.count:host.short??host.count
      let drawn=0,dirty=refresh
      for(let j=0;j<total;j++){
        const i=j*16
        const dx=src[i+12]-eye.x,dz=src[i+14]-eye.z
        let include=dx*dx+dz*dz<=r2&&drawn<mesh.instanceMatrix.count
        if(include&&cut)include=cut.visible(src,i,this.hulls[id])
        else if(include&&!around){
          const ahead=dx*fx+dz*fz
          include=ahead>=(small?-10:-15)&&Math.abs(dx*fz-dz*fx)<=Math.max(0,ahead)*aperture+(small?13:18)
        }
        // Until the full survey changes, an identical replacement prefix
        // is already resident on the GPU. Only a changed flag can move it.
        const mark=include?1:0
        if(src[i+7]!==mark){
          src[i+7]=mark
          dirty=true
          this.dirtyMask|=1<<id
        }
        if(!include)continue
        if(dirty){
          const k=drawn*16
          for(let l=0;l<16;l++)dst[k+l]=src[i+l]
          for(let l=0;l<3;l++)mesh.instanceColor.array[drawn*3+l]=colors[j*3+l]
          dst[k+7]=range
        }
        drawn++
      }
      mesh.visible=drawn>0
      mesh.count=drawn
      const z=this.occluders[id]
      if(z){z.visible=drawn>0;z.count=drawn}
      if(drawn&&dirty)uploadStone(mesh,this.updates[id])
    }
  }
}

export const cragVertex=/*glsl*/`
  invariant gl_Position;
  uniform vec3 playerPos;
  attribute vec3 erosion,reliefNormal;
  attribute vec2 quartz;
  varying vec3 P,N,Vcolor;
  varying vec2 coord;
  varying vec4 vMode;
  varying float keep;
  void main(){
    mat3 m=mat3(instanceMatrix);
    vec3 anchor=instanceMatrix[3].xyz;
    float reach=instanceMatrix[1].w;
    float range=length(playerPos.xz-anchor.xz);
    float t=1.-smoothstep(reach*.56,reach,range);
    vec3 local=position+erosion*t;
    vec3 scale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    vec3 a=m*(normal/scale);
    vec3 b=m*(reliefNormal/scale);
    N=normalize(mix(a,b,t));
    vMode=vec4(3.,mix(uv,quartz,t),.5+.5*local.y);
    coord=vec2(0.);
    keep=t;
    Vcolor=instanceColor;
    P=m*local+anchor;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(P-cameraPosition),1.);
  }
`
