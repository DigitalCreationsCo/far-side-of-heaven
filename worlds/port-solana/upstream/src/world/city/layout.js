import {publicWays} from './promenade.js'
import {terraces} from './terraces.js'
import {districts as streetscape} from './districts.js'
import {parcels} from './parcels.js'
import {subdivide} from './subdivision.js'
import {appendMargins,bayShore,wetland,bankPoints} from './margins.js'
import {openSpace} from './open-space.js'
import {infill} from './infill.js'
import {precincts,landingSites} from './meridian.js'
import {airNetwork} from './airways.js'
// Port Solana survey. Units are metres, north is -Z. This file has no browser dependency.
export const PAVE = 1.8, WALK = 1.95
export const clamp = (t,a=0,b=1) => Math.max(a,Math.min(t,b))
export const mix = (a,b,t) => a+(b-a)*t
const {sin,cos,PI,hypot,abs} = Math
const rect = (x,z,X,Z) => [[x,z],[X,z],[X,Z],[x,Z]]
const keyRows = [-1440,-1300,-1170,-1040,-910,-780,-640,-500,-350,-205,-65,65,190,320,445,575,700,830,960,1090,1220,1350,1450]
const names = ['Kestrel','Cutter','Estuary','Marlin','Tern','Harbor','Pelican','Amaranth','Coral Gate','Canopy','Flagleria','Marisol','Citrine','Poinsettia','Lagoon','Lark','Grove','Sundial','Sunray','Sabal','Conch','Lorikeet','Faraday','Indigo']
const heights = {highrise:[60,195],midrise:[15,42],deco_hotel:[11,25],shop:[4.5,9],apartment:[7,16],house:[4,8],mansion:[6,11],warehouse:[7,14],garage:[9,18],gas_station:[5,7],landmark:[24,46],beach_club:[4,9],marina:[4,9],container_yard:[6,15]}
const districts = [
 ['deco_beach','Solana Key',850,-1520,1260,1530],['downtown','Centro',0,-760,550,125],
 ['las_palmas','Las Palmas',-670,-760,0,250],['midtown','Midtown Arts',-670,250,550,1080],
 ['port','Solana Docks',-315,-1550,550,-760],['suburb','Coral Gardens',-1510,-1530,-746,1350],
 ['wetland','Glades Edge',-1600,1350,-740,1600],['bay','Coral Bay',550,-1600,850,1600],
 ['ocean','Atlantic',1260,-1600,1600,1600],['highway','Route 9',-745,-1440,-670,1330]
]
const landmarks = [
 ['beach_drive','Seabreeze Avenue',1089.5,0],['beach_sand','Starling Beach',1192,46],['beach_club','Sandpiper Club',1119,376],
 ['downtown','Centro',213,-250],['marina','Blue Heron Marina',468,-102],['las_palmas','Calle Marisol',-324,-125],
 ['midtown','Kiln Arts Walk',-105,470],['stadium','Sunray Bowl',108,583],['port','Solana Docks',315,-1000],
 ['cruise','Cutter Quay',493,-1260],['suburb','Coral Gardens',-1145,0],['highway','Route 9',-700,0],
 ['north_causeway','Coral Gate Causeway',700,-500],['south_causeway','Sunray Causeway',700,700],
 ['island','Egret Isle',703,65],['police_station','Centro Precinct',15,-346],['hospital','Palmas General',-200,-270],
 ['wetland','Glades Edge',-1430,1460]
]
export function randomStream(seed) {
 let a=seed|0
 return () => {
  let t=a=(a+0x6d2b79f5)|0
  t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61)
  return ((t^(t>>>14))>>>0)/4294967296
 }
}
export function shoreX(z) { return 1250+sin(z/207)*8+sin(z/59)*2.6+sin(z/28)*1.3 }
export function drift(z) { return 12*sin(z/325)+5*sin(z/156) }
function keyOffset(z) {return 19*sin(z/186)-12*sin(z/87)-13*Math.exp(-((z+986)**2)/38000)}
export function keyWest(z) { return 840+drift(z)+keyOffset(z)+4*sin(z/72) }
const island = [640,-29,769,158]
const basin = [482,-250,551,50]
const channels = [-1055,-565,-62.5,415,887.5].map(z=>[-1700,z-11,-854,z+11])
const inRect = (x,z,[a,b,c,d]) => x>a && x<c && z>b && z<d
export function bayFloor(x,z) {
 return -Math.min(6.4,1.75+.037*Math.max(0,Math.min(x-550,keyWest(z)-x)))+.47*cos(z*.025)*sin(x*.08)
}
export function groundHeight(x,z) {
 if (x>790) {
  const d=x-shoreX(z)
  if (x<keyWest(z)) return bayFloor(x,z)
  if (abs(z)>1520) return -Math.min(16,1.7+Math.max(0,d*.12))
  if (d>=0) return -Math.min(46,d*.057+d*d*.0008)
  if (d>-109) return (1-Math.exp(d/39))*1.91 + .24*sin(x*.11+z*.033)*sin(z*.125)*clamp((-d-15)/50)*clamp((d+109)/20)
  return PAVE
 }
 if (x>bayShore(z) || inRect(x,z,basin)) {
  if (inRect(x,z,island)) return PAVE
  return bayFloor(x,z)
 }
 if(x< -850) for (const c of channels) if(inRect(x,z,c)) return -2.35
 if(abs(z)>1540||x< -1510||z>1425&&x< -650)return wetland(x,z)
 return PAVE
}
function geography() {
 const shoreline=[]
 function line(kind,pts) { pts.kind=kind; pts.types=Array(pts.length-1).fill(kind); shoreline.push(pts); return pts }
 const key=[],ocean=[]
 for(let z=-1520;z<=1520;z+=8) { key.push([keyWest(z),z]); ocean.push([shoreX(z),z]) }
 line('beach',ocean); line('seawall',key)
 const main=line('seawall',[[550,-1550],...bankPoints(-764,-250),[482,-250],[482,50],...bankPoints(50,1550)])
 line('seawall',[...rect(...island),island.slice(0,2)])
 for(const [a,b,c,d] of channels) line('seawall',[[a,b],[c,b],[c,d],[a,d]])
 for(const z of [-1520,1520]) line('seawall',[[keyWest(z),z],[shoreX(z)-105,z]])
 return {shoreline,water:{bay:[...main,...key.slice().reverse()],ocean:[...ocean,[3000,1520],[3000,-1520]],
  canals:channels.map(c=>rect(...c)),marinaBasins:[rect(...basin)],islands:[rect(...island)]}}
}
export function edgePoint(e,d,offset=0) {
 const pts=e.points, lengths=e.lengths
 let i=1
 while(i<pts.length-1 && lengths[i]<d) ++i
 const [x,y,z]=pts[i-1], [X,Y,Z]=pts[i], len=lengths[i]-lengths[i-1],u=(d-lengths[i-1])/len
 const dx=(X-x)/len,dz=(Z-z)/len
 return {x:mix(x,X,u)-dz*offset, y:mix(y,Y,u), z:mix(z,Z,u)+dx*offset,dx,dz}
}
export function generateLayout(seed=1) {
 let random=randomStream(seed^0x51ac478f)
 const nodes=[],edges=[],lanes=[],lots=[],treeSlots=[],parkingSpots=[],pedSpawns=[]
 const pedGraph={nodes:[],edges:[]}, nodeMap=new Map()
 function junction(x,z,y=PAVE) {
  const key=x+','+z+','+y
  if(nodeMap.has(key)) return nodeMap.get(key)
  const n={id:nodes.length,x,y,z,kind:'end',signal:false,links:[]}
  nodes.push(n); nodeMap.set(key,n); return n
 }
 function street(a,b,name,kind='street',opts={}) {
  const points=opts.points||[[a.x,a.y,a.z],[b.x,b.y,b.z]]
  const lengths=[0]
  for(let i=1;i<points.length;i++) lengths.push(lengths[i-1]+hypot(points[i][0]-points[i-1][0],points[i][2]-points[i-1][2]))
  const freeway=kind==='highway'||kind==='ramp', arch=kind==='causeway', drive=kind==='beach_drive'
  const minor=kind==='alley'||kind==='service',big=kind==='avenue'||arch
  const median=opts.median??(big||kind==='highway')
  const lanesFwd=opts.fwd??(big||freeway&&kind==='highway'?2:1),lanesBack=opts.back??lanesFwd
  const park=opts.park??(!freeway&&!big&&!minor)
  const walk=opts.walk??(drive?5.8:arch?2.8:freeway?0:kind==='alley'?1.2:big?4.2:3.15)
  const laneWidth=kind==='alley'?2.8:3.4
  const halfMedian=median?(freeway?.65:1.6):0
  const shoulder=freeway?(kind==='ramp'?1.2:2.2):minor?.25:park?2.4:.55
  const bike=drive?1.65:0
  const width=(lanesFwd+lanesBack)*laneWidth+2*(shoulder+bike+halfMedian)
  const e={id:edges.length,from:a.id,to:b.id,name,points,lengths,length:lengths.at(-1),width,lanesFwd,lanesBack,laneWidth,
   sidewalk:{left:walk,right:walk},kind,speedLimit:freeway?kind==='ramp'?17:30:arch?22:big?17:minor?8:drive?11:13,
   elevated:freeway||arch||!!opts.bridge,median,halfMedian,shoulder,bike,parking:{left:park,right:park},...opts}
  edges.push(e); a.links.push(e.id); b.links.push(e.id)
  return e
 }
 // Each parcel starts at the left corner as seen from the street. Local depth is inward.
 function lot(district,zoning,front,start,end,depth,extra={}) {
  const right=front.side==='right',e=front.edge
  const A=edgePoint(e,start), B=edgePoint(e,end)
  const scale=(right?1:-1)/hypot(B.x-A.x,B.z-A.z)
  const dx=(B.x-A.x)*scale,dz=(B.z-A.z)*scale
  const x=(A.x+B.x)*.5, z=(A.z+B.z)*.5
  const offset=front.offset??(e.width/2+e.sidewalk.left+.14)
  const point=[x-dz*offset,z+dx*offset], w=hypot(B.x-A.x,B.z-A.z)*.5
  const at=(u,v)=>[point[0]+dx*u-dz*v,point[1]+dz*u+dx*v]
  lots.push({id:lots.length,district,polygon:[at(-w,0),at(w,0),at(w,depth),at(-w,depth)],
   front:{edge:e.id,side:front.side,point,dir:[dz,-dx]},zoning,heightHint:heights[zoning]||[0,1],groundY:WALK,seed:(random()*4294967296)>>>0,...extra})
  return lots.at(-1)
 }
 const pick=items=>items[Math.floor(random()*items.length)]
 const band=(e,side,zone,depth,dist,lo,hi,width)=>{
  const count=Math.max(1,Math.round((hi-lo)/width))
  let a=lo
  for(let i=0;i<count;i++){
   const b=i===count-1?hi:mix(lo,hi,(i+random()*.24+.88)/count)
   lot(dist,typeof zone==='string'?zone:pick(zone),{edge:e,side},a,b,depth)
   a=b
  }
 }
 // Seabreeze and the three inland streets follow the key, with block-by-block bearings.
 const sx=[881,967,1040,1100],key=keyRows.map(z=>sx.map(x=>junction(x+drift(z)+(x===881?keyOffset(z)*.87:0),z)))
 const beachNames=['Tarpon Terrace','Pelican Way','Shell Lane','Seabreeze Ave']
 for(let j=0;j<keyRows.length;j++){
  const z=keyRows[j],row=key[j],next=key[j+1],cross=z===-500||z===700
  for(let i=0;i<3;i++) street(row[i],row[i+1],cross?(z<0?'Coral Gate':'Sunray')+' Blvd':names[j]+' St',cross?'avenue':'street',{park:false})
  if(!next) continue
  for(let i=0;i<4;i++) {
   const e=street(row[i],next[i],beachNames[i],['street','avenue','alley','beach_drive'][i],{median:i===1})
   const lo=cross?18:12, hi=e.length-([-500,700].includes(keyRows[j+1])?18:12)
   const inset=Math.max(keyOffset(z),keyOffset(keyRows[j+1]))
   if(i===3) {
    band(e,'right',abs(z)<650?'deco_hotel':['deco_hotel','deco_hotel','apartment','midrise'],41,'deco_beach',lo,hi,34)
    if(z===320) lot('deco_beach','beach_club',{edge:e,side:'left'},25,100,17)
   }
   if(i===1) {
    band(e,'left',['shop','apartment','shop','parking','garage','midrise'],54,'deco_beach',lo,hi,38)
    band(e,'right',['apartment','shop','apartment','midrise'],29-inset*.43,'deco_beach',lo,hi,32)
   }
   if(i===0) band(e,'left',['apartment','midrise','house','park'],Math.min(38,31-inset*.46),'deco_beach',lo,hi,38)
  }
 }
 const isleEnd=junction(653,65),isleGate=junction(761,65)
 const islandRoad=street(isleEnd,isleGate,'Egret Isle','street',{park:false})
 street(isleGate,key[keyRows.indexOf(65)][0],'Egret Isle','street',{bridge:true,park:false})
 for(const side of ['left','right']) band(islandRoad,side,'mansion',70,'deco_beach',9,101,45)
 const {routeNodes,ramps,bays,rail}=streetscape({junction,street,lot})
 // Trestle approach rising to a navigation channel. Zero grade at both ends.
 function profile(a,b,n,fn) {
  return Array.from({length:n+1},(_,i)=>i===0?[a.x,a.y,a.z]:i===n?[b.x,b.y,b.z]:fn(i/n))
 }
 for(const z of [-500,700]){
  const a=bays[z<0?0:1],b=key[keyRows.indexOf(z)][0]
  const points=profile(a,b,64,t=>[mix(a.x,b.x,t),PAVE+13.5*sin(PI*clamp((t-.07)/.86))**2,z])
  street(a,b,(z===-500?'Coral Gate':'Sunray')+' Causeway','causeway',{points})
 }
 // Route 9. The two directional arcs are tangent to the viaducts at their ends.
 const h=11.2,main=[routeNodes[0],...[-1220,-690,25,385,1110].map(z=>junction(-700,z,h)),routeNodes[1]]
 const smooth=t=>.5-.5*cos(PI*t)
 function viaduct(a,b,name='Route 9',kind='highway'){
  const points=profile(a,b,Math.max(2,Math.ceil(hypot(b.x-a.x,b.z-a.z)/12)),t=>[mix(a.x,b.x,t),mix(a.y,b.y,smooth(a.x===0?t**1.35:t)),mix(a.z,b.z,t)])
  return street(a,b,name,kind,{points})
 }
 for(let i=1;i<main.length;i++)viaduct(main[i-1],main[i])
 const split=junction(-515,200,h),descent=junction(0,200,h)
 viaduct(split,descent,'Centro Spur')
 viaduct(descent,junction(213,200),'Centro Spur')
 for(const k of [3,4]) {
  const a=main[k],b=split
  // Two right-hand directional carriageways. Use a shared logical node for
  // navigation but sweep each link from the centre of its own pair of lanes.
  const north=k===3
  const points=profile({...a,x:a.x+4.05},{...b,z:b.z+(north?-4.65:4.65)},36,
   t=>[mix(b.x,a.x+4.05,cos(t*PI*.5)),h,mix(a.z,b.z+(north?-4.65:4.65),sin(t*PI*.5))])
  points[1][0]=points[0][0]
  points.at(-2)[2]=points.at(-1)[2]
  street(a,b,'Centro Connector','ramp',{points,fwd:north?0:2,back:north?2:0})
 }
 for(const [k,z] of [[2,-500],[5,950]]){
  // Paired local access ramps, one at each outer end of the interchange.
  const a=main[k],b=ramps[k===2?0:1]
  const points=profile({...a,x:a.x-4.05},b,40,t=>[
   -700-4.05*(1-smooth(t))-22.3*sin(t*PI)**2,
   mix(h,PAVE,smooth(clamp((t-.26)/.67))),mix(a.z,z,t)])
  points[1][0]=points[0][0]
  street(a,b,'Route 9 Access','ramp',{points,fwd:k===2?2:0,back:k===2?0:2})
 }
 const geo=geography()
 parcels({nodes,edges,lots,rail,water:geo.water,lot,edgePoint,random,pick})
 // Reallocate the surveyed right of way after fitting the parent lots.
 // The outer walk stays fixed, including the corner clearances and addresses.
 streetSections(edges)
 subdivide(lots,edges,randomStream)
 const roads={nodes,edges,lanes,clock:0}
 const city={bounds:{minX:-1600,maxX:1600,minZ:-1600,maxZ:1600},seaLevel:0,groundHeight,shoreX,beachStart:z=>1130+drift(z),
  districts:districts.map(([id,name,...p])=>({id,name,polygon:rect(...p)})),
  landmarks:landmarks.map(([id,name,x,z])=>({id,name,x,z})),treeSlots,pedSpawns,pedGraph,parkingSpots,lots,roads,
  spawns:{player:{x:1089.5,y:WALK,z:0,heading:0}},rail,...geo}
 appendMargins(city,junction,street)
 connect(city,random)
 landscaping(city,randomStream(seed^0x64509aaf))
 openSpace(city,edgePoint,randomStream(seed^0xff3817a1))
 infill(city,randomStream(seed^0x7238cf4a))
 precincts(city,keyWest)
 landingSites(city)
 airNetwork(city,edgePoint)
 terraces(city,edgePoint)
 publicWays(city,edgePoint)
 city.perches=[]
 return city
}
function streetSections(edges){
 for(const e of edges){
  if(e.points[0][0]>790||e.elevated)continue
  e.parking={left:false,right:false}
  if(e.kind!=='street'||!e.lanesFwd||!e.lanesBack)continue
  const rightOfWay=e.width+e.sidewalk.left*2
  // A shallow induction bed for two pods. The reclaimed strips are
  // continuous pedestrian aprons, clear of the private building line.
  e.laneWidth=e.suburb?3.1:3.35
  e.shoulder=.6
  e.width=2*(e.laneWidth+e.shoulder+e.halfMedian)
  e.sidewalk.left=e.sidewalk.right=(rightOfWay-e.width)*.5
 }
}
function connect(city,random) {
 const {roads,treeSlots,parkingSpots,pedSpawns,pedGraph,lots}=city
 const {nodes,edges,lanes}=roads
 const regular=e=>e.kind!=='highway'&&e.kind!=='ramp'
 const vertical=e=>abs(nodes[e.from].x-nodes[e.to].x)<abs(nodes[e.from].z-nodes[e.to].z)
 for(const n of nodes) {
  const adj=n.links.map(id=>edges[id])
  const local=adj.filter(regular)
  n.kind=adj.length>2?'intersection':adj.length===2?'joint':'end'
  n.signal=local.length>=3&&local.some(e=>e.kind==='avenue'||e.kind==='beach_drive')&&!local.some(e=>e.kind==='alley'&&e.width<6.5)
  n.phase=(n.id*37)%64
  n.corners=[]
  for(const e of adj){
   e.vertical=vertical(e)
   const cross=(local.length>=2?adj:local).filter(k=>vertical(k)!==e.vertical)
   let trim=local.length>=2?Math.max(0,...cross.map(k=>k.width*.5))+Math.max(4.6,...local.map(k=>k.sidewalk.left+.89)):0
   // On the acute side of an angled intersection the curbs intersect
   // farther down the street. Leave space beyond that point for the return.
   if(local.length>=3&&regular(e)){
    const a=edgePoint(e,n.id===e.from?0:e.length)
    for(const k of cross)if(regular(k)){
     const b=edgePoint(k,n.id===k.from?0:k.length)
     const dot=(a.dx*b.dx+a.dz*b.dz)*((n.id===e.from)===(n.id===k.from)?1:-1)
     if(dot>.1&&dot<.79){
      const tangent=(k.width+e.width*dot)*.5/Math.sqrt(1-dot*dot)
      trim=Math.max(trim,Math.min(e.length*.34,tangent+3.35))
     }
    }
   }
   const key=e.from===n.id?'start':'end'
   e[key]=regular(e)||local.length>=2?trim:0
  }
 }
 const outgoing=nodes.map(()=>[]),ped=(p,y)=>{const id=pedGraph.nodes.length;pedGraph.nodes.push({id,x:p.x,y,z:p.z});return id}
 const link=(a,b,width,crosswalk=false,signalNode,edge)=>pedGraph.edges.push({a,b,width,crosswalk,signalNode,edge})
 const cells=new Map(),regions=new Map()
 const cell=(x,z)=>Math.floor(x/64)*1024+Math.floor(z/64)
 function index(map,key,value){let list=map.get(key);if(!list)map.set(key,list=[]);list.push(value)}
 function insert(map,x,z,X,Z,item,r=0) {
  for(let i=Math.floor((Math.min(x,X)-r)/64);i<=Math.floor((Math.max(x,X)+r)/64);i++)
   for(let j=Math.floor((Math.min(z,Z)-r)/64);j<=Math.floor((Math.max(z,Z)+r)/64);j++)index(map,i*1024+j,item)
 }
 // One set of driveway setbacks controls the curb mesh, planting, parking and poles.
 const ramps=edges.filter(e=>e.kind==='ramp')
 const widths={house:1.7,garage:3.625,gas_station:3.7,parking:3.5,warehouse:4,container_yard:4.5}
 for(const e of edges)e.cuts={left:[],right:[]}
 for(const lot of lots){
  for(const child of lot.parcels){
   const r=widths[child.zoning]
   if(!r)continue
   const {edge,point:[x,z],side}=child.front,e=edges[edge]
   let d=0,best=Infinity
   for(let i=1;i<e.points.length;i++){
    const [a,,b]=e.points[i-1],[u,,v]=e.points[i],dx=u-a,dz=v-b
    const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz))
    const dist=(x-a-t*dx)**2+(z-b-t*dz)**2
    if(dist<best){best=dist;d=mix(e.lengths[i-1],e.lengths[i],t)}
   }
   e.cuts[side].push({d,r})
  }
  const xs=lot.polygon.map(p=>p[0]),zs=lot.polygon.map(p=>p[1])
  insert(regions,Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),lot)
 }
 for(const e of edges){
  const lo=e.start,hi=e.length-e.end,half=e.width*.5
  e.trees=[]; e.laneIds=[]
  for(let i=1;i<e.points.length;i++){
   const [x,y,z]=e.points[i-1],[X,Y,Z]=e.points[i]
   insert(cells,x,z,X,Z,{e,i,x,z,dx:X-x,dz:Z-z,len:e.lengths[i]-e.lengths[i-1]},half+e.sidewalk.left)
  }
  for(const dir of [1,-1]){
   const count=dir===1?e.lanesFwd:e.lanesBack,from=dir===1?e.from:e.to,to=dir===1?e.to:e.from
   const twoWay=e.lanesBack&&e.lanesFwd
   for(let i=0;i<count;i++){
    const offset=(i+.5)*e.laneWidth+(twoWay?e.halfMedian+(e.turnLane||0)*.5:-count*e.laneWidth*.5)+dir*(e.axisOffset||0)
    const a=lo+(lo>0?3.25:0),b=hi-(e.end>0?3.25:0)
    const ds=[a,...e.lengths.filter(d=>d>a&&d<b),b]
    const points=ds.map(d=>{const p=edgePoint(e,d,offset*dir);return [p.x,p.y,p.z]})
    if(dir<0)points.reverse()
    const lane={id:lanes.length,edge:e.id,dir,index:i,points,next:[],speedLimit:e.speedLimit,from,to,offset:offset*dir}
    outgoing[from].push(lane);e.laneIds.push(lane.id);lanes.push(lane)
   }
   if(!e.sidewalk.left||e.kind==='alley')continue
   const walk=e.sidewalk.left
   const off=dir*(half+walk*.62)
   let prev
   for(const d of [lo+1,...e.lengths.filter(s=>s>lo+1&&s<hi-1&&e.points.length>2),hi-1]){
    const p=edgePoint(e,d,off), id=ped(p,p.y+.15)
    if(prev!=null)link(prev,id,walk*.63,false,undefined,e.id)
    if(d===lo+1||d===hi-1)nodes[d===lo+1?e.from:e.to].corners.push({id,edge:e.id})
    prev=id
   }
   for(let d=lo+7;d<hi-5;d+=9+random()*14) {
    const p=edgePoint(e,d,off)
    if(!e.elevated||e.kind==='causeway')pedSpawns.push({x:p.x,y:p.y+.15,z:p.z})
   }
   const cuts=dir>0?e.cuts.right:e.cuts.left
   if(dir===1?e.parking.right:e.parking.left) {
    for(let d=lo+7;d<=hi-6;d+=6.6) {
     if(cuts.some(c=>abs(c.d-d)<c.r+2.8))continue
     const p=edgePoint(e,d,dir*(half-(e.section?1.1:1.3)))
     parkingSpots.push({x:p.x,y:p.y,z:p.z,heading:Math.atan2(dir*p.dx,dir*p.dz),kind:'street',edge:e.id,d})
    }
   }
   if(e.elevated||e.kind==='service')continue
   function plant(d,s,kind){
    if(s!==0)for(const c of cuts){
     const gap=c.r+1.16
     if(abs(c.d-d)>=gap)continue
     const delta=d<c.d?-gap:gap
     d=c.d+delta
     if(d<lo+5||d>hi-5)d=c.d-delta
     if(d<lo+5||d>hi-5||e.trees.some(t=>t.offset===s&&abs(t.d-d)<4))return
    }
    const p=edgePoint(e,d,s)
    if(abs(p.z-200)<15&&p.x>=-561&&p.x<218)return
    for(const arc of ramps)if(p.x< -500){
     if(arc.points.some(([x,,z])=>(p.x-x)**2+(p.z-z)**2<110))return
    }
    const tree={x:p.x,y:p.y+.15,z:p.z,kind,edge:e.id,d,offset:s}
    treeSlots.push(tree);e.trees.push(tree)
   }
   const beach=e.kind==='beach_drive'||e.kind==='avenue'&&nodes[e.from].x>=0
   const spacing=beach?12:e.suburb?29:21
   for(let d=lo+9+random()*2;d<hi-6;d+=spacing+random()*2) {
    if(abs(nodes[e.from].x+700)<100&&abs(edgePoint(e,d).x+700)<15)continue
    plant(d,dir*(half+.96),beach||random()<.42?'street_palm':'street_tree')
   }
   if(dir>0&&e.median) for(let d=lo+20;d<hi-16;d+=16+random()*3) {
    if(abs(edgePoint(e,d).x+700)>14)plant(d,0,'median_palm')
   }
  }
 }
 for(const lane of lanes){
  const exits=outgoing[lane.to].filter(l=>l.edge!==lane.edge)
  const e=edges[lane.edge],count=lane.dir>0?e.lanesFwd:e.lanesBack
  const a=lane.points.at(-2),b=lane.points.at(-1)
  for(const l of exits) {
   const [p,q]=l.points
   const cross=(b[0]-a[0])*(q[2]-p[2])-(b[2]-a[2])*(q[0]-p[0])
   const dot=(b[0]-a[0])*(q[0]-p[0])+(b[2]-a[2])*(q[2]-p[2])
   const turn=abs(cross)>abs(dot)
   const dst=edges[l.edge],last=(l.dir===1?dst.lanesFwd:dst.lanesBack)-1
   if(turn?(cross<0?lane.index===0&&l.index===0:lane.index===count-1&&l.index===last):dot>0&&Math.min(lane.index,last)===l.index)lane.next.push(l.id)
  }
  if(!lane.next.length)lane.next.push((exits[0]||outgoing[lane.to][0]).id)
 }
 // A single turning lane may feed both receiving lanes at a T or a merge.
 const served=new Set(lanes.flatMap(l=>l.next))
 for(const l of lanes)if(!served.has(l.id)){
  const feeder=lanes.find(p=>p.to===l.from && p.next.some(id=>lanes[id].edge===l.edge))
  if(feeder)feeder.next.push(l.id)
 }
 for(const n of nodes) {
  const corner=n.corners
  corner.sort((a,b)=>{
   const p=pedGraph.nodes[a.id],q=pedGraph.nodes[b.id]
   return Math.atan2(p.z-n.z,p.x-n.x)-Math.atan2(q.z-n.z,q.x-n.x)
  })
  for(let i=0;i<(corner.length===2?1:corner.length);i++) {
   const a=corner[i],b=corner[(i+1)%corner.length],cross=a.edge===b.edge
   link(a.id,b.id,cross?2.6:2,cross,cross&&n.signal?n.id:undefined,a.edge)
  }
 }
 roads.phaseAt=(nodeId,edgeId)=>{
  const n=nodes[nodeId],e=edges[edgeId]
  return (roads.clock+n.phase+(e.vertical?0:32))%64
 }
 roads.signalState=(n,e)=>{if(!nodes[n]?.signal)return 'green';const t=roads.phaseAt(n,e);return t<5&&edges[e].median?'red':t<27?'green':t<30?'yellow':'red'}
 roads.turnSignal=(n,e)=>nodes[n]?.signal&&edges[e].median&&roads.phaseAt(n,e)<5?'green':'red'
 function nearest(x,z,surface){
  let best=Infinity,lane,t=0,type,priority=-1,nearestSurface=Infinity
  const scan=arr=>{
   for(const seg of arr){
    const {e,i,dx,dz,len}=seg,ux=x-seg.x,uz=z-seg.z
    const k=clamp((ux*dx+uz*dz)/(len*len)),d=e.lengths[i-1]+k*len
    const lateral=(uz*dx-ux*dz)/len,ends=(ux*dx+uz*dz)/len-k*len
    if(surface){
     const dist=hypot(lateral,ends),half=e.width/2
     if(dist>half+e.sidewalk.left)continue
     const score=dist<=half?e.elevated?3:2:1
     if(score<priority||score===priority&&dist>=nearestSurface)continue
     priority=score;nearestSurface=dist
     const cross=(e.portal&&abs(d-e.portal)<=8.2)||(e.start&&d>=e.start&&d<e.start+2.8)||(e.end&&e.length-d>=e.end&&e.length-d<e.end+2.8)
     type=score===1?'sidewalk':e.podLane?(cross?'crosswalk':abs(lateral-e.podLane.offset)<e.podLane.width*.5?'road':'sidewalk'):e.kind==='highway'||e.kind==='ramp'?'highway':cross?'crosswalk':e.elevated?'bridge':e.halfMedian>dist&&d>e.start+14.6&&d<e.length-e.end-14.6?'grass':'road'
    } else for(const id of e.laneIds){
     const l=lanes[id],a=e.start?e.start+3.25:0,b=e.length-(e.end?e.end+3.25:0)
     const dd=(lateral-l.offset)**2+(ends+d-clamp(d,a,b))**2
     if(dd<best){best=dd;lane=l;t=clamp((d-a)/(b-a));if(l.dir<0)t=1-t}
    }
   }
  }
  const h=cell(x,z)
  scan(cells.get(h)||[])
  if(surface)return type
  for(let r=1;r<=34&&best>((r-1)*64)**2;r++){
   for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)if(abs(i)===r||abs(j)===r)scan(cells.get(h+i*1024+j)||[])
  }
  return {lane,t,distance:Math.sqrt(best)}
 }
 roads.nearestLane=(x,z)=>nearest(x,z,false)
 city.isWater=(x,z)=>groundHeight(x,z)<=0
 city.lotAt=(x,z)=>{
  for(const l of regions.get(cell(x,z))||[]){
   const p=l.polygon
   if(p.every(([a,b],i)=>{const [c,d]=p[(i+1)%4];return (c-a)*(z-b)>=(d-b)*(x-a)}))return l
  }
 }
 city.surfaceAt=(x,z)=>{
  const road=nearest(x,z,true)
  if(road)return road
  if(city.isWater(x,z))return 'water'
  const l=city.lotAt(x,z)
  if(l)return l.zoning==='plaza'?'plaza':l.zoning==='park'?'grass':'lot'
  if(x>800&&x>keyWest(z)+3.1&&x<keyWest(z)+6.5&&abs(z)<1440)return 'sidewalk'
  if(x>1110+drift(z)&&x<city.beachStart(z)+5&&abs(z-48-128*Math.round((z-48)/128))<1.84)return 'sidewalk'
  return x>city.beachStart(z)?'sand':'grass'
 }
}


