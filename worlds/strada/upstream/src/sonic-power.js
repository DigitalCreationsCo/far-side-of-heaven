// An engine cycle spans 720 crank degrees. A spacing of 1 is 120 degrees
// on a six or 72 on a ten. Tract lengths and reflections below are tuned
// for these fictional cars. The small fixed timing offsets are in ms.
//
// Start with a valve opening, a positive blow-down and a longer negative
// scavenging wave. Send it through a damped delay network representing
// the runners, expansion chamber and tailpipe. The three resulting impulse
// responses are continuous between firings, including during torque cuts.
export function powerBank(rate){
  const models=[
    {name:'6S',rpm:7850,scale:1.042,lag:10.4,turbo:.78,
      spacing:[1,1,1,1,1,1],gain:[1.085,.925,.996,1.076,1.074,.943],
      mountArm:[.825,.294,-.944,.916,.279,-1.094],height:.348,mix:.899,rock:.086,torque:.998,
      teeth:[13,17,21,24,27,30,33],outlet:316,mount:121,
      runner:[.098,-.127,.022,.118,-.094,-.057],
      ducts:[1.773,3.319,5.288],modes:[115,192,307,512,758,1316,2350],
      chamber:186,throat:712,flap:3380},
    {name:'R',rpm:8850,scale:.707,lag:16.5,turbo:0,
      spacing:[.75,1.25,.75,1.25,.75,1.25,.75,1.25,.75,1.25],
      gain:[1.108,.887,1.092,.968,1.087,.854,1.036,1.131,.912,.925],
      mountArm:[.874,.562,-.637,-.961,.186,.918,.371,-.527,-.876,.098],height:.427,mix:.667,rock:.678,torque:1.79,
      teeth:[12,16,19,23,26,29,31],outlet:493,mount:159,
      runner:[-.056,.032,.069,-.041,-.015,.057,-.083,.028,.017,-.022],
      ducts:[1.458,2.347,4.608],modes:[143,244,385,586,841,1620,2740],
      chamber:217,throat:1058,flap:4860},
    {name:'82',rpm:7440,scale:.967,lag:4.71,turbo:1.17,
      spacing:[.75,1.25,.75,1.25,.75,1.25],gain:[1.177,.884,.953,1.054,1.039,.783],
      mountArm:[1.102,.362,-.973,.943,-.416,-1.191],height:.391,mix:.49,rock:1.04,torque:1.322,
      teeth:[13,18,23,28,32],outlet:251,mount:106,
      runner:[-.193,.294,.166,-.235,.065,.247],
      ducts:[2.207,3.785,6.472],modes:[92,156,262,407,637,997,1880],
      chamber:142,throat:557,flap:2810}
  ]
  function tune(y,energy){
    let dc=0
    const n=y.length
    for(let i=0;i<n;i++){
      y[i]*=Math.min(1,(n-i-1)*8/n)
      dc+=y[i]
    }
    let power=0
    for(let i=0;i<n;i++){
      y[i]-=dc*(1-Math.cos(2*Math.PI*i/(n-1)))/(n-1)
      power+=y[i]*y[i]
    }
    const gain=Math.sqrt(energy*rate/power)
    for(let i=0;i<n;i++)y[i]*=gain
    return y
  }
  function response(model,side,id){
    const skew=1+side*(id===2?.045:id===0?.016:.024)
    const length=Math.ceil(.027*rate),mouth=Math.ceil(.0154*rate)
    const pipe=new Float32Array(length),edge=new Float32Array(length)
    const intake=new Float32Array(mouth)
    const modes=model.modes
    function mode(y,freq,loss,amp,delay=0){
      const theta=2*Math.PI*freq/rate
      const decay=Math.exp(-loss/rate)
      const g=2*decay*Math.cos(theta),h=-decay*decay
      let a=0,b=amp*Math.sin(theta)
      for(let j=1+delay;j<y.length;j++){
        y[j]+=b
        const c=g*b+h*a
        a=b;b=c
      }
    }
    // A broad low-pressure path, a short high-load bypass, and the
    // negative inlet wave reaching the airbox ahead of valve closure.
    const soft=id===0?[.844,-.716,.253,.251,-.158,.12,.066]:[.68,-.586,.414,.243,-.137,.083,.045]
    const open=id===2?[.239,.338,-.367,.33,.173,-.237,.139]:[.121,.236,-.314,.352,.317,-.411,.226]
    const plenum=id===1?[.183,.561,-.471,.383,-.39,.433,-.178]:[.122,.41,-.534,.606,-.29,.373,-.157]
    for(let k=0;k<modes.length;k++){
      const f=modes[k]/skew
      mode(pipe,f,128+f*(id===0?.572:.43),soft[k])
      mode(edge,f*(.989+.006*k),171+f*.37,open[k])
      mode(intake,f*(id===1?1.34:1.21),255+f*.56,plenum[k])
    }
    const [a,b,c]=model.ducts.map(time=>Math.round(time*.001*rate*skew))
    const z=Math.round(.00079*rate*skew)
    const fast=Math.exp(-17422/rate),flow=Math.exp(-1471/rate),slow=Math.exp(-429/rate)
    let high=1,mid=1,bottom=1
    const damp=1-Math.exp(-2*Math.PI*(id===2?2461:id===0?3182:4513)/rate)
    let echo=0,cone=0,returning=0
    for(let i=0;i<length;i++){
      const jet=(mid-high)-.273*(bottom-mid)
      high*=fast;mid*=flow;bottom*=slow
      pipe[i]+=.262*jet
      edge[i]+=1.371*jet
      // Successive returns lose treble. Pressure inverts at an open end.
      const carry=i>=a?pipe[i-a]:0
      echo+=damp*(carry-echo)
      pipe[i]-=(id===0?.201:.286)*echo
      if(i>=b)pipe[i]+=(id===0?.204:.293)*pipe[i-b]
      if(i>=c)pipe[i]-=.152*pipe[i-c]
      const reflection=i>=a?edge[i-a]:0
      cone+=damp*(reflection-cone)
      edge[i]-=.387*cone
      if(i>=b)edge[i]+=.254*edge[i-b]
      if(i>=c)edge[i]-=.159*edge[i-c]
      if(i<mouth){
        intake[i]-=.733*jet
        if(i>=z)intake[i]+=.217*intake[i-z]
        if(i>=b)intake[i]-=.207*intake[i-b]
      }
      returning+=damp*(edge[i]-returning)
      edge[i]=returning
    }
    return {pipe:tune(pipe,.00101),edge:tune(edge,.000811),intake:tune(intake,.000638)}
  }
  for(const [id,m] of models.entries()){
    m.port=[response(m,-1,id),response(m,1,id)]
    m.near=Math.round(rate*(id===1?.000093:.000136))
    m.id=id
  }
  return models
}

