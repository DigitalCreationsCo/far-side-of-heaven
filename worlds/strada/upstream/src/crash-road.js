import {Vector3} from 'three'
import {bank,bridges,clamp,curve,grade,heading,ranges,roadPoint,smooth,terrainHeight,tunnels} from './route.js'
import {railKind} from './rails.js'

const {abs,cos,sin,sqrt,min,max,sign,round}=Math
const center=new Vector3()
const crown=.00117
// Metres from the same surveys as art/tunnels.py and art/bridges.py.
const vaultRises=[4.68,4.93,4.45,4.99,4.76,4.91,4.87,4.59,4.79,4.51]
const decks=[7.94,6.59,6.74,7.59,6.85,6.63,6.39,6.87,8.34,6.76,7.83]
const parapets=[.954,.427,.31,.427,.31,.427,.31,.31,.954,.427,.954]
const boreWidth=5.52,spring=2.92

// Solve the horizontal arc projection first. A vertical drop must not move
// a contact uphill. The arc table stores metres travelled, not horizontal
// metres, and a point off centre follows a tighter or wider turn.
export class Ground {
  constructor(){
    this.origin=new Vector3();this.east=new Vector3();this.north=new Vector3();this.up=new Vector3()
    this.wall=new Vector3()
  }
  locate(pos,d,lastL=0){
    let s,c,l,k,slope
    for(let i=0;i<3;i++){
      roadPoint(d,0,0,center)
      const theta=heading(d),x=pos.x-center.x,z=pos.z-center.z
      c=cos(theta);s=sin(theta)
      l=c*x+s*z
      const error=s*x-c*z
      slope=grade(d)
      k=max(.72,sqrt(1-slope*slope)-l*curve(d))
      if(abs(error)<.00015||i===2)break
      d+=error/k
    }
    const tilt=bank(d),y=center.y+tilt*l,x=abs(l)
    this.y=pos.y-y // height above the banked datum used in the artist files
    this.l=l;this.d=d
    this.wall.set(c,0,s)
    let top=y-crown*l*l
    let across=tilt-2*crown*l
    let along=slope+l*(bank(d+.5)-bank(d-.5))
    this.road=true
    this.drop=false
    this.kerb=0
    this.beam=0
    this.deck=0
    this.vault=0
    const nearVerge=max(x,abs(lastL))>4.04
    if(nearVerge||this.y>spring-.38){
      const bore=ranges(d,tunnels,4)
      if(bore){
        const edge=min(d-bore[0],bore[1]-d)
        if(edge>=0)this.vault=vaultRises[tunnels.indexOf(bore)]
        this.kerb=.257+min(0,edge)*.25*(.257-(l>0?.124:.023))
      }
      if(nearVerge&&!bore){
        const span=ranges(d,bridges,24)
        if(span){
          const index=bridges.indexOf(span)
          const gap=min(d-span[0],span[1]-d)
          this.deck=4.974+(decks[index]-4.974)*smooth(-24,-4,gap)
          this.coping=max(5.192,this.deck-parapets[index])
          this.stone=parapets[index]===.427
        }
        if(l>0||span)this.kerb=.124
        const kind=railKind(2*Math.floor(d/2),l>0?1:-1)
        if(kind)this.beam=kind===2?4.605:4.671
      }
      if(x>4.35&&this.kerb&&(bore||this.deck||x<4.625)){
        this.road=false
        if(this.deck&&x>this.deck){
          this.drop=true // no imaginary road extending out over a viaduct
        }else{
          const pitch=bore?.012:this.deck?.013:.067
          top=y+this.kerb+min(.053,pitch*(x-4.35))
          across=tilt+sign(l)*pitch
        }
      }else if(x>4.585){
        this.road=false
        top=terrainHeight(d,l)
        // Sloped rock, gravel, forest floor and snow beyond the kerb.
        // Query their gradient only for low, outboard fragments.
        if(pos.y-top<.41){
          across=(terrainHeight(d,l+.1)-terrainHeight(d,l-.1))*5
          along=(terrainHeight(d+.12,l)-terrainHeight(d-.12,l))/.24
        }
      }
    }
    this.origin.set(pos.x,top,pos.z)
    this.east.set(c,across,s).normalize()
    this.north.set(s,along/k,-c)
    this.up.crossVectors(this.east,this.north).normalize()
    this.north.crossVectors(this.up,this.east)
    return this.h=(pos.y-top)*this.up.y
  }
  fill(a,i,width,length,light,alpha){
    this.origin.toArray(a,i);a[i+1]+=light>0?.035:.008;a[i+3]=width
    this.east.toArray(a,i+4);a[i+7]=length
    this.north.toArray(a,i+8);a[i+11]=this.l
    a[i+12]=light;a[i+13]=alpha
    return i+14
  }
}

