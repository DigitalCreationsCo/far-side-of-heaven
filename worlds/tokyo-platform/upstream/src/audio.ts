import { random } from './parts'
import { nose, trainLength } from './daylight'
import { score } from './score'
import { transit } from './transit'

// Spatially quiet layers of traffic, overhead air and fluorescent ballast.
// Sound only starts on user interaction.
export class Soundscape {
  private ctx?:AudioContext
  private master?:GainNode
  private street?:GainNode
  private canopy?:GainNode
  private passage?:GainNode
  private music?:GainNode
  private nextCall=0
  private cue?:AudioBuffer
  private puddles?:AudioBuffer
  private recentSplashes:number[]=[]
  private playback?:AudioBufferSourceNode
  private startedAt=0
  private noise?:AudioBuffer
  private hum?:GainNode
  private train?:GainNode
  private direction?:StereoPannerNode
  private previousFront=nose.value
  private muted=false

  start(){
    if(this.ctx){
      if (this.ctx.state==='suspended') void this.ctx.resume()
      return
    }
    const ctx=this.ctx=new AudioContext()
    this.master=ctx.createGain()
    this.master.gain.value=this.muted?0:.24
    this.master.connect(ctx.destination)
    this.street=ctx.createGain()
    this.street.gain.value=1-transit.age.value
    this.street.connect(this.master)
    this.canopy=ctx.createGain()
    this.canopy.gain.value=transit.age.value
    this.canopy.connect(this.master)
    this.passage=ctx.createGain()
    this.passage.gain.value=0
    this.passage.connect(this.master)
    this.music=ctx.createGain()
    this.music.connect(this.master)
    void score().then(buffer=>this.cue=buffer)
    void this.loadSteps(ctx).catch(e=>console.warn('水たまりの足音を読み込めません',e))
    const noise=this.noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate)
    const data=noise.getChannelData(0)
    const rand=random(39)
    for(let i=0;i<data.length;i++) data[i]=rand()*2-1
    this.wind(142,1.12,.065,33)
    this.wind(1442,.049,.127,275)
    this.wind(7450,.02,.225,417)
    this.wind(285,.46,.071,109,this.canopy)
    this.wind(1540,.12,.16,431,this.canopy)
    this.wind(6840,.036,.238,925,this.canopy)
    this.wind(74,2.4,.19,32,this.passage)
    this.wind(690,.37,.32,460,this.passage)
    this.wind(3500,.11,.28,1980,this.passage)
    this.train=ctx.createGain()
    this.train.gain.value=0
    this.direction=ctx.createStereoPanner()
    this.train.connect(this.direction).connect(this.street)
    this.wind(85,1.36,.149,5,this.train)
    this.wind(320,.41,.21,15,this.train)
    this.wind(1260,.115,.115,38,this.train)
    this.wind(4450,.042,.081,145,this.train)
    this.hum=ctx.createGain()
    this.hum.gain.value=0
    this.hum.connect(this.street)
    for(const f of [99.89,201.5,298,417]) {
      const tone=ctx.createOscillator()
      tone.frequency.value=f
      tone.connect(this.hum)
      tone.start()
    }
  }
  private wind(f:number,v:number,rate:number,drift:number,bus=this.street!) {
    const ctx=this.ctx!
    const source=ctx.createBufferSource()
    source.buffer=this.noise!
    source.loop=true
    const gain=ctx.createGain()
    gain.gain.value=v
    const filter=ctx.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.value=f
    filter.Q.value=bus===this.train ? .85 : 1.25
    const osc=ctx.createOscillator()
    osc.frequency.value=rate
    const amp=ctx.createGain()
    amp.gain.value=drift
    osc.connect(amp).connect(filter.frequency)
    osc.start()
    source.connect(filter).connect(gain).connect(bus)
    source.start(0,rate*19)
  }
  private impact(bus:AudioNode,cutoff:number,lag:number,vol:number,length:number,q:number) {
    const ctx=this.ctx!
    const t=ctx.currentTime+lag
    const s=ctx.createBufferSource()
    s.buffer=this.noise!
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass'
    filter.Q.value=q
    filter.frequency.value=cutoff*(.96+Math.random()*.09)
    const g=ctx.createGain()
    g.gain.setValueAtTime(.001,t)
    g.gain.linearRampToValueAtTime(vol,t+.005)
    g.gain.exponentialRampToValueAtTime(.001,t+length)
    s.connect(filter).connect(g).connect(bus)
    s.start(t,Math.random()*4,length+.01)
  }
  private async loadSteps(ctx:AudioContext){
    const response=await fetch(import.meta.env.BASE_URL+'puddles.wav')
    if(!response.ok)throw Error(String(response.status))
    this.puddles=await ctx.decodeAudioData(await response.arrayBuffer())
  }
  private waterStep(buffer:AudioBuffer,speed:number,wet:number,side:number){
    const ctx=this.ctx!
    // Nine equal slots, each including the spray and the release of the sole.
    const slots=[0,1,2,3,4,5,6,7,8]
    const choices=slots.filter(i=>!this.recentSplashes.includes(i))
    const index=choices[Math.floor(Math.random()*choices.length)]
    this.recentSplashes.push(index)
    if(this.recentSplashes.length>4)this.recentSplashes.shift()
    const length=buffer.duration/slots.length
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.playbackRate.value=.85+.049*speed+.09*Math.random()
    const pan=ctx.createStereoPanner()
    pan.pan.value=.12*Math.sign(side)
    const gain=ctx.createGain()
    gain.gain.value=wet*Math.pow(speed/1.69,.61)*(1.01+.12*Math.random())
    source.connect(gain).connect(pan).connect(this.canopy!)
    source.start(ctx.currentTime,index*length,length)
  }
  step(speed:number,tile:boolean,water:number,side:number) {
    if(!this.master || this.muted)return
    const v=Math.min(speed,2.65)
    const wet=this.puddles?water:0
    this.impact(this.master,168,0,(1.18-.41*wet)*v,.21,3)
    if(this.puddles && wet>0)this.waterStep(this.puddles,v,wet,side)
    const dry=v*(1-wet)
    if(!dry)return
    this.impact(this.master,980,.016,.195*dry,.126,1)
    this.impact(this.master,tile?3640:2450,.082,.086*dry,.19,0)
    if(transit.age.value>.05){
      // Small, staggered transients as the heel breaks dry leaf litter.
      for(let j=0;j<6;j++)
        this.impact(this.canopy!,1860+Math.random()*4160,.018*j+Math.random()*.02,
            dry*(.038+.063*Math.random()),.024+.08*Math.random(),1.5)
    }
  }
  private birdsong(ctx:AudioContext){
    const now=ctx.currentTime
    this.nextCall=now+3.8+Math.random()*8
    const pan=Math.random()*1.75-.875
    const base=1750+Math.random()*990
    const volume=.016+Math.random()*.025
    const notes=Math.random()<.42?[1,1.17,.91]:[.87,1.14,1.08,1.22,.97]
    notes.forEach((pitch,i)=>{
      const t=now+i*.164, hz=base*pitch
      const bird=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner()
      p.pan.value=pan
      bird.frequency.setValueAtTime(hz*.83,t)
      bird.frequency.exponentialRampToValueAtTime(hz*1.07,t+.052)
      bird.frequency.exponentialRampToValueAtTime(hz*(i%2?.76:.97),t+.141)
      g.gain.setValueAtTime(0,t)
      g.gain.linearRampToValueAtTime(volume*(1-.095*i),t+.032)
      g.gain.exponentialRampToValueAtTime(.0001,t+.142)
      bird.connect(g).connect(p).connect(this.canopy!)
      bird.start(t)
      bird.stop(t+.15)
    })
  }
  private joints(z:number){
    // Each 20 m car has two bogies. Only the closest few track joints carry.
    const from=this.previousFront,to=nose.value
    this.previousFront=to
    if(this.muted || to<=from || to-from>2)return
    for(let seam=-75;seam<=75;seam+=25) {
      const d=Math.abs(z-seam)
      const near=to-seam
      if(d>31 || near<0 || near>=trainLength)continue
      const base=seam+20*Math.floor(near/20)
      for(const axle of [2.34,4.32,15.68,17.66]){
        if(from>=base+axle || to<base+axle)continue
        const v=(.84+Math.random()*.30)/(1+.021*d*d)
        this.impact(this.train!,234,d/343,1.56*v,.222,6)
        this.impact(this.train!,1940,d/343+.004,.186*v,.098,5)
        this.impact(this.train!,790,d/343+.026,.112*v,.231,14)
      }
    }
  }
  private sequence(ctx:AudioContext) {
    const t=transit.seconds
    const drift=Math.abs(ctx.currentTime-this.startedAt-t)
    if(this.playback && (t<0 || drift>.18)) {
      this.playback.stop()
      this.playback=undefined
    }
    if(this.cue && !this.playback && t>=0 && t<this.cue.duration){
      this.playback=ctx.createBufferSource()
      this.playback.buffer=this.cue
      this.playback.connect(this.music!)
      this.startedAt=ctx.currentTime-t
      this.playback.start(0,t)
    }
    const a=transit.age.value
    const fade=a*a*(3-2*a)
    this.music!.gain.setTargetAtTime(1-fade,ctx.currentTime,.04)
    this.street!.gain.setTargetAtTime((1-fade)*(1-.991*transit.field.value.y),ctx.currentTime,.033)
    this.canopy!.gain.setTargetAtTime(fade,ctx.currentTime,.08)
    this.passage!.gain.setTargetAtTime(Math.sin(a*Math.PI)**2,ctx.currentTime,.04)
    if(fade>.82 && ctx.currentTime>=this.nextCall && !this.muted)this.birdsong(ctx)
  }
  position(x:number,z:number,yaw:number){
    if(!this.hum || this.ctx?.state!=='running')return
    this.sequence(this.ctx)
    const d=Math.min((z-4)**2+(x-.48)**2,(z+28.3)**2+(x+.48)**2)
    this.hum.gain.setTargetAtTime(.0014+.023/(1+d),this.ctx!.currentTime,.16)
    const along=nose.value-z
    const away=Math.max(-along,along-trainLength,0)
    const dx=-5.99-x,dz=Math.min(0,along)+Math.max(0,along-trainLength)
    const pan=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.hypot(dx,dz)
    this.direction!.pan.setTargetAtTime(pan*.72,this.ctx.currentTime,.052)
    this.joints(z)
    const rumble=12/(7+Math.hypot(dx,away))
    this.train!.gain.setTargetAtTime(rumble*Math.max(0,1-away/100),this.ctx.currentTime,.082)
  }
  toggle(){
    this.muted=!this.muted
    this.master?.gain.setTargetAtTime(this.muted?0:.24,this.ctx!.currentTime,.04)
    return this.muted
  }
  pause(){void this.ctx?.suspend()}
}
