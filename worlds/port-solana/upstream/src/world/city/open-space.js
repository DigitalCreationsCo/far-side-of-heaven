// Public rights of way, leftover strips and service courts. Keep these
// separate from developable parcels so lot IDs and addresses remain stable.
export function openSpace(city,edgePoint,rng){
 const {treeSlots,roads}=city
 const {abs,hypot,floor}=Math, rail=city.rail
 const yards=city.serviceYards=[],walls=city.dressingWalls=[]
 const occupied=(x,z)=>city.lotAt(x,z)||city.surfaceAt(x,z)!=='grass'
 function clear(x,z){
  if(x< -1490||x>532||z< -1458||z>1339||abs(x+700)<33||abs(z-200)<19&&x<215)return false
  if(z>276&&z<834&&x< -125){
   for(const track of rail)for(let i=1;i<track.length;i++){
    const [u,v]=track[i-1],[a,b]=track[i],dx=a-u,dz=b-v
    const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)))
    if((x-u-dx*t)**2+(z-v-dz*t)**2<14)return false
   }
  }
  return !occupied(x,z)
 }
 function plant(x,z,kind){treeSlots.push({x,z,y:1.762,kind})}
 function tryYard(p,side,hw,d){
  // Probe the entire fenced rectangle, including the two ends of the gate.
  const dx=p.dx,dz=p.dz,nx=-p.dz*side,nz=p.dx*side
  const at=(u,v)=>[p.x+dx*u+nx*v,p.z+dz*u+nz*v]
  if(!clear(p.x,p.z))return false
  const [x,z]=at(0,d*.5),radius=hypot(hw,d*.5)
  if(yards.some(y=>(x-y.x)**2+(z-y.z)**2<(radius+y.radius+3)**2))return false
  const across=Math.ceil(hw*2/3.5),deep=Math.ceil(d/3.5)
  for(let i=0;i<=across;i++)for(let j=0;j<=deep;j++){
   const [X,Z]=at(hw*(i*2/across-1),d*j/deep)
   if(!clear(X,Z))return false
  }
  const sand=rng()<.4,tag=rng()<.65
  const yaw=Math.atan2(-dz,dx)
  yards.push({x,z,radius,dx,dz,nx,nz,yaw,hw,d,sand,tag,side})
  if(tag){
   const [a,b]=at(0,d-.123)
   walls.push({position:[a,2.872,b],normal:[-nx,0,-nz],width:hw*2-.92,height:1.94})
  }
  for(let j=0;j<4;j++){
   const [x,z]=at((j<2?1:-1)*(hw-.9-rng()*.7),d*.27+rng()*(d*.65))
   plant(x,z,'hedge')
  }
  return true
 }
 // Vacant infill is common behind the market and along freight service roads.
 for(const e of roads.edges){
  if(e.elevated||e.points.length>2)continue
  const [x,,z]=e.points[0]
  if(x< -660||x>498||z< -760||z>1080||x>0&&z<125)continue
  const width=e.width*.5+e.sidewalk.left
  for(const side of [-1,1]){
   for(let d=e.start+14;d<e.length-e.end-10;d+=15){
    const p=edgePoint(e,d,(width+1.04)*side)
    if(tryYard(p,side,12,18)||tryYard(p,side,8,12))d+=39
   }
  }
 }
 // Extra planting in open strips only. Keep utility easements, driveways,
 // accessible routes and sidewalk ramps free on both sides of each street.
 for(const e of roads.edges){
  if(e.elevated||e.kind==='alley'||e.kind==='service')continue
  const [x,,z]=e.points[0]
  if(x>550||z< -855)continue
  for(const side of [-1,1]){
   const cuts=side>0?e.cuts.right:e.cuts.left
   for(let d=e.start+7;d<e.length-e.end-6;d+=11+rng()*8){
    if(cuts.some(c=>abs(c.d-d)<c.r+2.6))continue
    const q=edgePoint(e,d,side*(e.width*.5+e.sidewalk.left+2.85+rng()*1.2))
    const {x,z}=q
    if(!clear(x,z)||yards.some(y=>(x-y.x)**2+(z-y.z)**2<(y.radius+1.5)**2))continue
    if(!clear(x+1.3,z)||!clear(x-1.3,z)||!clear(x,z+1.3)||!clear(x,z-1.3))continue
    const v=rng()
    if(v<.65)plant(x,z,v>.27?'street_tree':'street_palm')
    if(v>.36)for(let i=-1;i<=1;i++){
     const u=x+q.dx*i,b=z+q.dz*i
     if(clear(u,b))plant(u,b,'hedge')
    }
   }
  }
 }
 // Replant bare gaps in the long splitter islands with low salt-tolerant shrubs.
 for(const e of roads.edges)if(e.kind==='avenue'&&e.median){
  for(let d=e.start+18.5;d<e.length-e.end-16;d+=6.2+rng()*2.1){
   const p=edgePoint(e,d,(rng()-.5)*1.44)
   if(abs(p.x+700)<16||abs(p.z-200)<14&&p.x<224||e.trees.some(t=>abs(t.d-d)<1.86&&t.offset===0))continue
   treeSlots.push({x:p.x,y:1.951,z:p.z,kind:'hedge'})
  }
 }
 for(let z=-756;z<1120;z+=8+rng()*6){
  if(abs(z+500)<22||abs(z-700)<22||abs(z+250)<15||abs(z-50)<15)continue
  const x=(z>=-250&&z<=50?482:550)-9.36-rng()*3
  if(!occupied(x,z))plant(x,z,rng()>.28?'street_palm':'street_tree')
 }
}

