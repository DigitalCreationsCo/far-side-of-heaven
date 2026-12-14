import {binary} from './asset.js'
import {setup} from './chassis.js'
import {advanceWiper} from './cockpit-weather.js'
import {Roadside} from './sonic-sites.js'
import {altitude,bank,blend,bridges,clamp,forests,mix,noise,smooth,terrainHeight,towns,tunnelShade} from './route.js'
import {railKind} from './rails.js'

const {abs,max,min,hypot,floor}=Math
// Ordinary traffic has a cruise controller and no simulated transmission.
// Separate ratios keep the estate, SUV and van below race-car revs.
const commuter=[
  {redline:6220,gears:[47,83,121,161,205,252]},
  {redline:6040,gears:[48,77,116,156,213,263]},
  {redline:4680,gears:[36,63,97,135,174,208]}
]
const cylinders=[6,10,6,4,6,4]
const listenerGain=[1,.872,.823,.72,.92]
// Basins are set back from the chapels and clock towers in villages.js.
const basins=[[3356.438,1],[8208.227,-1],[10912.227,1],[21768.438,-1]]

// Keep guardrail sound in step with the fixtures in road.js.
export function railAt(d,side){
  return railKind(2*Math.floor(d/2),side)===1
}

// Contact areas use an offline area average of the two source masks.
// Transparent texels still hold data. No texture upload or GPU readback
// is needed to bring the tyres, spray and audio online before launch.
async function mask(){
  const n=128
  const res=await binary('./models/contact.bin')
  const data=new Uint8Array(await res.arrayBuffer())
  if(data.length!==3*n*n)return null
  return (u,v,channel)=>{
    const x=u*n-.5,y=v*n-.5
    const ix=floor(x),iy=floor(y)
    const x0=(ix&127)*3+channel,x1=((ix+1)&127)*3+channel
    const row=(iy&127)*384,next=((iy+1)&127)*384
    return mix(mix(data[row+x0],data[row+x1],x-ix),mix(data[next+x0],data[next+x1],x-ix),y-iy)/255
  }
}

// Match the puddle and lane wear terms in surface.js at all four contact
// patches. Tyres average over the fine asphalt grain.
export async function readSurface(maps){
  if(!maps?.weather?.value||!maps.fields?.value)return null
  try{
    const sample=await mask()
    if(!sample)return null
    return (l,d)=>{
      const lane=abs(l)
      const shoulder=smooth(3.63,4.52,lane)
      const shape=sample(l*.044,d*.018,0)
      const laneWear=.5+.5*Math.sin(lane*3.59+.3+shape*.49)
      const wear=smooth(.03,1,laneWear)*smooth(.19,.62,lane)*(1-shoulder)
      const water=sample(l*.087,d*.071,2)*.95+sample(l*.044,d*.018,1)*.39+.083*shoulder-wear*.053
      return smooth(.643,.783,water)
    }
  }catch{
    // A missing table should not mute the procedural tyre sound.
    return null
  }
}

