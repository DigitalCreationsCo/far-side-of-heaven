import * as T from 'three'
import {clamp,random,smooth,TAU} from './route.js'
import {Ground} from './crash-road.js'
import {MotionField,pointVelocity} from './crash-bodies.js'
import {ReleasedParts} from './crash-trim.js'
import {WearTrails} from './crash-wear.js'
import {advance,ballistic,chipVertices,integrate,release} from './debris.js'
import {shapeChip} from './crash-chips.js'
import {anchorOnSkin} from './crash-skin.js'
import {PanelDamage,DamageJobs,contactFrame} from './damage.js'
import {crashPasses,limits} from './crash-shaders.js'

const {abs,min,max,cos,sin,round,exp}=Math
const V=T.Vector3,Q=T.Quaternion
const black=new T.Color(.043,.047,.052),glass=new T.Color(.381,.497,.564)
const lens=new T.Color(.57,.019,.012),alloy=new T.Color(.479,.473,.468)

class Pool {
  constructor(capacity,create){
    this.capacity=capacity
    this.active=[]
    // Reserve small particle records during loading. A cold collision should
    // not have to construct hundreds of vectors in a single simulation tick.
    this.spare=Array.from({length:capacity},create)
  }
  spawn(duration,delay=0){
    // Clouds are depth sorted. Recycle the most distant one or oldest spark.
    const a=this.active
    const p=a.length>=this.capacity?a.shift():this.spare.pop()
    p.life=duration
    p.age=-delay
    a.push(p)
    return p
  }
  step(dt,fn,field){
    const a=this.active
    let j=0
    for(let i=0;i<a.length;i++){
      const p=a[i]
      p.age+=dt
      if(p.age>=p.life){this.spare.push(p);continue}
      if(p.age>0)fn(p,min(dt,p.age),field,dt)
      if(p.age>=p.life){this.spare.push(p);continue}
      a[j++]=p
    }
    a.length=j
  }
  clear(){
    this.spare.push(...this.active)
    this.active.length=0
  }
}

function body(){return {p:new V(),v:new V(),floor:new T.Vector4()}}
function fragment(){
  return {...ballistic(),tint:new T.Color(),q:new Q(),axis:new V(),glance,
    contour:new Float32Array(chipVertices.length),
    chip:{at:new V(),normal:new V(),tangent:new V(),power:0}}
}
// Store at most one secondary impact per fragment per frame. A sharp metal
// edge can spark against asphalt. Glass gives a short, cool glint instead.
function glance(normal,closing,base,radius=0){
  const c=this.chip
  if(c.left<=0||this.age<c.ready)return
  const speed=this.v.length()
  const power=smooth(2.64,11.38,.83*closing+.216*speed)
  if(power<.033)return
  c.ready=this.age+.176
  c.left--
  c.power=power
  c.normal.copy(normal)
  c.at.copy(base).addScaledVector(normal,.01-radius)
  c.tangent.copy(this.v).addScaledVector(normal,-normal.dot(this.v))
}
const priority=h=>(h.critical?1000:0)+(h.deltaV??(h.force||0)*13.41)
function catastrophic(f,hit){
  // A disabled car is not necessarily a fuel fire. Require concentrated,
  // catastrophic intrusion at a car end or through the engine bay.
  const intrusion=max(abs(f.nz),f.pz>.88?.84:0)
  return !hit.scrape&&f.shear<.42&&f.load>19.47&&f.plastic>303000&&intrusion>.54
}
function sortCloud(a,b){return b.depth-a.depth}
function paintFor(car,r){
  if(r<.396)return car.params.paintRGB.value
  if(r<.764)return black
  return alloy
}
function frame(car,contact,state,speed,hit=null,other=null){
  const matrix=car.shell.matrixWorld
  const p=new V(contact.px,contact.py,contact.pz).applyMatrix4(matrix)
  const n=new V(contact.nx,0,contact.nz).transformDirection(matrix)
  const along=new V(contact.nz,0,-contact.nx).transformDirection(matrix)
  const u=new V(0,1,0).transformDirection(matrix)
  const v=pointVelocity(car,state,contact.px,contact.pz,speed,contact.py)
  // Carry the shared motion of the contact patch through a rear-end hit.
  // When the far body is a stationary barrier only slip along it survives.
  const opposing=other&&hit?.otherPoint?
    pointVelocity(other,hit.other,hit.otherPoint[0],hit.otherPoint[2]):null
  const otherSlip=opposing?opposing.dot(along):0
  const slip=hit?.slipSpeed!=null?otherSlip-hit.slipSpeed:v.dot(along)
  const normalCarry=opposing?
    .5*(opposing.dot(n)+pointVelocity(car,state,contact.px,contact.pz).dot(n)):
    hit?.traffic?v.dot(n)-.5*(hit.closing??v.dot(n)):0
  return {p,n,along,u,v,d:state.d,contact,car,slip,otherSlip,
    normalCarry:clamp(normalCarry,-71,86),lift:clamp(v.dot(u),-4.5,4.5)}
}

