import {edgePoint} from './layout.js'
import {fixtures} from './fixtures.js'
import {models} from './models.js'
import {boulevard} from './boulevard.js'
import {crown} from './streets.js'
const {abs,atan2,PI,sin,cos}=Math
export function furnish(game,city,add){
 const kit=fixtures(game,city),{put}=kit
 models(kit)
 const rng=game.rng('city:utilities')
 const {nodes,edges}=city.roads
 let lamps=0
 function light(x,y,z,color,intensity,range,spot){
  game.render.lights.addStatic({position:[x,y,z],color,intensity,range,spot,nightOnly:true});lamps++
 }
 function pole(x,y,z,h=.86,r=.125,tag='pole'){
  game.physics.addCylinder({center:[x,y+h*.5,z],radius:r,halfHeight:h*.5,tag})
 }
 boulevard(game,city,kit,add,light,pole)
 for(const e of edges){
  if(!e.heritage)continue
  const lo=e.start,hi=e.length-e.end,half=e.width*.5
  const deco=e.kind==='beach_drive',minor=e.kind==='alley'||e.kind==='service'
  function point(d,off){
   const p=edgePoint(e,d,off)
   p.angle=atan2(p.dx,p.dz)
   return p
  }
  function onRoad(type,d,off){
   const p=point(d,off),y=p.y+(1-abs(off)/half)*.045+crown(e,d)
   put(type,p.x,y,p.z,p.angle)
  }
  if(!minor){
   for(let d=lo+5;d<hi-4;d+=7.5) {
    if(!e.median)onRoad('reflector',d,0)
    else for(const s of [-1,1])onRoad('reflector',d,s*(e.halfMedian+3.4))
   }
  }
  if(!e.elevated&&!minor){
   onRoad('cover',lo+13+rng()*(hi-lo-24),e.halfMedian+1.26)
   for(const s of [-1,1])onRoad('grate',s>0?lo+4.4:hi-4.4,s*(half-.235))
  }
  if(e.kind==='alley')continue
  for(const tree of e.trees){
   if(tree.kind==='median_palm')continue
   put('pit',tree.x,tree.y,tree.z,point(tree.d,0).angle)
   if(deco||tree.kind==='street_palm'&&rng()<.11)light(tree.x+.53,tree.y+.22,tree.z,0xffbd7e,4.5,5.6,{direction:[-.12,1,0],angle:.64,penumbra:.7})
  }
  for(const s of [-1,1]){
   const offset=s*(half+.861),spots=(s>0?e.cuts.right:e.cuts.left).map(c=>[c.d,c.r+.32])
   for(const t of e.trees)if(t.offset*s>0)spots.push([t.d,1.08])
   const reserve=(d,r=.6)=>{
    if(d<lo+4.5||d>hi-4.5||spots.some(([v,w])=>abs(v-d)<r+w))return false
    spots.push([d,r]);return true
   }
   function place(type,d,radius=.35,label='',inward=0){
    if(!reserve(d,radius))return
    const p=point(d,offset+s*inward),a=p.angle+PI*s*.5,y=p.y+.15
    const angle=['parking','stop','speed'].includes(type)?p.angle+(s>0?PI:0):a
    put(type,p.x,y,p.z,angle,0,label)
    if(['bench','shelter','rack'].includes(type)){
     game.physics.addBox({center:[p.x,y+.45,p.z],half:[radius*.87,.45,type==='shelter'?.63:.294],rotY:a,tag:type})
    }else if(type==='cabinet'||type==='wheelBin'){
     game.physics.addBox({center:[p.x,y+.55,p.z],half:[radius*.78,.55,.32],rotY:a,tag:type})
    }else pole(p.x,y,p.z,type==='hydrant'?.72:type==='bin'?1:type==='camera'?5.65:1.5,type==='bin'?.324:type==='hydrant'?.155:.102,type)
    return true
   }
   function nearby(type,d,r,label='',reach=5){
    for(let k=0;k<=reach;k++){
     if(place(type,d+k,r,label)||k&&place(type,d-k,r,label))return true
    }
    return false
   }
   const lantern=e.kind!=='avenue'
   const pitch=lantern?25:33
   for(let dest=lo+6.8+(s>0?0:pitch*.51);dest<hi-4;dest+=pitch){
    let d=dest
    for(const j of [0,2,-2,4,-4])if(reserve(dest+j)){d=dest+j;break}else d=NaN
    if(!isFinite(d))continue
    const p=point(d,offset),a=p.angle+PI*s*.5,y=p.y+.15
    const type=lantern?'beacon':'cobra'
    put(type,p.x,y,p.z,a);pole(p.x,y,p.z,lantern?5:8,.143)
    const q=point(d,offset-(lantern?0:2.78)*s)
    if(lantern)light(q.x,y+5.27,q.z,0xffc998,76,23)
    else light(q.x,y+9.47,q.z,0xffd7b1,99,26,{direction:[sin(a)*.153,-1,cos(a)*.153],angle:1.39,penumbra:.32})
   }
   if(e.elevated)continue
   const length=hi-lo

   if(!e.suburb&&!minor&&length>42&&(deco||e.kind==='avenue'||rng()<.3)){
    if(e.id%4===0&&s===1&&e.sidewalk.left>3.7)place('shelter',lo+length*.635,2.39,rng()>.5?'*SOLEIL':'*CORAL',.25)
    place('bench',lo+length*.29,1.14)
    place('bin',lo+length*.29+1.86,.42)
    if(deco||e.id%4===2)place('rack',lo+length*.782,.91)
    if(deco)place('news',lo+length*.412,.37,'DAILY')
   }
   if(deco||e.parking.left&&!e.suburb&&e.id%2===0){
    place('kiosk',lo+length*.465,.36,'PAY')
    place('parking',hi-5.19,.238,'NO PARKING')
   }
   if(deco||s===1&&rng()>.28)place('hydrant',lo+length*.74,.38)
   if(s>0&&e.kind==='avenue'||e.id%9===1)place('speed',lo+18,.286,e.kind==='avenue'?'35':'25')
   if(deco&&s<0){
    place('blade',hi-7.5,.976,'Beach Access')
    for(const k of [5,6.7,8.4])place('bollard',lo+k,.19)
   }
   const n=nodes[s>0?e.to:e.from]
   if(!n.signal&&n.links.length>2&&!deco)nearby('stop',s>0?hi-4.78:lo+4.78,.15,'STOP',3)
   if(!e.lanesFwd||!e.lanesBack)nearby('oneWay',s>0?lo+6:hi-6,.58,(s>0)===!!e.lanesFwd?'ONE WAY L':'ONE WAY R')
  }
 }
 for(const n of nodes)if(n.signal&&city.isHeritage(n.x,n.z))for(const id of n.links){
  const e=edges[id],dir=n.id===e.from?1:-1
  if(!e.sidewalk.left||!(dir>0?e.lanesBack:e.lanesFwd))continue
  const p=edgePoint(e,dir>0?0:e.length),u=p.dx*dir,v=p.dz*dir
  const cross=edges[n.links.find(k=>edges[k].vertical!==e.vertical)]
  if(!cross)continue
  const side=e.width*.5+1.33,dist=cross.width*.5+1.54
  // At an oblique crossing the opposing curb follows its own bearing.
  // Offset the mast from that exit so the upright never lands in a lane.
  const out=n.links.map(i=>edges[i]).find(k=>k!==e&&k.vertical===e.vertical&&k.sidewalk.left)
  const other=out&&edgePoint(out,out.from===n.id?0:out.length)
  const sign=out?.from===n.id?-1:1
  const ox=other?other.dx*sign:u,oz=other?other.dz*sign:v
  const r=out?out.width*.5+1.33:side
  const x=n.x-ox*dist+oz*r,z=n.z-oz*dist-ox*r
  if(abs(x+700)<11||abs(z-200)<11&&x<213&&x> -548)continue
  const type=e.kind==='avenue'||e.kind==='causeway'?'mast2':e.width<11?'mast3':'mast'
  put(type,x,n.y+.15,z,atan2(u,v),n.phase+(e.vertical?0:32)+(e.median?128:0),cross.name)
  pole(x,n.y+.15,z,6.7,.217,'signal')
  light(x-v*(side-1.8),n.y+5.87,z+u*(side-1.8),0xffbc67,2.2,5)
 }
 for(const {x,z} of city.beachLinks){
  for(const s of [-1,1]){
   put('bollard',x-15.73,1.94,z+1.54*s)
   pole(x-15.73,1.94,z+1.54*s,.89,.113,'bollard')
  }
  put('blade',x-13.45,1.78,z-2.4,-PI*.5,0,'Starling Beach')
 }

 city.stats.lights=lamps
 return kit.finish()
}
