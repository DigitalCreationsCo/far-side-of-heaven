// Find large unassigned block interiors separately from the private cadastral
// lots. Rasterize the reservations once, then query rectangle sums in O(1).
export function infill(city,rng){
 const {floor,ceil,abs,max,min,hypot}=Math
 const stride=521,size=4,x0=-1520,z0=-1500,H=719
 const cells=new Uint8Array(stride*(H+1))
 const X=x=>floor((x-x0)/size),Z=z=>floor((z-z0)/size)
 function stamp(x,z,r){
  const i=max(0,X(x-r)),j=min(stride-1,X(x+r))
  if(i>j)return
  for(let k=max(0,Z(z-r));k<=min(H,Z(z+r));k++)cells.fill(1,k*stride+i,k*stride+j+1)
 }
 function line([x,z],[u,v],r){
  const count=ceil(hypot(u-x,v-z)/3)
  for(let i=0;i<=count;i++)stamp(x+(u-x)*i/count,z+(v-z)*i/count,r)
 }
 for(const e of city.roads.edges)for(let i=1;i<e.points.length;i++){
  const [x,,z]=e.points[i-1],[u,,v]=e.points[i]
  line([x,z],[u,v],e.width*.5+e.sidewalk.left+1)
 }
 for(const l of city.lots){
  const [a,b,,c]=l.polygon
  const n=ceil(hypot(a[0]-c[0],a[1]-c[1])/3)
  for(let i=0;i<=n;i++){
   const s=(c[0]-a[0])*i/n,t=(c[1]-a[1])*i/n
   line([a[0]+s,a[1]+t],[b[0]+s,b[1]+t],1.82)
  }
 }
 for(const rail of city.rail)for(let i=1;i<rail.length;i++)line(rail[i-1],rail[i],4.2)
 for(const [a,b] of city.water.canals.slice(0,5))line([a[0],a[1]+11],[b[0],b[1]+11],13)
 for(const t of city.treeSlots)stamp(t.x,t.z,1.6)
 for(const y of city.serviceYards)stamp(y.x,y.z,y.radius+1)
 const sum=new Uint32Array(cells.length)
 for(let j=1;j<=H;j++){
  let v=0
  for(let i=1;i<stride;i++){
   const k=j*stride+i
   v+=cells[k];sum[k]=v+sum[k-stride]
  }
 }
 const sites=city.civicSites=[]
 const picks=['garden','field','garden','church','garden','works','nursery','garden','nursery','field']
 const scale={field:[62,38],church:[34,26],garden:[24,20],nursery:[42,30],works:[34,30],depot:[49,32],cars:[30,22]}
 for(let pass=0;pass<3;pass++){
  for(let j=8;j<H-8;j+=4+floor(rng()*3)){
   for(let i=8;i<stride-14;i+=4+floor(rng()*3)){
    if(cells[j*stride+i])continue
    const x=x0+i*size,z=z0+j*size
    if(x>465||z>1360||x> -330&&z< -760||x>460&&z<60&&z> -260||abs(x+700)<38||x> -600&&abs(z-200)<25)continue
    const outer=x< -1340||z>1180
    let use=pass===0?(outer&&rng()<.51?'depot':'field'):pass===1?(outer?'nursery':picks[floor(rng()*picks.length)]):
     x> -650?(rng()<.32?'cars':rng()<.47?'works':'garden'):rng()<.67?'garden':'church'
    if(!outer&&pass===2&&rng()<.63)continue
    if(pass===0&&rng()<.59)continue
    const [w,d]=scale[use],a=ceil(w/8),b=ceil(d/8)
    if(i-a<1||j-b<1||j+b>=H)continue
    const k=(j+b)*stride,l=(j-b-1)*stride
    if(sum[k+i+a]-sum[k+i-a-1]-sum[l+i+a]+sum[l+i-a-1])continue
    if(sites.some(o=>abs(x-o.x)<(o.w+w)*.5+12&&abs(z-o.z)<(o.d+d)*.5+12))continue
    const path=[[x,z]]
    // Connect to a free public walk or plaza. Never draw paths through houses.
    for(let trial=0;trial<12;trial++){
     const angle=trial*Math.PI/6,dx=Math.sin(angle),dz=Math.cos(angle)
     for(let s=4;s<=78;s+=3){
      const u=x+dx*s,v=z+dz*s,kind=city.surfaceAt(u,v)
      if(kind==='sidewalk'||kind==='plaza'){path.push([u,v]);break}
      if(kind!=='grass'||city.lotAt(u,v))break
     }
     if(path.length>1)break
    }
    if(path.length===1&&use==='cars')use='garden'
    // No street access through a closed residential block. Reserve that
    // land for allotments, a shade nursery or a neighborhood sports court.
    if(path.length===1&&use==='depot')use=(i+j)%3===0?'nursery':'tennis'
    if(path.length===1&&use==='church')use='garden'
    if(use==='field'&&sites.some(p=>p.use==='field'&&hypot(x-p.x,z-p.z)<230))use='tennis'
    if(use==='tennis'&&sites.some(p=>p.use==='tennis'&&hypot(x-p.x,z-p.z)<285))use='nursery'
    if(use==='works'&&sites.filter(p=>p.use==='works').some(p=>hypot(x-p.x,z-p.z)<277))use='garden'
    sites.push({x,z,w,d,use,path,seed:floor(rng()*4294967295)})
    if(use==='cars'||use==='church'||use==='depot'){
     for(let u=-w/2+2.35;u<w/2-1.2;u+=2.95){
      if(abs(u)<3)continue
      city.parkingSpots.push({x:x+u,y:1.821,z:z+d*.5-3.26,heading:Math.PI,kind:'lot'})
     }
    }
    // Run the alley around the rear of each service building to its street.
    const s=sites.at(-1)
    if(path.length===2&&(use==='church'||use==='depot'||use==='cars')){
     const [X,Z]=path.pop(),side=X<x?-1:1
     path[0]=[x,z+d*.5-5.71]
     if(Z<z+d*.5-8){
      path.push([x+side*(w*.5-1.23),z+d*.5-5.71],[x+side*w*.5,z])
     }
     path.push([X,Z])
    }
    s.service=use==='depot'||use==='cars'||use==='church'
    if(use==='nursery'||use==='garden'||use==='tennis'){
     for(let u=-w/2+2;u<w/2-1;u+=4.2)for(const side of [-1,1]){
      const pick=rng()
      city.treeSlots.push({x:x+u,y:1.762,z:z+side*(d*.5-1.21),kind:pick<.18?'street_palm':pick<.45?'street_tree':'hedge'})
     }
    }
   }
  }
 }
 // Grow tree belts and understory on unassigned land. Keep the right of way,
 // rail corridors, service access and civic facilities clear. The rasters
 // still contain the expanded private lot and street silhouettes.
 for(const c of sites){
  for(let u=-c.w*.5;u<=c.w*.5+2;u+=3)for(let v=-c.d*.5;v<=c.d*.5+2;v+=3)stamp(c.x+u,c.z+v,2)
  for(let i=1;i<c.path.length;i++)line(c.path[i-1],c.path[i],c.service?4.6:2.2)
 }
 for(let j=4;j<H-2;j+=2)for(let i=6;i<stride-20;i+=2){
  if(cells[j*stride+i])continue
  const x=x0+size*(i+rng()),z=z0+size*(j+rng())
  const suburban=x< -750||z>1090
  if(x> -345&&z< -752||abs(x+700)<29||abs(z-200)<17&&x<215)continue
  const clump=Math.sin(x*.034+Math.cos(z*.073))+Math.cos(z*.055-x*.018)+Math.sin(x*.097+z*.074)*.73
  if(rng()>(suburban?.46:.23)+clump*.27)continue
  if(city.lotAt(x,z)||city.surfaceAt(x,z)!=='grass'||city.onLevee(x,z,4))continue
  city.treeSlots.push({x,z,y:1.762,kind:rng()>.21?'street_tree':'street_palm'})
 }
}
