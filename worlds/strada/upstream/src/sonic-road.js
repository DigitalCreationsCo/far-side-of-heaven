// Tyres and wind use their own random stream. Moving another vehicle
// or changing exhausts never changes the road under the listener.
export class RoadNoise{
  constructor(rate,bank){
    this.dt=1/rate
    this.sine=bank.sine
    this.seed=237431
    this.level=Math.sqrt(rate/48000)
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate)
    this.pMacro=pole(21)
    this.pWind=pole(153)
    this.pStone=pole(593)
    this.pDry=pole(1453)
    this.pWet=pole(5930)
    this.pGrit=pole(2982)
    this.pTick=Math.exp(-1058/rate)
    this.roadL=0;this.roadR=0;this.windL=0;this.windR=0
    this.stoneL=0;this.stoneR=0;this.wetL=0;this.wetR=0
    this.hubL=0;this.hubR=0;this.bodyL=0;this.bodyR=0
    this.front=0;this.rear=0;this.pump=0;this.pad=0;this.pulse=0
    this.squealF=0;this.squealR=0;this.flexF=0;this.flexR=0
    this.stick=0;this.resonance=0;this.grit=0;this.strike=0
    this.gust=0;this.tremor=0;this.time=0
    this.fire=0;this.spring=0;this.cowl=0
  }
  random(){
    let x=this.seed|0
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return x/2147483648
  }
  quiet(){
    this.flexF=this.flexR=this.squealF=this.squealR=0
    this.pulse=this.pad=this.grit=this.stick=this.resonance=0
    this.strike=this.fire=this.cowl=this.spring=0
    this.hubL=this.hubR=this.bodyL=this.bodyR=0
  }
  add(L,R,x,dx){
    const dt=this.dt,w=this.sine
    let speed=x[3],skid=x[4],wet=x[5],scrape=x[6],kerb=x[7],side=x[8]
    let wear=x[11],abs=x[12],cab=x[14],deck=x[15],road=x[16],flame=x[17]
    let trees=x[18],spray=x[20],bias=x[30],lean=x[31],travel=x[32]
    let tcs=x[33],nose=x[34],basinL=x[35],basinR=x[36]
    let brake=x[85],hand=x[86],slipF=x[87],slipR=x[88]
    let left=x[89],right=x[90],paintL=x[91],paintR=x[92],stepL=x[93],stepR=x[94]
    let heat=x[95],wing=x[96],spoiler=x[97],drift=x[98],rail=x[99],under=x[100],grind=x[101]
    // Hub and tyre cavity modes differ slightly with cornering load.
    const rad=2*Math.PI*dt
    const hubL=rad*(211-lean*14),hubR=rad*(219+lean*14)
    const fast=rad*(987+163*speed+105*slipF+67*abs)
    const slow=rad*(679+145*speed+136*slipR+67*hand)
    const pad=rad*(1761+273*heat+177*speed)
    const rub=rad*(528+1120*rail+330*speed)
    const shell=rad*(101+23*deck)
    const vibration=Math.abs(x[109])
    const f=dt*x[107],r=dt*x[108]
    const fl=x[103],fr=x[104],rl=x[105],rr=x[106]
    const damaged=fl+fr+rl+rr>.001
    for(let i=0;i<L.length;i++){
      speed+=dx[3];skid+=dx[4];wet+=dx[5];scrape+=dx[6];kerb+=dx[7];side+=dx[8]
      wear+=dx[11];abs+=dx[12];cab+=dx[14];deck+=dx[15];road+=dx[16];flame+=dx[17]
      trees+=dx[18];spray+=dx[20];bias+=dx[30];lean+=dx[31];travel+=dx[32]
      tcs+=dx[33];nose+=dx[34];basinL+=dx[35];basinR+=dx[36]
      brake+=dx[85];hand+=dx[86];slipF+=dx[87];slipR+=dx[88]
      left+=dx[89];right+=dx[90];paintL+=dx[91];paintR+=dx[92]
      stepL+=dx[93];stepR+=dx[94];heat+=dx[95];wing+=dx[96];spoiler+=dx[97]
      drift+=dx[98];rail+=dx[99];under+=dx[100];grind+=dx[101]
      const a=this.random()*this.level,b=this.random()*this.level
      this.gust+=this.pMacro*(a-this.gust)
      this.tremor+=this.pMacro*(b-this.tremor)
      this.windL+=this.pWind*(a-this.windL)
      this.windR+=this.pWind*(b-this.windR)
      this.stoneL+=this.pStone*(a-this.stoneL)
      this.stoneR+=this.pStone*(b-this.stoneR)
      this.roadL+=this.pDry*(a-this.roadL)
      this.roadR+=this.pDry*(b-this.roadR)
      this.wetL+=this.pWet*(a-this.wetL)
      this.wetR+=this.pWet*(b-this.wetR)
      this.hubL+=hubL*this.bodyL
      this.bodyL+=hubL*(a-this.hubL-.374*this.bodyL)
      this.hubR+=hubR*this.bodyR
      this.bodyR+=hubR*(b-this.hubR-.339*this.bodyR)
      const dryL=this.roadL-this.windL,dryR=this.roadR-this.windR
      const mistL=this.wetL-this.roadL,mistR=this.wetR-this.roadR
      // Suspension paths. A flat spot returns once per revolution on
      // the affected corner. A locked rear tyre loses this periodicity.
      this.front+=f;this.rear+=r
      this.pump+=dt*(12.42+4.9*this.gust+3.2*abs)
      if(this.front>=1)this.front--
      if(this.rear>=1)this.rear--
      if(this.pump>=1)this.pump--
      const wave=w[(this.front*4096)&4095],wheel=w[(this.rear*4096)&4095]
      const mod=w[(this.pump*4096)&4095]
      let knockL=0,knockR=0
      if(damaged){
        let e=.5+.5*wave,g=.5+.5*wheel
        e*=e;e*=e;e*=e;g*=g;g*=g;g*=g
        knockL=fl*(.19+e)+rl*(.19+g*(1-hand))
        knockR=fr*(.19+e)+rr*(.19+g*(1-hand))
      }
      const moving=Math.min(1,speed*8)
      const pump=abs*(.622+.351*mod)+.173*tcs
      const stress=(.257*travel+.25*kerb+.813*wear*Math.abs(wave)+.257*pump)*speed
      const tread=(.113+.104*road+.023*wave-.026*deck)*speed+.048*pump
      const roughL=(.43*left+.179*paintL+.53*stepL)*speed+.766*knockL*moving
      const roughR=(.43*right+.179*paintR+.53*stepR)*speed+.766*knockR*moving
      const contactL=(tread+.251*roughL)*dryL+this.stoneL*roughL*.385+this.bodyL*(tread*.68+.479*roughL+stress)
      const contactR=(tread+.251*roughR)*dryR+this.stoneR*roughR*.385+this.bodyR*(tread*.68+.479*roughR+stress)
      const weightL=1-.394*lean,weightR=1+.394*lean
      let l=contactL*weightL,rp=contactR*weightR
      // A sharp burst as the fronts enter standing water. Wider rear
      // spray and the residual road film produce a softer continuous hiss.
      const surface=wet*(.117*speed+.181*spray)
      const split=wet*bias*.167
      l+=(surface-split)*(mistL+dryL*.391)
      rp+=(surface+split)*(mistR+dryR*.391)
      // Rubber stick-slip excites a moving, damped band for each axle.
      // No tone generator. Damp/loose surfaces broaden and weaken it.
      const traction=skid+slipF+slipR+drift+abs+tcs+hand
      if(traction>.00018){
        const front=Math.max(slipF,skid*.58,.46*abs)
        const rear=Math.max(slipR,.86*skid,drift,hand*moving,tcs*.63)
        const fc=fast*(1+.87*this.gust+.191*this.stoneL+.037*mod)
        const rc=slow*(1+1.34*this.tremor+.214*this.stoneR+.056*wheel)
        const wetLoss=.155*wet+.176*kerb
        this.flexF+=fc*this.squealF
        this.squealF+=fc*(a-this.flexF-(.199-.147*front+wetLoss)*this.squealF)
        this.flexR+=rc*this.squealR
        this.squealR+=rc*(b-this.flexR-(.184-.121*rear+wetLoss)*this.squealR)
        const scrubF=front*((.041-.011*wet)*this.squealF+.089*dryL+.052*mistL)
        const scrubR=rear*((.057-.016*wet)*this.squealR+.144*dryR+.041*mistR)
        const slide=moving*(1+.161*wave+.177*mod*abs)
        const frontGain=1+.249*nose,rearGain=1-.311*nose
        l+=slide*(.922*scrubF*frontGain+scrubR*rearGain)*weightL
        rp+=slide*(scrubF*frontGain+.881*scrubR*rearGain)*weightR
      }
      if(brake>.001&&speed>.006){
        const hz=pad*(1+.044*wave+.71*this.tremor)
        this.pad+=hz*this.pulse
        this.pulse+=hz*(a-b-this.pad-(.344-.217*heat)*this.pulse)
        const brakeNote=(.007+.012*heat+.009*abs)*brake*moving*(1+.43*wave)*this.pulse
        l+=brakeNote
        rp+=brakeNote*.947
      }
      // Airflow over mirrors and rear spoiler. The cowl transmits a low
      // buffeting pressure as the active brake extends at high speed.
      const wind=.027+.059*trees
      const breeze=wind*(1+.31*w[(this.time*.237*4096)&4095]+.197*w[(this.time*.463*4096)&4095])
      const air=speed*(.357+.342*speed+.194*deck+.179*nose+.081*wing+.223*spoiler-.121*under)+breeze
      const edges=speed*(.031+speed*(.041+.029*nose+.017*wing+.056*spoiler))
      l+=air*this.windL+edges*(dryL+.35*mistL)*(1+1.61*this.tremor)
      rp+=air*this.windR+edges*(dryR+.35*mistR)*(1+1.57*this.gust)
      this.spring+=shell*this.cowl
      this.cowl+=shell*(a+b-this.spring-.436*this.cowl)
      const resonance=(.049*speed+.114*vibration+.147*stress+.135*spoiler+.111*(knockL+knockR)*moving)*(.57+.73*cab)
      const interior=resonance*this.cowl
      if(basinL+basinR>.001){
        const splash=(.031+.067*this.gust+.011*mod)*(mistL+mistR)
        l+=basinL*(splash+.023*this.roadL)
        rp+=basinR*(splash+.023*this.roadR)
      }
      if(scrape+grind>.0003){
        this.grit+=this.pGrit*(a+b-this.grit)
        // Sheet metal skates along a rail in intermittent patches.
        // The contact face contributes most of the roughness.
        const hz=rub*(1+.044*wave+1.438*this.gust+.097*this.stoneL)
        this.stick+=hz*this.resonance
        this.resonance+=hz*(b-this.stick-(.433-.241*rail)*this.resonance)
        this.strike*=this.pTick
        if(this.random()<dt*(37+168*speed)*grind-1)this.strike=1
        const rubTone=(.139+.072*rail)*this.grit+(.052+.053*rail)*this.resonance+.241*this.strike*mistL
        const drag=(.674*scrape+.139*grind)*rubTone*(1+1.96*this.tremor+.75*this.gust+.137*wave)
        l+=drag*(1-.426*side)
        rp+=drag*(1+.426*side)
      }
      if(flame>.0003){
        this.fire*=this.pTick
        if(this.random()<dt*146-1)this.fire=1
        const burn=flame*(.434+.117*mod+.193*wave+1.89*this.tremor)
        l+=burn*(1.145*this.windL+.301*dryL+.272*this.fire*mistL)
        rp+=burn*(1.145*this.windR+.301*dryR+.272*this.fire*mistR)
      }
      const outside=.82-.294*cab+.048*nose-.497*Math.max(0,1-x[19]-nose-cab)
      L[i]+=l*outside+interior
      R[i]+=rp*outside+interior
      this.time+=dt
    }
  }
}
