import {wall} from './mesh.js'
import {bankPoints} from './margins.js'
import {shoreX,keyWest,drift,groundHeight,bayFloor,mix,PAVE} from './layout.js'

export function terrain(game,city,add){
 game.physics.addHeightField(groundHeight,city.bounds,{tag:'terrain'})
 const {water,shoreline}=city,land=PAVE-.038
 function rect(k,x,z,X,Z,y){
  add(k,[x,y,z],[X,y,z],[X,y,Z],[x,y,Z])
 }
 // Exact cutouts along the canal walls, basin and quay. No sloping inland
 // triangles through the water plane.
 const cuts=water.canals.filter(c=>c.kind!=='marsh')
 const xs=[-3240,-1970,-1750,-1600,-1510,-854,-760,-650,-350,0,482,550]
 const zs=[-2650,-1750,-1600,-1550,...cuts.flatMap(q=>[q[0][1],q[2][1]]),-250,50,1400,1540,1590,1730,1990,3240].sort((a,b)=>a-b)
 for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
  let a=xs[i-1],b=zs[j-1],c=xs[i],d=zs[j]
  const edge=a< -1510||b< -1550||d>1540||b>=1400&&c<=-650
  const pitch=!edge?155:a< -1970||b>=1990||b< -1750?42:a< -1750||b>=1730?19:a< -1510||b>=1400?6:14
  for(let x=a;x<c;x+=pitch)for(let z=b;z<d;z+=pitch){
   const X=Math.min(x+pitch,c),Z=Math.min(z+pitch,d)
   if((a>=-1750&&c<=-854&&cuts.some(q=>b>=q[0][1]&&d<=q[2][1]))||
      (a>=482&&b>=-250&&d<=50))continue
   const p=(u,v)=>[u,edge?groundHeight(u,v)-.038:land,v]
   add('grass',p(x,z),p(X,z),p(X,Z),p(x,Z))
  }
 }
 for(const [a,,c] of water.islands)rect('grass',a[0],a[1],c[0],c[1],land)
 for(const [a,,c] of cuts)rect('bed',a[0],a[1],c[0],c[1],-2.35)
 for(const [lo,hi] of [[-764,-250],[50,1550]]){
  const bank=bankPoints(lo,hi)
  for(let i=1;i<bank.length;i++){
   const [x,z]=bank[i-1],[X,Z]=bank[i]
   if(x>550||X>550)add('grass',[550,land,z],[x,land,z],[X,land,Z],[550,land,Z])
   if(z<1180)add('promenade',[x-6.8,1.934,z],[x-.31,1.934,z],[X-.31,1.934,Z],[X-6.8,1.934,Z])
  }
 }
 // Continuous measured bed beneath the whole basin. Match the depth used by boats.
 const bed=(x,z)=>[x,bayFloor(x,z),z]
 for(let x=470;x<900;x+=12)for(let z=-1572;z<1572;z+=12)
  add('bed',bed(x,z),bed(x+12,z),bed(x+12,z+12),bed(x,z+12))
 // Bathymetry follows the very same shoreline spline used by the ocean and
 // placement code. Extra samples along wet sand carry the moving water line.
 const steps=[-98,-88,-78,-68,-58,-50,-42,-34,-26,-19,-13,-9,-6,-4,-2,0,3,6,12,23,42,70,115,180,300,600]
 for(let z=-1520;z<1520;z+=8){
  const profile=t=>{
   const shore=shoreX(t),grassEnd=1130+drift(t)
   const p=[[keyWest(t),land,t],[grassEnd,land,t]]
   for(const d of steps){
    const x=Math.max(grassEnd+.1,shore+d)
    p.push([x,groundHeight(x,t)-.004,t])
   }
   return p
  }
  const p=profile(z),q=profile(z+8)
  for(let i=1;i<p.length;i++)add(i===1?'grass':i>2&&steps[i-3]>=-6?'wet':'sand',p[i-1],p[i],q[i],q[i-1])
 }
 // Buildings skip public green space. Give the gardeners and pedestrians
 // a raised ground plane flush with the adjoining sidewalk.
 for(const l of city.lots)if(l.zoning==='park'||l.zoning==='plaza'){
  const p=l.polygon
  add(l.zoning==='plaza'?'promenade':'lawn',...p.map(([x,z])=>[x,l.groundY,z]))
  for(let j=0;j<4;j++)wall(add,'seawall',p[j],p[(j+1)%4],land-.02,l.groundY)
 }
 // West-key waterfront path, interrupted at bridge approaches.
 for(let z=-1440;z<1440;z+=8){
  if([-500,65,700].some(c=>Math.abs(z+4-c)<17))continue
  const point=(Z,o)=>[keyWest(Z)+o,1.851,Z]
  add('promenade',point(z,3.1),point(z,6.5),point(z+8,6.5),point(z+8,3.1))
 }
 for(const {x,z} of city.beachLinks){
  const a=x-17.8,b=x+4.23
  add('promenade',[a,1.933,z-1.83],[b,1.981,z-1.83],[b,1.981,z+1.83],[a,1.933,z+1.83])
  for(const s of [-1,1])wall(add,'seawall',[a,z+1.83*s],[b,z+1.83*s],1.35,1.929)
 }
 for(const line of shoreline)if(line.kind==='seawall')for(let i=1;i<line.length;i++){
  const A=line[i-1],B=line[i],L=Math.hypot(B[0]-A[0],B[1]-A[1])
  const segments=Math.ceil(L/16)
  const offX=.32*(B[1]-A[1])/L,offZ=.32*(A[0]-B[0])/L
  for(let j=0;j<segments;j++){
   const v=(s,k)=>[mix(A[0],B[0],s/segments)+offX*k,mix(A[1],B[1],s/segments)+offZ*k]
   const a=v(j,0),b=v(j+1,0),c=v(j,1),d=v(j+1,1),e=v(j,-1),f=v(j+1,-1)
   const tide=.31+.06*Math.sin(a[1]*.83)
   // Steel rub strips and weep marks break the continuous concrete apron.
   if(Math.abs(a[0]-550)<.2||Math.abs(a[0]-482)<.2){
    wall(add,'tide',[a[0]+.038,a[1]],[a[0]+.038,a[1]+.17],-.24,1.48)
    wall(add,'metal',[a[0]+.055,a[1]],[a[0]+.055,a[1]+.17],1.46,1.58)
   }
   wall(add,'tide',a,b,-6.6,tide);wall(add,'seawall',a,b,tide,1.72)
   wall(add,'seawall',c,d,1.69,1.99);wall(add,'seawall',f,e,1.69,1.99)
   add('seawall',...[c,d,f,e].map(([x,z])=>[x,1.99,z]))
  }
 }
 rect('promenade',475.2,-250,481.69,50,1.934)
 for(const z of [-250,50])rect('promenade',482,z<0?z-6.8:z,550,z<0?z:z+6.8,1.934)
}

