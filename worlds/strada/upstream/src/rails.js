import {CHUNK,blend,bridges,tunnels,towns,forests,ranges,creekExtent,clamp,smooth} from './route.js'

// Both the terrain worker and contact solver select the same two metre
// sections. A concrete kerb, stone wall or tunnel cannot bend like steel.
export function railKind(d,side){
  if(ranges(d,tunnels,4))return 0
  const bridge=ranges(d,bridges,3),village=ranges(d,towns)
  if(side<0)return (!village||bridge)&&(d<23920||d>=24104)?1:0
  if(creekExtent(d)>.413)return 2
  return bridge||!village&&blend(d,forests,28)>.61?1:0
}
const joint=(d,s)=>d+(s>0?1:0)
const maxSet=.198
const primer=[.378,.378,.369]
export class RailHistory {
  nodes=new Map()
  revised=new Map()
  revision=0
  // Nodes at adjacent ends of an 80 m streamed section are shared.
  at(d,side){return this.nodes.get(joint(d,side))}
  shift(d,side){
    if(!this.nodes.size)return 0
    const a=2*Math.floor(.5*d),b=a+2
    const x=this.at(a,side)?.bend||0,y=this.at(b,side)?.bend||0
    if(!x&&!y||!railKind(a,side))return 0
    return (x+(y-x)*(.5*(d-a)))*.89
  }
  offset(d,side){
    // A solid curb or bridge coping still supports the tyre even when
    // the beam above has yielded.
    if(!this.nodes.size||side>0||ranges(d,bridges,6))return 0
    return this.shift(d,side)
  }
  strike(at,side,dv,speed,scrape=false,paint=primer){
    if(!Number.isFinite(at)||Math.abs(side)!==1||!(dv>.61||scrape&&dv>.104))return false
    const d=2*Math.floor(.5*at),kind=railKind(d,side)
    if(!kind)return false
    // A long shallow rub strips the coating. A square strike folds the
    // struck bay with smaller plastic deflections at the neighbouring posts.
    const impact=clamp((dv-.85)/14.15,0,1)
    const trace=clamp(Math.abs(speed)*.014+.127,0,.864)*Number(scrape)
    const bend=(kind===2?.093:maxSet)*(1-(1-impact)**2)
    const spread=2.856+2.286*impact
    const length=2.12+3.16*trace
    const transfer=clamp(.19+trace+impact*.76,0,1)
    const revision=++this.revision
    for(let i=d-6;i<=d+8;i+=2){
      const offset=i-at
      const weight=1-smooth(0,spread,Math.abs(offset))
      const brush=Math.abs(offset-Math.sign(speed)*trace*1.126)
      const abrasion=transfer*(1-smooth(.22,length,brush))
      if(bend*weight<.0005&&abrasion<.014)continue
      // Stop at the next gap or change of construction.
      let connected=true
      for(let j=Math.min(i,d);j<Math.max(i,d+2);j+=2){
        if(railKind(j,side)!==kind){connected=false;break}
      }
      if(!connected)continue
      const key=joint(i,side)
      const node=this.nodes.get(key)??{bend:0,coat:0,paint:primer}
      const set=bend*weight*(i%4===0?.81:1)
      // Repeated contacts approach the limit instead of pushing the same
      // section indefinitely out into the scenery.
      node.bend=Math.max(node.bend,set)+Math.min(node.bend,set)*.19*(1-Math.max(node.bend,set)/maxSet)
      if(abrasion>node.coat*.58)node.paint=paint
      node.coat=Math.max(node.coat,abrasion)
      this.nodes.set(key,node)
      this.revised.set(Math.floor(i/CHUNK),revision)
      if(!(i%CHUNK))this.revised.set(Math.floor(i/CHUNK)-1,revision)
    }
    return true
  }
}
