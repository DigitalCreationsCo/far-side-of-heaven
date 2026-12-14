import {nearestJoint} from './bays.js'
import {shoulderContact} from './road-detail.js'
import {resetRotors,resetWing} from './thermals.js'
import {bridges,clamp,mix,noise,ranges,smooth} from './route.js'

const {abs,exp,max,min}=Math
// Nominal speed at which a *deep* film starts to lift an unloaded tread.
// The wide track rubber clears water less readily than the narrower tyres.
const skimStart=[33,30.5,34]

// Match the STR1 hub coordinates and the additional 34 mm wet tread offset
// in contact-trails. These positions are relative to the body origin, which
// is slightly different from the centre of mass used in the yaw equation.
const patches=[
  [.842,-1.202,1.338], [.885,-1.317,1.453], [.823,-1.177,1.313]
].map(([hub,f,r])=>({x:Math.fround(hub)+.034,f:Math.fround(f),r:Math.fround(r)}))

function wheel(x,z){
  return {x,z,d:0,l:0,load:0,grip:1,shoulder:0,paint:0,puddle:0,film:0,
    skim:0,capacity:0,fx:0,fy:0,contactUse:0,pressure:1,leak:0,
    joint:0,relief:0,travel:0,drag:0,stud:0,clacks:0,strength:0,steel:false}
}

// State belongs to the car, not the route. Resetting or changing the car
// clears tyre and damper memory without losing the surface sampling hook.
export function resetRide(s){
  const {x,f,r}=patches[s.carId]
  s.ride={
    wheels:[wheel(-x,f),wheel(x,f),wheel(-x,r),wheel(x,r)], // FL FR RL RR
    front:0,rear:0,frontSplit:0,rearSplit:0,track:x*2,water:0,drag:0,
    frontShock:0,leftShock:0,rack:0,frontRate:0,leftRate:0,rackRate:0,
    pull:0,shoulder:0,heave:0,pitch:0,roll:0,vibration:0
  }
  resetRotors(s)
  resetWing(s)
}

// A hull impulse changes sprung-mass velocity immediately. Weight reaches
// the tyres through the struts over the following 40–70 ms. Track only
// the impulse response here, since the ordinary weight transfer already
// accounts for acceleration under power, braking and cornering.
export function impactRide(s,cfg,roll,pitch,fore,side,u,v){
  const ride=s.ride
  if(!ride)return
  ride.frontRate=clamp(ride.frontRate-6.12*pitch,-7.12,7.12)
  ride.leftRate=clamp(ride.leftRate+4.57*roll,-8.6,8.6)
  // Only an off-centre strike near the steered wheels reaches the rack.
  // The shorter column of the older car has less hydraulic isolation.
  const arch=smooth(.14,.74,fore/cfg.nose)*smooth(.18,.92,abs(side))
  const kick=arch*(v*.344-u*side*.155)/cfg.spring
  ride.rackRate=clamp(ride.rackRate+kick,-3.1,3.1)
}

// Exact critically damped response, including when a high closing speed
// makes the collision solver subdivide a physics tick.
function settle(ride,key,rate,k,dt,e){
  const x=ride[key],v=ride[rate],delta=(v+k*x)*dt
  ride[key]=(x+delta)*e
  ride[rate]=(v-k*delta)*e
  if(abs(ride[key])+abs(ride[rate])<1e-7)ride[key]=ride[rate]=0
}
function impactResponse(ride,cfg,dt){
  if(ride.frontShock||ride.leftShock||ride.frontRate||ride.leftRate){
    const k=18.9*cfg.spring,e=exp(-k*dt)
    settle(ride,'frontShock','frontRate',k,dt,e)
    settle(ride,'leftShock','leftRate',k,dt,e)
  }
  if(ride.rack||ride.rackRate){
    const k=26.5*cfg.spring
    settle(ride,'rack','rackRate',k,dt,exp(-k*dt))
  }
}

// Integral of a unit triangular tyre footprint. Sweeping it between the
// last and current contact means a narrow joint still loads both axles at
// high speed, independent of direction or extra collision substeps.
function integral(x){
  if(x<=-1)return 0
  if(x>=1)return 1
  return x<0? .5*(1+x)**2:1-.5*(1-x)**2
}
function pulse(before,now,line,width){
  if(abs(now-line)>width+abs(now-before))return 0
  const p=(before-line)/width,q=(now-line)/width
  if(abs(q-p)<1e-5)return max(0,1-abs(q))
  return clamp((integral(q)-integral(p))/(q-p),0,1)
}
function seam(before,d,bridge){
  const mark=nearestJoint(bridge,d)
  const end=mark===bridge[0]||mark===bridge[1]
  return end ? .72*pulse(before,d,mark,.385):pulse(before,d,mark,.215)
}

// A split surface can produce a yaw moment when one tyre saturates first.
// Exclude the static side load itself, so turning on uniform asphalt won't
// steer the car again just because the outside suspension is compressed.
function split(left,right,total){
  return 2*left.load*right.load*(left.grip-right.grip)/((left.load+right.load)*total)
}