// API: call impact(hit) while processing the physics events, then update()
// once after positioning the vehicle meshes. All time is simulation time.
// Photo mode, pause and slow motion therefore hold the same physical frame.
export class CrashFX {
  constructor(scene,u){
    this.root=new T.Group()
    this.root.name='Crash effects'
    this.root.visible=false
    scene.add(this.root)
    this.heat=new T.Vector4(0,0,0,0)
    this.u=u
    this.eye=u.eyePos
    this.ground=new Ground()
    this.motion=new MotionField()
    this.plane=new T.Vector4(0,1,0,0)
    this.jobs=new DamageJobs()
    this.wear=this.jobs.map
    this.draws=crashPasses(u,this.heat,this.plane)
    this.passes=Object.values(this.draws)
    for(const pass of this.passes)this.root.add(pass.mesh)
    this.sparks=new Pool(limits.streaks,ballistic)
    this.fragments=new Pool(limits.shards,fragment)
    this.parts=new ReleasedParts(this.root)
    this.traces=new WearTrails()
    this.plumes=new Pool(limits.clouds,body)
    this.flares=new Pool(limits.halos,body)
    this.rng=random(0xec47ad61)
    this.queue=[]
    this.rivals=[]
    this.traffic=new Map()
    this.parked=new Map()
    this.player=null
    this.reset()
  }
  prepareBodies(models){this.jobs.prepareBodies(models)}
  reset(s=null){
    this.player?.repair()
    // A player's repair in a road race cannot repair a rival's chassis.
    // A course change, new race or garage swap still drops all actors.
    const all=!s?.competing||!s.race||s.race!==this.race
    this.traces.reset(this.player,all)
    if(all){
      for(const {panels} of this.traffic.values())panels.dispose()
      this.traffic.clear()
      for(const panel of this.parked.values())panel.dispose()
      this.parked.clear()
      this.seen=new WeakMap()
      this.race=null
    }
    this.motion.clear()
    this.queue.length=0
    this.rivals.length=0
    this.sparks.clear();this.fragments.clear();this.parts.clear()
    this.plumes.clear();this.flares.clear()
    for(const pass of this.passes)pass.upload(0)
    this.root.visible=false
    this.heat.w=0
    this.fire=null
    this.wreck=false
    this.time=null
    this.grind=0
    this.wet=0
    this.lastStrike=-Infinity
    this.lastHit=null
    this.distance=null
  }
  dispose(){
    this.reset()
    this.player?.dispose()
    this.player=null
    this.root.removeFromParent()
    for(const pass of this.passes)pass.dispose()
    this.jobs.dispose()
  }
  impact(data){
    if(!data||this.queue.includes(data))return
    if(this.queue.length<8){this.queue.push(data);return}
    const weakest=this.queue.reduce((k,v,i,a)=>priority(v)<priority(a[k])?i:k,0)
    if(priority(data)>priority(this.queue[weakest]))this.queue[weakest]=data
  }
  trackTraffic(s,lookup){
    // Renderer pooling follows the camera. Keep damage attached to the
    // simulation identity, even when the camera turns away and its Motor
    // is immediately reused for another vehicle of the same model.
    for(const [state,{panels}] of this.traffic){
      if((state.repairs??0)!==panels.repairNumber){
        this.traffic.delete(state)
        panels.dispose()
        continue
      }
      if(state.active===false||lookup?.(state)!==panels.car){
        this.traffic.delete(state)
        if(state.active===false)panels.dispose()
        else{
          panels.detach()
          this.parked.set(state,panels)
        }
      }
    }
    for(const [state,panels] of this.parked){
      if(state.active===false||(state.repairs??0)!==panels.repairNumber||(s.traffic&&!s.traffic.includes(state))){
        panels.dispose()
        this.parked.delete(state)
        continue
      }
      const car=lookup?.(state)
      if(!car)continue
      this.parked.delete(state)
      if(panels.attach(car))this.traffic.set(state,{panels})
      else panels.dispose()
    }
  }
  panelFor(state,car){
    let panel=this.traffic.get(state)?.panels
    if(!panel){
      panel=new PanelDamage(car,this.wear,this.heat,this.jobs)
      panel.repairNumber=state.repairs??0
      this.traffic.set(state,{panels:panel})
    }
    return panel
  }
  readRivals(s,lookup){
    // At most two new actor snapshots per frame. A distant or culled
    // entrant only retains its latest compact contact in the simulation.
    // Draw the resulting damage once it becomes visible, never replay a
    // spray of airborne debris from several seconds ago.
    for(const t of s.nearby){
      if(this.rivals.length>=2||abs(t.d-s.d)>84)break
      if(!t.lastImpact||!t.active||this.seen.get(t)===t.lastImpact)continue
      if(!lookup(t))continue
      this.seen.set(t,t.lastImpact)
      this.rivals.push(t)
    }
  }
  rivalContact(s,state,lookup){
    const hit=state.lastImpact,car=lookup(state)
    if(!hit||!car||car===this.player.car)return
    const age=max(0,(state.time??s.time??0)-(hit.time??0))
    const panel=this.panelFor(state,car)
    const fresh=age<.173&&abs(state.d-s.d)<58
    const f=panel.strike(hit,fresh)
    const hot=hit.critical&&catastrophic(f,hit)
    this.traces.strike(panel,state,f,this.time-age,false)
    if(hot)panel.hotScar.set(f.px,f.py+.168,f.pz,.88)
    if(!fresh||this.time-this.lastStrike<.17||this.fire||this.wreck)return
    const other=hit.otherGrid&&s.nearby.find(t=>t.grid===hit.otherGrid)
    const e=frame(car,f,state,hit.speed,other?{...hit,other}:hit,other&&lookup(other))
    this.ground.locate(e.p,state.d)
    const strength=smooth(.6,16.3,f.load)
    if(this.sparks.active.length<limits.streaks*.56)this.emitSparks(e,round(3+17*strength),hit.scrape)
    if(this.fragments.active.length<limits.shards*.53){
      if(f.load>3.1)this.emitShards(e,round(1+11*strength))
      this.breakage(f,hit,state,panel,e,true)
    }
    if(f.load>6.48&&this.plumes.active.length<limits.clouds*.61){
      this.vent(e,strength*.46)
      if(hot){
        // A brief flash at the actual rival. Never take ownership of the
        // player's sustained heat source, camera, crash timer or controls.
        this.flare(e.p,1.81,.51,.866,.156)
        const drift=e.v.clone().multiplyScalar(.16).addScaledVector(e.u,1.75)
        const flash=this.cloud(e.p,drift,1.22,.727,1.36,.84,.826)
        flash.burnTime=.283
      }
    }
  }
  update(s,car,trafficLookup){
    if(!car)return
    this.rails=s.rails
    const t=s.time??0
    const elapsed=t-(this.time??t)
    const jumped=this.distance!==null&&abs(s.d-this.distance)>max(13,elapsed*132+4)
    if(this.time!==null&&(elapsed<-1e-5||jumped||this.player?.car!==car))this.reset()
    if(this.player?.car!==car){
      this.player?.dispose()
      this.player=new PanelDamage(car,this.wear,this.heat,this.jobs)
    }
    const dt=max(0,t-(this.time??t))
    this.time=t
    this.race=s.race
    this.distance=s.d
    if(this.traffic.size||this.parked.size)this.trackTraffic(s,trafficLookup)
    if(this.player.wave.w)this.player.advance(dt)
    if(this.traffic.size)for(const {panels} of this.traffic.values())if(panels.wave.w)panels.advance(dt)
    if(s.competing&&s.race&&s.nearby?.length&&trafficLookup&&dt>0)this.readRivals(s,trafficLookup)
    const scraping=s.scrape>.069&&s.contact?.scrape&&abs(s.vel)>2.35
    if(!(this.root.visible||this.queue.length||this.rivals.length||scraping||this.traces.sources.size))return
    this.wet=clamp(.71*(s.rain||0)+.35*(s.ride?.water||0),0,1)
    if(dt>.35){
      // A time seek must not produce a long swept collision or a backlog
      // of stale chips. Dents persist until an actual repair or route jump.
      this.motion.clear()
      this.sparks.clear();this.fragments.clear();this.parts.clear()
      this.plumes.clear();this.flares.clear()
    }
    const bodies=this.sparks.active.length||this.fragments.active.length||this.parts.active.length||this.queue.length||
      this.rivals.length||scraping
    if(bodies&&(dt>0||this.queue.length))this.motion.sample(car,s,trafficLookup,dt)
    else if(this.fire)car.shell.updateWorldMatrix(true,false)
    if(dt>0){
      this.sparks.step(dt,advance,this.motion)
      this.fragments.step(dt,advance,this.motion)
      if(this.parts.active.length)this.parts.step(dt,this.motion)
      let available=11
      if(this.parts.active.length)available=this.ricochets(this.parts.active,available)
      if(this.fragments.active.length)this.ricochets(this.fragments.active,available)
      this.plumes.step(dt,integrate)
      this.flares.step(dt,integrate)
    }
    if(this.fire)this.burn(s,car,dt)
    if(this.traces.sources.size)this.traces.step(this,s,dt)
    for(const hit of this.queue)this.collide(hit,s,car,trafficLookup)
    for(const state of this.rivals)this.rivalContact(s,state,trafficLookup)
    this.queue.length=0
    this.rivals.length=0
    if(scraping&&dt>0){
      this.grind+=min(.075,dt)*s.scrape*(38+min(111,abs(s.vel)*2.65))
      const count=Math.floor(this.grind)
      if(count){
        const e=frame(car,contactFrame(s.contact),s,s.vel,s.contact,s.contact.other&&trafficLookup?.(s.contact.other))
        this.emitSparks(e,count,true)
        this.grind-=count
      }
    }else if(!scraping)this.grind=0
    if(this.motion.count&&!this.sparks.active.length&&!this.fragments.active.length&&!this.parts.active.length)this.motion.clear()
    this.root.visible=!!(this.fire||this.sparks.active.length||this.fragments.active.length||this.parts.active.length||
      this.plumes.active.length||this.flares.active.length)
    this.pack()
  }
  collide(hit,s,car,lookup){
    const dv=hit.deltaV??((hit.force||0)*13.41)
    if(dv<.12&&!hit.scrape)return
    const prior=this.lastHit
    if(prior&&this.time-this.lastStrike<.185&&dv<1.38&&hit.side===prior.side&&hit.other===prior.other&&
      abs((hit.point?.[0]??0)-(prior.point?.[0]??0))<.72&&abs((hit.point?.[2]??0)-(prior.point?.[2]??0))<.74)return
    this.lastStrike=this.time;this.lastHit=hit
    const f=this.player.strike(hit)
    const other=hit.other&&hit.other.active!==false&&lookup?.(hit.other)
    let panel,otherHit,otherFrame
    if(other&&other!==car&&hit.otherPoint&&hit.otherNormal){
      panel=this.panelFor(hit.other,other)
      otherHit={...hit,point:hit.otherPoint,normal:hit.otherNormal,deltaV:hit.otherDeltaV??dv,
        other:s,otherPoint:hit.point,otherNormal:hit.normal,otherDeltaV:dv,speed:hit.other.speed??hit.speed}
      otherFrame=panel.strike(otherHit)
    }
    const e=frame(car,f,s,hit.speed??s.vel??0,hit,other)
    this.ground.locate(e.p,s.d)
    const strength=smooth(.41,16.3,f.load)
    const critical=dv>=15&&(hit.critical??true)
    const hot=critical&&catastrophic(f,hit)
    this.traces.strike(this.player,s,f,this.time,hot&&!this.wreck)
    if(panel)this.traces.strike(panel,hit.other,otherFrame,this.time,hot&&!this.wreck)
    const sliding=hit.scrape&&abs(f.slip)>4
    if(dv>.53||sliding){
      const count=round(1+strength*73+(sliding?7+10*f.shear:0))
      this.emitSparks(e,count,sliding)
      if(dv>2.73)this.flare(e.p,.34+strength*1.16,.071+strength*.439,.79,.055+.09*strength)
    }
    const count=dv>2.48?round(1+strength*42+smooth(12,31,dv)*19):0
    const fromOther=otherFrame?round(count*.344):0
    if(count)this.emitShards(e,count-fromOther)
    this.breakage(f,hit,s,this.player,e)
    if(otherFrame){
      const otherE=frame(other,otherFrame,hit.other,otherHit.speed,otherHit,car)
      if(fromOther)this.emitShards(otherE,fromOther)
      this.breakage(otherFrame,otherHit,hit.other,panel,otherE)
    }
    if(dv>3.64&&!hot)this.vent(e,strength)
    // A wreck may scrape a barrier or roll into another vehicle as its
    // momentum dies away. Never reignite it until a repair or new run.
    if(critical&&!this.wreck){
      this.wreck=true
      if(hot){
        this.player.hotScar.set(f.px,f.py+.218,f.pz,.967)
        if(panel)panel.hotScar.set(otherFrame.px,otherFrame.py+.192,otherFrame.pz,.838)
        this.ignite(e,s)
      }
    }
  }

