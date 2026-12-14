// Distances, stream beds, lift timing and bridge portals are shared with
// their meshes. All spatial queries happen once per game frame. The audio
// processor only gets a small set of gains, a pan and a frequency ratio.
import {altitude,clamp,creekExtent,creekHead,creekWidth,heading,noise,roadPoint,smooth} from './route.js'
import {FALL,IMPACT} from './falls-site.js'
import {streamStone} from './creek.js'
import {sampleCarrier} from './funivia.js'

const {abs,cos,sin,hypot,min,max,floor}=Math
const stays=[768,874,978,20662,20788,20914,23642,23742]

// Convert a rope support's horizontal coordinate to the exact distance
// along the hanging rope. Each grip crosses both banks once per circuit.
function schedule(run){
  const events=[],path=run.path,period=run.cycle/run.cabins
  for(let i=1;i<run.supports.length-1;i++){
    const pole=run.supports[i]
    // See the two wheel trains on each headstock in art/funivia.py.
    const count=i===1?12:6
    let j=0
    for(let k=0;k<count;k++){
      const t=pole.t+pole.r*(2*k/(count-1)-1)
      while(path[j+5]<t)j+=4
      const f=(t-path[j+1])/(path[j+5]-path[j+1])
      const h=path[j+2]+(path[j+6]-path[j+2])*f
      const arc=path[j]+(path[j+4]-path[j])*f
      for(const side of [1,-1]){
        const position=side>0?arc:run.length-arc
        const enter=side>0?0:run.line+run.turn
        const tick=enter+run.ramp+(position-run.runout)/run.speed-run.phase
        const at=tick-period*floor(tick/period)
        const load=k===0||k===count-1?1.17:k%2?.91:1.04
        events.push({t,h,at,q:side*run.radius,load})
      }
    }
  }
  return {period,events}
}

