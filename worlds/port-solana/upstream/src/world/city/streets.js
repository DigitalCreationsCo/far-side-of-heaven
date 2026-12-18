import {edgePoint,clamp,mix,PAVE} from './layout.js'
const kinds={street:1,beach_drive:2,alley:3,avenue:4,highway:5,ramp:6,service:7,causeway:8}
const {hypot,min,max,abs,cos,sin,PI}=Math
const at=(p,x,y)=>[p.x-p.dz*x,p.y+y,p.z+p.dx*x]
export function crown(e,d) {
 if(e.heritage&&e.suburb&&e.kind==='street'&&e.id%4===0)return max(0,1-abs(d-e.length*.5)/1.65)*.074
 return 0
}
// Match the shoulders to the receiving viaduct without crossing its divider.
export function flare(e,d,s){
 if(e.kind!=='ramp'||e.end||s*(e.points[0][2]-200)<0)return s
 return s+Math.sign(s)*.4*clamp((d-e.length+30)/30)*clamp((abs(s)-1.9)/2.2)
}
function roadSection(e,d){
 const p=edgePoint(e,d),r=e.width*.5,L=e.length-e.start-e.end
 const code=e.section||(e.kind==='ramp'?6:!e.lanesBack?9:!e.lanesFwd?10:kinds[e.kind])
 const asphalt=code+.06+.86*((e.id*17%37)/37)
 const bump=crown(e,d), x=d-e.start
 const point=s=>[...at(p,flare(e,d,s),bump+(1-abs(s)/r)*.045),s,x,r,e.halfMedian,L,asphalt]
 return [point(-r),point(0),point(r)]
}
// The former carriageway is now continuous civic paving. The service
// track and the two-wheel ribbon are cut directly into it, never overlaid.
function publicSection(emit,e,marks){
 const r=e.width*.5,track=e.podLane,cycle=e.cycleway
 let edge=-r
 const intervals=[]
 for(const lane of [cycle,track]){
  if(!lane)continue
  const x=lane.offset,w=lane.width/2
  intervals.push([edge,x-w],[x-w,x+w,lane]);edge=x+w
 }
 intervals.push([edge,r])
 let last
 for(const d of marks){
  const p=edgePoint(e,d)
  function point(p,s,lane){
   const xyz=at(p,s,.045)
   if(!lane)return xyz
   return [...xyz,s-lane.offset,p.d,lane.width*.5,0,e.length,lane===track?1:-1]
  }
  p.d=d-e.start
  if(last)for(const [a,b,lane] of intervals){
   const k=!lane?'atrium':lane===track?'smartway':'cycle'
   emit(k,point(last,a,lane),point(last,b,lane),point(p,b,lane),point(p,a,lane))
  }
  last=p
 }
}
function path(e,d,side,tails){
 const p=edgePoint(e,d),w=e.sidewalk.left+.145,half=e.width*.5,b=min(d-e.start,e.length-e.end-d)
 const ramp=e.kind!=='alley'&&e.kind!=='service'?clamp(min(b/.5,(3.28-b)/.65)):0
 let dip=ramp
 for(const cut of tails)dip=max(dip,clamp((cut.r+.95-abs(cut.d-d))/.95))
 const h=.15-dip*.136,paint=(e.suburb||e.kind==='alley'||e.id%7===2)?0:1+e.id%6
 function mark(s,y,k=1){return [...at(p,side*(half+s),y),k?s+y:s,d,w,k,b,paint]}
 return [mark(0,-.055),mark(.012,h-.019),mark(.044,h),mark(.248,h),mark(.248,h,0),mark(1.14,h*.53+.0705,0),mark(w,.15,0),mark(w,-.048,0)]
}
function sidewalk(add,a,b) {
 for(const i of [0,1,2,4,5,6])add(i===4||i===5?'walk':'curb',a[i],a[i+1],b[i+1],b[i])
}
function deckEdge(e,d,side){
 const p=edgePoint(e,d),r=e.width*.5+e.sidewalk.left
 const column=(s,y)=>[...at(p,flare(e,d,s*side),y),s+d*.075,d+y]
 const road=e.kind==='ramp'||e.kind==='highway'
 return [column(0,-1.31),column(r*.67,-1.31),column(r*.79,-.69),column(r,-.39),column(r,road?.015:.15)]
}
function span(add,a,b,k){
 for(let i=1;i<a.length;i++)add(k,a[i-1],b[i-1],b[i],a[i])
}
function island(add,e,lo,hi) {
 const h=e.halfMedian, start=lo+14.6, end=hi-14.6
 if(h<1||end-start<4||e.elevated)return
 let last
 const sweep=e.lengths.filter(d=>d>start+1.5&&d<end-1.5).map(d=>[d,1])
 for(const [d,f] of [[start,.015],[start+.31,.65],[start+.84,.93],[start+1.5,1],...sweep,[end-1.5,1],[end-.84,.93],[end-.31,.65],[end,.015]]){
  const p=edgePoint(e,d)
  const line=[[-h,.03],[-h,.19],[.22-h,.19],[.22-h,.162],[h-.22,.162],[h-.22,.19],[h,.19],[h,.03]]
   .map(([s,y])=>[...at(p,s*f,y),s,d])
  if(last)for(let i=1;i<line.length;i++)add(i===4?'planted':'island',last[i-1],line[i-1],line[i],last[i])
  last=line
 }
}
const modern={road:'smartway',walk:'atrium',curb:'atrium',island:'atrium',deck:'shell'}
const glass={...modern,road:'ribbon',walk:'ribbon'}
export function streets(game,city,emit){
 const modernFace=(k,...args)=>emit(modern[k]||k,...args)
 const glassFace=(k,...args)=>emit(glass[k]||k,...args)
 const {nodes,edges}=city.roads
 for(const e of edges){
  const add=e.heritage?emit:e.kind==='causeway'?glassFace:modernFace
  const lo=e.start,hi=e.length-e.end
  let prev
  const distances=e.lengths.filter(d=>d>lo&&d<hi)
  if(e.heritage&&e.suburb&&e.kind==='street'&&e.id%4===0)distances.push(e.length*.5-1.65,e.length*.5,e.length*.5+1.65)
  if(e.podLane)publicSection(emit,e,[lo,...distances,hi])
  else for(const d of [lo,...distances,hi]){
   const sec=roadSection(e,d)
   if(prev)span(add,prev,sec,'road')
   prev=sec
  }
  for(const side of [-1,1]){
   if(e.elevated&&e.kind!=='causeway'){
    let back
    for(const d of [lo,...distances,hi]){
     const line=deckEdge(e,d,side)
     if(back)span(add,back,line,'shell')
     back=line
    }
   }
   if(!e.sidewalk.left)continue
   const cuts=e.heritage?(side>0?e.cuts.right:e.cuts.left):e.portal?[{d:e.portal,r:7.9}]:[]
   let last
   const marks=[lo,hi,...distances]
   for(const t of [.52,2.62,3.28,6.2])marks.push(lo+t,hi-t)
   for(const {d,r} of cuts)for(const delta of [-r-.95,-r,r,r+.95]){
    if(d+delta>lo&&d+delta<hi)marks.push(d+delta)
   }
   for(const d of marks.sort((a,b)=>a-b)){
    const line=path(e,d,side,cuts)
    if(last)sidewalk(add,last,line)
    last=line
   }
  }
  if(e.median&&!e.podLane){
   if(e.portal){
    island(add,e,lo,e.portal+14.6-8.2)
    island(add,e,e.portal-14.6+8.2,hi)
   }else island(add,e,lo,hi)
  }
 }
 // Stitch the throat of each road into a single fan. Quadratic returns use
 // incoming tangents, so irregular intersections meet without a square seam.
 for(const n of nodes) {
  if(n.y>PAVE+.01)continue
  const add=city.isHeritage(n.x,n.z)?emit:n.links.some(i=>edges[i].podLane)?((k,...args)=>emit('atrium',...args)):modernFace
  const origin=[n.x,n.y+.045,n.z]
  const approaches=n.links.map(id=>{
   const e=edges[id],dir=e.from===n.id?1:-1,d=dir>0?e.start:e.length-e.end
   const p=edgePoint(e,d),dx=p.dx*dir,dz=p.dz*dir
   const m=roadSection(e,d),a=m[1-dir],b=m[1+dir]
   if(e.podLane)a[1]=b[1]=m[1][1]
   return {e,angle:Math.atan2(dz,dx),a,b,m:m[1],dx,dz,width:max(1.18,e.sidewalk.left+.145)}
  }).sort((a,b)=>a.angle-b.angle)
  for(let j=0;j<approaches.length;j++){
   const A=approaches[j],B=approaches[(j+1)%approaches.length]
   const plain=p=>p.slice(0,3)
   if(approaches.length>1){
    add('road',origin,plain(A.a),plain(A.m));add('road',origin,plain(A.m),plain(A.b))
   }
   const a=A.b,b=B.a,gap=hypot(b[0]-a[0],b[2]-a[2])
   const det=A.dx*B.dz-A.dz*B.dx
   const bend=abs(det)>.24
   const radius=bend?clamp(((a[0]-b[0])*B.dz-(a[2]-b[2])*B.dx)/det,0,gap):0
   const cx=bend?a[0]-A.dx*radius:(a[0]+b[0])/2,cz=bend?a[2]-A.dz*radius:(a[2]+b[2])/2
   let prev,last
   const end=approaches.length===1,N=end?24:bend?7:1
   for(let i=0;i<=N;i++){
    const t=i/N,u=1-t
    let x=u*u*a[0]+2*t*u*cx+t*t*b[0],z=u*u*a[2]+2*t*u*cz+t*t*b[2]
    let vx=-A.dz*u+B.dz*t,vz=A.dx*u-B.dx*t
    if(end){
     const theta=A.angle+PI*.5+PI*t,r=A.e.width*.5+5.1*sin(PI*t)
     vx=cos(theta);vz=sin(theta);x=n.x+vx*r;z=n.z+vz*r
    }
    const l=hypot(vx,vz)||1;vx/=l;vz/=l
    const q=(off,h)=>[x+vx*off,n.y+h,z+vz*off]
    // Interpolate the outer boundary separately. Offsetting an entire return
    // by a wide sidewalk's depth can fold it back across the curb radius.
    const outer=end?q(A.width,.15):[
     mix(a[0]-A.dz*A.width,b[0]+B.dz*B.width,t),n.y+.15,
     mix(a[2]+A.dx*A.width,b[2]-B.dx*B.width,t)]
    const side=[q(0,-.055),q(.02,.136),q(.24,.15),outer]
    const p=q(0,mix(a[1]-n.y,b[1]-n.y,t))
    if(prev){
     add('road',origin,prev,p)
     add('curb',last[0],last[1],side[1],side[0]);add('curb',last[1],last[2],side[2],side[1])
     add('walk',last[2],last[3],side[3],side[2])
    }
    prev=p;last=side
   }
  }
 }
}
