// Short impulse responses for drops on the roof and the sloped windscreen.
// Make them only once, at the device rate, before starting the audio thread.
// The last two responses model the softer reversal and the heavier park stop.
export function rainBank(rate){
  let seed=0x5ca92ea
  const u=()=>{
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
    return (seed>>>0)/4294967296
  }
  // Hz, exponential damping, relative displacement.
  const modes=[
    [[310,149,.41],[518,223,-.39],[871,286,.32],[1361,412,.3],[2386,819,-.19]],
    [[708,231,.31],[1214,328,.37],[1872,493,-.32],[2861,688,.29],[3971,1178,.17]],
    [[146,89,.71],[321,136,-.34],[542,227,.23],[1679,412,.097]],
    [[106,79,.75],[226,124,-.35],[465,152,.21],[982,378,-.12]]
  ]
  function response(surface){
    const arm=surface>=2
    const n=Math.ceil(rate*(arm?.064:surface===0?.033:.022))
    const y=new Float32Array(n)
    const size=.816+u()*.425
    for(const [hz,damping,level] of modes[surface]){
      const phase=2*Math.PI*hz*size*(.894+u()*.219)/rate
      const decay=Math.exp(-damping*(.84+u()*.317)/rate)
      const g=2*decay*Math.cos(phase),a=-decay*decay
      let p=0,q=level*Math.sin(phase)*(.63+u()*.74)
      for(let i=1;i<n;i++){
        y[i]+=q
        const r=g*q+a*p
        p=q;q=r
      }
    }
    // A diffuse, very brief splash precedes the vibration of the panel.
    // The gentler mechanical contact has a wider, darker noise burst.
    const lo=1-Math.exp(-2*Math.PI*(arm?109:846)/rate)
    const hi=1-Math.exp(-2*Math.PI*(arm?1128:5120)/rate)
    const gain=Math.sqrt(rate/48000)*(arm?.69:.948)
    const relax=Math.exp(-(arm?186:742)/rate)
    const attack=Math.exp(-(arm?2041:13188)/rate)
    let low=0,high=0,offset=0,env=1,burst=1
    for(let i=0;i<n;i++){
      const noise=(2*u()-1)*gain
      high+=hi*(noise-high)
      low+=lo*(high-low)
      y[i]=(y[i]+(high-low)*burst)*(1-env)*Math.min(1,10*(n-i-1)/n)
      offset+=y[i]
      env*=attack
      burst*=relax
    }
    let energy=0,peak=0
    for(let i=0;i<n;i++){
      y[i]-=offset*(1-Math.cos(2*Math.PI*i/(n-1)))/(n-1)
      energy+=y[i]*y[i]
      peak=Math.max(peak,Math.abs(y[i]))
    }
    const scale=Math.min(1.47/peak,Math.sqrt((arm?.003:.001)*rate/energy))
    for(let i=0;i<n;i++)y[i]*=scale
    return y
  }
  const bank=[]
  for(let i=0;i<16;i++)bank.push(response(i<8?0:1))
  bank.push(response(2),response(3))
  return bank
}

