import {edgePoint} from './layout.js'
import {plant} from './planting.js'
const {PI,sin,cos,atan2,max,abs,round}=Math
const bone=0xf1e0c2,carbon=0x24313b,brass=0xc79961,glow=0xffd598,ice=0x6ad9dd,clay=0xbd583e
const finish=[clay,0x397577,0xde8746,0x428f8d,0xcf684b,0x934760,0xd49b50]

// All of the moving light stays in the shared fixture shader. The counter,
// trays, hot-drink machine and bistro tables are fixed instanced assemblies.
function concessions({model}){
 model('bazaar',118,({bevel,box,pole,tube,face})=>{
  bevel(0,.425,.6,3.9,.81,.62,carbon,13,undefined,.068)
  bevel(0,.91,.6,4.13,.154,.826,bone,12,undefined,.051)
  for(const s of [-1,1]){
   bevel(s*1.28,.456,.929,1.21,.611,.066,brass,13)
   for(let i=0;i<6;i++)box(s*(.79+.194*i),.454,.964,.032,.569,.053,carbon,10)
   for(const t of [-1,1]){
    const x=s*2.165,z=t*1.013
    pole(x,0,z,.071,2.923,brass,13,8,.63)
    pole(x,0,z,.103,.315,carbon,13,8,.86)
    tube([x,2.21,z],[x*.7,3.156,z*1.08],.031,brass,10,5)
   }
   pole(1.37*s,2.93,1.166,.024,.302,brass,13,6)
   pole(1.74*s,2.174,.383,.096,.24,glow,18,9,.63)
   pole(1.74*s,2.411,.383,.036,.685,brass,13,6)
   box(s*2.17,1.372,1.021,.074,.669,.069,glow,18)
   box(s*1.03,2.69,.27,1.89,.06,.091,glow,18)
  }
  bevel(0,.472,.945,.58,.47,.054,carbon,13)
  face(0,.472,.978,.39,.39,20)
  box(0,.81,.973,3.862,.026,.065,glow,18)
  bevel(0,.48,-.928,4.26,.965,.488,0x725140,12)
  box(0,1.54,-1.068,4.37,1.233,.067,carbon,10)
  for(const y of [1.122,1.71,2.14])box(0,y,-.928,4.27,.062,.39,brass,13)
  face(-.87,1.405,-1.018,2.13,.481,23)
  bevel(0,2.59,1.16,3.44,.788,.104,carbon,13)
  face(0,2.59,1.221,3.31,.713,26)
  box(0,2.188,1.154,3.39,.031,.077,glow,18)
  face(-2.173,1.829,0,1.77,.687,26,[0,-PI*.5,0])
  face(2.173,1.829,0,1.77,.687,26,[0,PI*.5,0])
  for(const s of [-1,1])box(s*2.152,1.83,0,.038,.763,1.85,carbon,13)
 })
 model('goods',55,({box,bevel,pole,oval})=>{
  // Two sizes of cups, stacks of tins, shallow trays of citrus and a
  // ceramic brewing head with a copper reservoir.
  for(let j=0;j<3;j++){
   const x=.158+j*.632
   box(x,1.017,.67,.608,.093,.585,0x866042,12)
   for(let i=0;i<5;i++)oval(x+.18*cos(i*2.51),1.112+.078*(i===4),.69+.167*sin(i*2.51),.171,.155,.154,[0xe79827,0xbf4338,0x91a936][j],12,5)
  }
  for(let i=0;i<7;i++)pole(.32+i*.208,1.14,-.876,.082,.267+i%3*.037,[clay,ice,bone][i%3],12,6)
  for(let i=0;i<4;i++)pole(-.34-i*.142,.954,.657,.048,.209,i===1?clay:bone,12,7,1.28)
  bevel(-1.362,1.209,.59,.631,.457,.537,0x1d5858,13,undefined,.047)
  box(-1.35,1.369,.865,.44,.081,.017,glow,18)
  pole(-1.349,1.426,.557,.168,.248,brass,13,10,.76)
  for(let i=0;i<6;i++){
   const x=-1.66+i*.677,y=1.769+i%2*.057
   pole(x,y,-.89,.149,.23,finish[i],12,7,.63)
  }
 },false)
 model('bistro',92,({box,pole,tube,bevel})=>{
  pole(0,.018,0,.316,.058,carbon,13,10,.81)
  pole(0,.072,0,.078,.663,brass,13,8,.65)
  pole(0,.69,0,.46,.043,brass,13,16,1.047)
  pole(0,.733,0,.482,.034,bone,12,16,.947)
  for(const s of [-1,1]){
   const x=s*.804
   // Cantilevered chairs face the tabletop, leaving the walkway clear.
   for(const v of [-1,1]){
    const z=v*.184
    tube([x+s*.143,.023,z],[x-s*.151,.463,z],.022,brass,13,5)
    tube([x-s*.151,.027,z],[x+s*.222,.81,z],.022,carbon,13,5)
   }
   bevel(x,.464,0,.413,.065,.47,0x9b4939,12)
   bevel(x+s*.213,.738,0,.046,.229,.445,0x98503e,12,[0,0,-s*.17])
   pole(s*.237,.767,.06*s,.048,.111,0x568478,12,7,1.18)
  }
  pole(0,.766,0,.089,.164,brass,13,8,.62)
  pole(0,.928,0,.05,.039,glow,18,7)
 })
 model('courier',84,({bevel,box,oval,pole,tube,face})=>{
  bevel(0,.209,0,.623,.134,.896,carbon,13,undefined,.054)
  bevel(0,.283,0,.641,.033,.921,ice,18)
  bevel(0,.52,0,.69,.432,.948,bone,12,undefined,.124)
  bevel(0,.764,-.044,.659,.1,.846,brass,13)
  bevel(0,.638,.451,.583,.157,.118,carbon,13,undefined,.046)
  for(const s of [-1,1]){
   oval(.144*s,.649,.509,.074,.058,.03,ice,24,7)
   face(.346*s,.504,-.01,.48,.182,23,[0,s*PI*.5,0])
   bevel(.339*s,.646,0,.024,.033,.661,carbon,13)
   for(const k of [-1,1])box(.342*s,.518,.298*k,.029,.228,.047,brass,13)
   for(const t of [-1,1]){
    tube([.252*s,.133,.296*t],[.357*s,.133,.296*t],.132,carbon,13,10)
    tube([.355*s,.133,.296*t],[.369*s,.133,.296*t],.08,brass,13,10)
   }
  }
  bevel(0,.832,.096,.269,.074,.057,carbon,13)
  pole(.18,.8,-.324,.018,.328,carbon,10,6)
  oval(.18,1.111,-.324,.187,.136,.195,carbon,13,8)
  oval(.18,1.111,-.231,.081,.061,.033,ice,21,7)
  pole(.18,1.168,-.324,.033,.056,glow,24,7)
 })
}