const normal=new Vector3()

// Return to the side of the beam where the trajectory started. Height is
// interpolated at the crossing so hot chips can pass over *or under* the
// corrugated rail. A fresh emitter is always on the traffic side.
function beam(p,lastL,lastY,width,lo,hi,elastic,fresh=false){
  const g=p.ground,side=sign(g.l),x=abs(g.l),from=side*lastL,r=p.radiusHit
  if(fresh&&x>width+1.07)return false
  const forward=fresh||from<=width
  if(forward?x+r<=width:x-r>=width)return false
  const travel=x-from
  const surface=width+(forward?-r:r)
  const fraction=abs(travel)>.0001?clamp((surface-from)/travel,0,1):1
  const height=lastY+(g.y-lastY)*fraction
  if(height<lo-r||height>hi+r)return false
  normal.copy(g.wall).multiplyScalar(forward?-side:side)
  const vn=normal.dot(p.v)
  const push=abs(surface-x)
  p.p.addScaledVector(normal,.001+push*(vn<0&&!fresh?1+elastic:1))
  if(vn<0){
    if(!fresh&&elastic>.22&&vn< -1.6)p.glance?.(normal,-vn,p.p,r)
    p.v.addScaledVector(normal,-vn).multiplyScalar(.879).addScaledVector(normal,-elastic*vn)
    p.trail=0
    if(p.q)p.spin*=-.69
  }
  g.locate(p.p,g.d)
  return true
}

export function verge(p,lastL,lastY,fresh=false){
  const g=p.ground
  const x=abs(g.l),r=p.radiusHit
  if(g.vault&&(x+r>boreWidth||g.y+r>spring)){
    // Elliptical roof above the vertical spring line. Use its inward
    // gradient for the bounce instead of a horizontal ceiling.
    const u=g.l/boreWidth,v=max(0,g.y-spring)/g.vault
    const f=sqrt(u*u+v*v)
    if(f>.91){
      normal.copy(g.wall).multiplyScalar(-u/boreWidth)
      normal.y=-v/g.vault
      const len=normal.length()
      const penetration=(f-1)*f/len+r
      if(penetration>0){
        normal.divideScalar(len)
        p.p.addScaledVector(normal,penetration+.002)
        const vn=p.v.dot(normal)
        if(vn<0){
          if(!fresh&&vn< -1.6)p.glance?.(normal,-vn,p.p,r)
          p.v.addScaledVector(normal,-1.34*vn)
          p.trail=0
          if(p.q)p.spin*=-.67
        }
        g.locate(p.p,g.d)
      }
    }
  }
  if(x+r<=4.35&&abs(lastL)+r<4.35)return
  if(g.kerb&&(fresh||abs(lastL)<=4.35)&&beam(p,lastL,lastY,4.35,-1,g.kerb,.23,fresh))return
  if(g.beam){
    const wood=g.beam<4.62
    const post=abs(g.d-round(g.d*.25)*4)<(wood?.079:.052)+r
    const displacement=g.rails?.shift(g.d,sign(g.l))??0
    const down=displacement*.274
    if(beam(p,lastL,lastY,g.beam+displacement,(post?-.1:wood?.381:.451)-down,(wood?.533:.806)-down,wood?.211:.449,fresh))return
  }
  if(g.deck&&g.coping<g.deck){
    beam(p,lastL,lastY,g.coping,g.stone?.12:1.13,g.stone?.576:1.223,.272,fresh)
  }
}