// Update a fixed-size packet instead of serializing the simulation, meshes
// or traffic graph for the audio rendering thread. Slot 29 selects the car.
// Slots 30–36 hold stereo spray, tyre loading, suspension, traction
// intervention, microphone position and the two channels of local water.
// Slots 37–40 carry precipitation, signed blade speed, sweep and end stops.
// Slots 41–49 hold river, foam, pan, pitch, wind, shore, lift, car and stays.
// 21–28, 50–61 are five 4-float traffic voices, with their identities,
// load and slip in 62–81. 82–101 describe the driveline, tyre contact
// and aero. 102–110 carry mechanical damage and wheel rates.
export class SonicState{
  constructor(){
    this.packet=new Float32Array(111)
    this.sites=new Roadside()
    this.packet[0]=926
    this.packet[10]=this.packet[19]=this.packet[44]=1
    this.voices=Array(5).fill(null)
    this.gears=new Uint8Array(5)
    this.serial=0
    this.blade=0
    this.bladeTime=-1
    this.cockpit=false
    this.reset()
  }
  // Match createGlassState, including hidden cockpit frames and the dry
  // return stroke. A car repair does not reset the mechanical wiper clock.
  weather(s,camera){
    const p=this.packet,t=s.time??0
    // Prime the right microphone even before the first audio gesture.
    p[14]=camera===4?1:0
    p[19]=listenerGain[camera]??1
    p[34]=camera===2?.674:camera===3?1:0
    p[37]=this.rain=clamp(s.rain??0,0,1)
    p[38]=p[39]=p[40]=0
    if(camera!==4){this.cockpit=false;return}
    const old=this.blade,dt=t-this.bladeTime
    const phase=advanceWiper(old,this.bladeTime,t,this.rain)
    if(this.cockpit&&dt>0&&dt<.45){
      if(phase<old)p[40]=this.rain>.003?-1:-2
      else if(old<.5&&phase>=.5)p[40]=1
    }
    this.blade=phase
    this.bladeTime=t
    this.cockpit=true
    if(phase>0){
      const angle=phase*2*Math.PI
      p[38]=Math.sin(angle)*(this.rain>.003?.674+.326*this.rain:.79)
      p[39]=.5-.5*Math.cos(angle)
    }
  }
  reset(){
    this.voices.fill(null)
    this.packet.fill(0,21,29)
    this.packet.fill(0,50)
    this.d=this.time=this.carId=undefined
    this.station=undefined
    this.cutL=this.cutR=this.offset=0
    this.speed=0
    this.nearest=0
  }
  sample(s,camera=0){
    const p=this.packet,d=s.d,vel=abs(s.vel)
    const tunnel=this.tunnel=tunnelShade(d)
    const forest=this.forest=blend(d,forests,76)
    const bridge=this.bridge=blend(d,bridges,8)
    this.village=blend(d,towns,43)
    // Sample the rock cut on either side at most once per four metres.
    // Use the surveyed terrain so a drop to water, flat village or open
    // bridge does not echo like a rock face. The mixer slews each return.
    this.offset=s.l
    const station=4*floor(d/4)+2
    if(station!==this.station){
      this.station=station
      const base=altitude(station),cross=bank(station)*9
      this.cutL=smooth(.46,5.1,terrainHeight(station,-9)-base+cross)
      this.cutR=smooth(.46,5.1,terrainHeight(station,9)-base-cross)
    }
    this.speed=vel
    const speed=clamp(vel/65,0,1.44)
    const back=s.gear<0
    const fraction=s.shiftLength>0?s.shift/s.shiftLength:0
    const cfg=setup[s.carId]
    p[0]=clamp(s.rpm,600,cfg.redline+200)
    p[1]=back?(s.reverseHold>.39?s.brake:0):s.throttle
    p[2]=s.driveLoad
    p[3]=speed
    p[4]=s.slip
    p[5]=s.wetness*(1-.64*tunnel)
    p[6]=s.scrape
    p[7]=s.curb
    p[8]=s.contact?.side||Math.sign(s.l)
    p[9]=smooth(1,.77,fraction)*smooth(.03,.59,fraction)
    p[10]=s.wrecked?0:1
    p[11]=s.bodyWear
    p[12]=s.abs
    p[13]=back?1:0
    p[15]=bridge
    p[16]=.5+.32*noise(d*.085,s.l*.28)+.18*noise(d*.5,s.l*.66+32)
    p[17]=s.wrecked?1-smooth(.94,3.8,s.wreckTime):0
    p[18]=(.264+.65*forest+.153*bridge)*(1-tunnel)
    const water=this.water,ride=s.ride,w=ride?.wheels
    const planted=w&&w[0].load>0
    let spray=0,bias=0
    if(vel>.6&&p[5]>.01){
      if(planted&&s.sampleWater){
        // Use the very same water entry, squeeze-out and spray tails
        // the tyres experienced. Film already includes local wetness.
        const l=(.64*w[0].film+.36*w[2].film)/p[5]
        const r=(.64*w[1].film+.36*w[3].film)/p[5]
        spray=min(1,(l+r)*.5)
        bias=clamp((r-l)*.5,-.5,.5)
      }else if(water){
        const c=Math.cos(s.yaw),u=Math.sin(s.yaw)
        const front=cfg.wb*(1-cfg.front),rear=front-cfg.wb
        const x=s.l+u*front,y=s.l+u*rear
        const a=d+c*front,b=d+c*rear
        const l=.648*water(x-.76*c,a+.76*u)+.352*water(y-.76*c,b+.76*u)
        const r=.648*water(x+.76*c,a-.76*u)+.352*water(y+.76*c,b-.76*u)
        spray=.5*(l+r)
        bias=.5*(r-l)
      }else spray=smooth(.18,.85,noise(d*.22,10+s.l*.33))
    }
    const film=min(1.07,speed*1.7)
    p[20]=spray*film
    p[29]=s.carId
    p[30]=bias*film
    p[31]=planted?w[1].load+w[3].load-w[0].load-w[2].load:clamp(-s.ay*.054,-.67,.67)
    p[32]=clamp(abs(s.heaveRate)*2.1+abs(s.rollRate)*.24+abs(s.pitchRate)*.33+abs(1-s.normalG)*.67,0,1)
    p[33]=s.tcs
    p[82]=s.gear
    p[83]=fraction
    p[84]=fraction>0&&s.downshift?1:0
    p[85]=back?s.throttle:s.brake
    p[86]=s.hand
    const moving=smooth(.3,4,vel+abs(s.sideVel))
    p[87]=moving*smooth(.058,.222,abs(s.frontSlip))
    p[88]=moving*smooth(.058,.222,abs(s.rearSlip))
    for(let i=0;i<2;i++){
      const a=w?.[i],b=w?.[i+2]
      p[89+i]=planted?.58*a.shoulder+.42*b.shoulder:s.curb
      p[91+i]=planted?.58*a.paint+.42*b.paint:0
      p[93+i]=planted?min(1,(abs(a.relief-a.travel)+abs(b.relief-b.travel))*128):0
    }
    p[95]=planted?smooth(190,730,max(w[0].rotorC,w[1].rotorC,w[2].rotorC,w[3].rotorC)):0
    p[96]=(ride?.wingStroke||0)*(ride?.wingTravel??1)
    p[97]=(ride?.wingBrake||0)*(ride?.wingTravel??1)
    p[98]=smooth(.3,13,abs(s.sideVel))
    p[99]=(s.scrape||s.grinding)&&railAt(d,p[8])?1:0
    p[100]=tunnel
    p[101]=s.grinding
    p[102]=s.engineDamage||0
    for(let i=0;i<4;i++)p[103+i]=smooth(.2,.94,s.tyreDamage?.[i]||0)
    p[107]=vel*(1-.073*s.abs+cfg.drive*s.tcs*.08)/((cfg.radius-.012)*2*Math.PI)
    p[108]=vel*(1-.075*s.abs+.081*s.tcs)*(1-s.hand)/(cfg.radius*2*Math.PI)
    p[109]=clamp((s.ride?.vibration||0)*125,-1,1)
    p[110]=s.competing?1:0
    p[35]=p[36]=0
    if(this.village){
      for(const basin of basins){
        const dz=basin[0]-d
        if(abs(dz)>43)continue
        const dx=basin[1]*8.225-s.l
        const r=hypot(dx,dz)
        const gain=smooth(43,15,r)*min(1,8/r)
        p[35]=gain*(1-dx/r*.62)
        p[36]=gain*(1+dx/r*.62)
      }
    }
    this.sampleTraffic(s,camera)
    this.weather(s,camera)
    this.sites.sample(s,p,this,camera)
    this.d=d
    this.time=s.time
    this.carId=s.carId
    return p
  }
  sampleTraffic(s,camera){
    // Retain a slot for each car across nearest-neighbour reorderings.
    // The serial changes only when a different car takes over that slot.
    const voices=this.voices,near=s.nearby,p=this.packet
    this.nearest=0
    let closest=Infinity
    for(let i=0;i<voices.length;i++){
      const t=voices[i]
      if(t&&(!t.active||t.wrecked||abs(t.d-s.d)>93||!near.includes(t)))voices[i]=null
    }
    for(const t of near){
      if(abs(t.d-s.d)>85)break
      if(t.wrecked||!t.active||voices.includes(t))continue
      let slot=voices.indexOf(null)
      if(slot===-1){
        let far=abs(t.d-s.d)+9
        for(let i=0;i<voices.length;i++){
          const r=abs(voices[i].d-s.d)
          if(r>far){far=r;slot=i}
        }
        if(slot===-1)break
      }
      voices[slot]=t
      this.gears[slot]=0
      this.serial=this.serial%65535+1
      p[65+4*slot]=this.serial
    }
    const heading=(s.camYaw??0)*(camera>=2?.87:.42)
    const cy=Math.cos(heading),sy=Math.sin(heading)
    const forward=s.vel*Math.cos(s.yaw)-s.sideVel*Math.sin(s.yaw)
    for(let i=0;i<voices.length;i++){
      const k=i<2?21+i*4:50+(i-2)*4,q=62+i*4,t=voices[i]
      if(!t){p[k]=0;continue}
      const dz=t.d-s.d,dx=t.l-s.l
      const sideways=dx*cy-dz*sy,ahead=dx*sy+dz*cy
      const dist=hypot(dx,dz),inv=1/max(2.6,dist)
      const yaw=t.yaw||0,c=Math.cos(yaw),a=Math.sin(yaw)
      const facing=t.sign||1,drift=t.sideVel||0
      const vz=(t.speed*c-drift*a)*facing,vx=(t.speed*a+drift*c)*facing
      const source=clamp((dz*vz+dx*vx)*inv,-105,105)
      const listener=clamp((dz*forward+dx*s.lat)*inv,-105,105)
      const doppler=(343+listener)/(343+source)
      const rush=clamp(hypot(vz-forward,vx-s.lat)/85,0,1.56)
      const pan=clamp(sideways/(hypot(sideways,ahead*.32)+.826),-.86,.86)
      const id=t.variant??t.id
      const local=id>2
      const gas=clamp(t.driveLoad??t.throttle??.16,0,1)
      let rpm=t.rpm
      if(!rpm){
        const cfg=local?commuter[id-3]:setup[id]
        const speed=abs(t.speed)*3.6
        let ratio=this.gears[i]
        while(ratio+1<cfg.gears.length&&speed>cfg.gears[ratio]*(.51+.35*gas))ratio++
        while(ratio>0&&speed<cfg.gears[ratio-1]*(.34+.281*gas))ratio--
        this.gears[i]=ratio
        rpm=max((id===5?738:815)+gas*614,speed/cfg.gears[ratio]*cfg.redline)
      }
      const fraction=t.shiftLength>0?t.shift/t.shiftLength:0
      const cut=smooth(1,.77,fraction)*smooth(.03,.59,fraction)
      const load=gas*(1-.83*cut)
      const falloff=(1-smooth(53,91,dist))/(1+(dist/6.56)**1.62)
      const tail=clamp(dz*inv*facing,-1,1)
      p[k]=(.288+.227*p[110]+.116*load+.21*rush)*falloff*(1+.133*tail)*(1-.19*cut)
      p[k+1]=clamp(rpm,620,8900)*cylinders[id]/120*doppler
      p[k+2]=pan
      p[k+3]=.81*rush+.49*min(1.37,abs(t.speed)/65)
      p[q]=id
      p[q+1]=load
      p[q+2]=max(t.slip||0,smooth(1.4,8,abs(drift)))
      if(facing>0&&dist<closest){closest=dist;this.nearest=pan}
    }
  }
}
