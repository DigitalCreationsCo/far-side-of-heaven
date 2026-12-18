// Public-space overlay on the existing survey. Coordinates and parcel ids
// stay put, including the children which become the shared courtyard.
const {hypot,abs,min,max,atan2}=Math
const center=p=>[p.front.point[0]-p.front.dir[0]*p.depth/2,p.front.point[1]-p.front.dir[1]*p.depth/2]
const delta=(a,b)=>hypot(a[0]-b[0],a[1]-b[1])
function frontage(p,depth,y){
 const {point:[x,z],dir:[u,v]}=p.front
 return [x-u*depth,y,z-v*depth]
}
export function terraces(city,edgePoint){
 const blocks=city.superblocks=[],courts=city.courtyards=[],bridges=city.skyBridges=[],ways=city.greenways=[]
 const {edges}=city.roads,rows=new Map()
 const eligible=p=>!p.label&&p.padId==null&&['shop','apartment','parking','midrise','house'].includes(p.zoning)
 for(const l of city.lots){
  if(l.precinct!=='terraces'||l.label)continue
  for(const p of l.parcels){
   const key=p.front.edge*2+(p.front.side==='right'?1:0)
   if(!rows.has(key))rows.set(key,[])
   rows.get(key).push(p)
  }
 }
 const candidates=[]
 for(const [k,row] of rows){
  const e=edges[k>>1]
  if(e.elevated||e.kind==='alley')continue
  const [x,,z]=e.points[0]
  row.sort((a,b)=>delta(a.front.point,[x,z])-delta(b.front.point,[x,z]))
  let group=[]
  const submit=()=>{
   if(group.length<2||!group.every(eligible))return
   const w=group.reduce((s,p)=>s+p.frontage,0)
   if(w<30||min(...group.map(p=>p.depth))<18)return
   const priority=group.some(p=>p.zoning==='parking')?54:0
   candidates.push({e,group,rank:priority+w+(e.id*53+k*19)%41})
  }
  for(const p of row){
   const other=group.at(-1)
   if(!eligible(p)||other&&delta(p.front.point,other.front.point)>(p.frontage+other.frontage)*.5+2.98){submit();group=[]}
   if(eligible(p))group.push(p)
  }
  submit()
 }
 function garden(row,selected,e,kind){
  const points=selected.flatMap(p=>p.polygon.slice(0,2))
  const {point:[X,Z],dir:[u,v],side}=selected[0].front
  const values=points.map(([x,z])=>(x-X)*v-(z-Z)*u)
  const lo=min(...values)+.08,hi=max(...values)-.08,d=min(...selected.map(p=>p.depth))-.12
  const pt=(s,t)=>[X+v*s-u*t,Z-u*s-v*t]
  const [x,z]=pt((lo+hi)/2,d*.5)
  if(courts.some(p=>hypot(p.x-x,p.z-z)<(kind==='spring'?70:82)))return
  const block={id:blocks.length,edgeId:e.id,side,parcelIds:row.map(p=>p.parcelId),
   lotIds:[...new Set(row.map(p=>p.id))],courtyardIds:[courts.length]}
  blocks.push(block)
  for(const p of row)p.superblockId=block.id
  for(const p of selected){
   p.originalZoning=p.zoning;p.zoning='plaza';p.publicUse=kind
  }
  courts.push({id:courts.length,superblockId:block.id,parcelIds:selected.map(p=>p.parcelId),
   polygon:[pt(hi,0),pt(lo,0),pt(lo,d),pt(hi,d)],x,y:1.957,z,width:hi-lo,depth:d,heading:atan2(u,v),kind})
 }
 candidates.sort((a,b)=>b.rank-a.rank)
 for(const {e,group} of candidates){
  const n=group.length,i=group.findIndex(p=>p.zoning==='parking')
  const start=i>=0?i:n===2?e.id%2:Math.floor((n-1)/2)
  const span=n>=4&&group[start].frontage<14.8&&start+1<n-1?2:1
  garden(group,group.slice(start,start+span),e,['spring','orchard','forum','lagoon','orchard'][courts.length%5])
 }
 // Single-lot public parks complement larger blocks in sparse corners.
 city.pocketParks=[]
 for(const row of rows.values())for(const p of row){
  if(p.zoning!=='parking'||p.superblockId!=null||p.padId!=null)continue
  const [x,z]=center(p)
  if(courts.some(q=>hypot(q.x-x,q.z-z)<91))continue
  const e=edges[p.front.edge],near=row.filter(q=>eligible(q)&&q.superblockId==null)
  if(near.length>1)garden(near,[p],e,'spring')
  else{
   p.originalZoning=p.zoning;p.zoning='park';p.publicUse='orchard'
   city.pocketParks.push({parcelId:p.parcelId,x,y:1.957,z,width:p.frontage,depth:p.depth,heading:atan2(...p.front.dir),kind:'orchard'})
  }
 }
 const diagonals=new Set()
 for(const [name,head,tail,level,width] of [['Avenida Naranja',1,1,18.31,9.7],['Alameda Ave',0,0,18.31,8.1]]){
  const legs=edges.filter(e=>e.name===name&&e.precinct==='terraces').slice(head,tail?-tail:undefined)
  const points=[],edgeIds=[],anchors=[]
  for(const e of legs){
   diagonals.add(e.id);edgeIds.push(e.id)
   for(let j=points.length?1:0;j<e.points.length;j++){
    const [x,,z]=e.points[j];points.push([x,level,z])
   }
   const p=edgePoint(e,e.length*.5)
   anchors.push({x:p.x,y:level,z:p.z,heading:atan2(p.dx,p.dz),edgeId:e.id})
  }
  if(points.length>1)ways.push({id:ways.length,name,width,points,edgeIds,anchors})
 }
 // The Calle Marisol interchange reserves the north curb for the
 // observer mast and the opposite side for a two-seat waiting area.
 const marisol=edges[286]
 marisol.podInterchange=true
 const choices=[]
 for(const e of edges){
  if(e.elevated||e.kind==='service'||e.kind==='alley')continue
  const left=rows.get(e.id*2),right=rows.get(e.id*2+1)
  if(!left||!right)continue
  for(const a of left)for(const b of right){
   if(![a,b].every(p=>['shop','apartment','midrise'].includes(p.zoning)&&p.frontage>9.1&&!p.label))continue
   const dist=delta(a.front.point,b.front.point)
   const [u,v]=a.front.dir
   const skew=abs((a.front.point[0]-b.front.point[0])*v-(a.front.point[1]-b.front.point[1])*u)
   if(skew>20||dist>40)continue
   const interchange=e.podInterchange&&a.front.point[0]>-401&&b.front.point[0]>-401
   choices.push({e,a,b,rank:(interchange?1000:0)+(diagonals.has(e.id)?76:0)+(e.kind==='avenue'?17:0)+min(a.frontage,b.frontage)+min(9,skew)+e.id*37%39})
  }
 }
 const reserved=(x,z)=>bridges.some(q=>hypot(q.x-x,q.z-z)<70)
 for(const {e,a,b} of choices.sort((u,v)=>v.rank-u.rank)){
  const x=(a.front.point[0]+b.front.point[0])*.5,z=(a.front.point[1]+b.front.point[1])*.5
  if(reserved(x,z))continue
  const high=e.id%4!==1||e.kind==='avenue',y=high?10.69:6.88
  const end=p=>frontage(p,(p.use==='shopfront'?p.setbacks.front:p.use==='garden_apartment'?1.85:3.5)+(high?2.94:.94),y)
  const link={id:bridges.length,a:end(a),b:end(b),width:min(7.9,a.frontage*.66,b.frontage*.66),edgeId:e.id,
   parcelIds:[a.parcelId,b.parcelId],x,y,z}
  bridges.push(link)
  for(const p of [a,b])(p.skyBridgeIds??=[]).push(link.id)
 }
 // Keep trunks and branches clear of the new footpaths, including the
 // deck pads which widen independently from their middle span.
 const inSpan=(x,z,q)=>{
  const [a,,b]=q.a,[c,,d]=q.b,u=c-a,v=d-b
  const t=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)))
  return (x-a-u*t)**2+(z-b-v*t)**2<(q.width*.54+1.63)**2
 }
 const clear=t=>t.x>15||t.x< -688||t.z>138||t.z< -773||
  !bridges.some(q=>abs(t.x-q.x)<32&&abs(t.z-q.z)<32&&inSpan(t.x,t.z,q))&&
  !courts.some(q=>abs(t.x-q.x)<30&&abs(t.z-q.z)<30&&q.polygon.every(([x,z],i)=>{
   const [X,Z]=q.polygon[(i+1)%4];return (X-x)*(t.z-z)>(Z-z)*(t.x-x)
  }))
 city.treeSlots=city.treeSlots.filter(clear)
 for(const e of edges)if(rows.has(e.id*2)||rows.has(e.id*2+1))e.trees=e.trees.filter(clear)
 city.podStops=[];city.chargingDocks=[];city.deliveryPads=[];city.skyGardens=[]
}