  breakage(f,hit,state,panel,e,rival=false){
    if(f.trim)for(const piece of f.trim){
      if(rival&&this.parts.active.length>=2)break
      this.parts.shed(piece,panel,state,hit,f,this.rails,this.wet,glance)
    }
    // Release transparent fragments only from a lens that actually broke.
    // Multiple light guides share a small budget on a broad frontal hit.
    if(f.lenses){
      let budget=min(rival?6:14,this.fragments.capacity-this.fragments.active.length)
      for(const piece of f.lenses){
        if(budget<=0)break
        const {x,y,z,area}=piece
        const patch={...f,px:x,py:y,pz:z}
        const origin=frame(panel.car,patch,state,hit.speed)
        origin.normalCarry=e.normalCarry
        origin.slip=e.slip;origin.otherSlip=e.otherSlip
        const count=min(budget,1+round(6*smooth(.0002,.016,area)))
        this.emitShards(origin,count,false,false,piece)
        budget-=count
      }
    }
    if(!f.glass)return
    for(const {slot,x,y,z,load} of f.glass){
      const side=slot>1
      const outward=slot%2?1:-1
      const patch={...f,px:x,py:y,pz:z,nx:side?outward:0,nz:side?0:outward}
      const origin=frame(panel.car,patch,state,hit.speed)
      origin.normalCarry=origin.v.dot(origin.n)*.75
      origin.otherSlip=e.otherSlip*.41
      this.emitShards(origin,round((rival?4:side?13:5)*load),true)
    }
  }

