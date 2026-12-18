// A raised service road follows the drainage district. The levee toe
// blends out into sloughs and marl ridges on the far side of the canal.
const {sin,cos,min,max,abs,hypot,PI}=Math
const clamp=x=>max(0,min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const leveeX=z=>-1549+8*sin(z/135)+4*sin(z/67)
const leveeZ=x=>1475+12*cos(x/115)+7*sin(x/57)
const collector=z=>leveeX(z)-29-7*sin(z/71)-2.3*sin(z/16)
const drain=x=>leveeZ(x)+39+10*sin(x/87)+4*cos(x/21)
const branch=z=>-1671+34*sin(z/59)+24*cos(z/152)+8*sin(z/19)
const cornerX=leveeX(1398)+78,cornerRise=leveeZ(cornerX)-1398
function bendDistance(x,z){
 if(x>cornerX||z<1398)return Infinity
 return abs(hypot(x-cornerX,(z-1398)*78/cornerRise)-78)
}
export function onLevee(x,z,padding=0){
 return bendDistance(x,z)<6+padding||
  z>=-1315&&z<1485&&abs(x-leveeX(z))<6+padding||
  x>=-1560&&x< -690&&abs(z-leveeZ(x))<6+padding||
  x>=-1558&&x< -1440&&[-1303,-295,625].some(v=>abs(v-z)<6+padding)||
  abs(x+700)<6+padding&&z>1329&&z<1499
}
export function wetland(x,z){
 const west=leveeX(z),south=leveeZ(x)
 const exit=max(west-x-5,z-south-6)
 // Keep the interior face above the water table. Raise shoulders
 // alongside the service track and lower the bank at each outfall.
 const toe=smooth(max((west+15-x)/42,(z-south+27)/55,(-1545-z)/91))
 const glade=sin(x*.019+z*.027)*.26+cos(z*.047-x*.026)*.17+sin(x*.078+z*.034)*.085
 const waterway=min(abs(x-collector(z))-7.1,abs(x-branch(z))-10-4*sin(z/51),
  x< -625?abs(z-drain(x))-8:Infinity)
 let h=1.8+(.165+glade+.15*sin(z*.012+x*.002)-1.8)*toe
 if(exit>0&&waterway<5)h=min(h,-1.48+smooth((waterway+3.1)/8.1)*3.28)
 const bank=min(abs(x-west),abs(z-south),bendDistance(x,z))
 if(z>=-1324&&x<=-675&&bank<12)h=max(h,1.8-.033*max(0,bank-6)**2)
 if(z>=1310&&z<1502&&abs(x+700)<11)h=max(h,1.8-.023*max(0,abs(x+700)-5)**2)
 if(z>1540&&x> -790)h-=smooth((z-1540)/(152+57*sin(x/170)+29*cos(x/38)))*1.21
 // Wind the distant tree line down into tidal flats.
 h-=smooth((max(-x-2480+cos(z/235)*110,z-2420+sin(x/242)*241,-z-1990)-100)/440)*1.3
 return h
}
export function bayShore(z){
 if(z> -250&&z<50)return 482
 const envelope=smooth((z+764)/130)*smooth((abs(z+500)-34)/84)*smooth((abs(z-700)-37)/86)
 const marina=max(smooth((-250-z)/90),smooth((z-50)/90))
 return 550+envelope*marina*(9.6+5.7*sin(z/71)+3.2*cos(z/34)+9.5*smooth((z-892)/96))
}
export function bankPoints(lo,hi){
 const a=[[bayShore(lo),lo]]
 for(let z=lo+12;z<hi;z+=12)a.push([bayShore(z),z])
 a.push([bayShore(hi),hi])
 return a
}

export function appendMargins(city,junction,street){
 const {roads,water}=city
 city.onLevee=onLevee;city.bayShore=bayShore
 const stations=[-1303,-1055,-565,-295,-62.5,415,625,887.5,1183,1398]
 const bridge=[-1055,-565,-62.5,415,887.5]
 const links=new Set([-1303,-295,625])
 const path=(a,b,points,opts={})=>street(a,b,'Rookery Levee Rd','service',
  {points,walk:1.22,levee:true,park:false,...opts})
 let previous
 for(const t of stations)for(const z of bridge.includes(t)?[t-30,t+30]:[t]){
  const x=leveeX(z),n=junction(x,z)
  if(previous){
   const pts=[[previous.x,1.8,previous.z]]
   for(let q=previous.z+13;q<z-6;q+=13)pts.push([leveeX(q),1.8,q])
   pts.push([x,1.8,z])
   path(previous,n,pts,{bridge:bridge.includes((previous.z+z)*.5)})
  }
  if(links.has(z)){
   const j=roads.nodes.find(q=>q.z===z&&q.x> -1500&&q.x< -1430)
   if(j)path(n,j,[[x,1.8,z],[j.x,1.8,z]])
  }
  previous=n
 }
 const end=junction(-700,leveeZ(-700)),curve=[[previous.x,1.8,previous.z]]
 for(let i=1;i<=9;i++){
  const t=i*PI/18
  curve.push([previous.x+78*(1-cos(t)),1.8,previous.z+(leveeZ(previous.x+78)-previous.z)*sin(t)])
 }
 for(let x=previous.x+91;x< -707;x+=13)curve.push([x,1.8,leveeZ(x)])
 curve.push([end.x,1.8,end.z])
 path(previous,end,curve)
 const j=junction(-700,1330)
 path(end,j,[[end.x,1.8,end.z],[j.x,1.8,j.z]])
 // Preserve the five surveyed E-W canals at the front of the list.
 function tributary(from,to,fn,r,vertical){
  const l=[],h=[]
  for(let s=from;s<=to;s+=9){
   const a=fn(s),w=r(s)
   l.push(vertical?[a-w,s]:[s,a-w]);h.push(vertical?[a+w,s]:[s,a+w])
  }
  const polygon=vertical?[...h,...l.reverse()]:[...l,...h.reverse()]
  polygon.kind='marsh'
  water.canals.push(polygon)
 }
 tributary(-1538,1516,collector,()=>7.1,true)
 tributary(-1538,1516,branch,z=>10+4*sin(z/51),true)
 tributary(-1700,-625,drain,()=>8,false)
 city.mangroves=[];city.smallDocks=[]
 for(let z=-741;z<1420;z+=7.3){
  if(z> -275&&z<72||abs(z+500)<62||abs(z-700)<73)continue
  if(z>1050||sin(z*.045)+cos(z*.067)>.96){
   for(let i=0;i<3;i++){
    const Z=z+2.35*i
    city.mangroves.push({x:bayShore(Z)+.85+1.87*(1+sin(Z*.87)),y:-.14,z:Z})
   }
  }
 }
 for(const z of [-626,-355,145,307,525,877,995]){
  city.smallDocks.push({x:bayShore(z),z})
 }
 city.mangroves=city.mangroves.filter(p=>!city.smallDocks.some(q=>abs(p.z-q.z)<12))
}
