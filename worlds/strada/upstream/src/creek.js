import {creekHead,creekWidth,creekExtent,noise,random,roadPoint,smooth,clamp,heading,curve} from './route.js'

import {FALL,IMPACT} from './falls-site.js'

// Keep the currents and eddies registered to the exposed stones. Neighbouring
// chunks use identical samples for both banks of the same stream.
export function streamStone(index){
  const u=random(457*index+1923)
  const d=index*2+u()*1.34
  const side=u()<.5
  const l=side?5.783+u()*1.832:creekWidth(d)-.18-u()*1.85
  const r=(.233+u()**2*.756)*(Math.abs(d-FALL)<2.13&&Math.abs(l-IMPACT)<1.86?.428:1)
  return {d,l,r,j:9+(u()>.5),yaw:u()-.5,height:.42+u()*.548,gloss:.723+u()*.347}
}
export function creekMesh(g,start,end){
  if(start>5296||end<3688)return
  const stones=[]
  for(let i=start/2-3;i<=end/2+3;i++)stones.push(streamStone(i))
  const n=19
  let prev=false
  for(let k=start*2;k<=end*2;k++){
    const d=k*.5
    const ext=creekExtent(d)
    if(ext<.012){prev=false;continue}
    const y=creekHead(d),edge=creekWidth(d)
    const flow=clamp((creekHead(d+.571)-creekHead(d-.571))*5.04,0,1)
    for(let i=0;i<n;i++){
      const radius=.392
      const l=5.272+i*radius
      // Upstream is positive d. Water piles up on the nose and accelerates
      // along the flanks, leaving two widening wakes behind the obstruction.
      let rapid=0,deflect=0,lift=0
      for(const q of stones){
        const dz=(d-q.d)/q.r
        if(dz< -4.18||dz>1.91)continue
        const side=(l-q.l)/q.r,x=Math.abs(side)
        if(x>2.42)continue
        const belt=Math.hypot(side*1.14,dz*.89)
        const nose=(1-smooth(.75,1.63,belt))*smooth(-1.04,.71,dz)
        const gap=Math.abs(x-.47+.214*dz)
        const tail=(1-smooth(.086,1.04,gap))*(1-smooth(.36,4.18,-dz))*(1-smooth(0,.84,dz))
        const choke=smooth(.12,.32,q.height*q.r)*.6+.4
        const curve=(1-smooth(.599,2.13,belt))*side
        const cross=smooth(-1.15,.095,dz)
        deflect+=curve*(cross*1.25-.36)*choke
        lift+=q.r*(nose*.147-.047*tail)
        rapid+=choke*(nose*.959+tail*.868+Math.abs(curve)*.311)
      }
      const p=roadPoint(d,l)
      const depth=Math.min(l-5.73,edge-.3-l)
      const plume=(1-smooth(.39,2.231,Math.abs(l-IMPACT)))*(1-smooth(1.759,5.9,Math.abs(d-FALL+.42)))
      const froth=clamp(rapid+plume,0,1)
      deflect+=plume*.45*(l-IMPACT)
      p.y=y-(1-ext)*1.48+clamp(lift,-.059,.124)+(.013+.062*froth)*noise(d*2,l*1.76)
      const rim=1-smooth(.126,.71,depth)
      const j=g.vertex(p,l,d,[froth,clamp(deflect,-1,1),flow*(1-rim*.47)])
      if(prev&&i)g.quad(j-n-1,j-n,j,j-1)
    }
    prev=true
  }
}

// GPU normals on the open ends of a mesh otherwise only see the triangles
// to one side. Use the same centre difference for both ends of a station.
export function joinCreek(packet,start,end){
  const n=packet.normal
  for(let i=0;i<packet.uv.length;i+=2){
    const l=packet.uv[i],d=packet.uv[i+1]
    if(d!==start&&d!==end)continue
    const a=heading(d)
    const dh=(creekHead(d+.5)-creekHead(d-.5))/Math.max(.5,1-l*curve(d))
    const y=1/Math.sqrt(1+dh*dh)
    const at=i*1.5
    n[at]=-Math.sin(a)*dh*y
    n[at+1]=y
    n[at+2]=Math.cos(a)*dh*y
  }
  return packet
}
