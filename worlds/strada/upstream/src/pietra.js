// Four complementary exposed beds. These meshes share the existing rock
// shader. Each instance only needs an origin, its transform and two colours.
import * as T from 'three'
import {binary} from './asset.js'
import {CHUNK} from './route.js'
import {STRIDE} from './scatter.js'
import {stoneBounds,streamRange,uploadStone} from './stone-view.js'

export function parseBeds(buf,version,total){
  const read=new DataView(buf)
  if(read.getUint32(0)!==version)throw Error('Incorrect stone survey format')
  let start=4
  const list=[]
  for(let id=0;id<total;id++){
    const n=read.getUint32(start,true),count=read.getUint32(start+4,true)
    if(!n||n>65535||!count||count%3)throw Error('Missing mineral bed')
    const vertices=new Float32Array(buf,start+8,n*12)
    const index=new Uint16Array(buf,start+8+n*48,count)
    const group=new T.BufferGeometry()
    const block=new T.InterleavedBuffer(vertices,12)
    for(const [name,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6],['info',4,8]]){
      group.setAttribute(name,new T.InterleavedBufferAttribute(block,size,offset))
    }
    group.setIndex(new T.BufferAttribute(index,1))
    group.computeBoundingSphere()
    list.push(group)
    start+=8+n*48+count*2
  }
  if(start!==buf.byteLength)throw Error('Incomplete alpine archive')
  return list
}
export function parsePietra(buf){
  return parseBeds(buf,0x50494531,4)
}
export async function pietraData(){
  const resource=await binary('./models/pietra.bin')
  if(!resource.ok)throw Error('Missing exposed beds')
  return parsePietra(await resource.arrayBuffer())
}

// Select the patch once per survey station. All shader transitions finish
// before the CPU retires their slots. The pieces become smaller around a
// buried core so each face always grows out of the slope.
export class BankLayers{
  constructor(geos,material,{budgets,ranges,first,title,names,water=-1,stems=false}){
    Object.assign(this,{budgets,ranges,first,water,stems})
    this.hulls=geos.map(stoneBounds)
    this.streams=budgets.map(size=>({
      update:streamRange(),rows:new Uint32Array(size),previous:0,dirty:false
    }))
    this.root=new T.Group()
    this.root.name=title
    this.layers=geos.map((geo,id)=>{
      const mesh=new T.InstancedMesh(geo,material,budgets[id])
      mesh.name=title.split(' ')[0]+' • '+names[id]
      mesh.frustumCulled=false
      mesh.layers.set(3)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,new T.Color())
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
      mesh.count=0
      this.root.add(mesh)
      return mesh
    })
    this.spans=new WeakMap()
  }
  populate(nature,eye,fx,fz,aperture,around,cut=null){
    const {budgets,ranges,first:lower,water}=this
    const density=nature.density,sector=Math.floor(nature.last/CHUNK)
    for(let id=0;id<this.layers.length;id++){
      const stream=this.streams[id],mesh=this.layers[id]
      stream.previous=cut?.changed===false?mesh.count:0
      stream.dirty=false
      mesh.count=0
    }
    for(let i=sector-1;i<=sector+1;i++){
      const items=nature.landscape.get('grove',i)
      let span=this.spans.get(items)
      if(!span){
        let first=items.length,last=0
        for(let j=0;j<items.length;j+=STRIDE)if(items[j+19]>=lower&&items[j+19]<lower+ranges.length){
          first=Math.min(first,j)
          last=j+STRIDE
        }
        span={first,last,near:new Uint32Array(Math.max(0,last-first)/STRIDE),count:0}
        this.spans.set(items,span)
      }
      // Only rescan the complete chunk after crossing the spare band.
      // During a fast sweep, retain even the beds behind the previous lens.
      const pad=cut?cut.pad:7.13
      const slack=span.radius-pad
      if(span.density!==density||slack<0||(span.x-eye.x)**2+(span.z-eye.z)**2>slack*slack){
        span.count=0
        span.x=eye.x;span.z=eye.z
        span.radius=pad+12
        span.density=density
        for(let j=span.first;j<span.last;j+=STRIDE){
          const id=items[j+19]-lower
          if(id<0||id>=ranges.length)continue
          const reach=ranges[id]*density+items[j+3]*1.3+span.radius
          if((items[j+12]-eye.x)**2+(items[j+14]-eye.z)**2<=reach*reach)span.near[span.count++]=j
        }
      }
      for(let n=0;n<span.count;n++){
        const j=span.near[n],id=items[j+19]-lower
        const reach=ranges[id]*density+items[j+3]*1.3
        const dx=items[j+12]-eye.x,dz=items[j+14]-eye.z
        if(dx*dx+dz*dz>(reach+pad)**2)continue
        if(cut){
          if(!cut.visible(items,j,this.hulls[id],reach,this.stems))continue
        }else if(!around){
          const ahead=dx*fx+dz*fz
          if(ahead< -9||Math.abs(dx*fz-dz*fx)>Math.max(0,ahead)*aperture+11.5)continue
        }
        const mesh=this.layers[id],k=mesh.count
        if(k>=budgets[id])continue
        // A row's chunk and offset are stable until the next population
        // survey. Camera-only changes frequently leave whole beds intact.
        const stream=this.streams[id],key=3*j+(i-sector+1)
        mesh.count++
        if(k<stream.previous&&stream.rows[k]===key)continue
        stream.rows[k]=key
        stream.dirty=true
        const dst=mesh.instanceMatrix.array
        for(let r=0;r<16;r++)dst[k*16+r]=items[j+r]
        dst[k*16+3]=reach
        dst[k*16+7]=0
        dst[k*16+11]=id===water?1:0
        const color=mesh.instanceColor.array
        for(let r=0;r<3;r++)color[k*3+r]=items[j+16+r]
      }
    }
    for(let id=0;id<this.layers.length;id++){
      const mesh=this.layers[id],stream=this.streams[id]
      mesh.visible=mesh.count!==0
      if(mesh.count&&stream.dirty)uploadStone(mesh,stream.update)
    }
  }
}

export class Pietra extends BankLayers{
  constructor(geos,material){
    super(geos,material,{
      budgets:[116,60,264,94],ranges:[28,26,15,21],first:27,water:3,
      title:'Pietra • slope and scree',names:['Costa','Sasso','Scheggia','Trota']
    })
  }
}
