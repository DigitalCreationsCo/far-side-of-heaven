// Compact panels prepared by Blender. The front and the galvanized back
// have opposite winding, so even near a distant sun we draw only one face.
import {Vector3} from 'three'
import {roadPoint} from './route.js'
import {mountingHeight} from './sign-sites.js'
import {kits} from './sign-kits.js'

const point=new Vector3()
const compiled=new Map()
function read(name){
  if(compiled.has(name))return compiled.get(name)
  const {v,i,w,h}=kits[name]
  const vertices=[]
  for(let n=0;n<v.length;n+=4){
    const x=v[n]*.0001,y=v[n+1]*.0001,z=v[n+2]*.0001,k=v[n+3]
    vertices.push({x,y,z,k,u:.5+x/w,t:.5+y/h})
  }
  const main=[],detail=[]
  for(let n=0;n<i.length;n+=3){
    const a=vertices[i[n]]
    const high=a.k===0||a.k===3&&a.z<.007||name==='post'&&a.k===1
    ;(high?main:detail).push(i[n],i[n+1],i[n+2])
  }
  const geo={vertices,main,detail,w,h}
  compiled.set(name,geo)
  return geo
}
export function erect(batch,site){
  const {d,x,yaw,boards,h}=site
  const p=roadPoint(d,x)
  const co=Math.cos(yaw),si=Math.sin(yaw)
  const fine=batch.detail??=[]
  const add=(name,dx,dy,cell=0,length=1)=>{
    const {vertices,main,detail,w,h}=read(name)
    const start=batch.pos.length/3
    const u=cell%4*.25,v=.75-Math.floor(cell/4)*.25
    const sheets=Array.from({length:7},(_,k)=>[w,h,k])
    for(const a of vertices){
      const vx=dx+a.x
      // Only stretch the buried end of the tube, keeping its cap round.
      const y=name==='post'&&a.y<-.95?-length:a.y
      point.set(p.x+co*vx+si*a.z,p.y+dy+y,p.z+si*vx-co*a.z)
      batch.vertex(point,u+.001+a.u*.248,v+.001+a.t*.248,sheets[a.k])
    }
    for(let i=0;i<main.length;i++)batch.idx.push(main[i]+start)
    for(let i=0;i<detail.length;i++)fine.push(detail[i]+start)
  }
  for(const item of boards)add(item.kind,0,item.h,item.cell)
  const top=h+(boards[0].kind==='warning'?.185:.257)
  for(const dx of boards[0].kind==='direction'?[-.88,.88]:[0]){
    const base=mountingHeight(site,dx)
    add('post',dx,top,0,top-base+.178)
    add('base',dx,base)
  }
}
// Far signs keep the foil, stamped back and support. Toggle drawRange
// rather than swapping meshes, so the traffic and shadow passes share data.
export function finishKit(batch){
  const nearStart=batch.idx.length
  if(batch.detail)for(const v of batch.detail)batch.idx.push(v)
  const packet=batch.packet()
  if(packet)packet.far=nearStart
  return packet
}
