// Audible traffic shares the three exhaust designs with the player. A
// shorter, band-limited mono response is enough at road distances. The
// Viaggio estate, SUV and van use longer silencers and lower redlines.
export function trafficBank(rate,cars){
  const models=[]
  const length=Math.ceil(.0126*rate)
  for(let id=0;id<6;id++){
    const m=cars[[0,1,2,0,2,2][id]]
    const local=id>2
    const stretch=[1,1,1,1.126,1.26,1.013][id]
    const g=1-Math.exp(-2*Math.PI*(local?1312:4652)/rate)
    const port=m.port.map(({pipe,edge,intake})=>{
      const soft=new Float32Array(length),open=new Float32Array(length)
      let a=0,b=0,dcA=0,dcB=0
      for(let j=0;j<length;j++){
        const angle=Math.floor(j/stretch)
        const bell=Math.min(1,6*(length-1-j)/length)
        const mouth=intake[angle]
        a+=g*(.857*pipe[angle]+.19*mouth+.267*edge[angle]-a)
        b+=g*((local?.386:.823)*edge[angle]+.412*mouth-.176*pipe[angle]-b)
        soft[j]=bell*a
        open[j]=bell*b
        dcA+=soft[j];dcB+=open[j]
      }
      // Shortening the response also shortens the return wave. Restore
      // neutral pressure so the Doppler sweep does not shift its mean.
      for(let j=0;j<length;j++){
        const g=(1-Math.cos(2*Math.PI*j/(length-1)))/(length-1)
        soft[j]-=dcA*g
        open[j]-=dcB*g
      }
      return {soft,open}
    })
    models.push({
      scale:m.scale*(local?.68:1),
      spacing:id===3||id===5?[1,1,1,1]:id===4?[1,1,1,1,1,1]:m.spacing,
      gain:m.gain,port
    })
  }
  return models
}

// Each slot belongs to a physical car, rather than a distance rank.
// Reproduce its firing order at the frequency heard by a moving observer.
// A narrow moving source, a wider tyre wake and the head shadow are all
// fed from that slot alone. Silent slots skip the inner loop entirely.
export class Opponents{
  constructor(rate,bank){
    this.dt=1/rate
    this.models=bank.traffic
    this.level=Math.sqrt(rate/48000)
    const n=1<<Math.ceil(Math.log2(rate*.014))
    this.mask=n-1
    this.ear=Math.min(60,Math.round(rate*.000493))
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/rate)
    this.pAir=pole(190)
    this.pRush=pole(2411)
    this.pShadow=pole(1374)
    this.pWet=pole(5781)
    this.voices=[]
    for(let i=0;i<5;i++){
      this.voices.push({
        serial:0,seed:16373149+i*85723,ring:new Float32Array(n),
        delay:new Float32Array(64),j:0,cyl:0,next:0,
        roll:0,rush:0,wet:0,shade:0,shell:0,
        slip:0,skid:0,fill:0,torque:0
      })
    }
  }
  quiet(){
    for(let i=0;i<this.voices.length;i++){
      const v=this.voices[i]
      v.ring.fill(0);v.delay.fill(0)
      v.serial=0
    }
  }
  deposit(v,model,throttle,noise){
    const c=v.cyl,p=model.port[c&1]
    // As with the player's motor, successive firings share some of
    // the same intake charge. Short torque cuts leave a weaker and
    // less regular pressure train as the throttle closes.
    v.fill=.718*v.fill+.282*noise
    v.torque+=(throttle-v.torque)*(throttle>v.torque?.318:.071)
    const over=Math.max(0,v.torque-throttle)
    const weight=1+(.224+.314*over)*noise+.39*v.fill
    const gain=(.157+.131*throttle+.073*over)*model.gain[c]*model.scale*weight
    const ring=v.ring,mask=this.mask
    const {soft,open}=p
    for(let i=0;i<soft.length;i++)ring[(v.j+i)&mask]+=gain*(soft[i]+throttle*open[i])
    v.next+=model.spacing[c]*(1+(.017+.021*over)*noise+.012*v.fill)
    v.cyl=(c+1)%model.spacing.length
  }
  add(L,R,x,dx,target){
    const n=L.length,dt=this.dt
    for(let i=0;i<this.voices.length;i++){
      const k=i<2?21+i*4:50+(i-2)*4,q=62+i*4,v=this.voices[i]
      if(x[k]+target[k]<.00032)continue
      if(v.serial!==target[q+3]){
        v.serial=target[q+3]
        v.ring.fill(0);v.delay.fill(0)
        v.roll=v.rush=v.wet=v.shade=v.shell=v.slip=v.skid=v.fill=v.torque=0
        v.cyl=v.j=0;v.next=.071*i
        // Never glide from the pitch or position of a departed car.
        for(let b=k+1;b<k+4;b++){x[b]=target[b];dx[b]=0}
        for(let b=q;b<q+4;b++){x[b]=target[b];dx[b]=0}
      }
      let gain=x[k],hz=x[k+1],pan=x[k+2],wind=x[k+3],load=x[q+1],slide=x[q+2]
      const model=this.models[target[q]|0]
      const pole=1-Math.exp(-2*Math.PI*dt*(1300+10730*Math.min(.634,gain)))
      const friction=2*Math.PI*dt*(871+152*wind+253*slide+193*v.roll)
      const damp=1-.446*x[14],pavement=x[5]
      let seed=v.seed|0
      for(let a=0;a<n;a++){
        gain+=dx[k];hz+=dx[k+1];pan+=dx[k+2];wind+=dx[k+3]
        load+=dx[q+1];slide+=dx[q+2]
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
        const random=seed/2147483648
        const f=random*this.level
        v.next-=dt*hz
        if(v.next<=0)this.deposit(v,model,load,random)
        const pulse=v.ring[v.j]
        v.ring[v.j]=0
        v.roll+=this.pAir*(f-v.roll)
        v.rush+=this.pRush*(f-v.rush)
        v.wet+=this.pWet*(f-v.wet)
        let scrub=0
        if(slide>.001){
          v.skid+=friction*v.slip
          v.slip+=friction*(f-v.skid-.093*v.slip)
          scrub=slide*((.067-.031*pavement)*v.slip+.068*(v.wet-v.rush))
        }
        const wake=wind*(.659*v.roll+.206*v.rush+.193*pavement*(v.wet-v.rush))
        const pressure=pulse*(1+.528*v.roll+.258*v.rush)
        v.shell+=pole*(pressure+wake+scrub-v.shell)
        v.shade+=this.pShadow*(v.shell-v.shade)
        const sound=v.shell
        v.delay[v.j&63]=v.shade
        const t=Math.abs(pan)*this.ear
        const lag=t|0,fraction=t-lag
        const far=v.delay[(v.j-lag)&63]*(1-fraction)+v.delay[(v.j-lag-1)&63]*fraction
        const other=sound+(far-sound)*Math.abs(pan)*.81
        const energy=gain*damp
        L[a]+=energy*(1-.483*pan)*(pan>0?other:sound)
        R[a]+=energy*(1+.483*pan)*(pan<0?other:sound)
        v.j=(v.j+1)&this.mask
      }
      v.seed=seed
    }
  }
}