function landscaping(city,random){
 const {treeSlots,roads,pedGraph}=city
 function plant(x,z,kind,y=PAVE-.038){treeSlots.push({x,z,y,kind})}
 for(const e of roads.edges)if(e.kind==='avenue'&&e.median){
  for(let d=e.start+17;d<e.length-e.end-17;d+=3.25+random()*3.6){
   const p=edgePoint(e,d)
   if(abs(p.x+700)<14||abs(p.z-200)<13&&p.x<225||e.trees.some(t=>abs(t.d-d)<1.3&&t.offset===0))continue
   plant(p.x,p.z,'hedge',PAVE+.151)
  }
 }
 // Shaded approaches between Seabreeze and Nature's beach access stations.
 city.beachLinks=[]
 let prev
 for(let i=-11;i<=11;i++){
  const z=48+i*128, x=city.beachStart(z),end=x+6
  if(z>338&&z<428)continue
  city.beachLinks.push({z,x})
  const walk=pedGraph.edges.find(e=>{
   const p=pedGraph.nodes[e.a],q=pedGraph.nodes[e.b]
   return p.x>x-22&&p.x<x-16&&q.x>x-22&&q.x<x-16&&p.z<z&&q.z>z
  })
  let start
  if(walk){
   const p=pedGraph.nodes[walk.a],q=pedGraph.nodes[walk.b]
   start=pedGraph.nodes.length
   pedGraph.nodes.push({id:start,x:mix(p.x,q.x,(z-p.z)/(q.z-p.z)),z,y:WALK})
   pedGraph.edges.push({...walk,a:start});walk.b=start
  }else start=pedGraph.nodes.reduce((best,p)=>p.x<x-16&&p.x>x-22&&(!best||abs(p.z-z)<abs(best.z-z))?p:best,null)?.id
  const id=pedGraph.nodes.length
  pedGraph.nodes.push({id,x:end,z,y:1.989})
  if(start!=null)pedGraph.edges.push({a:start,b:id,width:2.69,crosswalk:false})
  if(prev!=null){
   const mid=pedGraph.nodes.length,half=(z+pedGraph.nodes[prev].z)*.5
   pedGraph.nodes.push({id:mid,x:city.beachStart(half)+6,z:half,y:1.989})
   pedGraph.edges.push({a:prev,b:mid,width:3.45,crosswalk:false},{a:mid,b:id,width:3.45,crosswalk:false})
  }
  prev=id
 }
 for(let z=-1445;z<1440;z+=3.7+random()*1.3){
  if(abs(z-48-128*Math.round((z-48)/128))<4.9||z>338&&z<430)continue
  const x=city.beachStart(z)-9.7+random()*5.1
  if(random()<.24)plant(x,z,random()>.78?'street_tree':'street_palm')
  else if(random()>.27)for(let i=0;i<3;i++)plant(x+random()-.5,z+i*.99,'hedge')
 }
 for(let z=-1437;z<1440;z+=8+random()*9){
  if([-500,65,700].some(c=>abs(z-c)<23))continue
  const x=keyWest(z)+9+random()*9
  plant(x,z,random()>.43?'street_palm':'street_tree')
  for(let i=0;i<4;i++)plant(x+random()*2-1,z+random()*6-3,'hedge')
 }
 // Sparse native screening on the embankments. Exclude both ramp clearances.
 const links=roads.edges.filter(e=>e.kind==='ramp')
 for(let z=-1410;z<1320;z+=4+random()*8){
  if(roads.edges.some(e=>!e.elevated&&e.points[0][0]<=-676&&e.points.at(-1)[0]>=-724&&abs(z-e.points[0][2])<18))continue
  for(const s of [-1,1]){
   let x=-700+s*(17+random()*6.5)
   // Keep the buffer inside the public strip when rear property lines
   // come up to the viaduct. Reserve clearance for the understory too.
   const vacant=(x,z)=>!city.lotAt(x,z)&&city.surfaceAt(x,z)==='grass'
   for(;abs(x+700)>14&&!vacant(x+2*s,z);x-=s){}
   if(!vacant(x,z)||!vacant(x+1.25*s,z)||links.some(e=>e.points.some(([a,,b])=>(x-a)**2+(z-b)**2<144)))continue
   plant(x,z,random()>.22?'street_tree':'street_palm')
   for(let j=0;j<4;j++){
    const X=x+random()*3-1.5,Z=z+random()*4-2
    if(vacant(X,Z))plant(X,Z,'hedge')
   }
  }
 }
}