// A bowed membrane spans the counter. Its copper edge spar
// and channel light meet the turned posts at the four low points.
function awning({model},tone,color){
 model('silk'+tone,151,({tube,box})=>{
  for(let i=0;i<10;i++){
   const x=(i-4.5)*.498,h=3.43-.69*(x/2.5)**2
   box(x,h,0,.516,.104,3.71,i===1||i===8?bone:color,12,[0,0,-x*.221])
   for(const s of [-1,1])box(x,h-.076,s*1.856,.52,.191,.055,i===1||i===8?bone:color,12,[0,0,-x*.221])
  }
  for(const s of [-1,1]){
   tube([s*2.213,2.614,-1.77],[s*2.213,2.614,1.77],.051,brass,10,6)
   tube([s*2.213,2.522,-1.77],[s*2.213,2.522,1.77],.031,glow,18,6)
  }
 })
}

export function commons(game,city,kit,art,add,light,pole){
 const {put}=kit
 concessions(kit)
 for(const [i,c] of [0xb9583d,0x277b75,0xe59a36].entries())awning(kit,i,c)
 const counters=city.marketStalls=[],bots=city.deliveryBots=[],tables=city.cafeTables=[]
 for(const e of city.roads.edges){
  if(!e.podLane)continue
  function frame(d,s){
   const p=edgePoint(e,d,s),a=atan2(-p.dz,p.dx),q=[p.x,p.y+.045,p.z]
   return {p,q,a,f:art.frame(q,a)}
  }
  const major=!!e.cycleway,market=e.surfaceType==='market'
  for(const [i,b] of e.gardenIslands.entries()){
   const {a,f}=frame(b.d,b.offset),L=b.length,w=b.width
   const irrigated=b.rill,side=b.offset>0?-1:1
   const z=irrigated?-side*w*.156:0,depth=irrigated?w*.675:w
   const inside=irrigated?w*.16:w*.5
   function bed(u,t,y){return f(u*L,y,side*w*t)}
   const corners=[[-.5,-.29],[-.48,-.5],[.48,-.5],[.5,-.29],[.5,inside/w-.084],[.484,inside/w],[-.484,inside/w],[-.5,inside/w-.084]]
   for(let j=0;j<corners.length;j++){
    const l=corners[j],r=corners[(j+1)%corners.length]
    const p=bed(...l,.176),v=bed(...r,.176)
    add('stator',p,v,bed(...r,-.007),bed(...l,-.007))
    add('planted',f(0,.176,z),p,v)
   }
   if(irrigated){
    const edge=.5*w
    const slab=(s,t,h,k)=>add(k,bed(-.48,s,h),bed(.48,s,h),bed(.48,t,h),bed(-.48,t,h))
    slab(.16,.5,.099,'basin')
    for(const t of [.16,.5]){
     const h=t===.5?.14:.183
     const x=side*t*w
     add('stator',f(-L*.48,0,x),f(L*.48,0,x),f(L*.48,h,x),f(-L*.48,h,x))
     slab(t-.025,t+.025,h,'shell')
     slab(t-.008,t+.008,h+.005,'flux')
    }
    for(const s of [-1,1])art.line('shell',f(.48*L*s,0,side*inside),f(.48*L*s,0,side*edge),.092,.147)
   }
   const n=max(2,round(L/3.35))
   for(let j=0;j<n;j++){
    const x=((j+.5)/n-.5)*L,seed=j*1.98+b.d*.38
    plant(city,j%3?'canopyBed':'rimBed',f(x,.15,z),a,L/n*1.12,.61+.21*sin(seed),depth*1.09)
    if(j%2===1)plant(city,'lily',f(x-.62,.174,z+.22*depth),seed,.84+.24*sin(seed))
   }
   // Retain every existing median specimen and the split guideway piers.
   const sculpture=!major&&e.surfaceType==='plaza'&&i===2
   if(sculpture){
    const centre=f(0,.17,z)
    put('art',...centre,a,0,'',.46)
    pole(...centre,2.56,.436,'plaza art')
   }
   const vacant=!sculpture&&!e.trees.some(t=>t.offset===0&&abs(t.d-b.d)<6.85)
   if(vacant&&(major||i%3===1)&&(!major||e.name!=='Alameda Ave'&&e.name!=='Avenida Naranja')){
    // Keep the crown off the stall roofs and the bike path. The market
    // cultivar has a higher branch line and a narrow, upright canopy.
    const base=f(.02*L,.17,market?-.654:z),species=major&&!market&&i%2?'tree0':'tree2'
    const size=major?.52+.073*sin(b.d):.51+.104*cos(b.d)
    plant(city,species,base,b.d,market?.344:size,size*1.11)
    pole(...base,2.9,.16,'garden')
   }
   game.physics.addBox({center:f(0,.135,z),half:[.48*L,.146,depth*.477],rotY:a,tag:'public bed'})
  }
  if(!major)continue
  for(const [i,b] of e.frontages.entries()){
   const {q,a,f}=frame(b.d,b.offset),style=b.style
   if(b.purpose==='stall'){
    const label=(e.id*5+i*7)%16
    put('bazaar',...q,a,style,label)
    put('goods',...q,a,style,label)
    put('silk'+style%3,...q,a)
    for(const s of [-1,1])game.physics.addBox({center:f(0,.486,s>0?.6:-.927),half:[2,.48,.336],rotY:a,tag:'market counter'})
    light(...f(0,2.225,.52),0xffcb93,25,6.8)
    counters.push({edgeId:e.id,position:q,heading:a,label})
   }else if(b.purpose==='cafe'){
    for(const s of [-1,1]){
     const loc=f(s*1.45,.005,.035)
     const yaw=a+s*.29,table=art.frame(loc,yaw)
     put('bistro',...loc,yaw)
     const seats=[-1,1].map(side=>{
      const [x,y,z]=table(side*.8,0,0)
      return {x,y,z,heading:yaw-side*PI*.5}
     })
     tables.push({edgeId:e.id,position:loc,seats})
     pole(...loc,.734,.477,'cafe')
    }
    if(style%2===0||market)art.sail(f,0,.14,5.84,2.98,3.28)
    light(...f(0,2.62,0),0xffdfa5,18,6)
   }else if(b.purpose==='art'){
    put('art',...q,a,0,'',.71);pole(...q,3,.87,'monument')
   }else if(b.purpose==='lounge'){
    put('bench',...q,a)
    for(const s of [-1,1])put('bollard',...f(s*1.77,0,.28),a)
   }
   if(b.purpose==='bot'||market&&b.purpose==='cafe'){
    const p=f(-3.116,0,.61)
    put('courier',...p,a-.72,style,style+5)
    bots.push({edgeId:e.id,position:p,heading:a-.72})
   }
  }
  // A pair of bronze threshold lights protects each car-free end without
  // fencing the gaps where the two-wheel path and the pod track continue.
  for(const d of [e.start+1.14,e.length-e.end-1.14]){
   for(const x of [1.41,4.13,8.27]){
    const {q,a}=frame(d,x)
    put('bollard',...q,a);pole(...q,.874,.115,'bollard')
   }
  }
 }
}
