import {Vector3} from 'three'
import {bank,bridges,heading,RAIL,ranges,roadPoint,terrainHeight} from './route.js'
import {signAt} from './sign-sites.js'
import {roadHardware,metalTones} from './road-hardware.js'
import {drainAt,drainLane,studAt,buttonLane} from './road-detail.js'
import {railKind} from './rails.js'

const scratch=new Vector3()
const {cos,sin,abs}=Math
const tone=metalTones.map(t=>t.slice(0,3))

// Instances are stamped into the existing road and shadow buffers by the
// terrain worker. No separate objects or extra draw calls. Fine parts come
// after the base index range, allowing far sections to drop their rivets.
function stamp(b,name,d,l,side=1,direction=1,lift=0,flush=false){
  const {v,i:visible,d:details}=roadHardware[name]
  const origin=roadPoint(d,l,lift)
  const a=heading(d),cx=cos(a),cz=sin(a)
  const offset=b.pos.length/3,reverse=side*direction<0
  const detail=b.fittings??=[]
  // Narrow hardware fixed to the asphalt follows both facets of the
  // pavement. Computing dy from the actual mesh avoids floating covers.
  const forward=flush?.5*(roadPoint(d+2,l,lift,scratch).y-origin.y):0
  const back=flush?.5*(origin.y-roadPoint(d-2,l,lift,scratch).y):0
  const rise=flush?bank(d)-Math.sign(l)*.00117*(3.96+4.585):name==='terminal'?bank(d):0
  for(let n=0;n<v.length;n+=4){
    const x=v[n]*.0001*side,long=v[n+1]*.0001*direction,h=v[n+2]*.0001
    let mat=v[n+3]
    if(side<0&&(mat===7||mat===8))mat=15-mat
    const y=origin.y+h+rise*x+long*(long<0?back:forward)
    scratch.set(origin.x+cx*x+cz*long,y,origin.z+cz*x-cx*long)
    b.vertex(scratch,metalTones[mat][3],metalTones[mat][4],tone[mat])
  }
  // In the far silhouette use the actual lens triangles of cat's eyes.
  // Keep the terminal shoes on the W-beam where its section closes.
  const contour=b.contour
  const keep=name==='terminal'||name==='timber'||name==='bollard'
  // The left beam is mirrored. Reverse its triangles so both sides keep
  // consistent face normals even in a directional shadow pass.
  for(const indices of [visible,details]){
    const target=indices===visible?b.idx:detail
    for(let n=0;n<indices.length;n+=3){
      const i=offset+indices[n],j=offset+indices[n+(reverse?2:1)],k=offset+indices[n+(reverse?1:2)]
      target.push(i,j,k)
      if(contour&&(keep&&indices===visible||name==='cat'&&metalTones[v[indices[n]*4+3]][4]>.1))contour.push(i,j,k)
    }
  }
}
export function railEye(b,d,s){
  stamp(b,'cat',d,s*(RAIL+.061),s)
}
export function railEnds(b,d,s,kind){
  const end=(at,dir)=>{
    if(kind===1){
      stamp(b,'terminal',at,s*RAIL,s,dir)
      if(dir===1||at%4!==0)stamp(b,'brace',at,s*RAIL,s)
    }else{
      // The wooden end board faces the opening and surrounds the last
      // 48 mm of split timber. At a start it replaces the first post.
      stamp(b,'timber',at,4.675,1,-dir)
    }
  }
  if(railKind(d-2,s)!==kind)end(d,-1)
  const far=b.pos.length/3
  if(railKind(d+2,s)!==kind)end(d+2,1)
  return far
}

function bevelLevel(l){
  const x=abs(l)
  // Linear interpolation on the actual outer 625 mm asphalt strip.
  return -.00117*(3.96*3.96+(x-3.96)*(3.96+4.585))
}
export function vergeItems(b,d){
  if(drainAt(d))stamp(b,'drain',d,drainLane,1,1,bevelLevel(drainLane),true)
  if(studAt(d))for(const s of [-1,1]){
    stamp(b,'button',d,s*buttonLane,1,1,bevelLevel(buttonLane),true)
  }
  if(d%44||d>=23938||railKind(d,1)||railKind(d-2,1)||ranges(d,bridges,26))return
  // Keep the marker clear of the terminal curl and all sign brackets.
  for(const delta of [-2,0,2])if(signAt(d+delta)?.side>0)return
  const x=4.854
  const lo=terrainHeight(d,4.54),hi=terrainHeight(d,4.97)
  const h=lo+(hi-lo)*((x-4.54)/.43)-roadPoint(d,x,0,scratch).y
  stamp(b,'bollard',d,x,1,1,h)
}
export function finishWorks(b){
  const far=b.idx.length
  if(b.fittings)for(const i of b.fittings)b.idx.push(i)
  const packet=b.packet()
  if(packet){
    packet.far=far
    if(b.contour?.length&&b.contour.length<far)packet.contour=new packet.index.constructor(b.contour)
    if(b.rails){
      packet.rails=new Int32Array(b.rails)
      packet.endNodes=new Int32Array(b.endNodes)
    }
  }
  return packet
}
