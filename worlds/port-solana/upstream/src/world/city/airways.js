// Directional elevated corridors. Each link tapers to the shared junction
// coordinate, so arbitrary transitions and interpolation are continuous.
const {min,max,hypot,sin,cos,floor}=Math
const clamp=x=>min(1,max(0,x))
const vector=(p,y,z)=>typeof p==='number'?[p,y,z]:p.x==null?p:[p.x,p.y,p.z]
export function airNetwork(city,edgePoint){
 const nodes=[],edges=[],beacons=[],tiers=[40,80,150,300],anchors=new Map()
 const sources=city.roads.edges
 const colors={40:0xb3f5e2,80:0x99deff,150:0xffdb98,300:0xd9c6ff}
 const specs=[[12,22,37],[16,37,52],[19,55,74],[24,80,94]]
 const key=(id,h)=>id*512+h
 function node(x,y,z,tier,kind,roadNode){
  const n={id:nodes.length,position:[x,y,z],x,y,z,altitude:y,tier,kind,roadNode,incoming:[],outgoing:[]}
  nodes.push(n);return n
 }
 function anchor(id,tier){
  const k=key(id,tier)
  if(!anchors.has(k)){
   const p=city.roads.nodes[id]
   anchors.set(k,node(p.x,tier,p.z,tier,'crossing',id))
  }
  return anchors.get(k)
 }
 function profile(e,points){
  e.points=points;e.lengths=[0]
  for(let i=1;i<points.length;i++){
   const [x,y,z]=points[i-1],[a,b,c]=points[i]
   e.lengths.push(e.lengths.at(-1)+hypot(a-x,b-y,c-z))
  }
  e.length=e.lengths.at(-1)
  e.direction=points[1].map((n,i)=>(n-points[0][i])/e.lengths[1])
 }
 function link(a,b,kind,points,roadId,spec,padId){
  const [width,speed,beaconSpacing]=spec
  const e={id:edges.length,from:a.id,to:b.id,tier:a.tier,altitude:a.y,endAltitude:b.y,width,speed,speedLimit:speed,
   beaconSpacing,kind,roadId,next:[],beaconIds:[],color:kind==='ramp'?0x9bf8de:colors[a.tier],reverseColor:0xff9553}
  if(padId!=null)e.padId=padId
  profile(e,points);edges.push(e)
  a.outgoing.push(e.id);b.incoming.push(e.id)
  return e
 }
 function position(e,d){
  let i=1
  while(i<e.points.length-1&&e.lengths[i]<d)i++
  const len=e.lengths[i]-e.lengths[i-1],a=e.points[i-1],b=e.points[i]
  const direction=b.map((u,k)=>(u-a[k])/len)
  return {point:a.map((val,k)=>val+direction[k]*(d-e.lengths[i-1])),direction}
 }
 const cells=new Map(),span=110
 function index(e){
  const touched=new Set()
  for(let i=1;i<e.points.length;i++){
   const [x,,z]=e.points[i-1],[X,,Z]=e.points[i]
   for(let r=floor(min(x,X)/span);r<=floor(max(x,X)/span);r++)for(let c=floor(min(z,Z)/span);c<=floor(max(z,Z)/span);c++){
    const id=r*128+c
    if(touched.has(id))continue
    if(!cells.has(id))cells.set(id,[])
    cells.get(id).push(e);touched.add(id)
   }
  }
 }
 function route(road,from,to,ramp=false){
  const [width,speed,spacing]=specs[tiers.indexOf(from.tier)]
  const reverse=from.roadNode!==road.from
  const L=road.length
  const d=[0,L,...road.lengths.slice(1,-1)]
  const steps=max(ramp?12:3,Math.ceil(L/70))
  for(let i=1;i<steps;i++)d.push(i*L/steps)
  d.sort((a,b)=>a-b)
  const points=[]
  for(const s of d){
   const t=s/L
   if(t===0){points.push(from.position);continue}
   if(t===1){points.push(to.position);continue}
   const off=(ramp?width*.63:width*.248)*min(1,s/23,(L-s)/23)
   const p=edgePoint(road,reverse?L-s:s,reverse?-off:off)
   const y=from.y+(to.y-from.y)*t*t*(3-2*t)
   if(hypot(p.x-points.at(-1)[0],p.z-points.at(-1)[2])>.035)points.push([p.x,y,p.z])
  }
  const e=link(from,to,ramp?'ramp':'corridor',points,road.id,[width,ramp?min(speed,38):speed,spacing])
  e.side=reverse?-1:1
  index(e)
  if(e.length<spacing*.54)return
  const count=max(1,Math.round(e.length/spacing))
  for(let j=0;j<count;j++){
   const t=(j+.5)/count,{point,direction}=position(e,t*e.length)
   e.beaconIds.push(beacons.length)
   beacons.push({id:beacons.length,edgeId:e.id,position:point,direction,t,width:width*.458,
    color:e.color,reverseColor:e.reverseColor})
  }
 }
 const trunk=e=>['avenue','causeway','highway'].includes(e.kind)
 const usable=e=>!e.levee&&e.kind!=='alley'&&e.kind!=='ramp'
 for(const h of tiers)for(const e of sources){
  if(h===40?!usable(e):!trunk(e))continue
  const a=anchor(e.from,h),b=anchor(e.to,h)
  route(e,a,b);route(e,b,a)
 }
 for(let i=0;i<3;i++){
  const low=tiers[i],high=tiers[i+1]
  for(const e of sources){
   if(!trunk(e)||e.length<(high-low)*2.25||e.length<145||e.kind==='avenue'&&e.id%3===2)continue
   const start=e.id%2===0?e.from:e.to,end=start===e.to?e.from:e.to
   const a=anchor(start,low),b=anchor(end,high)
   a.kind=b.kind='interchange'
   route(e,a,b,true);route(e,b,a,true)
  }
 }
 const through=edges.length
 // Landing queues are explicit side trips. Through traffic cannot
 // accidentally turn down a driveway while sampling edge.next.
 for(const e of edges){
  const options=nodes[e.to].outgoing
  e.next=options.filter(id=>edges[id].to!==e.from)
  if(!e.next.length)e.next=options.slice()
 }
 const throughNodes=nodes.length
 function buildQueue(pad,update=false){
  const {x,y,z,heading}=pad
  const tier=tiers.reduce((a,b)=>Math.abs(b-y-12)<Math.abs(a-y-12)?b:a,40)
  const lot=city.lots[pad.lotId]
  let a,b
  const street=lot&&sources[lot.front.edge]
  if(street){
   a=anchors.get(key(street.from,tier));b=anchors.get(key(street.to,tier))
  }
  if(!a||!b){
   let first=Infinity,second=Infinity
   for(let i=0;i<throughNodes;i++){
    const p=nodes[i]
    if(p.tier!==tier)continue
    const d=(x-p.x)**2+(z-p.z)**2
    if(d<first){second=first;b=a;first=d;a=p}
    else if(d<second){second=d;b=p}
   }
  }
  const approach=[x,y+max(11,pad.radius*1.5),z]
  pad.approach=approach
  const stop=update?nodes[pad.nodeId]:node(x,y,z,tier,'pad')
  Object.assign(stop,{position:pad.position,x,y,z,altitude:y,tier,padId:pad.id})
  pad.nodeId=stop.id
  const spec=[max(6,pad.radius*1.45),pad.kind==='private'?8:12,0]
  function queue(v,inbound){
   const [px,,pz]=pad.position,dx=sin(heading),dz=cos(heading)
   let q=[px+dx*pad.radius*1.85,max(approach[1]+4,(v.y+approach[1])*.5),pz+dz*pad.radius*1.85]
   const path=[v.position,q,approach,pad.position]
   if(!inbound)path.reverse()
   const start=inbound?v:stop,end=inbound?stop:v
   const property=inbound?'inbound':'outbound'
   if(!update){
    pad[property]=link(start,end,'queue',path,street?.id??null,spec,pad.id).id
   }else{
    const e=edges[pad[property]]
    for(const [list,id] of [[nodes[e.from].outgoing,e.id],[nodes[e.to].incoming,e.id]])list.splice(list.indexOf(id),1)
    start.outgoing.push(e.id);end.incoming.push(e.id)
    Object.assign(e,{from:start.id,to:end.id,tier,altitude:start.y,endAltitude:end.y,width:spec[0],color:colors[tier]})
    profile(e,path)
   }
  }
  queue(a,true);queue(b,false)
  edges[pad.inbound].next=[pad.outbound]
  edges[pad.outbound].next=b.outgoing.filter(id=>id<through)
 }
 for(const p of city.pads)buildQueue(p)
 city.attachPad=(id,opts)=>{
  const p=city.pads[id]
  if(!p)return null
  const [x,y,z]=vector(opts.position??opts)
  if(![x,y,z].every(Number.isFinite))return null
  Object.assign(p,{x,y,z,position:[x,y,z],heading:opts.heading??p.heading,radius:opts.radius??p.radius})
  buildQueue(p,true);city.refreshPad?.(p)
  return p
 }
 const seen=new Uint32Array(through)
 let stamp=0
 function nearestCorridor(pos,Y,Z){
  const [x,y,z]=vector(pos,Y,Z)
  if(![x,y,z].every(Number.isFinite))return null
  let best=Infinity,found,distanceAlong=0
  stamp=(stamp+1)>>>0
  if(!stamp){seen.fill(0);stamp=1}
  const X=floor(x/span),B=floor(z/span)
  function scan(i,j){
   const list=cells.get(i*128+j)
   if(!list)return
   for(const e of list){
    if(seen[e.id]===stamp)continue
    seen[e.id]=stamp
    if(e.kind!=='ramp'&&(e.tier-y)**2>best)continue
    for(let k=1;k<e.points.length;k++){
     const a=e.points[k-1],b=e.points[k],L=e.lengths[k]-e.lengths[k-1]
     const u=x-a[0],v=y-a[1],w=z-a[2],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
     const t=clamp((u*dx+v*dy+w*dz)/(L*L))
     const d=(u-t*dx)**2+(v-t*dy)**2+(w-t*dz)**2
     if(d<best){best=d;found=e;distanceAlong=e.lengths[k-1]+t*L}
    }
   }
  }
  if(Math.abs(X)>20||Math.abs(B)>20){
   for(const id of cells.keys()){const i=Math.round(id/128);scan(i,id-i*128)}
  }else{
   scan(X,B)
   for(let r=1;r<37&&(r-1)**2*span**2<=best;r++){
    for(let j=-r;j<=r;j++){scan(X+j,B-r);scan(X+j,B+r)}
    for(let k=1-r;k<r;k++){scan(X-r,B+k);scan(X+r,B+k)}
   }
  }
  if(!found)return null
  return {edge:found,corridor:found,t:distanceAlong/found.length,distance:Math.sqrt(best),...position(found,distanceAlong)}
 }
 city.airways={tiers,nodes,edges,beacons,nearestCorridor,through,pointAt:(e,t)=>position(typeof e==='number'?edges[e]:e,clamp(t)*(typeof e==='number'?edges[e]:e).length)}
 city.nearestCorridor=nearestCorridor
}