// Self-contained so the worklet and buffered fallback run the same DSP.
// All drops share two small delay lines. Even a downpour needs no timers,
// audio nodes, allocations or per-drop messages from the animation loop.
export class RainSynth{
  constructor(rate,bank){
    this.rate=rate
    this.step=1/rate
    this.bank=bank.rain
    this.sine=bank.sine
    this.noiseGain=Math.sqrt(rate/48000)
    this.seed=0x53b133ba
    this.dropSeed=0x4ab58427
    this.cursor=0
    this.hazard=.47
    this.tail=0
    this.servo=0
    this.fastL=0;this.fastR=0
    this.midL=0;this.midR=0
    this.lowL=0;this.lowR=0
    this.aL=0;this.bL=0;this.aR=0;this.bR=0
    this.gust=0
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate)
    this.fast=pole(5180)
    this.mid=pole(1173)
    this.low=pole(277)
    this.drift=pole(.947)
    this.outside=pole(7410)
    this.inside=pole(4790)
    const n=1<<Math.ceil(Math.log2(rate*.077))
    this.mask=n-1
    this.ringL=new Float32Array(n)
    this.ringR=new Float32Array(n)
  }
  noise(){
    let x=this.seed|0
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return x/2147483648
  }
  // Keep the drop sequence independent of sample rate and blade events.
  scatter(){
    let x=this.dropSeed|0
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.dropSeed=x
    return (x>>>0)/4294967296
  }
  quiet(){
    if(this.tail<=0)return
    this.ringL.fill(0);this.ringR.fill(0)
    this.aL=this.aR=this.bL=this.bR=0
    this.tail=0
  }
  place(at,index,gain,pan){
    const l=this.ringL,r=this.ringR,shape=this.bank[index],mask=this.mask
    const gap=Math.round(this.rate*.00043*pan)
    const a=at+Math.max(0,gap),b=at+Math.max(0,-gap)
    const gl=gain*(1-.59*pan),gr=gain*(1+.59*pan)
    for(let i=0;i<shape.length;i++){
      l[(a+i)&mask]+=gl*shape[i]
      r[(b+i)&mask]+=gr*shape[i]
    }
    this.tail=this.rate*.09
  }
  reverse(event){
    // Top of the sweep is to the driver's left. The linkage seats against
    // the cowl on its return. A final parking stroke is slightly weightier.
    const far=event>0
    const gain=(far?.049:event===-2?.073:.057)*(1+this.noise()*.213)
    this.place(this.cursor,far?16:17,gain,far?-.36:.066)
    // The short passenger blade flexes back a few milliseconds later.
    const gap=Math.round(this.rate*(.0086+.0037*this.noise()))
    const tap=((this.noise()+1)*4)|0
    this.place(this.cursor+gap,tap,gain*(far?.164:.215),far?.103:.42)
  }
  add(L,R,x,dx,start,end,car){
    let rain=x[37],wipe=x[38],stroke=x[39]
    const n=L.length
    if(rain+Math.abs(wipe)+n*(Math.abs(dx[37])+Math.abs(dx[38]))>.0001)this.tail=this.rate*.09
    else if(this.tail<=0)return
    this.tail=Math.max(0,this.tail-n)
    const dt=this.step,w=this.sine
    let level=start,cab=x[14],speed=x[3],front=x[34],proximity=x[19]
    // A quieter touring cabin, a lighter track shell and the Strale's
    // less insulated panels and lower-pitched mechanical linkage.
    const shell=car===2?.971:car===1?.904:.831
    const glass=car===2?.638:car===1?.69:.728
    const gear=car===2?.867:car===1?1.042:1
    const brush=car===2?1.13:1
    const fade=(end-start)/n
    let at=this.cursor
    for(let i=0;i<n;i++){
      level+=fade;cab+=dx[14];speed+=dx[3];proximity+=dx[19];front+=dx[34]
      rain+=dx[37];wipe+=dx[38];stroke+=dx[39]
      const a=this.noise()*this.noiseGain,b=this.noise()*this.noiseGain
      this.fastL+=this.fast*(a-this.fastL);this.fastR+=this.fast*(b-this.fastR)
      this.midL+=this.mid*(a-this.midL);this.midR+=this.mid*(b-this.midR)
      this.lowL+=this.low*(this.midL-this.lowL);this.lowR+=this.low*(this.midR-this.lowR)
      this.gust+=this.drift*(a+b-this.gust)
      const gust=1+Math.max(-.212,Math.min(.212,this.gust*13.4))
      // Integrated Poisson process. A change in rainfall or road speed
      // changes the arrival rate without resetting an audible loop.
      this.hazard-=dt*rain*(74+144*rain)*(1+.493*speed)*gust
      if(this.hazard<=0){
        this.hazard-=Math.log(Math.max(.000001,this.scatter()))
        const panel=this.scatter()<.38+.274*speed?8:0
        const index=panel+(this.scatter()*8|0)
        const size=this.scatter()
        const amount=(.012+.091*size**4)*(.47+.53*rain)*(1+.19*speed)
        this.place(at,index,amount,(this.scatter()-.5)*1.88)
      }
      // The glass damps the diffuse outside field. Close panel impacts
      // reach the cabin through the body and remain tactile at low speed.
      const distance=rain*(.054+.014*speed)*(1-glass*cab+.084*front)*gust
      const panel=.63*proximity+.54*front+shell*cab
      let l=this.ringL[at]*panel+(this.fastL-.53*this.lowL+.12*this.midR)*distance
      let r=this.ringR[at]*panel+(this.fastR-.53*this.lowR+.12*this.midL)*distance
      this.ringL[at]=0;this.ringR[at]=0
      at=(at+1)&this.mask
      if(cab>.001&&Math.abs(wipe)>.001){
        // The two blades have different lengths and move across the glass
        // together. Their signed speed and position come from the visual clock.
        const v=Math.abs(wipe)
        const g=v*cab*(wipe>0?1:.854)*brush
        const driver=.073*(this.midL-.5*this.lowL)+.019*this.fastL
        const passenger=.056*(this.midR-.5*this.lowR)+.013*this.fastR
        this.servo+=dt*gear*(88+35*v+11*this.midR)
        if(this.servo>=1)this.servo--
        const linkage=.0039*w[(this.servo*4096)&4095]+.0013*w[(this.servo*12288)&4095]
        const side=.38*stroke
        l+=g*(driver*(1.12+side)+passenger*(.53+side)+linkage)
        r+=g*(driver*(.74-side)+passenger*(1.17-side)+linkage)
      }
      // Reduce the sharp edge of very close drops. Trim more treble
      // inside the upholstered cabin than at an exterior microphone.
      const tone=this.outside+cab*(this.inside-this.outside)
      this.aL+=tone*(l-this.aL);this.bL+=tone*(this.aL-this.bL)
      this.aR+=tone*(r-this.aR);this.bR+=tone*(this.aR-this.bR)
      L[i]+=level*this.bL;R[i]+=level*this.bR
    }
    this.cursor=at
  }
}
