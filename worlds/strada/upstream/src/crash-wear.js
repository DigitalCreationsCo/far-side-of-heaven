import {Vector3} from 'three'
import {clamp,smooth} from './route.js'
import {pointVelocity} from './crash-bodies.js'
import {anchorOnSkin} from './crash-skin.js'

const {abs,min,max,sin,exp}=Math
const at=new Vector3(),across=new Vector3(),up=new Vector3(),forward=new Vector3()

function outlet(entry,slot,f,strength,life,time){
  if(strength<.045)return
  const side=Math.sign(f.px)||1
  const car=entry.panel.car
  const local=(car.data.variant??car.data.id)>=3
  const rear=slot==='oil'&&!local
  const previous=entry[slot]
  if(previous&&previous.strength>strength&&time-previous.start<previous.life)return
  // Sports cars have rear or mid-mounted engines. The estate, crossover
  // and van vent at the front. Coolant can always vent from the nose.
  entry[slot]={strength,life,start:time,budget:.347,side,
    x:side*clamp(abs(f.px)*.773,.24,.658),
    y:(local?.896:.693)+.132*strength,
    z:rear?1.796:-1.938,prediction:(rear?-.629:.743)*f.crush}
}
function groundCloud(p,car){
  // Steam trails and smoke rings drift well behind a moving car. Keep
  // their original ground plane when the car has climbed over a crest.
  p.floor.set(up.x,up.y,up.z,-up.dot(car.position)+.008)
}

function vapor(fx,entry,slot,t,dt,player){
  const leak=entry[slot]
  if(!leak)return
  const age=t-leak.start
  if(age>=leak.life){entry[slot]=null;return}
  if(age<.108||t<entry.fireUntil)return
  const {state,panel}=entry,car=panel.car
  const speed=abs(state.vel??state.speed??0)
  const moving=smooth(2,34,speed)
  const oil=slot==='oil'
  const fade=Number.isFinite(leak.life)?1-smooth(.59*leak.life,leak.life,age):1
  const power=leak.strength*fade*(oil?.82+.18*sin(age*7.193):1)
  const spread=oil?.747:1.04
  const rate=(player?1:.56)*(.53+.47*power)*(3.66+moving*6.3)*spread
  leak.budget+=dt*rate
  if(leak.budget<1)return
  leak.budget-=1
  if(fx.plumes.active.length>=fx.plumes.capacity-6)return
  const r=fx.rng
  at.set(leak.x+(r()-.5)*.123,leak.y,leak.z+(r()-.5)*.19)
  if(!anchorOnSkin(panel.geometry,at,at))at.z+=leak.prediction
  const drift=pointVelocity(car,state,at.x,at.z,undefined,at.y)
  at.applyMatrix4(car.shell.matrixWorld)
  drift.multiplyScalar(.47+.25*moving)
  drift.addScaledVector(up,.77+.85*r()).addScaledVector(across,leak.side*(.29+r()*.73))
  drift.x+=.38
  const radius=(.326+.347*r()+.23*power)*(1-.141*moving)
  const opacity=(oil?.36:.265)*(.37+.63*power)*(1-.197*moving)
  const p=fx.cloud(at,drift,radius,(1.04+r()*.59)*(1-.472*moving),
    0,oil?.64+.18*power:.094,opacity)
  p.attached=true
  p.drag=1.36+1.82*moving
  p.kind=slot
  groundCloud(p,car)
}

function tyreBody(car,state,wheel,side,heat){
  const {x,z}=wheel.position
  at.set(x,.063,z).applyMatrix4(car.matrixWorld)
  at.addScaledVector(across,side*.071)
  const v=pointVelocity(car,state,x,z,undefined,.063)
  return {car,p:at,n:across.multiplyScalar(side),along:forward,u:up,d:state.d,
    v,lift:0,slip:v.dot(forward),otherSlip:0,normalCarry:0,
    contact:{dv:heat*5.5,plastic:0,pz:z}}
}

