// A shared stereo noise field for short sections of the route. Silence
// costs one test per render quantum. No sample files, loops or extra voices.
export class Ambience{
  constructor(rate,bank){
    this.dt=1/rate
    this.sine=bank.sine
    this.seed=0x6a2d82f7
    this.noiseGain=Math.sqrt(rate/48000)
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate)
    this.bass=pole(194)
    this.mid=pole(824)
    this.high=pole(3431)
    this.cut=pole(41)
    this.cabin=pole(1219)
    this.open=pole(6038)
    this.attack=pole(379)
    this.hL=0;this.hR=0;this.mL=0;this.mR=0
    this.bL=0;this.bR=0;this.lowL=0;this.lowR=0
    this.wL=0;this.wR=0;this.aL=0;this.aR=0
    this.gust=0;this.flutter=0
    this.wave=.12;this.surge=1;this.period=6.76
    this.roller=0;this.motor=0
    this.bubble=0;this.bubbleStep=0;this.decay=0;this.strike=0
    this.wait=.149;this.depth=0;this.pop=0
    this.outL=0;this.outR=0
    this.live=false
  }
  random(){
    let x=this.seed|0
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  quiet(){
    if(!this.live)return
    this.live=false
    this.depth=this.outL=this.outR=0
    this.wL=this.wR=this.aL=this.aR=0
  }
  add(L,R,x,dx,start,end){
    const n=L.length
    const magnitude=x[41]+x[45]+x[46]+x[47]+x[49]
    if(magnitude<.0003&&n*(dx[41]+dx[45]+dx[46]+dx[47]+dx[49])<.0003){
      this.quiet()
      return
    }
    this.live=true
    const dt=this.dt,duration=n*dt,randomStep=Math.sqrt(duration)
    const table=this.sine
    // A broad gust carries shorter eddies. Integrate both at block rate.
    this.gust+=randomStep*(this.random()-.5)-.68*duration*this.gust
    this.flutter+=randomStep*(this.random()-.5)*2.1-7.3*duration*this.flutter
    const breath=Math.max(.56,Math.min(1.63,1+.69*this.gust+.41*this.flutter))
    const pan=x[43]+dx[43]*n*.5,pitch=x[44]+dx[44]*n*.5
    const foam=x[42]+dx[42]*n*.5
    const cabin=x[14]+dx[14]*n*.5
    const tone=this.open+(this.cabin-this.open)*cabin
    const gl=(1-.747*pan)*(1-.482*cabin),gr=(1+.747*pan)*(1-.482*cabin)
    const lift=x[47]+dx[47]*n*.5,passing=x[48]+dx[48]*n*.5
    const stays=x[49]+dx[49]*n*.5
    const wire=2*Math.PI*dt*pitch*(176+32*breath)
    // Swell rises quickly and washes back slowly. Consecutive sets
    // change in strength and period without a periodic sample loop.
    this.wave+=duration/this.period
    if(this.wave>=1){
      this.wave--
      this.period=4.37+3.954*this.random()
      this.surge=.74+.48*this.random()
    }
    const crest=Math.max(0,1-Math.abs(this.wave-.23)*(this.wave<.23?4.34:1.55))
    const wave=crest*crest*(3-2*crest)*this.surge
    const rate=(6.3+12.6*foam)*dt
    let river=x[41],air=x[45],surf=x[46]
    const spread=.92-.51*cabin
    const fade=(end-start)/n
    if(stays<=.0001)this.wL=this.wR=this.aL=this.aR=0
    let level=start
    for(let i=0;i<n;i++){
      level+=fade
      river+=dx[41];air+=dx[45];surf+=dx[46]
      const a=(2*this.random()-1)*this.noiseGain,b=(2*this.random()-1)*this.noiseGain
      this.hL+=this.high*(a-this.hL);this.hR+=this.high*(b-this.hR)
      this.mL+=this.mid*(a-this.mL);this.mR+=this.mid*(b-this.mR)
      this.bL+=this.bass*(this.mL-this.bL);this.bR+=this.bass*(this.mR-this.bR)
      this.lowL+=this.cut*(this.bL-this.lowL);this.lowR+=this.cut*(this.bR-this.lowR)
      const bl=this.bL-this.lowL,br=this.bR-this.lowR
      const ml=this.mL-this.bL,mr=this.mR-this.bR
      let left=0,right=0
      if(river>.0001){
        // Air released in the rapids makes short, rising resonances.
        // Leave the last bubble time to die out before exciting another.
        this.wait-=rate
        if(this.wait<=0&&this.depth<.001){
          this.wait=-Math.log(Math.max(.00001,this.random()))+.082
          const size=this.random()
          this.bubble=0
          this.bubbleStep=dt*(551+1230*size)
          this.decay=Math.exp(-dt*(103+93*size))
          this.depth=1;this.strike=1
          this.pop=(.009+.022*this.random())*(.58+.42*foam)
        }
        let ring=0
        if(this.depth>.0001){
          this.bubble+=this.bubbleStep*pitch*(1.16-.16*this.depth)
          this.strike-=this.attack*this.strike
          this.depth*=this.decay
          ring=this.pop*this.depth*(1-this.strike)*table[(this.bubble*4096)&4095]
        }
        const foamGain=(.019+.026*foam)*(.96+.29*this.flutter)
        const body=.076*(bl+br)+.039*(ml+mr)+ring
        left=river*(body+.041*ml+foamGain*(this.hL-this.mL))
        right=river*(body+.041*mr+foamGain*(this.hR-this.mR))
      }else this.depth=0
      if(surf>.0001){
        // Distant water has little treble until a crest breaks.
        const backwash=(bl+br)*(.058+.046*wave)
        left+=surf*(backwash+.044*bl+(.009+.031*wave)*ml+.009*wave*this.hL)
        right+=surf*(backwash+.044*br+(.009+.031*wave)*mr+.009*wave*this.hR)
      }
      if(lift>.0001){
        // Rotation of the 232 mm radius sheaves at 5.85 m/s modulates
        // rope friction. The moving carriage has a broader, closer hiss.
        this.roller+=dt*4.013*pitch
        this.motor+=dt*pitch*(117+.54*this.flutter)
        if(this.roller>=1)this.roller--
        if(this.motor>=1)this.motor--
        const roll=table[(this.roller*4096)&4095]
        const buzz=.0027*table[(this.motor*4096)&4095]+.0012*table[(this.motor*12288)&4095]
        const belt=lift*(.96+.133*roll)*(.042*(bl+br)+.021*(ml+mr)+buzz)
        left+=belt+passing*(.031*ml+.013*this.hL)
        right+=belt+passing*(.031*mr+.013*this.hR)
      }
      const wind=air*breath*spread
      left=left*gl+wind*(.139*bl+.012*ml)
      right=right*gr+wind*(.139*br+.012*mr)
      if(stays>.0001){
        // Wind singing in the paired cable fans. Dissimilar lightly
        // damped resonances produce a broad, shifting whisper.
        this.aL+=wire*this.wL
        this.wL+=wire*(a-this.aL-.103*this.wL)
        this.aR+=wire*1.162*this.wR
        this.wR+=wire*1.162*(b-this.aR-.119*this.wR)
        left+=.012*this.wL*stays*wind
        right+=.012*this.wR*stays*wind
      }
      this.outL+=tone*(left-this.outL)
      this.outR+=tone*(right-this.outR)
      L[i]+=level*this.outL
      R[i]+=level*this.outR
    }
  }
}