// Kept free of module references so this same renderer can run unchanged
// in the audio worklet, the buffered fallback and silent Node checks.
export class PowerUnit{
  constructor(rate,bank){
    this.rate=rate
    this.dt=1/rate
    this.sine=bank.sine
    this.cars=bank.cars
    this.seed=19873157
    const n=1<<Math.ceil(Math.log2(rate*.054))
    this.left=new Float32Array(n)
    this.right=new Float32Array(n)
    this.inlet=new Float32Array(n)
    this.returnL=new Float32Array(n)
    this.returnR=new Float32Array(n)
    this.inside=Math.round(rate*.00211)
    this.pane=Math.round(rate*.00347)
    this.rear=Math.round(rate*.00617)
    this.fender=Math.round(rate*.00719)
    this.mask=n-1
    this.cursor=0
    this.low=0;this.rough=0;this.mechanical=0
    this.manifold=0;this.airbox=0;this.jet=0
    this.chamber=0;this.caseRing=0;this.exhaustL=0;this.exhaustR=0
    this.charge=0;this.gate=0;this.turbo=0;this.turbine=0
    this.flutter=0;this.flap=0;this.cycle=0;this.cyl=0;this.next=0
    this.mesh=0;this.valve=0;this.crank=0
    this.gearHz=0;this.gearBody=0;this.gearBand=0
    this.blow=0;this.drive=0;this.flex=0;this.mass=0
    this.cloud=0;this.gust=0;this.core=0;this.plume=0;this.mix=0;this.surge=0;this.column=0
    this.crankcase=0;this.wallL=0;this.wallR=0
    this.heat=0;this.releaseLoad=0
    this.variation=0;this.limiter=0
    this.load=0;this.force=0;this.rise=0
    this.idle=0;this.knock=0
    this.level=Math.sqrt(rate/48000)
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate)
    this.pAir=pole(3627);this.pEdge=pole(5925)
    this.pFlutter=pole(11.9);this.pBody=pole(353)
    this.pCase=pole(2403);this.pServo=pole(41)
    this.pSpit=pole(935);this.pRumble=pole(142);this.pChop=pole(43)
    this.pPipe=pole(2593);this.pCrank=pole(372)
    this.pIn=pole(28);this.pOut=pole(17)
    this.release=Math.exp(-16.5/rate)
    this.blade=Math.exp(-1692/rate)
    this.knockLoss=Math.exp(-566/rate)
    this.gasLoss=Math.exp(-1043/rate)
    this.select(0)
  }
  random(){
    let x=this.seed|0
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return x/2147483648
  }
  quiet(){
    this.left.fill(0);this.right.fill(0);this.inlet.fill(0)
    this.returnL.fill(0);this.returnR.fill(0)
    this.crankcase=this.wallL=this.wallR=0
    this.airbox=this.manifold=this.chamber=this.caseRing=0
    this.exhaustL=this.exhaustR=this.valve=this.knock=0
    this.load=this.force=this.rise=this.limiter=this.idle=0
    this.cycle=this.crank=this.variation=0
    this.gearHz=this.gearBody=this.gearBand=0
    this.blow=this.drive=this.flex=this.mass=0
    this.cloud=this.gust=this.core=this.plume=this.mix=this.surge=this.column=0
    this.heat=this.releaseLoad=0
    this.select(this.carId)
  }
  select(id){
    const car=this.car=this.cars[id]||this.cars[0]
    this.carId=car.id
    this.cyl=0
    this.next=this.cycle*car.spacing.length
    this.charge=0;this.gate=0;this.turbine=0;this.turbo=0
    this.caseHz=2*Math.sin(Math.PI*car.chamber/this.rate)
    this.mountHz=2*Math.sin(Math.PI*car.mount/this.rate)
    this.paving=Math.round(car.height*1.52*this.rate/343)
    this.flap=0
  }
  fire(at,rpm,gain,load,edge,cut,wear,over,phase){
    const engine=this.car,id=this.carId
    const k=this.cyl,side=k&1,{pipe,edge:bark,intake}=engine.port[side]
    // Consecutive cylinders share pressure in the plenum. Small
    // differences in charge, runner length and flame travel survive the
    // exhaust summation, even at steady throttle.
    const uneven=this.random()
    this.variation=.811*this.variation+.189*uneven
    const low=1-rpm/engine.rpm
    const closure=this.releaseLoad
    const scatter=(.181*low+.127+wear*.079+.139*closure)*uneven
    const delay=.678+engine.runner[k]+scatter+(.256-.23*wear)*this.variation
    const drift=Math.max(0,Math.round(delay*.001*this.rate-phase))
    const l=at+drift+(side?engine.near:0),r=at+drift+(side?0:engine.near)
    const duct=at+Math.round(this.rate*(.00045+(id===1?5.2:3.85)/rpm)-phase)
    const weight=engine.gain[k]*(1+(.272+.133*low+closure*.428)*this.random()+.624*this.variation)
    const weak=(wear>.09&&this.random()<wear*.222-1) ? .494 : 1
    const burn=gain*weight*engine.scale*weak
    const pumping=(1-.81*cut)*(1-.321*over)
    const soft=burn*(1-.26*edge)*pumping
    const hot=burn*edge*(1-.931*cut)*(1-.55*over)*(.982+.233*uneven)
    const inlet=burn*(.191+.311*load+(id===1?.237:.063)*edge)*(1-.411*cut)
    // The 6S crosses its pipes through a common rear silencer. On
    // the 82 the two banks stay acoustically separate much longer.
    const a=side?engine.mix:1,b=side?1:engine.mix
    const left=this.left,right=this.right,air=this.inlet,mask=this.mask
    for(let i=0;i<pipe.length;i++){
      const pressure=soft*pipe[i]+hot*bark[i]
      left[(l+i)&mask]+=pressure*a
      right[(r+i)&mask]+=pressure*b
    }
    for(let i=0;i<intake.length;i++)air[(duct+i)&mask]+=inlet*intake[i]
    this.valve=.592+.397*this.random()
    // Impulse through the mounts alternates between cylinder banks.
    // Small torque differences are most exposed on a trailing throttle.
    this.blow+=burn*(1-.83*cut)*(1+.37*uneven)
    this.drive+=engine.rock*this.blow*(side?-.81:1)
    // The sum of the pressure torques about the two mounts is lower
    // in pitch than the exhaust order. Preserve this motion under load.
    const torque=burn*(.41+.39*load+.254*closure)*(1-.91*cut)
    this.flex+=torque*(engine.torque*engine.mountArm[k]+.567*uneven)
    // A damaged valve train grows more audible on the same pair of
    // cylinders, with occasional weaker combustion under acceleration.
    if(wear>.09&&(k===0||k===3))this.knock=wear*(.69+.3*uneven)
    this.crank+=.017*(low+.43)*(uneven-this.crank)
    this.next+=engine.spacing[k]
    this.cyl=(k+1)%engine.spacing.length
  }
  process(L,R,x,dx){
    const n=L.length,dt=this.dt,w=this.sine,m=this.car,id=this.carId
    const count=m.spacing.length
    let rpm=x[0],gas=x[1],torque=x[2],speed=x[3],cut=x[9],wear=x[102]
    let live=x[10],hear=x[19],front=x[34],cab=x[14],reverse=x[13],tc=x[33]
    let phase=this.cycle,j=this.cursor
    const left=this.left,right=this.right,air=this.inlet,mask=this.mask
    const wallL=this.returnL,wallR=this.returnR
    const down=x[84],brake=x[85],gear=Math.round(x[82])
    const closing=x[83]*(1-down)
    const flowHz=2*Math.PI*m.throat*dt*(.74+.317*rpm/m.rpm+.229*torque)
    const runner=2*Math.PI*dt*(id===2?785:id===0?1026:1477)*(.857+.178*torque+.061*rpm/m.rpm)
    const rotorHz=2*Math.PI*dt*(869+2151*this.charge+106*this.flutter)
    const gateLoss=id===2?4.13:7.03
    const casing=this.caseHz
    const outlet=2*Math.PI*dt*m.outlet*(.896+.26*rpm/m.rpm+.093*torque)
    const distant=Math.min(1,Math.max(0,7.8125*(1-hear)-2.94*front-cab))
    const rearPosition=.836-.108*distant
    // Part throttle closes the bypass. The exhaust has to compete
    // with stronger tyre and mirror wash at cruising speed.
    const moving=Math.min(1,speed*1.93)*(id===2?.767:1)
    const meshGain=(.339+.661*torque)*(1-.39*closing)
    // The meshing rate follows the current input shaft and its pinion.
    // The idler in reverse is a more exposed, nearly straight-cut gear.
    const teeth=m.teeth[Math.max(0,gear-1)]||m.teeth[0]
    const shaft=gear<0?speed*5171:Math.min(6490,rpm*teeth/60)
    this.gearHz+=(shaft-this.gearHz)*Math.min(1,dt*n*84)
    const meshHz=2*Math.sin(Math.PI*this.gearHz*dt)
    for(let i=0;i<n;i++){
      rpm+=dx[0];gas+=dx[1];torque+=dx[2];speed+=dx[3];cut+=dx[9];wear+=dx[102]
      live+=dx[10];hear+=dx[19];front+=dx[34];cab+=dx[14];reverse+=dx[13];tc+=dx[33]
      const a=this.random()*this.level,b=this.random()*this.level
      this.low+=this.pFlutter*(a-this.low)
      this.rough+=this.pBody*(b-this.rough)
      this.mechanical+=this.pCase*(b-this.mechanical)
      this.cloud+=this.pSpit*(b-this.cloud)
      this.gust+=this.pRumble*(b-this.gust)
      this.mix+=this.pChop*(a-this.mix)
      const rev=rpm/m.rpm
      const blip=down*cut*(.421+.313*rev)
      const pedal=Math.max(blip,(gas*.327+torque*.673)*(1-cut*.933))
      this.load+=(pedal-this.load)*(pedal>this.load?this.pIn:this.pServo)
      const demand=this.load*(1-.36*tc)
      this.force+=this.pOut*(demand-this.force)
      this.rise=Math.max(this.rise*this.release,demand-this.force)
      this.heat+=dt*(demand-this.heat)*(demand>this.heat?8.7:4.87)
      this.releaseLoad=Math.max(0,this.heat-demand-.041)*(1-cut)
      const over=Math.max(0,1-5*demand)*Math.min(1,Math.max(0,(rev-.25)*3.1))*(1-cut)*(.91+.09*brake)
      this.idle+=this.pIn*(over-this.idle)
      const open=Math.min(1,Math.max(0,(rpm-m.flap)*.00069+.74*demand))
      this.flap+=dt*17*(open-this.flap)
      // Torsional motion under compression is most apparent when the
      // throttle closes and when the driver loads the clutch from rest.
      const shake=(.616-.228*rev+.231*wear)*this.low+.094*this.mix
      const stroke=w[(phase*count*4096)&4095]
      const variation=shake+(.033-.029*rev)*(stroke+this.crank)
      phase+=rpm*dt*(1+variation)/120
      if(phase>=1){phase-=1;this.next-=count}
      if(phase*count>=this.next){
        // Interrupt selected firing events, preserving compression
        // pulses instead of gating the complete sound at the limiter.
        const hard=Math.min(1,Math.max(0,67*(rev-.983)))*gas
        this.limiter+=Math.min(.93,.735*hard+.211*tc+.52*cut*(1-down))
        let loss=0
        if(this.limiter>=1){loss=1;this.limiter--}
        const power=(.191+.059*rev+.148*demand+.122*this.rise+.094*this.releaseLoad)*(1-.401*cut*(1-down))
        const rasp=(.217+.436*demand+.368*this.flap+.111*this.rise)*(id===1?1.21:id===2?.964:1.01)
        const past=(phase*count-this.next)*120*this.rate/(rpm*count)
        this.fire(j,rpm,power, demand,rasp,loss,wear,this.idle,past)
      }
      const l=left[j],r=right[j],breath=air[j]
      left[j]=0;right[j]=0;air[j]=0
      j=(j+1)&mask
      const flow=(l+r)*.5
      this.valve*=this.blade
      this.knock*=this.knockLoss
      this.blow*=this.gasLoss;this.drive*=this.gasLoss
      // Induction roar is broadband turbulent flow filtered by the
      // plenum. Valve events modulate the rushing air at crank speed.
      this.jet+=this.pAir*(a-this.jet)
      this.airbox+=flowHz*this.manifold
      this.manifold+=flowHz*(this.jet-this.airbox-.61*this.manifold)
      const inletNoise=(.037+.414*demand+.139*this.rise+.156*rev)*
        (.746*this.manifold+.159*this.jet)*(.347+.93*Math.abs(breath)+.38*this.valve)
      const lash=(this.mechanical-this.rough)*(((id===2?.09:.069)+.105*wear+.046*rev)*(.25+this.valve)+.221*this.knock)
      // A sharp pressure gradient excites the short runner. The pressure
      // loss grows with flow speed and keeps the response broadband.
      this.column+=runner*this.surge
      this.surge+=runner*(breath*(1+.281*this.jet)-this.column-(.312+.15*Math.abs(this.surge))*this.surge)
      const intakePulse=breath*(.862+.111*demand)+this.surge*(.162+.415*demand+.137*rev)
      const inlet=intakePulse+inletNoise*(id===2?.684:.867)+lash
      // Mounts and the shell carry a more central low-mid vibration.
      this.chamber+=casing*this.caseRing
      this.caseRing+=casing*(flow+.326*breath-this.chamber-.82*this.caseRing)
      this.mass+=this.mountHz*this.flex
      this.flex+=this.mountHz*(this.drive-this.mass-.772*this.flex)
      this.crankcase+=this.pCrank*(this.flex-this.crankcase)
      const body=(.121+.142*cab)*this.caseRing+(.594+.147*cab)*this.crankcase
      // Meter the shear noise at the mouth by the gas packet actually
      // leaving each runner. The sharp leading front and the much slower
      // turbulent wake excite the outlet over different bandwidths.
      this.core+=outlet*this.plume
      this.plume+=outlet*(b-this.core-.684*this.plume)
      const opening=(.078+.481*demand+.209*rev+.317*this.releaseLoad)*(id===2?.782:.936)
      const turbulence=(this.gust*.868+this.plume*.802+(this.cloud-this.gust)*.492+
        (this.mechanical-this.cloud)*.241)*opening*(.321+1.89*this.blow+.843*Math.abs(flow))
      const closed=(1-this.flap)*(1-.917*demand)
      const response=this.pEdge*(.434+.279*rev+.279*demand-.184*closed)
      this.exhaustL+=response*(l-this.exhaustL)
      this.exhaustR+=response*(r-this.exhaustR)
      const collector=rearPosition-.462*front-.378*cab
      const intakeGain=.607+front*.589+cab*.452-.114*distant
      // Compressor inertia and the bypass follow pressure in the duct.
      // Both turbo cars vent on throttle lift. The V10 has no turbo.
      let turbine=0
      if(m.turbo){
        // A brief torque interruption leaves the compressor under more
        // load than a full lift with the throttle plate closed.
        const pump=rev*(demand+(1-demand)*cut*gas*(id===0?.948:.902))
        this.charge+=(pump-this.charge)*dt*(pump>this.charge?m.lag:gateLoss)
        const excess=Math.max(0,this.charge-pump-.058)
        this.gate+=this.pOut*(excess-this.gate)
        this.turbo+=rotorHz*this.turbine
        this.turbine+=rotorHz*(this.jet-this.turbo-.245*this.turbine)
        this.flutter+=dt*(8.71+11.64*this.gate+4.8*this.low)
        if(this.flutter>=1)this.flutter--
        // The bypass valve responds to a closed throttle. A full-pedal
        // upshift can reduce RPM without dumping the entire manifold.
        const release=this.gate*(1-.86*gas)*(.93+(id===2?.463:.176)*w[(this.flutter*4096)&4095])
        turbine=m.turbo*((.038*this.charge+.147*release)*this.turbine+
          .257*release*(this.jet-this.manifold*.63))
      }
      // A loaded helical gear has a weak, noisy tooth mesh. Reverse
      // whine is more exposed and rises with wheel speed.
      this.mesh+=dt*this.gearHz*(1+.009*stroke+.044*this.rough)
      if(this.mesh>=1)this.mesh--
      this.gearBody+=meshHz*this.gearBand
      this.gearBand+=meshHz*(a-this.gearBody-(.226-.118*reverse)*this.gearBand)
      const transmission=(.0119+.066*reverse)*Math.min(1,speed*4.8)*meshGain*(1-.87*cut)*
        (this.gearBand+(.143+.261*reverse)*w[(this.mesh*4096)&4095])
      const center=body+inlet*intakeGain+turbine*(1+.17*front)+transmission*(1+.42*cab)
      const shellLoss=1-moving*(.257-.229*demand-.142*this.releaseLoad+.088*closed)
      const gain=(id===2?.934:.898)*live*hear*(1-.076*cab)*shellLoss
      const gust=.937+.791*this.cloud+.153*this.jet
      const outL=this.exhaustL*gust+turbulence
      const outR=this.exhaustR*gust+turbulence*.913
      // Ground reflection set by the tip height, then a short crossing
      // path around the engine cover. Onboard listeners hear more of the
      // intake through the rear shelf than of the exposed pipes.
      this.wallL+=this.pPipe*(outL+.29*inlet-this.wallL)
      this.wallR+=this.pPipe*(outR+.29*inlet-this.wallR)
      wallL[j]=this.wallL;wallR[j]=this.wallR
      const floor=(j-this.paving)&mask
      const paving=.246-.179*front-.223*cab+.085*distant
      const crossing=.19+.107*distant+.052*front
      const reflectedL=wallL[floor]*paving+wallR[(j-this.rear)&mask]*crossing
      const reflectedR=wallR[floor]*paving+wallL[(j-this.fender)&mask]*crossing
      const lp=outL*collector+center+reflectedL+cab*.121*wallL[(j-this.inside)&mask]
      const rp=outR*collector+center+reflectedR+cab*.094*wallR[(j-this.pane)&mask]
      L[i]=gain*lp/(.936+.669*Math.abs(lp))
      R[i]=gain*rp/(.936+.669*Math.abs(rp))
    }
    this.cursor=j;this.cycle=phase
  }
}