function tyre(fx,entry,i,dt,player){
  const {state,panel}=entry
  const damage=state.tyreDamage?.[i]||0
  if(damage<.579)return
  const speed=abs(state.vel??state.speed??0)
  const motion=smooth(2.1,19.5,speed)
  const contact=state.ride?.wheels?.[i]
  const load=contact?.load??.25
  const flat=Number.isFinite(contact?.pressure)?max(1-contact.pressure,smooth(.773,.975,damage)):1
  const rolling=smooth(.579,.966,damage)*motion*smooth(.018,.26,load)*(.176+.824*flat)
  const heat=entry.temp[i]+(rolling-entry.temp[i])*(1-exp(-dt*(rolling>entry.temp[i]?2.1:.88)))
  entry.temp[i]=heat
  if(heat<.13)return
  const rate=(player?1:.58)*(1-.633*fx.wet)
  entry.smoke[i]+=heat*dt*5.32*rate
  entry.chips[i]+=heat*motion*dt*1.93*rate*smooth(.731,.943,damage)
  // Hard contact at the rim is intermittent and tied to the same rolling
  // flat spot used by the tyre solver. A stationary flat throws no sparks.
  const wheel=panel.car.rims[(i+2)%4]
  const phase=wheel.rotation.x
  const bare=smooth(.879,.977,damage)*motion*smooth(.368,.983,sin(-phase))*smooth(.651,.94,flat)
  entry.spark[i]+=bare*dt*14.8*rate
  if(entry.smoke[i]<1&&entry.spark[i]<1&&entry.chips[i]<1)return
  const side=i%2?1:-1
  const e=tyreBody(panel.car,state,wheel,side,heat)
  if(entry.smoke[i]>=1){
    entry.smoke[i]--
    if(fx.plumes.active.length<fx.plumes.capacity-6){
      const r=fx.rng
      const drift=e.v.multiplyScalar(.364+.215*r())
      drift.addScaledVector(up,.46+.719*r()).addScaledVector(e.n,.528+.46*r())
      const p=fx.cloud(e.p,drift,.234+.24*r(),.36+.44*r(),0,.52,.084+.163*heat)
      p.attached=true
      p.kind='tyre'
      groundCloud(p,panel.car)
    }
  }
  if(entry.chips[i]>=1){
    entry.chips[i]--
    if(fx.fragments.active.length<fx.fragments.capacity-8)fx.emitShards(e,1,false,true)
  }
  if(entry.spark[i]>=1){
    entry.spark[i]--
    if(fx.sparks.active.length<fx.sparks.capacity-4)fx.emitSparks(e,2,true)
  }
  across.multiplyScalar(side)
}

// Only cars which sustained a relevant mechanical hit own this state.
// Transport and all transient particles still use the same bounded pools.
export class WearTrails{
  constructor(){this.sources=new Map()}
  reset(player,all){
    if(all)this.sources.clear()
    else this.sources.delete(player)
  }
  strike(panel,state,f,time,fire){
    const engine=state.engineDamage??0
    const front=f.pz<-.932&&f.load>7.23
    const rear=f.pz>.61&&f.load>8.66
    const tyres=state.tyreDamage?.some(d=>d>.435)
    if(!front&&!rear&&!tyres&&engine<.349)return
    let row=this.sources.get(panel)
    if(!row){
      row={panel,state,fireUntil:0,oil:null,water:null,
        temp:new Float32Array(4),smoke:new Float32Array(4),
        chips:new Float32Array(4),spark:new Float32Array(4)}
      this.sources.set(panel,row)
    }
    if(fire)row.fireUntil=time+2.617
    if(front){
      const steam=smooth(7.23,18.19,f.load)*(1-.49*f.shear)
      outlet(row,'water',f,steam,1.836+4.35*steam,time)
    }
    if(rear||engine>.349){
      const oil=max(smooth(.341,.953,engine),rear?smooth(8.66,17.1,f.load)*.71:0)
      const life=engine>.391&&!state.wrecked?Infinity:2.74+3.26*oil
      outlet(row,'oil',f,oil,life,time)
    }
    if(tyres)panel.pressure(state)
  }
  step(fx,s,dt){
    const delta=dt>.35?0:min(.097,dt)
    for(const [panel,row] of this.sources){
      const {state}=row
      if(panel.disposed||state.active===false||!panel.damaged){
        this.sources.delete(panel)
        continue
      }
      const car=panel.car
      if(!car)continue
      const player=state===s
      if(player)panel.pressure(s)
      if(!player&&abs(state.d-s.d)>61)continue
      if(delta>0){
        car.shell.updateWorldMatrix(true,false)
        up.set(0,1,0).applyQuaternion(car.quaternion)
        across.set(1,0,0).applyQuaternion(car.quaternion)
        forward.set(0,0,-1).applyQuaternion(car.quaternion)
        vapor(fx,row,'oil',fx.time,delta,player)
        vapor(fx,row,'water',fx.time,delta,player)
        for(let i=0;i<4;i++)tyre(fx,row,i,delta,player)
      }
      if(!row.oil&&!row.water&&!state.tyreDamage?.some(d=>d>.435))this.sources.delete(panel)
    }
  }
}