  emitSparks(e,count,sliding=false,flash=false){
    const r=this.rng,{p,n,along,u,d,contact:f,slip,otherSlip,normalCarry}=e
    const force=max(.12,smooth(0,20,f.dv))
    const speed=abs(slip-otherSlip)
    const jet=sliding?min(1,speed/36):0
    const span=.068+.44*force+.29*jet
    for(let i=0;i<count;i++){
      const fragment=flash&&r()<.32
      const a=this.sparks.spawn((.18+r()*.45)*(1+force*.39+Number(fragment)*.68),flash?r()*.13:0)
      const glint=!sliding&&!flash&&r()<.178
      const skew=(r()-.5)*2
      const lift=(r()-.16)*(3.1+jet*2.7+force*5.2)+(flash?1.77:0)
      const spray=skew*(2.5+jet*3.4+force*10.8)
      const outward=sliding?(.16-.44*r()):((r()-.418)*(1.79+7.82*force))
      const carry=sliding?(.195+r()*.546):(.15+r()*.337)
      const sweep=slip*carry+otherSlip*(1-carry)*.62
      a.p.copy(p).addScaledVector(n,.025+r()*.078).addScaledVector(u,(r()-.5)*.24)
      a.p.addScaledVector(along,(r()-.5)*span*2)
      a.v.copy(along).multiplyScalar(sweep+spray).addScaledVector(n,outward+normalCarry*(.27+.54*r()))
      a.v.addScaledVector(u,lift+.137*e.lift)
      a.radius=(.0047+r()**3*.017)*(glint?.81:1)
      a.luminance=(.41+.84*r())*(glint?.73:1)
      a.shutter=.008+r()*.027
      a.glint=Number(glint)
      a.drag=fragment?2.45:.66+r()*1.14
      a.gravity=fragment?4.7:9.81
      a.wet=this.wet
      if(!glint)a.life*=1-.121*this.wet
      a.ground.rails=this.rails
      release(a,d)
    }
  }
  emitShards(e,count,window=false,rubber=false,cover=null){
    const r=this.rng,{p,n,along,u,d,contact:f,car,slip,otherSlip,normalCarry}=e
    const strength=smooth(.91,21,f.dv)
    for(let i=0;i<count;i++){
      const a=this.fragments.spawn(rubber?1.12+r()*.84:3.43+r()*2.58)
      const material=rubber?black:cover?(cover.z>0?lens:glass):window?glass:paintFor(car,r())
      a.kind=rubber?'rubber':cover?'lens':window?'glass':'body'
      a.tint.copy(material).multiplyScalar(.654+.49*r())
      const transparent=material===glass||material===lens
      a.chip.power=0
      a.chip.ready=.047
      a.chip.left=material===black?0:transparent?1:2
      const large=!transparent&&!rubber&&r()<.126*strength
      const scale=cover?clamp(Math.sqrt(cover.area/count)*(.41+.41*r()),.007,.043):
        rubber?.011+.012*r():(.3+.7*strength)*(large?.069+r()*.066:window?.009+.016*r():.012+.041*r()**1.67)
      const spread=1.86+strength*4.85
      a.width=scale
      a.length=scale*(rubber?1.4+r()*1.37:large?.231+r()*.682:.233+r()*1.246)
      a.bend=rubber?2.54:transparent?.184:large?1.59:.573+r()*.846
      const cut=transparent?.496+.502*r():rubber?0:.253*r()
      shapeChip(a,cut,transparent?0:(1-cut)*(large?.57+.43*r():r()))
      a.finish=rubber?.057:transparent?.98:.135+.51*r()
      a.temp=material===alloy?smooth(81000,418000,f.plastic)*(.57+.43*r()):0
      a.heading=TAU*r()
      a.spin=(17+r()*20)*(large?.64:1)
      a.axis.set(r()-.5,r()-.5,r()-.5).normalize()
      a.q.setFromAxisAngle(a.axis,a.heading)
      a.p.copy(p).addScaledVector(n,rubber?.045:.082+.061*r())
      a.p.addScaledVector(along,(r()-.5)*(cover?.118:window?.266:rubber?.164:.31+strength*1.16))
      a.p.addScaledVector(u,(r()-.5)*(cover?.047:window?.182:rubber?.044:.32))
      // Larger panels keep more of their parent body's momentum. Chips
      // catch drag sooner and spread across the two vehicles' slip cone.
      const carry=rubber?.053+.196*r():large?.56+.28*r():.212+.39*r()
      const alongV=slip*carry+otherSlip*(1-carry)*.57
      const acrossV=normalCarry*(large?.87:.43+r()*.431)
      a.v.copy(along).multiplyScalar(alongV+(r()-.5)*2.56*spread)
      a.v.addScaledVector(n,acrossV+(r()-.41)*spread).addScaledVector(u,(r()-.08)*spread+carry*e.lift)
      a.gravity=9.81
      a.drag=large?.37:.64+r()*.63
      a.elastic=(transparent?.415:.242)+r()*.125
      a.friction=(transparent?.39:material===black?.612:.48)*(1-.258*this.wet)
      a.ground.rails=this.rails
      release(a,d)
    }
  }
  ricochets(entries=this.fragments.active,limit=11){
    const r=this.rng
    let remaining=min(limit,this.sparks.capacity-this.sparks.active.length)
    for(const p of entries){
      const {normal,at,tangent,power}=p.chip
      if(!power)continue
      p.chip.power=0
      if(remaining<=0)continue
      const glint=p.finish>.85
      const count=min(remaining,glint?1:1+round(2.6*power))
      remaining-=count
      for(let j=0;j<count;j++){
        const a=this.sparks.spawn((.065+.148*r())*(1-.28*this.wet))
        a.p.copy(at)
        a.v.set(r()-.5,r()-.5,r()-.5).multiplyScalar(1.38+2.67*power)
        a.v.addScaledVector(tangent,.172+r()*.393)
        a.v.addScaledVector(normal,.66+(.62+r()*2.58)*power-normal.dot(a.v))
        a.radius=.0047+.007*r()
        a.luminance=(.29+power*.77)*(glint?.65:1)
        a.glint=Number(glint)
        a.shutter=.008+r()*.016
        a.drag=1.22+r()*.62
        a.gravity=9.81
        a.wet=this.wet
        a.ground.rails=this.rails
        release(a,p.ground.d,false)
      }
    }
    return remaining
  }
  flare(at,radius,power,core,life){
    const a=this.flares.spawn(life)
    a.p.copy(at)
    a.v.set(0,.68,0)
    a.gravity=0;a.drag=.39
    a.power=power;a.core=core;a.radius=radius
  }
  cloud(at,velocity,radius,life,heat,soot,opacity,flame=false,delay=0){
    const r=this.rng
    const a=this.plumes.spawn(life,delay)
    a.p.copy(at)
    a.v.copy(velocity)
    const {up,origin}=this.ground
    a.floor.set(up.x,up.y,up.z,-up.dot(origin))
    a.gravity=flame?-3.8:-.93
    a.drag=flame?1.12:1.44
    a.aspect=flame?1.41+r()*.42:.88+r()*.32
    a.radius=radius
    a.opacity=opacity
    a.soot=soot
    a.heat=heat
    a.flame=Number(flame)
    a.attached=false
    a.kind=flame?'fire':'impact'
    a.burnTime=0
    a.follow=false
    a.angle=(r()-.5)*(flame?.286:.65)
    a.spin=(r()-.5)*(flame?.61:1.08)
    a.seed=15*r()
    return a
  }
  vent(e,strength){
    const r=this.rng
    const {p,n,v,along,u}=e
    const count=round(2+4*strength)
    for(let i=0;i<count;i++){
      const origin=p.clone().addScaledVector(n,.08+r()*.21).addScaledVector(along,(r()-.5)*.47)
      const velocity=v.clone().multiplyScalar(.225*r()).addScaledVector(u,.4+.93*r())
      velocity.addScaledVector(along,(r()-.5)*3.81)
      this.cloud(origin,velocity,.27+strength*r()*.67,.38+r()*.68,0,.24,.221+.24*strength,false,r()*.097)
    }
  }
  ignite(e,s){
    const {p,n,u,along,contact:f,car}=e
    const r=this.rng
    const scale=(.704+.296*smooth(301000,918000,f.plastic))*(1-.116*this.wet)
    // The energy arrives with the pre-contact velocity, but the vent
    // opens on the crushed, decelerated body. Include its yaw velocity.
    const v=pointVelocity(car,s,f.px,f.pz,undefined,f.py)
    const speed=smooth(7,38,v.length())
    const core=p.clone().addScaledVector(u,.232).addScaledVector(n,-(.112+f.crush*.704))
    const anchor=new V(f.px-.112*f.nx,f.py+.232,f.pz-.112*f.nz)
    const port={...f,px:anchor.x-.704*f.crush*f.nx,py:anchor.y,pz:anchor.z-.704*f.crush*f.nz}
    this.fire={start:this.time,scale,f:port,anchor,target:new V(),jet:0,smoke:0,embers:0}
    this.heat.set(core.x,core.y,core.z,scale*3.97)
    this.ground.locate(core,s.d)
    this.flare(core,2.52*scale,.698*scale,1.13,.136)
    this.emitSparks(e,round(101*scale),false,true)
    // Pressure pockets rapidly lose the fuel supply as they separate
    // from the vent. They cool to soot well before the smoke disperses.
    const count=round(10*scale)
    for(let i=0;i<count;i++){
      const a=i*2.399963
      const alongV=sin(a)*(.92+3.26*r())*scale
      const acrossV=cos(a)*(.95+3.31*r())*scale
      const velocity=v.clone().multiplyScalar(.29+.31*r())
      velocity.addScaledVector(along,alongV).addScaledVector(n,acrossV)
      velocity.addScaledVector(u,(i===0?2.76:1.29+r()*4.35)*scale)
      const origin=core.clone().addScaledVector(along,alongV*.081).addScaledVector(n,acrossV*.072)
      const strength=1.207+.476*r()
      const radius=i===0?1.586:.718+r()*.612
      const flash=this.cloud(origin,velocity,radius*scale,.89+r()*.61,strength,.858+r()*.115,.968,false,i===0?0:.049*r())
      flash.kind='flash'
      flash.follow=true
      flash.burnTime=(.249+r()*.173)*(1-.264*speed-.151*this.wet)
      flash.drag=2.64
    }
  }
  burn(s,car,dt){
    const fire=this.fire
    const {start,scale,f,anchor,target}=fire
    const age=this.time-start
    if(age>=4.94){
      this.fire=null
      this.heat.w=0
      return
    }
    // The deformation worker can finish after ignition. Blend onto the
    // actual buckled skin as it arrives, then follow any secondary dent.
    // Do not move an emitter or change its convection while a shot is held.
    if(dt>0&&anchorOnSkin(this.player.geometry,anchor,target)){
      const step=1-exp(-34*dt)
      f.px+=(target.x-f.px)*step
      f.py+=(target.y-f.py)*step
      f.pz+=(target.z-f.pz)*step
    }
    const e=frame(car,f,s,s.vel||0)
    const {p:core,n,v,u,along}=e
    const r=this.rng
    const speed=smooth(4,36,v.length())
    const flicker=.89+.115*sin(21*age)+.066*sin(53*age+1.24)
    const pulse=3.04*scale*exp(-age*10.56)
    const heat=(1-smooth(.94,2.77-.455*this.wet,age))*scale
    const power=pulse+1.025*heat*flicker
    this.heat.set(core.x,core.y,core.z,power)
    this.ground.locate(core,s.d)
    if(dt<=0)return
    const active=min(.112,dt)
    fire.jet+=active*heat*22.2
    fire.smoke+=active*(1-smooth(2.95,4.92,age))*7.5
    fire.embers+=active*heat*14.1
    while(fire.jet>=1){
      fire.jet--
      const origin=core.clone().addScaledVector(along,(r()-.5)*.71).addScaledVector(n,(r()-.5)*.37)
      const velocity=v.clone().multiplyScalar(.82+.103*r())
      velocity.addScaledVector(u,1.82+r()*1.65).addScaledVector(along,(r()-.5)*1.57)
      const jet=this.cloud(origin,velocity,(.315+.343*r())*heat,.346+r()*.171,1.1+r()*.45,.96,.952,true)
      jet.follow=true
      jet.burnTime=jet.life*(1-.196*speed)
      jet.drag=.997
      jet.aspect*=1.143-.32*speed
    }
    while(fire.smoke>=1){
      fire.smoke--
      const origin=core.clone().addScaledVector(along,(r()-.5)*.82).addScaledVector(n,(r()-.5)*.33).addScaledVector(u,-.127)
      const velocity=v.clone().multiplyScalar(.67).addScaledVector(u,1.62+1.33*r())
      velocity.addScaledVector(along,(r()-.5)*1.66)
      velocity.x+=.52
      const soot=this.cloud(origin,velocity,(.94+.635*r())*scale,1.72+r()*.95,.376*heat,.911,.72-.33*smooth(1.7,4.4,age))
      soot.attached=soot.follow=true
      soot.burnTime=.347
      soot.kind='exhaust'
    }
    if(fire.embers>=1){
      const count=Math.floor(fire.embers)
      fire.embers-=count
      this.emitSparks(e,count,false,true)
    }
  }

