import {clamp,smooth} from './route.js'

// A small mass balance per side of the car. Four tyre contact patches feed
// grit and road mist into their own wheel wakes. Rain washes the exposed
// shoulder panels first, while material under a return lip dries slowly.
const {abs,exp,max,min}=Math
function reservoir(x,deposition,loss,dt){
  const k=deposition+loss
  return k>1e-10?x+(deposition/k-x)*(-Math.expm1(-k*dt)):x
}
export function freshCoat(s){
  const wet=clamp(s.wetness??1,0,1),rain=clamp(s.rain??0,0,1)
  return {water:.85*wet+.145*rain,left:.044,right:.044,runoff:.174*wet,
    gritLeft:.018,gritRight:.018,speed:0}
}
export function stepCoat(s,dt){
  const r=s.ride
  if(!r)return
  const p=r.coat??=freshCoat(s)
  if(dt<=0)return
  const wheels=r.wheels
  const speed=min(115,Math.hypot(s.vel||0,s.sideVel||0))
  const roll=smooth(.6,9,speed)
  const exposed=1-.86*(s.lamps||0)
  const damp=max(0,s.wetness*exposed)
  const spray=roll*min(1.6,.083*speed)*(.58*damp+.79*r.water)
  const rain=clamp(s.rain||0,0,1)
  const wind=smooth(7,70,speed)
  const heat=damp<.05?.016:.0025
  p.speed+=((speed/115)-p.speed)*(1-exp(-5.58*dt))
  // Air strips the largest drops first. The shallow water held against
  // a rear glass edge persists when leaving a rain band or entering cover.
  p.water=reservoir(p.water,rain*.694+spray*.119,heat+.051*wind,dt)
  p.runoff=reservoir(p.runoff,rain*.21+spray*.173,.076+.026*wind,dt)
  const dust=(.018+.032*(1-damp)+.068*damp)*roll
  const wash=.124*rain+.016*spray
  const abrasion=.00081*wind
  for(let i=0;i<2;i++){
    const f=wheels[i],a=wheels[i+2]
    const shoulder=.513*f.shoulder+.487*a.shoulder
    const dirtyWater=.57*a.film+.43*f.film
    const residue=dust*(.0072+.019*dirtyWater)+roll*shoulder*(.169+.28*damp)
    const scrape=abs(s.l)>2.6&&i===(s.l<0?0:1)?(s.scrape||0)*.05:0
    const track=i?'right':'left',grain=i?'gritRight':'gritLeft'
    p[track]=reservoir(p[track],residue+scrape,wash+abrasion,dt)
    p[grain]=reservoir(p[grain],residue*.319+scrape*.64,.268*wash+abrasion*.61,dt)
  }
  return p
}

// The state can be absent while the car is stationary at the starting line.
export function setCoat(uniforms,s){
  const p=s.ride?.coat??freshCoat(s)
  uniforms.coatState.value.set(p.water,p.left,p.right,p.runoff)
  uniforms.sillState.value.set(p.gritLeft,p.gritRight,p.speed)
}
