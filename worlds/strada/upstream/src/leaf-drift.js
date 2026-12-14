import * as T from 'three'
import {blend,forests,towns,tunnels,bridges,ranges,roadPoint,TAU,smooth,clamp} from './route.js'
import {bladeWidths} from './leaf-blade.js'
import {drainAt,studAt} from './road-detail.js'

const {abs,min,max,floor,sin,cos,sqrt}=Math
export const stride=8,airLimit=7,litterLimit=68

// Resettable version of route.random. Refill a pooled verge cell without
// creating new closures, leaf records or scratch vectors while driving.
export class LeafStream{
  constructor(){this.seed=0}
  next(){
    const x=this.seed=this.seed+0x6d2b79f5|0
    let t=Math.imul(x^x>>>15,1|x)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function density(d){
  if(d>15900&&d<18600||ranges(d,tunnels,16)||ranges(d,bridges,24)||ranges(d,towns,6))return 0
  return max(blend(d,forests,47),d<115?.57:.04)
}
function record(){
  return {d:0,l:0,size:0,kind:0,tone:0,shade:0,p:0}
}
export function airPool(){
  return {id:Infinity,count:0,items:Array.from({length:airLimit},()=>({
    ...record(),h:0,rate:0,start:0,swirl:0
  }))}
}
export function litterPool(){
  return {id:Infinity,count:0,items:Array.from({length:litterLimit},()=>({
    ...record(),matrix:new T.Matrix4(),curl:0,release:0,energy:0,skew:0,
    start:Infinity,duration:0,height:0,d0:0,l0:0,turn:0
  }))}
}
export function fillAir(cell,i,rng){
  cell.id=i
  cell.count=0
  rng.seed=0x73c1^Math.imul(i,38873)
  for(let k=0;k<airLimit;k++){
    const d=(i+rng.next())*stride
    if(rng.next()>=density(d)*.838)continue
    const q=cell.items[cell.count++]
    q.d=d
    q.l=(rng.next()-.5)*8.6
    q.h=7.06+rng.next()*5.13
    q.rate=(.751+rng.next()*.676)/q.h
    q.start=rng.next()
    q.size=.067+rng.next()*.079
    q.p=rng.next()*TAU
    q.swirl=4.96+rng.next()*3.21
    q.kind=floor(q.p*4)&3
    q.tone=floor(rng.next()*9)
    q.shade=.94+.085*q.start
  }
}

const lanes=[-4.585,-3.96,-2.36,0,2.36,3.96,4.585]
const sizeBySpecies=[1.14,1.086,.976,1.14]
const origin=new T.Vector3(),lateral=new T.Vector3(),forward=new T.Vector3(),up=new T.Vector3()
function vertex(result,d,l){return roadPoint(d,l,-.00117*l*l,result)}

// Match the 2 m strips, diagonal and crown in road.js exactly. Following
// the smooth path instead puts the tips above or below the actual asphalt.
export function restPose(q){
  let j=0
  while(j<lanes.length-2&&q.l>lanes[j+1])j++
  const a=lanes[j],b=lanes[j+1],d=2*floor(q.d*.5)
  const u=(q.l-a)/(b-a),v=(q.d-d)*.5
  if(u+v<=1){
    vertex(origin,d,a)
    vertex(lateral,d,b).sub(origin)
    vertex(forward,d+2,a).sub(origin)
    origin.addScaledVector(lateral,u).addScaledVector(forward,v)
  }else{
    vertex(origin,d+2,b)
    vertex(lateral,d+2,a).sub(origin).negate()
    vertex(forward,d,b).sub(origin).negate()
    origin.addScaledVector(lateral,u-1).addScaledVector(forward,v-1)
  }
  lateral.normalize()
  up.crossVectors(lateral,forward).normalize()
  forward.crossVectors(up,lateral)
  const width=bladeWidths[q.kind],a0=cos(q.p)*q.size,b0=sin(q.p)*q.size
  const e=q.matrix.elements
  for(let i=0;i<3;i++){
    const side=lateral.getComponent(i),along=forward.getComponent(i),n=up.getComponent(i)
    e[i]=(side*a0+along*b0)*width
    e[i+4]=n*q.size*q.curl
    e[i+8]=side*b0-along*a0
    e[i+12]=origin.getComponent(i)+n*(.0017+.0014*q.energy)
  }
}
function clearPaint(l){
  const x=abs(l)
  return x>=.28&&x<3.765||x>=4.105&&x<=4.409
}
function hardware(d,l){
  if(abs(l)<4)return false
  const mark=Math.round(d),gap=abs(d-mark)
  return l>4&&gap<.432&&drainAt(mark)||abs(l)<4.248&&gap<.193&&studAt(mark)
}
function timedStripe(d){
  return abs(d-Math.round(d/4000)*4000)<.685
}

// Gusts pile leaves beside the kerb, then comb little tails of them
// across the lane. Each side and stand has its own dominant species.
export function fillLitter(cell,i,rng){
  cell.id=i
  cell.count=0
  for(let side=-1;side<=1;side+=2){
    rng.seed=Math.imul(i,29761)^Math.imul(side,13673)^0x456ba
    const d0=(i+.18+.64*rng.next())*stride,woods=density(d0)
    if(!woods||rng.next()>=woods**.69)continue
    const species=floor(rng.next()*4)
    const outer=rng.next()<.39
    const x0=outer?4.183+rng.next()*.135:3.156+rng.next()*.49
    const radius=.49+1.53*rng.next()
    const reach=.65+2.32*rng.next()
    const direction=rng.next()<.5?-1:1
    const count=floor((17+18*rng.next())*(.62+.38*woods))
    const spin=rng.next()*TAU,hue=floor(rng.next()*9)
    for(let n=0;n<count;n++){
      const along=rng.next()+rng.next()-1
      const across=rng.next()+rng.next()-1
      const tail=n>count*.625?rng.next()**1.5:0
      // A detached fan breaks away from sheltered piles by the kerb.
      // Windward stems lean together even across the gap in the paint.
      const fan=outer&&n<count*.217
      const drift=fan?.586+.34*radius+.491*direction:direction*tail*(1.9+radius*.42)
      const depth=fan?reach-.15+.27*along:reach*tail
      const width=fan?.516:outer?.24:.42
      const d=d0+along*radius+drift
      const l=side*(x0+across*width+.107*sin(along*4)-depth)
      if(!clearPaint(l)||timedStripe(d)||density(d)===0||hardware(d,l))continue
      const q=cell.items[cell.count++]
      q.d=d
      q.l=l
      q.p=spin+(rng.next()-.5)*(fan?2.16:4.7)+tail*.56
      q.kind=rng.next()>.71?floor(rng.next()*4):species
      q.size=(.067+.096*rng.next())*sizeBySpecies[q.kind]
      q.tone=rng.next()<.42?hue:floor(rng.next()*9)
      q.shade=.778+rng.next()*.318
      q.curl=.235+rng.next()*.426
      q.release=rng.next()
      q.energy=rng.next()
      q.skew=rng.next()-.5
      q.start=Infinity
      restPose(q)
    }
  }
}

// Move the same leaf from its initial rest position to the landing pose.
// Timing uses when the front skirt crossed its station, never frame count.
export function lift(q,s,prevD,prevL,prevTime,strength){
  const t=(q.d-2.18-prevD)/(s.d-prevD)
  const x=q.l-(prevL+(s.l-prevL)*t)
  const force=strength*(1-smooth(.71,3.03,abs(x)))
  if(force<.09||q.release>=force*.695)return
  const speed=sqrt(force)
  const d=q.d+speed*(.58+1.76*q.energy)
  const target=q.l+speed*((x<0?-.44:.44)+q.skew*.75)
  const l=clearPaint(target)?target:q.l
  if(timedStripe(d)||density(d)===0||hardware(d,l))return
  q.start=prevTime+(s.time-prevTime)*t
  q.duration=(.36+.513*q.energy)*speed
  q.height=(.12+.54*q.energy)*force
  q.turn=(x<0?-1:1)*(2.64+q.energy*6.5)
  q.p+=q.turn
  q.d0=q.d
  q.l0=q.l
  q.d=d
  q.l=l
  restPose(q)
}

