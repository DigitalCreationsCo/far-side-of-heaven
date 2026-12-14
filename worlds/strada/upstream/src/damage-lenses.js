// Glass and light guides are separate surfaces on the indexed coachwork.
// Only the cover, its optical cells and running guide may come away. Never
// take shell metal, the underlying reflector, a plate or an active wing.
const {abs,min,sqrt,sin}=Math
const tables=new WeakMap()

// Each slot gets a span in a single transferable list of triangle offsets.
// Like the mount survey this is calculated once at load, in the worker.
export function lensFaces({idx,ids,rest}){
  const groups=Array.from({length:8},()=>[])
  let count=9
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],finish=ids[2*a]
    if(finish!==1&&(finish<7||finish>10))continue
    const b=idx[i+1],c=idx[i+2]
    if(finish!==ids[2*b]||finish!==ids[2*c])continue
    const z=(rest[3*a+2]+rest[3*b+2]+rest[3*c+2])/3
    if(abs(z)<1.38||z>0&&finish===1)continue
    const x=(rest[3*a]+rest[3*b]+rest[3*c])/3
    if(abs(x)<.245)continue
    const y=(rest[3*a+1]+rest[3*b+1]+rest[3*c+1])/3
    if(y>.932)continue
    const slot=(z<0?y<.53?6:0:2)+(x>0?1:0)
    groups[slot].push(i)
    count++
  }
  const spans=new Uint32Array(count)
  let next=9
  for(let i=0;i<8;i++){
    spans[i]=next
    spans.set(groups[i],next)
    next+=groups[i].length
  }
  spans[8]=next
  return spans
}
export function prepareLenses(source,spans){
  const found=tables.get(source.rest)
  if(found&&found.idx===source.idx&&found.ids===source.ids)return found.spans
  spans??=lensFaces(source)
  tables.set(source.rest,{idx:source.idx,ids:source.ids,spans})
  return spans
}

// An electrical outage alone leaves the lens in place. A direct, harder
// strike opens a small hole, then tears away the surrounding light guide.
// The detached area and its mass centre seed just the missing fragments.
function shear(geometry,source,slot,scar,hard){
  const {rest,idx}=source
  const spans=prepareLenses(source)
  const {index}=geometry
  const data=index.array,pos=geometry.attributes.position.array
  const r=(hard?.155:.072)*(slot>5?.621:slot<2?1:.935)
  let x=0,y=0,z=0,area=0
  for(let p=spans[slot];p<spans[slot+1];p++){
    const i=spans[p]
    if(data[i]===data[i+1])continue
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
    const dx=(rest[a]+rest[b]+rest[c])/3-scar.x
    const dy=(rest[a+1]+rest[b+1]+rest[c+1])/3-scar.y
    const dz=(rest[a+2]+rest[b+2]+rest[c+2])/3-scar.z
    // A continuous, irregular fracture boundary follows the curved lens.
    const d2=dx*dx+dy*dy*1.41+dz*dz*.79
    if(d2>r*r*1.24||d2>r*r*(1+.233*sin(83*dx+57*dz-64*dy)))continue
    const ax=rest[b]-rest[a],ay=rest[b+1]-rest[a+1],az=rest[b+2]-rest[a+2]
    const bx=rest[c]-rest[a],by=rest[c+1]-rest[a+1],bz=rest[c+2]-rest[a+2]
    const mass=.5*sqrt((ay*bz-az*by)**2+(az*bx-ax*bz)**2+(ax*by-ay*bx)**2)
    if(mass<1e-10||mass>.012)continue
    x+=mass*(pos[a]+pos[b]+pos[c])/3
    y+=mass*(pos[a+1]+pos[b+1]+pos[c+1])/3
    z+=mass*(pos[a+2]+pos[b+2]+pos[c+2])/3
    area+=mass
    data[i+1]=data[i+2]=data[i]
  }
  if(!area)return null
  return {x:x/area,y:y/area,z:z/area,area:min(.048,area),slot}
}

export class LensDamage{
  constructor(geometry,source){
    this.geometry=geometry
    this.source=source
    this.open=this.shattered=0
  }
  strike(f,lamps){
    if(f.load<5.4||abs(f.pz)<.84||!lamps.active)return null
    const hard=f.load>12.3&&f.shear<.76
    let debris=null
    for(let i=0;i<8;i++){
      const mask=1<<i
      if(i===4||i===5||(mask&(hard?this.shattered:this.open)))continue
      const lens=lamps.scars[i]
      if(lens.w<.844||lens.z*f.pz<0||lens.x*f.px<-.061)continue
      if(abs(lens.x-f.px)>.917||abs(lens.z-f.pz)>1.216)continue
      const piece=shear(this.geometry,this.source,i,lens,hard)
      if(!piece)continue
      this.open|=mask
      if(hard)this.shattered|=mask
      if(!debris)debris=[]
      debris.push(piece)
    }
    if(debris)this.geometry.index.needsUpdate=true
    return debris
  }
  repair(alreadyRestored=false){
    if(this.open&&!alreadyRestored){
      const index=this.geometry.index
      index.array.set(this.source.idx)
      index.needsUpdate=true
    }
    this.open=this.shattered=0
  }
}
