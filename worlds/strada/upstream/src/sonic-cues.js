import {makeContacts} from './sonic-foley.js'
import {contactFrame} from './damage-core.js'
import {crossing} from './bays.js'
import {setup} from './chassis.js'
import {bridges,clamp,random,ranges,smooth} from './route.js'
import {railAt} from './sonic-state.js'

const {abs,max,min}=Math
const bells=[
  // road metre, side of road, strike note, second stroke delay
  [3362,1,415.30,0],[8226,-1,329.63,1.08],[9118,-1,277.18,1.31],
  [21773,-1,369.99,0],[22641,1,392,.901]
]
const chirps=[
  [[0,.14,2190,3320,2640],[.18,.093,2960,2610,2140],[.32,.19,1730,2540,2520]],
  [[0,.27,1650,2220,2110],[.391,.22,2170,2220,1700]],
  [[0,.088,2550,3710,3040],[.101,.061,2630,3351,2910],[.26,.14,2680,3360,1920],[.46,.19,1860,2210,1760]]
]
// Phrase entries describe onset, length and the three main inflections in
// Hz. Breath pressure, small pitch variations and location vary per call.
const calls={
  song:{notes:chirps,partials:[0,1,.102,.049],rate:31,warble:.014},
  dove:{notes:[
    [[0,.214,467,501,468],[.265,.46,488,606,472],[.786,.265,439,493,412]],
    [[0,.19,531,580,545],[.214,.38,539,648,524],[.677,.231,496,523,472],[1.07,.197,471,508,397]]
  ],partials:[0,1,.15,.051,.009],rate:10,warble:.009},
  gull:{notes:[
    [[0,.51,718,1077,824],[.608,.326,684,976,677],[1.104,.26,673,921,646]],
    [[0,.18,901,1316,1028],[.208,.691,815,1203,643]]
  ],partials:[0,1,.802,.41,.243,.169,.104,.049,.023],rate:27,warble:.033},
  alpine:{notes:[
    [[0,.41,1134,1782,1027],[.59,.377,968,1491,897]],
    [[0,.171,1332,1850,1486],[.215,.545,1413,1958,942]]
  ],partials:[0,1,.505,.161,.054,.038],rate:24,warble:.024}
}
const chimePartials=[
  [.503,.64,3.8],[1,1,3.2],[1.007,.52,3.04],[1.19,.281,2.1],
  [1.507,.23,1.7],[2.014,.413,1.4],[2.678,.12,.79],[3.079,.077,.5],[4.186,.042,.32]
]