// Called at the physics rate, once per substep. wheel.load is a fraction
// of the current total normal force. ride.front/rear are friction-weighted
// fractions of that same force. All heights, travel and distances are m.
export function sampleRide(s,cfg,dt,speed,cy,sy,weightF,g){
  const ride=s.ride,wheels=ride.wheels
  impactResponse(ride,cfg,dt)
  weightF=clamp(weightF+ride.frontShock,.172,.84)
  const bridge=ranges(s.d,bridges,5)
  const wet=s.wetness*(1-.64*s.lamps)
  const sampler=wet>0&&typeof s.sampleWater==='function'?s.sampleWater:null
  const loss=.016+.073*smooth(7,47,speed)+.012*s.rain
  const filmDrag=min(.51,.000138*speed*speed)
  const join=1-exp(-dt*(19+speed*2.7)),shed=1-exp(-dt*(12+speed*1.35))
  const left=clamp(.5+s.ay*cfg.height/(ride.track*g)+ride.leftShock,.171,.829)
  const move=smooth(.3,4.2,speed+abs(s.sideVel))
  const follow=1-exp(-dt*57)
  const filter=1-.77*smooth(27,78,speed)
  let sum=0,edge=0
  for(let i=0;i<4;i++){
    const w=wheels[i]
    const axle=i<2?weightF:1-weightF
    const load=axle*(i%2?1-left:left)
    const d=s.d-(w.z*cy+w.x*sy),l=s.l+(w.x*cy-w.z*sy)
    const previous=abs(w.d-d)<1.5?w.d:d
    w.d=d
    w.l=l
    const lane=abs(l)
    w.shoulder=smooth(3.71,4.36,lane)
    edge=max(edge,w.shoulder)
    // Continuous white edge and the short centre dashes. A 150 mm tread
    // footprint rounds the raised paint and its lower wet friction.
    const dash=abs(((d+5)%9+9)%9-4.5)
    w.paint=1-smooth(.019,.151,abs(lane-3.937))+
      (1-smooth(.019,.151,lane))*(1-smooth(1.63,1.78,dash))
    const sample=sampler?sampler(l,d):0
    w.puddle=Number.isFinite(sample)?clamp(sample,0,1)*wet:0
    w.film=wet>0?mix(w.film,w.puddle,w.puddle>w.film?join:shed):0
    w.stud=lane>3.86?shoulderContact(previous,d,l,w):0
    // At speed a continuous pool can support part of the footprint. A
    // lightly loaded or deflating tyre clears it less readily. A damp
    // road without standing water never produces this extra loss.
    if(w.film>.34){
      const nominal=i<2?cfg.front:1-cfg.front
      const extra=7*(1-clamp(2*load/nominal,.43,1.73))+4*(1-w.pressure)
      w.skim=smooth(.34,.96,w.film)*smooth(skimStart[s.carId],64,speed+extra)
    }else w.skim=0
    w.grip=1-.238*w.shoulder-.042*wet*w.paint-loss*w.film-.036*w.stud*wet-.202*w.skim
    w.drag=filmDrag*w.film+.076*speed*w.shoulder+.176*w.skim

    // A repeatable, spatial profile. Long settlement undulations are
    // shared by both tracks. Shorter roughness and gutter texture differ
    // per side, and the tyre filters the fine detail at motorway speeds.
    w.joint=bridge?seam(previous,d,bridge):0
    const deck=bridge?smooth(0,3,min(d-bridge[0],bridge[1]-d)):0
    const broad=noise(d*.122+73,l*.19)*.0053
    const grain=noise(d*.437,l*.59-123)*.00235
    const fine=noise(d*1.18+13,l*1.263)*(.0011+w.shoulder*.014)*filter
    w.relief=move*((broad+grain+fine)*(1-.491*deck)+.00093*w.paint-
      .0063*w.joint-.0012*w.shoulder+.0082*w.stud*(.44+.56*filter))
    // A pinched sidewall increases drag and loses grip before deflation.
    // Its flat spot returns once per wheel revolution, including in reverse.
    const damage=s.tyreDamage?.[i]||0
    if(damage>0){
      // The casing is hurt at impact. A moderate puncture then leaks
      // progressively with time and rolling flex, whereas a ruptured
      // sidewall loses most of its pressure immediately.
      w.leak=smooth(.43,.934,damage)
      w.pressure=min(w.pressure,1-smooth(.773,.975,damage))
      const target=1-w.leak
      w.pressure=mix(w.pressure,min(target,w.pressure),1-exp(-dt*(.29+speed*.039+2.7*w.leak**4)))
      const flat=1-w.pressure
      w.grip*=1-.113*damage-.347*flat
      w.drag+=speed*(.012*damage+.061*flat)
      const phase=i<2?s.frontWheel:s.rearWheel
      w.relief-=flat*(.009+.008*move*Math.sin(phase))
    }
    const deflection=w.relief-w.travel
    w.travel+=deflection*follow
    w.load=load*(1+clamp(deflection*6.5,-.06,.06))
    sum+=w.load
  }

  let drag=0,pull=0,water=0,rough=0
  for(let i=0;i<4;i++){
    const w=wheels[i]
    w.load/=sum
    drag+=w.drag*w.load
    pull+=w.drag*w.load*w.x
    water+=w.film*w.load
    rough+=(w.relief-w.travel)*w.load
  }
  const fl=wheels[0],fr=wheels[1],rl=wheels[2],rr=wheels[3]
  ride.front=fl.load*fl.grip+fr.load*fr.grip
  ride.rear=rl.load*rl.grip+rr.load*rr.grip
  ride.frontSplit=split(fl,fr,ride.front)
  ride.rearSplit=split(rl,rr,ride.rear)
  ride.shoulder=edge
  ride.water=water
  ride.drag=drag
  ride.pull=pull
  s.curb=smooth(.23,1,edge)*smooth(1,15,speed)
  const f=(fl.travel+fr.travel)*.5,r=(rl.travel+rr.travel)*.5
  ride.pitch=(f-r)/cfg.wb
  ride.roll=(fr.travel+rr.travel-fl.travel-rl.travel)*.5/ride.track
  ride.heave=weightF*f+(1-weightF)*r
  const vibration=clamp((rough*1.18+ride.heave*.48)*smooth(2,27,speed),-.008,.008)
  ride.vibration=mix(ride.vibration,vibration,1-exp(-36*dt))
  return ride
}
