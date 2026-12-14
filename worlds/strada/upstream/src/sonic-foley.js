// Contact sounds share a bank of short original impulse responses. Each
// recipe combines the material's ringing modes with a filtered noise onset
// and, where needed, a series of smaller knocks as it flexes or breaks.
// Generate only on the first audio gesture. Web Audio handles resampling,
// spatialisation and overlap without extra work in the motor callback.
export function makeContacts(ac){
  const rate=24000,bank={},queue=[]
  const {min,max,abs,round,exp,cos,sin,PI}=Math
  function sound(name,seconds,recipe){
    // Warm up one material per idle slice after the initial gesture.
    // A contact can use any material immediately, even while warming up.
    const seed=0x65ef391+queue.length*47819
    let b
    const prepare=()=>b??(b=build(seconds,recipe,seed))
    Object.defineProperty(bank,name,{get:prepare,enumerable:true})
    queue.push(prepare)
  }
  function build(seconds,recipe,seed){
    const rand=()=>{
      seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
      return (seed>>>0)/4294967296
    }
    const len=Math.ceil(rate*seconds)
    const b=ac.createBuffer(1,len,rate)
    const y=b.getChannelData(0)
    // Each row gives the mode's frequency, 1/e lifetime in ms and gain.
    function strike(time,amp,pitch,bands){
      const start=round(rate*time)
      for(const [hz,ms,weight] of bands){
        const angle=2*PI*hz*pitch/rate
        const loss=exp(-1000/(ms*rate))
        const g=2*loss*cos(angle),h=-loss*loss
        let a=0,c=weight*amp*sin(angle)
        const end=min(len,start+round(rate*.0066*ms))
        for(let i=start+1;i<end;i++){
          y[i]+=c
          const v=g*c+h*a
          a=c;c=v
        }
      }
    }
    function rush(time,amp,ms,hi,lo,rise=.45){
      const start=round(rate*time),end=min(len,start+round(rate*.0068*ms))
      const high=1-exp(-2*PI*hi/rate),low=1-exp(-2*PI*lo/rate)
      const loss=exp(-1000/(rate*ms)),attack=exp(-1000/(rate*rise))
      let a=0,c=0,d=0,g=amp*1.301,j=1
      for(let i=start;i<end;i++){
        const f=rand()*2-1
        a+=high*(f-a);c+=low*(f-c)
        d+=high*(a-c-d)
        y[i]+=d*g*(1-j)
        j*=attack;g*=loss
      }
    }
    recipe(strike,rush,rand)
    // DC blocking and short edge tapers make adjacent contacts safe,
    // including decaying rings at slow playback rates.
    let low=0,peak=0
    const hp=1-exp(-2*PI*26/rate)
    for(let i=0;i<y.length;i++){
      low+=hp*(y[i]-low)
      y[i]=(y[i]-low)*min(1,i/7,(len-1-i)/157)
      peak=max(peak,abs(y[i]))
    }
    const scale=1/max(.001,peak)
    for(let i=0;i<y.length;i++){
      const v=y[i]*scale
      y[i]=v*1.415/(1+.415*abs(v))
    }
    return b
  }
  const lever=[[343,7,.38],[836,6.21,.45],[1429,4.52,-.421],[2151,3.8,.29],[4627,3.13,.14]]
  const teeth=[[173,16,.537],[268,10,-.27],[604,16.3,.51],[1187,8.2,.27],[1971,5.2,-.18]]
  const tyre=[[68,25,.49],[116,21,-.57],[218,13,.44],[327,8,-.25],[528,5.1,.19]]
  const panel=[[78,52,.65],[134,39,.577],[171,34,-.324],[231,47,.497],[372,27,-.427],[633,14,.249],[907,8,.105]]
  const crumple=[[193,16,.42],[267,15.1,.58],[412,9.3,-.67],[776,12,.391],[937,8.6,.296],[1880,5.7,-.284],[2921,3.5,.237]]
  const steel=[[212,43,.53],[419,48,-.41],[783,86,.27],[1216,48,.217],[1748,28,-.22],[2934,13,.14]]
  const grit=[[385,7,.36],[616,4.9,-.35],[953,5,.31],[1736,3,.26],[2561,2.1,-.28]]
  const trim=[[474,2.9,-.427],[803,3,.41],[1442,2.5,-.338],[1859,1.7,.252],[2851,1.6,.139]]
  const shard=[[1681,9,.418],[2832,12,-.42],[3186,7,.372],[4395,12,.291],[5134,7.3,-.226],[6054,11,.17]]
  sound('lever',.072,(hit,rush)=>{
    hit(0,1,1,lever)
    rush(0,.831,3.3,7411,1163)
    hit(.0064,.368,1.224,lever)
    hit(.0187,.206,.814,lever)
    rush(.017,.38,4,5177,682)
  })
  sound('actuator',.14,(hit,rush)=>{
    hit(0,.452,1.153,teeth)
    rush(0,1.523,16.2,1742,291)
    hit(.0133,.827,.946,teeth)
    rush(.013,1.311,8.1,4232,594)
    hit(.026,.315,1.273,teeth)
    hit(.039,.108,1.179,teeth)
  })
  sound('engage',.225,(hit,rush)=>{
    hit(0,1.04,.813,tyre)
    hit(.007,.514,.91,panel)
    hit(.014,.326,.832,teeth)
    rush(0,2.36,22,1130,81)
    rush(.013,1.49,18,2210,467)
    hit(.032,.21,1.16,tyre)
  })
  sound('joint',.139,(hit,rush)=>{
    hit(.001,.772,1,tyre)
    rush(0,1.891,14.2,1565,159)
    hit(.009,.428,1.142,tyre)
    rush(.013,.931,12.7,2984,572)
    hit(.024,.219,.659,tyre)
  })
  sound('post',.128,(hit,rush)=>{
    hit(0,.576,.913,steel)
    hit(.008,.464,.816,grit)
    rush(0,1.631,9.18,3489,337)
  })
  sound('thud',.316,(hit,rush)=>{
    hit(0,.736,.741,panel)
    hit(.003,.628,.556,tyre)
    hit(.021,.444,.716,panel)
    rush(0,3.77,42,687,44)
    rush(.008,1.264,17.4,2195,257)
    hit(.039,.227,.673,tyre)
    hit(.065,.195,.614,panel)
  })
  sound('skin',.263,(hit,rush)=>{
    hit(0,.939,1.071,panel)
    hit(.0016,.668,1.257,crumple)
    rush(0,2.671,15,4347,312)
    hit(.0066,.391,.885,teeth)
    hit(.019,.63,.982,panel)
    rush(.016,1.257,35,2212,163)
    hit(.045,.315,.79,teeth)
  })
  sound('fold',.382,(hit,rush,rand)=>{
    rush(0,2.36,67,3748,147,4)
    for(let i=0;i<17;i++){
      const time=.207*(i/17)**1.68
      const gain=(.43+.75*rand())*(1-i*.045)
      const pitch=.69+rand()*.63
      hit(time,gain,pitch,crumple)
      rush(time,gain*1.386,5+rand()*12,5262,496)
      if(i%3===0)hit(time+.004,gain*.521,pitch*.755,panel)
    }
  })
  sound('rail',.416,(hit,rush)=>{
    hit(.001,1,1,steel)
    hit(.011,.541,.829,crumple)
    rush(0,2.13,19,4627,259)
    rush(.013,1.125,48,1538,337)
    hit(.043,.332,.996,steel)
    hit(.079,.193,1.331,teeth)
  })
  sound('stone',.238,(hit,rush,rand)=>{
    hit(0,.715,.791,tyre)
    rush(0,2.06,22.17,3307,86)
    for(let i=0;i<22;i++){
      const time=.173*rand()**1.7
      hit(time,.619*(1-time*4.8),.76+rand()*1.025,grit)
      rush(time,.56,4.26,6820,614)
    }
  })
  sound('scuff',.258,(hit,rush,rand)=>{
    rush(0,1.83,71,2560,816,8)
    for(let i=0;i<35;i++){
      const time=(i+rand())*.0056
      const gain=(.377+rand()*.482)*(1-time*3.47)
      hit(time,gain,.756+rand()*1.4,grit)
      rush(time,gain*1.326,8,6035,1031)
    }
  })
  sound('glazing',.441,(hit,rush,rand)=>{
    hit(0,.889,1.16,crumple)
    rush(.003,1.858,24,6543,1184)
    for(let i=0;i<48;i++){
      const time=.015+.34*rand()**1.84
      hit(time,(.322+.568*rand())*(1-time*2.39),.72+.423*rand(),shard)
      rush(time,.469,3,6775,773)
    }
  })
  // Mixed trim and road grit land in batches. The spacing and energy
  // decrease with each rebound. Reserve the glass ring for glazing.
  sound('chips',.476,(hit,rush,rand)=>{
    rush(0,.558,83,3361,741,21)
    for(let i=0;i<15;i++){
      let time=.006+.317*rand()**1.632
      let flight=.017+.044*rand()
      const pitch=.687+.804*rand()
      const band=i%4?trim:grit
      let gain=(.531+.732*rand())*(1-1.719*time)
      for(let j=0;j<3;j++){
        hit(time,gain*.562,pitch*(.917+.129*rand()),band)
        rush(time,gain*1.14,2.48+4.9*rand(),4237+1198*rand(),386+317*rand())
        time+=flight
        flight*=.42+.3*rand()
        gain*=.239+.381*rand()
      }
    }
  })
  sound('flare',1.479,(hit,rush,rand)=>{
    hit(.002,.979,.53,panel)
    hit(.024,.719,.693,panel)
    rush(0,6.286,272,216,28,8)
    rush(.029,2.317,184,847,116,14)
    rush(.047,1.446,112,4138,641,11)
    rush(.171,3.661,311,489,48,88)
    for(let i=0;i<15;i++){
      const t=.019+rand()**1.53
      rush(t,.631,21+rand()*75,721+rand()*1418,226)
    }
  })
  if(typeof requestIdleCallback==='function'&&!ac.startRendering){
    function prime(){
      if(ac.state==='closed')return
      queue.shift()()
      if(queue.length)requestIdleCallback(prime)
    }
    requestIdleCallback(prime)
  }
  return bank
}