// Tiny, one-shot Web Audio voices. All source nodes get explicit stop
// times. Keep a hard cap even if several impacts arrive in one video frame.
export class AcousticCues{
  constructor(ac,world,ui){
    this.ac=ac
    this.world=world
    this.ui=ui
    this.ids=new Set()
    this.contacts=makeContacts(ac)
    this.rng=random(0xe5171a)
    this.lastHit=this.lastTap=this.lastFire=this.lastJoint=this.lastRail=-10
    this.heard=new WeakSet()
    this.lastDistant=-10
    this.stretch=1
    this.lastSide=0
    this.clock=-1
    this.calls={}
    this.noiseGain=Math.sqrt(ac.sampleRate/48000)
    this.noise=ac.createBuffer(1,Math.ceil(ac.sampleRate*2.7),ac.sampleRate)
    const samples=this.noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=this.rng()*2-1
  }
  clear(all=false){
    if(this.ring){
      this.ring.bend.stop(this.ac.currentTime+.026)
      this.ring=null
    }
    if(this.flock){
      this.flock.bend.stop(this.ac.currentTime+.026)
      this.flock=null
    }
    for(const v of this.ids){
      if(!all&&v.bus===this.ui)continue
      const t=this.ac.currentTime,g=v.gain.gain
      // A tiny release even for rapidly toggled pause avoids a DC click.
      if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t)
      else g.cancelScheduledValues(t)
      g.setTargetAtTime(0,t,.0023)
      v.src.stop(t+.017)
    }
  }
  reset(){
    this.clear()
    this.clock=-1
    this.lastHit=this.lastJoint=this.lastFire=this.lastRail=-10
    this.lastDistant=-10
    this.stretch=1
  }
  play(hz,end,len,amp,when=0,pan=0,q=0,attack=.004,bus=this.world,mid=0){
    if(amp<.00012||this.ids.size>=72)return
    const ac=this.ac,now=ac.currentTime+when
    const gain=ac.createGain()
    const src=q?ac.createBufferSource():ac.createOscillator()
    let pitch,filter=null,stereo=null
    if(q){
      amp*=this.noiseGain
      src.buffer=this.noise
      filter=ac.createBiquadFilter()
      filter.type='bandpass'
      filter.Q.value=q
      pitch=filter.frequency
      src.connect(filter)
      filter.connect(gain)
    }else{
      pitch=src.frequency
      src.connect(gain)
    }
    pitch.setValueAtTime(hz,now)
    if(mid)pitch.exponentialRampToValueAtTime(mid,now+len*.382)
    if(hz!==end||mid)pitch.exponentialRampToValueAtTime(end,now+len)
    const vol=gain.gain
    vol.setValueAtTime(0,now)
    vol.linearRampToValueAtTime(amp,now+attack)
    vol.exponentialRampToValueAtTime(amp*.005,now+len)
    vol.linearRampToValueAtTime(0,now+len+.006)
    if(pan){
      stereo=ac.createStereoPanner()
      stereo.pan.value=clamp(pan,-1,1)
      gain.connect(stereo)
      stereo.connect(bus)
    }else gain.connect(bus)
    this.track(src,gain,bus,filter,stereo)
    if(q)src.start(now,this.rng()*max(0,this.noise.duration-len-.008))
    else src.start(now)
    src.stop(now+len+.007)
    return src
  }
  track(src,gain,bus,filter,stereo){
    const voice={src,gain,bus}
    this.ids.add(voice)
    src.onended=()=>{
      src.disconnect()
      filter?.disconnect()
      gain.disconnect()
      stereo?.disconnect()
      this.ids.delete(voice)
      src.onended=null
    }
    return voice
  }
  menu(action,track){
    // Share the score's tonal centre without covering its melody.
    const n=track===1?392:369.994
    const note=(f,len,g,t=0,p=0)=>this.play(n*f,n*f,len,g,t,p,0,.005,this.ui)
    const now=this.ac.currentTime
    switch(action){
      case 'tap':
        if(now-this.lastTap<.048)return
        this.lastTap=now
        this.play(n*1.54,n,.08,.063,0,0,0,.002,this.ui)
        this.play(1920,670,.048,.046,0,0,.89,.002,this.ui)
        break
      case 'back':
        note(1.5,.117,.052)
        note(1,.17,.059,.046)
        break
      case 'confirm':
        note(1,.177,.067)
        note(1.5,.245,.067,.046)
        note(3.008,.147,.019,.049)
        break
      case 'split':
      case 'finish':{
        const finish=action==='finish'
        const seq=finish?[.75,1,1.5,2,3]:[1.5,2]
        seq.forEach((f,i)=>{
          const at=i*(finish?.112:.089),side=.233*Math.sin(i*2.74)
          note(f,.59,.109,at,side)
          note(f*2.002,.214,.018,at+.003,side)
        })
        if(finish){
          note(.5,1.809,.128,.339)
          note(1.19,1.242,.063,.335,-.28)
          note(1.5,1.387,.081,.337,.28)
        }
        break
      }
    }
  }
  // Finite mono impulses. The panner supplies the same equal-power
  // centre level on head-on impacts as on oblique contacts.
  contact(key,gain,delay=0,pan=0,pitch=1,endPan=pan,cutoff=0,tail=false){
    if(gain<.0004||this.ids.size>=72)return
    const ac=this.ac,b=this.contacts[key]
    const src=ac.createBufferSource(),amp=ac.createGain()
    const stereo=ac.createStereoPanner()
    const start=ac.currentTime+delay,end=start+b.duration/pitch
    src.buffer=b
    src.playbackRate.value=pitch*(tail?this.stretch:1)
    amp.gain.value=gain
    stereo.pan.setValueAtTime(clamp(pan,-.96,.96),start)
    if(endPan!==pan)stereo.pan.linearRampToValueAtTime(clamp(endPan,-.96,.96),end)
    let filter=null
    if(cutoff){
      filter=ac.createBiquadFilter()
      filter.frequency.value=cutoff
      filter.Q.value=-.9
      src.connect(filter);filter.connect(amp)
    }else src.connect(amp)
    amp.connect(stereo);stereo.connect(this.world)
    const voice=this.track(src,amp,this.world,filter,stereo)
    if(tail)voice.nominal=pitch
    src.start(start)
    src.stop(end+(tail?.26*b.duration/pitch:0)+.004)
  }
  // Keep the first strike immediate and full-band. Along with the
  // cinematic clock, ease the fire and falling debris by up to 20%.
  // One-shot sources stop naturally before their explicit safety stop.
  tailSpeed(rate){
    const target=clamp(.718+.282*rate,.8,1)
    if(this.stretch===target||target<1&&abs(target-this.stretch)<.004)return
    this.stretch=target
    for(const voice of this.ids){
      if(voice.nominal)voice.src.playbackRate.setTargetAtTime(voice.nominal*target,this.ac.currentTime,.028)
    }
  }
  shift(delta,p){
    const up=delta>0,id=p[29]
    const len=up?[.151,.092,.243][id]:.126
    const load=.36+.26*p[1]+.316*p[2]+.155*p[3]
    const pitch=(id===2?.883:id===1?1.124:1)*(.957+.087*this.rng())
    const inside=p[14],behind=p[19]*(1-.312*p[34])
    const pull=(.89+.234*inside)*(.628+.427*behind)
    const side=id===2?.289:up?.21:-.21
    // First the driver, then the transmission, then the driveline
    // taking up torque again. The induction blip comes from the motor.
    this.contact('lever',(.031*behind+.151*inside)*(id===2?1.18:1),0,side,pitch)
    this.contact('actuator',(.101+.099*load)*(id===2?1.23:.941)*pull,len*.171,.108,pitch)
    this.contact('engage',(.144+.151*load)*(up?1:.73)*pull,len*.617,-.083,pitch)
    if(id===2)this.contact('lever',.058*behind+.098*inside,len*.48,.18,pitch*.728)
    if(up&&p[1]>.22)this.contact('thud',.138*load*pull,len*.742,0,pitch*1.173)
  }
  impact(data={},state){
    const r=this.rng,t=this.ac.currentTime
    const hit=contactFrame(data)
    const {dv,load,plastic,shear,px,pz,nx,nz,slip}=hit
    const severe=!!data.critical&&t-this.lastFire>1.3
    if(!severe&&(t-this.lastHit<.078||t-this.lastFire<.432))return
    if(!severe&&data.scrape&&dv<1.6&&this.lastSide===data.side&&t-this.lastHit<1.08)return
    this.lastHit=t
    this.lastSide=data.side
    const side=data.side||Math.sign(px)||1
    const pan=clamp(px*.519+.228*nx,-.791,.791)
    const f=clamp(data.force??(.065+dv/12.3),.065,1)
    const compression=clamp(Math.sqrt(plastic/154000),0,1)
    const force=(.08+.624*f+.296*compression)*(1-.37*shear)
    const rail=!data.traffic&&railAt(state.d??0,side)
    const pitch=(.926+r()*.154)*(state.packet[29]===2?1.096:1)
    const panel=(.912+.149*r())*(1-.114*abs(nz))
    const late=.008+r()*.025
    // contactFrame is shared with body damage. Only normal compression
    // folds the structure. Tangential work rubs the outer skin instead.
    this.contact('thud',.491*force,0,pan*.338,pitch)
    this.contact('skin',.348*force,.0012,pan,panel*(pz<0?1.023:.918))
    if(data.traffic){
      // A yielding second body rings with a slightly different pitch.
      const other=smooth(.3,11,data.otherDeltaV??dv)
      this.contact('skin',(.146+.159*other)*force,late,pan*.832,panel*.811)
      this.contact('engage',.219*force,late+.016,pan*.523,pitch*.728)
    }else{
      this.contact(rail?'rail':'stone',force*(rail?.334:.302),.002,pan,pitch*(rail?1:.878))
    }
    const slide=shear*max(.24,smooth(1,29,abs(slip)))
    if(slide>.016){
      const drag=smooth(63,19683,abs((data.tangentImpulse||0)*slip))
      const trail=pan+Math.sign(slip)*nz*.529
      this.contact('scuff',(.138+.051*drag+.108*f)*slide,.005,pan,pitch*.891,trail)
      if(rail)this.contact('post',.168*slide,late+.027,pan,pitch*.839)
    }
    const bend=smooth(.91,9.52,load)*force
    if(bend>.01){
      this.contact('fold',.447*bend,late,pan*.838,pitch)
      this.contact('skin',.267*bend,late+.037,pan*.521,panel*.683)
      const sideWindow=abs(px)>.48&&abs(pz)<1.72
      const glass=smooth(sideWindow?4.2:6.25,sideWindow?13.4:18.6,load)*(1-.243*shear)
      this.contact('glazing',.181*glass,late+.026,pan,pitch)
      const debris=bend*smooth(2.4,8.35,load)
      this.contact('chips',.126*debris,late+.087,pan*.667,pitch*.836,pan+r()-.5)
      this.contact('chips',.082*debris,late+.184+r()*.204,pan*.55,pitch*1.177,pan*.11-.368)
    }
    if(!severe)return
    this.lastFire=t
    const heat=.771+.229*smooth(15,27,dv)
    const tail=(key,level,when,x,ratio)=>this.contact(key,level,when,x,ratio,x,0,true)
    tail('flare',.638*heat,.031,0,pitch)
    tail('flare',.323*heat,.083,-.587,pitch*.818)
    tail('thud',.384*heat,.096,.233,pitch*.702)
    tail('fold',.211*heat,.197,.597,pitch*.713)
    for(let i=0;i<4;i++){
      const when=.374+r()**1.36*1.7
      tail('chips',.091*heat/(1+when),when,pan*.473+r()-.5,.676+r()*.471)
    }
  }
  // Rival contacts never enter the player's impact handler. A two-body
  // hit can be recorded by both drivers. Use the nearest fresh contact
  // once, with propagation time, pan and relative Doppler at the listener.
  rivals(s,state){
    const now=this.ac.currentTime
    for(let i=0;i<s.nearby.length;i++){
      const car=s.nearby[i],hit=car.lastImpact
      if(!hit||!car.active||this.heard.has(hit))continue
      this.heard.add(hit)
      const age=max(0,(car.time??0)-(hit.time??0))
      if(age>.177||now-this.lastDistant<.082||now-this.lastHit<.163)continue
      const px=hit.point?.[0]||0,pz=hit.point?.[2]||0
      const c=Math.cos(car.yaw||0),u=Math.sin(car.yaw||0)
      const dx=car.l-s.l+px*c-pz*u,dz=car.d-s.d-px*u-pz*c
      const d=Math.hypot(dx,dz,1.93)
      if(d>67)continue
      const onCar=state.packet[14]||state.packet[34]
      const angle=(s.camYaw||0)*(onCar ? .87 : .42)
      const across=dx*Math.cos(angle)-dz*Math.sin(angle)
      const along=dx*Math.sin(angle)+dz*Math.cos(angle)
      const pan=clamp(across/(Math.hypot(across,.375*along)+.61),-.85,.85)
      const observer=(s.lat*dx+(s.vel*Math.cos(s.yaw)-s.sideVel*Math.sin(s.yaw))*dz)/d
      const speed=hit.speed??car.speed??0,drift=car.sideVel||0
      const source=((speed*u+drift*c)*dx+(speed*c-drift*u)*dz)/d
      const pitch=clamp((343+observer)/(343+source),.737,1.292)
      const side=Math.sign(px||car.l||1)
      const gain=(.102+.61*smooth(.8,13,hit.deltaV))/(1+(d/10.7)**1.56)
      const at=max(0,d/343-age)
      const cutoff=d>10?max(1397,7381-152*d):0
      const level=gain*(1-.311*state.packet[14])
      const front=hit.traffic?'skin':railAt(car.d,side)?'rail':'stone'
      this.contact(front,.374*level,at,pan,.973*pitch,pan,cutoff)
      this.contact('thud',.441*level,at+.013,pan*.826,.899*pitch)
      if(hit.scrape)this.contact('scuff',.14*level,at+.007,pan,pitch,pan,cutoff)
      if(hit.deltaV>4)this.contact('fold',.257*level,at+.031,pan,.914*pitch,pan,cutoff)
      if(hit.critical)this.contact('chips',.116*level,at+.144,pan,pitch,pan,cutoff)
      this.lastDistant=now
    }
  }
  action(action,data,state,track){
    const p=state.packet
    switch(action){
      case 'shift':this.shift(data,p);break
      case 'impact':this.impact(data,state);break
      case 'recover':
        this.reset()
        this.play(161,87,.312,.082)
        this.play(392,728,.418,.135,.008,0,.76,.023)
        break
      case 'pass':{
        const g=.026+.126*smooth(4.5,1.91,data??3.7)
        this.play(1066,152,.471,g,0,state.nearest,.688,.022)
        this.play(2194,498,.316,.38*g,.017,state.nearest,.764,.023)
        break
      }
      case 'start':
        this.contact('engage',.131,.003,-.092,.94)
        break
      default:this.menu(action,track)
    }
  }
  // A glancing scrape catches the supports at the actual four-metre spacing.
  rail(s,prev){
    const t=this.ac.currentTime
    if(s.scrape<.39||s.contact?.traffic||prev==null||t-this.lastRail<.038||t-this.lastFire<.432)return
    // Measure the pass at the damaged corner. Carry its current offset
    // back to the previous station so a change of contact panel alone
    // cannot count as motion past a support.
    const point=s.contact?.point
    const offset=point?-point[0]*Math.sin(s.yaw)-point[2]*Math.cos(s.yaw):0
    const d=Math.floor((s.d+offset)/4)*4,side=s.contact?.side||Math.sign(s.l)
    if(d===Math.floor((prev+offset)/4)*4||!railAt(d,side))return
    this.lastRail=t
    const g=s.scrape*(.68+this.rng()*.49)
    const drag=smooth(4,27,abs(s.vel))*(.44+.56*s.scrape)
    this.contact('post',(.169+.086*drag)*g,0,side*.659,.853+.242*this.rng())
    // As the rail flexes against a support the floor and sill transmit
    // a duller second knock just after the exposed steel attack.
    this.contact('joint',.172*drag*g,.003+.008*this.rng(),side*.435,.673+.165*this.rng())
  }
  // The physics loop can step over both sides of a small stud within one
  // video frame. Read a per-wheel event counter after all the substeps.
  shoulder(s,prev){
    const ride=s.ride
    if(!ride?.wheels)return
    if(this.lastRide!==ride){
      this.lastRide=ride
      this.stamps=ride.wheels.map(w=>w.clacks)
      return
    }
    let first=-1
    const speed=abs(s.vel)
    for(let i=0;i<4;i++){
      const w=ride.wheels[i]
      if(!w||this.stamps[i]===w.clacks)continue
      this.stamps[i]=w.clacks
      if(!w.strength||prev==null||speed<1.6||abs(s.d-prev)>14||s.scrape>.33)continue
      const delay=first<0?0:min(.073,abs(first-w.d)/speed)
      first=w.d
      const pan=i%2?.62:-.62
      const amount=(.26+.774*smooth(1.6,42,speed))*w.strength*(i>=2?.846:1)
      const pitch=(w.steel?.99:1.415)*(i>=2?.916:1.02)*(.97+this.rng()*.06)
      this.contact('joint',amount*(w.steel?.138:.079),delay,pan,pitch)
      if(w.steel)this.contact('post',amount*.059,delay+min(.039,.28/speed),pan,1.26*pitch)
    }
  }
  // Alignment follows the 32 m structural bays modelled in bridges.py.
  // Trigger each axle independently so braking during a crossing is audible.
  joints(s,prev){
    const span=ranges(s.d,bridges,11)
    const speed=abs(s.vel)
    if(!span||speed<1.6||prev==null||abs(s.d-prev)>14)return
    const cfg=setup[s.carId]
    const pos=cfg.wb*(1-cfg.front)
    const wheels=s.ride?.wheels
    for(let i=0;i<2;i++){
      const d=wheels?.[2*i]?.d>0?(wheels[2*i].d+wheels[2*i+1].d)*.5:s.d+pos-i*cfg.wb
      const old=d+prev-s.d
      const mark=crossing(span,old,d)
      if(mark===null)continue
      const now=this.ac.currentTime
      // Two axles may arrive within one frame on a slower device.
      const offset=now-this.lastJoint<.015?min(.071,cfg.wb/speed):0
      this.lastJoint=now+offset
      const g=(.27+.79*smooth(1,52,speed))*(i?.818:1)*(mark===span[0]||mark===span[1]?.72:1)
      const pitch=(i?.847:1.034)*(.951+.095*this.rng())
      this.contact('joint',g*.182,offset,i?.119:-.132,pitch)
    }
  }
  roller(power,delay,pan,pitch){
    // A soft tread impact and the more distant ring of the headstock.
    const tone=pitch*(.964+.072*this.rng())
    this.play(1240*tone,613*tone,.122,.072*power,delay,pan,.837,.003)
    this.play(419*tone,352*tone,.159,.0104*power,delay+.002,pan,0,.005)
  }
  // All partials and notes belonging to one source share a single spatial
  // envelope and Doppler ratio as the listener drives past or reverses.
  anchor(key,d,x,height,range,duration,s,vx=0,vz=0){
    const ac=this.ac,bend=ac.createConstantSource()
    const volume=ac.createGain(),pan=ac.createStereoPanner()
    volume.gain.value=0
    volume.connect(pan)
    pan.connect(this.world)
    const point=this[key]={d,x,height,range,bend,volume,pan,born:s.time||0,vx,vz}
    bend.onended=()=>{
      volume.disconnect()
      pan.disconnect()
      bend.disconnect()
      if(this[key]===point)this[key]=null
    }
    bend.start()
    bend.stop(ac.currentTime+duration)
    this.locate(point,s)
    return point
  }
  locate(point,s){
    const {d,height,range,bend,pan,volume,born,vx,vz}=point
    const now=this.ac.currentTime,dt=(s.time||0)-born
    const z=d-s.d+vz*dt,x=point.x-(s.l||0)+vx*dt
    const r=Math.hypot(z,x,height)
    const pitch=clamp((343*r+s.vel*z+(s.lat||0)*x)/(343*r+vx*x+vz*z),.71,1.31)
    const yaw=(s.camYaw||0)*.62
    const right=x*Math.cos(yaw)-z*Math.sin(yaw)
    const front=z*Math.cos(yaw)+x*Math.sin(yaw)
    bend.offset.setTargetAtTime(1200*Math.log2(pitch),now,.036)
    pan.pan.setTargetAtTime(clamp(right/Math.hypot(right,.37*front,7),-.77,.77),now,.047)
    volume.gain.setTargetAtTime(1/(1+(r/range)**1.57),now,.021)
  }
  bell(s){
    if(this.ring)return
    for(let i=0;i<bells.length;i++){
      const [d,side,note,repeat]=bells[i],gap=d-s.d
      if(i===this.clock||gap<0||gap>clamp(s.vel*1.18,21,85))continue
      this.clock=i
      const gain=.039+.051*smooth(4,51,s.vel)
      const {bend,volume}=this.anchor('ring',d,side*8.15,15.1,53,3.83+repeat,s)
      for(let k=0;k<(repeat?2:1);k++){
        const at=k*repeat
        this.play(2360,848,.214,gain*1.74,at,0,.774,.016,volume)
        for(const [ratio,amp,len] of chimePartials){
          const f=note*ratio
          const tone=this.play(f*1.001,f,len,gain*amp*(k?.712:1),at,0,0,.017,volume)
          if(tone)bend.connect(tone.detune)
        }
      }
    }
  }
  positionBell(s){
    if(this.ring)this.locate(this.ring,s)
  }
  bird(state,s){
    if(this.flock||this.ring||this.ids.size>58)return
    const r=this.rng
    const key=s.d>23472?'gull':state.village>.6?'dove':
      s.d>15800&&s.d<20100&&state.forest<.4?'alpine':'song'
    const flying=key==='gull'||key==='alpine'
    const gain=key==='song'?.0061+.0068*state.forest:key==='gull'?.0151:.0139
    const amp=gain*(1-state.tunnel)*smooth(flying?28:22.5,3,state.speed)*smooth(.56,.04,state.rain)
    if(amp<.00027)return
    const voice=calls[key],ac=this.ac
    const notes=voice.notes[Math.floor(r()*voice.notes.length)]
    const pitch=.849+r()*.284,tempo=.833+r()*.413
    const last=notes[notes.length-1],len=(last[0]+last[1])*tempo
    const x=key==='gull'?-15-r()*11:(r()<.5?-1:1)*(7.3+8*r())
    const height=flying?10+r()*11:4.7+6*r()
    const d=s.d+6+13*r()
    const spot=this.anchor('flock',d,x,height,flying?42:25,len+.21,s,flying?5*r()-2.5:0,flying?5+4*r():0)
    if(!this.calls[key]){
      this.calls[key]=ac.createPeriodicWave(new Float32Array(voice.partials.length),new Float32Array(voice.partials))
    }
    const now=ac.currentTime+.019
    for(const [at,len,a,b,c] of notes){
      const start=now+at*tempo,duration=len*tempo
      const src=ac.createOscillator(),level=ac.createGain()
      src.setPeriodicWave(this.calls[key])
      src.connect(level);level.connect(spot.volume)
      spot.bend.connect(src.detune)
      const curve=new Float32Array(65)
      const speed=(.74+.54*r())*voice.rate,phase=r()*6.283
      const inflect=.322+.196*r()
      for(let i=0;i<curve.length;i++){
        const u=i/(curve.length-1)
        const tone=a+(b-a)*smooth(0,inflect,u)+(c-b)*smooth(inflect,1,u)
        const wave=phase+u*6.283*speed*duration
        curve[i]=tone*pitch*(1+voice.warble*(Math.sin(wave)+.31*Math.sin(wave*1.87)))
      }
      src.frequency.setValueCurveAtTime(curve,start,duration)
      const pressure=amp*(.68+.46*r()),g=level.gain
      g.setValueAtTime(0,start)
      g.linearRampToValueAtTime(pressure,start+.21*duration)
      g.linearRampToValueAtTime(.77*pressure,start+.51*duration)
      g.exponentialRampToValueAtTime(.029*pressure,start+.93*duration)
      g.linearRampToValueAtTime(0,start+duration)
      this.track(src,level,spot.volume)
      src.start(start);src.stop(start+duration+.01)
    }
  }
}