  pack(){
    const {streaks,shards,clouds,halos,ground}=this.draws
    const {up,origin}=this.ground
    this.plane.set(up.x,up.y,up.z,-up.dot(origin))
    let a=streaks.data,i=0
    for(const p of this.sparks.active){
      if(p.age<0||p.age>=p.life)continue
      const t=p.age/p.life
      p.p.toArray(a,i)
      a[i+3]=p.radius*(1-.64*t)
      const shutter=-min(p.shutter,p.trail,p.age+.0042)
      a[i+4]=p.v.x*shutter;a[i+5]=p.v.y*shutter;a[i+6]=p.v.z*shutter
      a[i+7]=1-t
      a[i+8]=p.luminance*(1-smooth(.25,1,t))
      a[i+9]=p.glint
      i+=10
    }
    streaks.upload(i/10)
    a=shards.data;i=0
    const shadows=ground.data
    let j=0
    for(const p of this.fragments.active){
      if(p.age<0||p.age>=p.life)continue
      const fade=1-smooth(.84,1,p.age/p.life)
      p.p.toArray(a,i);a[i+3]=p.width*fade
      if(p.settled&&fade<1){
        const shift=(p.clearance-.0013)*(1-fade),n=p.ground.up
        a[i]-=shift*n.x;a[i+1]-=shift*n.y;a[i+2]-=shift*n.z
      }
      p.tint.toArray(a,i+4);a[i+7]=p.finish
      p.q.toArray(a,i+8)
      a[i+12]=p.length*fade;a[i+13]=p.bend
      a[i+14]=p.temp*exp(-p.age*(3.46+this.wet*5.25))
      a[i+15]=p.glass;a[i+16]=p.folded
      i+=17
      const height=p.p.y-p.ground.origin.y
      if(height<.39&&p.ground.road&&!p.ground.drop){
        const reach=(max(p.width,p.length)*1.95+height*.48)*fade
        j=p.ground.fill(shadows,j,reach,reach,0,(1-smooth(.024,.39,height))*.71*fade)
      }
    }
    j=this.parts.shadows(shadows,j)
    if(this.heat.w>.001&&this.u.crashLight?.value!==this.heat){
      const size=2.11+this.heat.w*.281
      j=this.ground.fill(shadows,j,size,size,.24*this.heat.w,0)
    }
    ground.upload(j/14)
    shards.upload(i/17)
    a=clouds.data;i=0
    const eye=this.eye?.value
    if(eye){
      for(const p of this.plumes.active)p.depth=p.p.distanceToSquared(eye)
      this.plumes.active.sort(sortCloud)
    }
    for(const p of this.plumes.active){
      if(p.age<0||p.age>=p.life)continue
      const t=p.age/p.life
      const burst=p.kind==='flash'
      const expansion=1-exp(-t*(burst?10.3:2.35))
      const scale=p.flame?(.541+.61*sin(t*3.14)):(.147+.733*expansion+.249*t+(p.attached?.174*(1-t):0))
      let heat=p.burnTime?p.heat*(1-smooth(.18,1,p.age/p.burnTime)):p.heat*(1-smooth(.084,.719,t))
      if(p.follow&&heat>0){
        // A fast-moving wreck can cover a car length in a tenth of a
        // second. Separate the moving flame zone from the long smoke trail.
        const d2=(p.p.x-this.heat.x)**2+(p.p.y-this.heat.y)**2+(p.p.z-this.heat.z)**2
        heat*=this.fire?1-smooth(.92,burst?10.89:5.76,d2):0
      }
      if(p.flame&&heat<.082)continue
      const fade=smooth(0,p.attached?.031:burst?.032:p.heat>1?.061:.148,t)*(1-smooth(.514,1,t))
      p.p.toArray(a,i);a[i+3]=scale*p.radius
      a[i+4]=p.seed;a[i+5]=p.age;a[i+6]=p.aspect;a[i+7]=p.angle+p.age*p.spin
      a[i+8]=p.opacity*fade*(burst?.403+.597*min(1,heat):1)
      a[i+9]=heat;a[i+10]=p.soot;a[i+11]=p.flame
      p.floor.toArray(a,i+12)
      i+=16
    }
    clouds.upload(i/16)
    a=halos.data;i=0
    for(const p of this.flares.active){
      if(p.age<0||p.age>=p.life)continue
      const t=p.age/p.life
      p.p.toArray(a,i);a[i+3]=p.radius*(.886+.31*t)
      a[i+4]=p.power*(1-t)*(1-t);a[i+5]=p.core
      i+=6
    }
    if(this.heat.w>.005&&i<a.length){
      this.heat.toArray(a,i)
      a[i+3]=1.64+.31*this.heat.w
      a[i+4]=min(.321,.125*this.heat.w)
      a[i+5]=.919
      i+=6
    }
    halos.upload(i/6)
  }
}
