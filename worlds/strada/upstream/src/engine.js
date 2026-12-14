import {powerBank,PowerUnit} from './sonic-power.js'
import {trafficBank,Opponents} from './sonic-traffic.js'
import {RoadNoise} from './sonic-road.js'
import {rainBank,RainSynth} from './sonic-weather.js'
import {Ambience} from './sonic-ambience.js'

// Build the impulse responses once, on the main thread. All three render
// paths receive the same bank at the device's actual sample rate.
export function engineBank(sampleRate){
  const sine=new Float32Array(4096)
  for(let i=0;i<sine.length;i++)sine[i]=Math.sin(i*Math.PI/2048)
  const cars=powerBank(sampleRate)
  return {sine,cars,rain:rainBank(sampleRate),traffic:trafficBank(sampleRate,cars)}
}

export class MotorSynth{
  constructor(sampleRate,bank,Power=PowerUnit,Surface=RoadNoise,Traffic=Opponents,Weather=RainSynth,Field=Ambience){
    this.rate=sampleRate
    this.r=1/sampleRate
    this.cars=bank.cars
    this.id=0
    this.power=new Power(sampleRate,bank)
    this.surface=new Surface(sampleRate,bank)
    this.traffic=new Traffic(sampleRate,bank)
    this.weather=new Weather(sampleRate,bank)
    this.field=new Field(sampleRate,bank)
    this.target=new Float32Array(111)
    this.target[0]=926
    this.target[10]=this.target[19]=this.target[44]=1
    this.val=this.target.slice()
    this.delta=new Float32Array(this.val.length)
    this.slew=new Float64Array(this.val.length)
    this.quantum=0
    this.envelope=0
    this.control=1
    const n=1<<Math.ceil(Math.log2(.012*sampleRate))
    this.earL=new Float32Array(n)
    this.earR=new Float32Array(n)
    this.short=Math.round(sampleRate*.00371)
    this.long=Math.round(sampleRate*.00843)
    this.nearR=Math.round(sampleRate*.00386)
    this.farR=Math.round(sampleRate*.00908)
    this.tap=0
    this.mask=n-1
    this.glassL=0;this.glassR=0
    this.lowL=0;this.lowR=0
    this.aL=0;this.bL=0;this.aR=0;this.bR=0
    const pole=hz=>1-Math.exp(-2*Math.PI*hz/sampleRate)
    this.pDC=pole(25)
    this.pBlend=pole(8.1)
    this.pGlass=[pole(916),pole(1132),pole(1240)]
    const k=Math.tan(Math.PI*Math.min(.39,7810/sampleRate))
    const norm=1/(1+k/.674+k*k)
    this.lp0=k*k*norm
    this.lp1=2*(k*k-1)*norm
    this.lp2=(1-k/.674+k*k)*norm
  }
  set(data){
    if(typeof data==='number'){this.control=data;return}
    if(this.envelope<.0001)this.val.set(data)
    if(data[40]&&data[40]!==this.target[40]&&this.control&&this.envelope>.17)this.weather.reverse(data[40])
    const id=data[29]|0
    if(id!==this.id&&this.cars[id]){
      this.id=id
      this.power.select(id)
    }
    this.target.set(data)
  }
  quiet(){
    if(!this.envelope)return
    // Drop stored pressure once, after the fade. A paused driver can
    // change vehicle, region and weather before the next audio gesture.
    this.envelope=0
    this.power.quiet()
    this.traffic.quiet()
    this.surface.quiet()
    this.weather.quiet()
    this.field.quiet()
    this.earL.fill(0);this.earR.fill(0)
    this.lowL=this.lowR=this.glassL=this.glassR=0
    this.aL=this.aR=this.bL=this.bR=0
  }
  process(L,R){
    const n=L.length,dt=this.r,x=this.val,t=this.target,dx=this.delta
    const gain=this.control,start=this.envelope
    if(!gain&&this.envelope<.0001){
      this.quiet()
      L.fill(0);R.fill(0)
      return
    }
    // Rendering and physics run on different clocks. Interpolate each
    // parameter over the quantum, with faster response on torque cuts
    // and tyre impacts than road texture or microphone position.
    const slew=this.slew
    if(n!==this.quantum){
      this.quantum=n
      for(let k=0;k<x.length;k++){
        const hz=k===0?122:k===9||k===83||k===84?160:k===93||k===94?111:
          k===5||k===14?34:k===37?19:k>=41&&k<=49&&k!==44?17:
          k>=38&&k<=49?37:k>=21?65:53
        slew[k]=(1-Math.exp(-n*dt*hz))/n
      }
    }
    for(let k=0;k<x.length;k++)dx[k]=(t[k]-x[k])*slew[k]
    this.power.process(L,R,x,dx)
    this.surface.add(L,R,x,dx)
    this.traffic.add(L,R,x,dx,t)
    let cab=x[14],j=this.tap
    const id=this.id,glass=this.pGlass[id]
    const earL=this.earL,earR=this.earR,mask=this.mask
    const absorption=id===0?.861:id===1?.772:.717
    for(let i=0;i<n;i++){
      cab+=dx[14]
      this.envelope+=this.pBlend*(gain-this.envelope)
      let l=L[i],r=R[i]
      // Glazing rolls off the exterior first. Short unequal returns
      // from the dash, passenger door and rear shelf keep the cabin
      // compact without sending it through the much larger road space.
      this.glassL+=glass*(l-this.glassL)
      this.glassR+=glass*(r-this.glassR)
      earL[j]=this.glassL;earR[j]=this.glassR
      const early=(j-this.short)&mask,late=(j-this.long)&mask
      l+=cab*(absorption*(this.glassL-l)+.164*earR[early]-.073*earL[late])
      r+=cab*(absorption*(this.glassR-r)+.147*earL[(j-this.nearR)&mask]-.081*earR[(j-this.farR)&mask])
      j=(j+1)&mask
      this.lowL+=this.pDC*(l-this.lowL);this.lowR+=this.pDC*(r-this.lowR)
      l=(l-this.lowL)*this.envelope
      r=(r-this.lowR)*this.envelope
      const fl=this.lp0*l/(.991+.291*Math.abs(l)),fr=this.lp0*r/(.991+.291*Math.abs(r))
      const yl=fl+this.aL,yr=fr+this.aR
      this.aL=2*fl-this.lp1*yl+this.bL
      this.bL=fl-this.lp2*yl
      this.aR=2*fr-this.lp1*yr+this.bR
      this.bR=fr-this.lp2*yr
      L[i]=yl
      R[i]=yr
    }
    this.tap=j
    this.weather.add(L,R,x,dx,start,this.envelope,id)
    this.field.add(L,R,x,dx,start,this.envelope)
    // Leave room for contacts and the score during a multi-car pileup.
    // A soft knee keeps the fallback AudioBuffer inside nominal range.
    for(let i=0;i<n;i++){
      const l=Math.abs(L[i])-.681,r=Math.abs(R[i])-.681
      if(l>0)L[i]=Math.sign(L[i])*(.681+l/(1+3.82*l))
      if(r>0)R[i]=Math.sign(R[i])*(.681+r/(1+3.82*r))
    }
    for(let k=0;k<x.length;k++)x[k]+=dx[k]*n
  }
}

// Pass dependencies explicitly. The blob worklet is an isolated module,
// and the production bundler may rename any of the default parameters.
export const motorWorklet='const Power='+PowerUnit.toString()+';\nconst Surface='+RoadNoise.toString()+
  ';\nconst Traffic='+Opponents.toString()+';\nconst Weather='+RainSynth.toString()+
  ';\nconst Field='+Ambience.toString()+';\nconst Synth='+MotorSynth.toString()+';\n'+
  'class Verona extends AudioWorkletProcessor{'+
    'constructor(options){super();this.synth=new Synth(sampleRate,options.processorOptions.bank,Power,Surface,Traffic,Weather,Field);'+
    'this.port.onmessage=e=>this.synth.set(e.data)}'+
    'process(inputs,outputs){const stereo=outputs[0];this.synth.process(stereo[0],stereo[1]||stereo[0]);return true}'+
  '}registerProcessor("verona",Verona);'
