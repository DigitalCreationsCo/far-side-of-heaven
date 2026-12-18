// Fit orthogonal plots to angular and curving streets. A frontage casts a
// strip inward. Clip every neighboring footprint against the strip and take
// the first obstruction. This keeps the building API rectangular even on a
// crescent and reserves the full right of way for roads, sidings and water.
const {floor,min,max,abs,hypot}=Math
export function parcels({nodes,edges,lots,rail,water,lot,edgePoint,random,pick}){
 const bins=new Map()
 function cells(x,z,X,Z,visit){
  for(let i=floor(x/90);i<=floor(X/90);i++)for(let j=floor(z/90);j<=floor(Z/90);j++)visit(i*100+j)
 }
 function block(poly,id=-1){
  const shape={poly,id,stamp:0}
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1])
  cells(min(...xs),min(...zs),max(...xs),max(...zs),k=>{
   if(!bins.has(k))bins.set(k,[])
   bins.get(k).push(shape)
  })
 }
 function reserve(a,b,r,spare,id){
  const L=hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/L,dz=(b[1]-a[1])/L
  const point=(d,s)=>[a[0]+dx*d-dz*s,a[1]+dz*d+dx*s]
  block([point(-spare,r),point(L+spare,r),point(L+spare,-r),point(-spare,-r)],id)
 }
 for(const e of edges)for(let i=1;i<e.points.length;i++){
  const [x,,z]=e.points[i-1],[X,,Z]=e.points[i]
  const r=e.width*.5+e.sidewalk.left
  reserve([x,z],[X,Z],r+.24,min(r,1.5),e.id)
 }
 for(const n of nodes)if(n.links.length===1)reserve([n.x-12,n.z],[n.x+12,n.z],12,0)
 for(const line of rail)for(let i=1;i<line.length;i++)reserve(line[i-1],line[i],3.1,1)
 for(const c of water.canals)block(c)
 block([[474,-258],[550,-258],[550,57],[474,57]])
 block([[539,-770],[552,-770],[552,1310],[539,1310]])
 for(const l of lots)block(l.polygon)
 let stamp=0
 function clearance(x,z,dx,dz,w,depth,edgeId){
  stamp++
  const X=x-dz*depth,Z=z+dx*depth
  cells(min(x,X)-w,min(z,Z)-w,max(x,X)+w,max(z,Z)+w,k=>{
   for(const q of bins.get(k)||[]){
    if(q.stamp===stamp||q.id===edgeId||depth<.1)continue
    q.stamp=stamp
    let l=Infinity,h=-Infinity,u,v
    for(let i=0;i<=q.poly.length;i++){
     const p=q.poly[i%q.poly.length],a=(p[0]-x)*dx+(p[1]-z)*dz,b=(p[1]-z)*dx-(p[0]-x)*dz
     if(abs(a)<w){l=min(l,b);h=max(h,b)}
     if(i){
      for(const side of [-w,w]){
       if((a<side)!==(u<side)){
        const y=v+(b-v)*(side-u)/(a-u)
        l=min(l,y);h=max(h,y)
       }
      }
     }
     u=a;v=b
    }
    if(h>-.04)depth=min(depth,l-.16)
   }
  })
  return depth
 }
 const market=['shop','apartment','shop','shop','parking','apartment','midrise','shop']
 const industries=['warehouse','warehouse','midrise','shop','parking','garage','warehouse','apartment','warehouse','gas_station']
 const centre=['highrise','highrise','midrise','highrise','garage','midrise','highrise','plaza']
 const gardens=['house','house','house','park','house','house','house','house','house']
 const towers=[]
 function fit(e,side,area,span,depth,style){
  const dir=side==='right'?1:-1
  const limit=id=>max(0,...nodes[id].links.filter(k=>k!==e.id).map(k=>edges[k].width/2+edges[k].sidewalk.left))+1
  const lo=limit(e.from),hi=e.length-limit(e.to)
  if(hi-lo<15)return
  const count=max(1,Math.round((hi-lo)/span)),curved=e.points.length>2
  let a=lo
  for(let i=0;i<count;i++){
   const b=i===count-1?hi:lo+(hi-lo)*(i+.89+random()*.22)/count
   const A=edgePoint(e,a),B=edgePoint(e,b),len=hypot(B.x-A.x,B.z-A.z)
   const dx=dir*(B.x-A.x)/len,dz=dir*(B.z-A.z)/len
   const X=(A.x+B.x)*.5,Z=(A.z+B.z)*.5
   let bow=0
   if(curved)for(let j=1;j<e.points.length-1;j++){
    if(e.lengths[j]<=a||e.lengths[j]>=b)continue
    const [x,,z]=e.points[j];bow=max(bow,dx*(z-Z)-dz*(x-X))
   }
   const offset=e.width*.5+e.sidewalk.left+bow+(curved?.51:.19)
   const x=X-offset*dz,z=Z+offset*dx
   let w=len*.5-.08,d=clearance(x,z,dx,dz,w+.025,depth,e.id)
   // Tight bends and skew corner parcels may require a narrower frontage.
   let trim=.08
   while(w>11&&d<min(25,depth*.86)){
    const delta=min(2.5,w-8.5)
    w-=delta;trim+=delta;d=clearance(x,z,dx,dz,w+.025,depth,e.id)
   }
   // Use the final chord after clipping. Rotating a trimmed chord on the
   // outside of a curve can otherwise move its rear corners into a neighbor.
   if(curved&&d>=14.5){
    const u=edgePoint(e,a+trim),v=edgePoint(e,b-trim)
    const length=hypot(v.x-u.x,v.z-u.z)
    const fx=dir*(v.x-u.x)/length,fz=dir*(v.z-u.z)/length
    d=clearance((u.x+v.x)*.5-offset*fz,(u.z+v.z)*.5+offset*fx,fx,fz,length*.5+.025,d,e.id)
   }
   if(w>=7.45&&d>=14.5){
    let zone=pick(style)
    if(zone==='house'&&(d<22||w<8.2))zone='park'
    if((zone==='garage'||zone==='gas_station')&&(d<41||w<19))zone='parking'
    if(zone==='warehouse'&&(d<31||w<14))zone='shop'
    if(zone==='highrise'&&(d<36||w<18))zone='midrise'
    if(zone==='midrise'&&(d<21||w<11))zone='shop'
    if(zone==='apartment'&&d<19)zone='shop'
    const l=lot(area,zone,{edge:e,side,offset},a+trim,b-trim,d)
    block(l.polygon)
    if(zone==='highrise')towers.push(l)
   }
   a=b
  }
 }
 // N-S streets address the principal buildings in Centro. The small streets
 // behind the shopfronts take the secondary addresses in the market.
 function priority(e){
  const a=nodes[e.from],b=nodes[e.to]
  if(e.name==='Aurora Ave')return 0
  if(e.name==='Calle Marisol'||e.name==='Kiln Arts Walk')return 1
  if(e.suburb)return 3
  if(e.kind==='avenue')return 2
  return abs(a.x-b.x)<abs(a.z-b.z)?4:5
 }
 for(const e of [...edges].sort((a,b)=>priority(a)-priority(b))){
  if(e.elevated||e.kind==='alley'||e.district==='port')continue
  const a=nodes[e.from],b=nodes[e.to]
  const p=edgePoint(e,e.length/2),vertical=abs(p.dx)<abs(p.dz)
  if(p.x>550)continue
  for(const side of ['left','right']){
   const s=side==='left'?-1:1
   const x=p.x-p.dz*19*s,z=p.z+p.dx*19*s
   if(x<=-1510||x>=533||z< -1486||z>1370)continue
   if(x> -330&&z< -756)continue
   if(x< -752||z>1060){
    const style=e.kind==='avenue'?['house','shop','apartment','shop','house','house','park']:gardens
    fit(e,side,'suburb',21.5,36,style)
   }else if(x< -665)continue
   else if(z>=125){
    if(e.name==='Bayfront Blvd'&&s<0)fit(e,side,'midtown',82,80,['park','plaza','park','midrise'])
    else fit(e,side,'midtown',e.name==='Kiln Arts Walk'?42:58,vertical?74:64,industries)
   }else if(x>0){
    if(e.name==='Bayfront Blvd'&&s<0)fit(e,side,'downtown',94,91,['park','park','plaza'])
    else fit(e,side,'downtown',62,84,centre)
   }else if(z< -760)fit(e,side,'las_palmas',46,67,industries)
   else {
    const special=e.kind==='avenue'&&random()<.18
    fit(e,side,'las_palmas',special?54:24,special?55:31,special?['garage','gas_station','park']:market)
   }
  }
 }
 towers.sort((a,b)=>hypot(a.front.point[0]-213,a.front.point[1]+330)-hypot(b.front.point[0]-213,b.front.point[1]+330))
 if(towers.length)towers[0].heightHint=[249,262]
 // Second pass along unclaimed frontages. Narrow corner lots and the
 // opposite end of a wedge seldom fit the original full-depth block.
 // Append new addresses only after the entire old survey is immutable.
 for(const e of edges){
  if(e.elevated||e.kind==='alley'||e.district==='port'||e.kind==='service'||e.points.length>2)continue
  const p=edgePoint(e,e.length/2)
  const market=p.x> -662&&p.x<3&&p.z>=-768&&p.z<130
  const arts=p.x> -652&&p.x<458&&p.z>=130&&p.z<1060
  const grove=p.x> -1480&&p.x< -772&&p.z>=-1450&&p.z<1335
  if(!(market||arts||grove))continue
  const district=market?'las_palmas':arts?'midtown':'suburb'
  for(const side of ['left','right']){
   const dir=side==='left'?-1:1,dx=p.dx*dir,dz=p.dz*dir
   const offset=e.width*.5+e.sidewalk.left+.24
   const limit=id=>max(0,...nodes[id].links.filter(k=>k!==e.id).map(k=>edges[k].width/2+edges[k].sidewalk.left))+1.25
   const hi=e.length-limit(e.to)
   for(let a=limit(e.from);a<hi-10;){
    let accepted=false
    for(const size of (grove?[17.8,15.3]:[21.2,15.1,11.4])){
     if(a+size>hi)continue
     const point=edgePoint(e,a+size*.5,dir*offset)
     const depth=clearance(point.x,point.z,dx,dz,size*.5+.045,grove?34:market?29:32,e.id)
     if(depth<(grove?22:14.8))continue
     const use=grove?'house':depth>=21&&size>=15&&e.kind!=='avenue'&&random()<.57?'apartment':'shop'
     const fill=lot(district,use,{edge:e,side,offset},a,a+size,depth,{infill:true})
     block(fill.polygon)
     a+=size+.235;accepted=true;break
    }
    if(!accepted)a+=2.8
   }
  }
 }
}