export class Roadside{
  constructor(){
    this.stones=new Array(16)
    this.cabin={}
    this.eye=roadPoint(0)
    this.lift=null
    this.active=false
  }
  setLift(run){
    this.lift=run?{
      ...schedule(run),run,base:roadPoint(run.origin),c:cos(run.yaw),s:sin(run.yaw)
    }:null
  }
  sample(s,p,state,camera){
    const d=s.d,t=s.time||0
    const near=this.near=(1-state.tunnel)*smooth(62,6,state.speed)
    p.fill(0,41,50)
    p[44]=1
    this.active=false
    if(near<.0004)return
    const yaw=(s.camYaw??0)*(camera>=2?.87:.42)
    this.right=cos(yaw)
    this.turn=sin(yaw)
    this.v=s.vel*cos(s.yaw||0)-(s.sideVel||0)*sin(s.yaw||0)
    this.lat=s.lat||0
    const height=altitude(d)
    const forest=state.forest,bridge=state.bridge
    const gust=noise(t*.293+d*.0187,332)
    if(forest)p[18]*=1+.22*gust*forest
    const pass=smooth(136,328,height)
    p[45]=near*(.82+.19*gust+.087*(s.rain||0))*(.614*pass*(1-.64*forest)+bridge*(.572+.379*pass))

    // Sound from the shore spreads along the downhill edge. Woods and
    // buildings mask the distant wash until a gap opens up at a bridge.
    const coast=smooth(20900,23650,d)
    const lake=smooth(3700,3520,d)+smooth(7352,7480,d)*smooth(12480,12320,d)
    if(lake||coast){
      const water=max(coast,.62*smooth(95,21,height)*lake)
      const cover=1-.914*forest-.71*state.village
      const angle=.873*water*cover*smooth(.1,.284,cover)
      const point=smooth(23770,23970,d)
      p[46]=near*(angle+.18*point+.154*bridge*water)
      p[43]=-(.48+.165*point)*this.right
    }
    if(bridge){
      for(const tower of stays){
        const z=tower-d
        if(abs(z)>48)continue
        p[49]=near*bridge*smooth(48,6,abs(z))
        p[44]=1+this.v*z/(343*hypot(17,z))
        break
      }
    }
    const river=creekExtent(d)
    if(river)this.stream(s,p,river*near)
    if(this.lift&&abs(d-this.lift.run.origin)<134)this.cable(s,p)
  }
  stream(s,p,weight){
    const d=s.d,center=floor(d*.5)
    const width=creekWidth(d)-5.73,dx=5.73+width*.47-s.l
    const dy=altitude(d)+1.4-creekHead(d)
    const flow=clamp((creekHead(d+.571)-creekHead(d-.571))*5.04,0,1)
    // Select the strongest local whitewater from the same exposed stones
    // used for the foam. Cache one new stone per two metres of travel.
    let spray=0,radial=0,pan=0
    for(let i=center-4;i<=center+4;i++){
      let q=this.stones[i&15]
      if(q?.index!==i){
        q=this.stones[i&15]=streamStone(i)
        q.index=i
      }
      const x=q.l-s.l,z=q.d-d
      const r=hypot(x,z,dy)
      const a=smooth(9,3,abs(z))*q.r*(.38+q.height)*28/(9+r*r)
      spray+=a
      pan+=a*(x*this.right-z*this.turn)/r
      radial+=a*(this.v*z+this.lat*x)/r
    }
    const x=IMPACT-s.l,z=FALL-d
    const r=hypot(x,z,2.718)
    const veil=smooth(63,12,r)/(1+(r/19)**2)
    if(veil>0){
      const loud=veil*4.867
      spray+=loud
      pan+=loud*(x*this.right-z*this.turn)/r
      radial+=loud*(this.v*z+this.lat*x)/r
    }
    const reach=clamp(7.5/hypot(dx,dy),.51,1.58)
    const foam=clamp(.615*flow+.32*spray,0,1)
    p[41]=weight*reach*(.498+.307*foam+.035*width+.793*veil)
    p[42]=foam
    p[43]=clamp(.331*this.right+.329*pan/max(.001,spray),-.7,.7)
    p[44]=1+radial/(343*max(.001,spray))
  }
  // Coordinates use the lift's own q (across), t (uphill) and h axes.
  point(q,t,h,speedT=0,speedH=0){
    const u=q-this.q,v=t-this.t,y=h-this.h
    const x=u*this.c-v*this.s,z=u*this.s+v*this.c
    const r=this.distance=max(.01,hypot(u,v,y))
    this.pan=clamp((x*this.right-z*this.turn)/r,-.87,.87)
    this.pitch=clamp((343*r+this.v*z+this.lat*x)/(343*r+speedT*v+speedH*y),.76,1.24)
    return smooth(102,48,r)/(1+(r/24)**2)
  }
  cable(s,p){
    this.active=true
    const {base,c,s:sn,run}=this.lift
    const eye=roadPoint(s.d,s.l,1.47,this.eye).sub(base)
    this.q=eye.x*c-eye.z*sn
    this.t=-eye.x*sn-eye.z*c
    this.h=eye.y
    const angle=heading(s.d)+run.yaw
    this.c=cos(angle);this.s=sin(angle)
    let weight=0,pan=0,pitch=0,passing=0
    for(let i=1;i<run.supports.length-1;i++){
      const pole=run.supports[i]
      const a=this.point(0,pole.t,pole.h)
      weight+=a;pan+=this.pan*a;pitch+=this.pitch*a
    }
    // A cabin passing overhead contributes a shorter, moving source. Use
    // the actual carrier trajectory, including slope, for its radial speed.
    for(let i=0;i<run.cabins;i++){
      const car=sampleCarrier(run,s.time,i,this.cabin)
      if(abs(car.t-this.t)>72)continue
      const vt=car.speed*cos(car.grip)*(car.q<0?-1:1)
      const gain=this.point(car.q,car.t,car.h-2.2,vt,car.speed*sin(car.grip))
      const a=2.89*gain**4*smooth(72,29,abs(car.t-this.t))
      weight+=a;pan+=this.pan*a;pitch+=this.pitch*a;passing+=a
    }
    if(weight>.0001){
      p[43]=pan/weight
      p[44]=pitch/weight
      p[47]=min(1.35,weight*.675)*this.near
      p[48]=min(1.39,passing)*this.near
    }
  }
  rollers(prev,time,cues){
    if(!this.active||prev==null||time<=prev||time-prev>.2)return
    const {period,events}=this.lift
    for(const e of events){
      const strike=e.at+period*floor((time-e.at)/period)
      if(strike<=prev)continue
      const power=this.point(e.q,e.t,e.h)*this.near
      if(power<.013)continue
      // Most contacts are tens of metres away. Offset propagation delay
      // by the fraction of a video frame since the wheel actually passed.
      const when=max(0,this.distance/343-(time-strike))
      cues.roller(power*e.load,when,this.pan,this.pitch)
    }
  }
}
