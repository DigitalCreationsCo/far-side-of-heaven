import { random } from './parts'
import { reveal, collapse, duration } from './transit'

// Render once, off the main audio graph. A single stereo buffer can then be
// stopped or re-synchronised to the crossing without leaving delayed voices.
export async function score() {
  const hz=32000
  const ctx=new OfflineAudioContext(2,Math.ceil(duration*hz),hz)
  const rng=random(117)
  const noise=ctx.createBuffer(1,hz*4,hz)
  const data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=rng()*2-1

  const hall=ctx.createConvolver()
  const ir=ctx.createBuffer(2,hz*3,hz)
  for(let ch=0;ch<2;ch++){
    const a=ir.getChannelData(ch)
    for(let i=0;i<a.length;i++){
      const t=i/hz
      a[i]=(rng()*2-1)*Math.exp(-t*2.3)*Math.min(1,t*18)
    }
  }
  hall.buffer=ir
  const wet=ctx.createGain()
  wet.gain.value=.29
  hall.connect(wet).connect(ctx.destination)

  function envelope(input:AudioNode,at:number,peak:number,end:number,gain:number,pan:number) {
    const g=ctx.createGain()
    g.gain.setValueAtTime(.00001,at)
    g.gain.linearRampToValueAtTime(gain,peak)
    g.gain.exponentialRampToValueAtTime(.00001,end)
    const p=ctx.createStereoPanner()
    p.pan.value=pan
    input.connect(g).connect(p)
    p.connect(ctx.destination)
    p.connect(hall)
  }
  function tone(at:number,attack:number,tail:number,f:number,to:number,vol:number,pan=0) {
    const v=ctx.createOscillator()
    v.frequency.setValueAtTime(f,at)
    v.frequency.exponentialRampToValueAtTime(to,at+attack+tail*.19)
    envelope(v,at,at+attack,at+attack+tail,vol,pan)
    v.start(at)
    v.stop(at+attack+tail)
  }
  function air(at:number,attack:number,tail:number,f:number,to:number,vol:number,pan:number,q=.68) {
    const src=ctx.createBufferSource()
    src.buffer=noise
    src.loop=true
    const b=ctx.createBiquadFilter()
    b.type='bandpass'
    b.Q.value=q
    b.frequency.setValueAtTime(f,at)
    b.frequency.exponentialRampToValueAtTime(to,at+attack+tail*.37)
    src.connect(b)
    envelope(b,at,at+attack,at+attack+tail,vol,pan)
    src.start(at,rng()*3)
    src.stop(at+attack+tail)
  }

  // Overhead relays drop out in succession, then a short breath of silence.
  air(0,.59,.21,248,1380,.48,-.61)
  tone(0,.44,.71,211,49,.17,-.35)
  for(let i=0;i<6;i++){
    const t=.32+i*.082
    air(t,.002,.15,2300,520,.42,i*.32-.8,2)
    tone(t,.004,.22,540,313,.085,i*.32-.8)
  }
  tone(1.22,.012,.74,74,41,.25)
  air(1.65,.36,.089,150,2590,.204,.22)

  // Two differently tuned impacts bookend the stationary train.
  for(const [hit,pitch,weight] of [[reveal,1,1],[collapse,.79,.84]]) {
    tone(hit,.012,3.25,118*pitch,34,1.14*weight)
    tone(hit+.026,.021,2.65,188*pitch,61,.49*weight)
    air(hit,.007,2.42,520,44,2.14*weight,.12)
    air(hit+.024,.012,1.82,1710,136,.68*weight,-.36)
    air(hit,.003,.57,4630,928,.32,.28)
    for(let i=0;i<12;i++) {
      const lag=i*.069+rng()*.085,pan=rng()*1.7-.85
      air(hit+lag,.007,.67,1350+rng()*3550,545,.24*Math.exp(-lag*4),pan,2)
    }
  }

  // Slowly beating partials and fragments of a station chime hang in the air.
  for(const s of [-1,1]){
    air(2.3,3.36,11,216,60,1.53,s*.72)
    air(6.55,4.91,1.54,540,96,.45,s*.8)
    for(const [i,f] of [36.71,73.416,110,146.83,220,277.18,329.63].entries()){
      const detune=1+s*(.003+rng()*.002)
      tone(2.17+i*.23,2.56+i*.38,13,f*detune*.982,f*detune,.21/(1+i*.71),s*.6)
      tone(6.7+i*.33,4.96-i*.33,.62,f*detune,f*detune*1.005,.134/(1+i*.56),s*.68)
    }
  }
  for(const [i,f] of [587.33,880,1108.73,659.25].entries()) {
    const at=3.48+i*.92
    tone(at,.035,4.91,f,f*.998,.074,i*.44-.66)
    tone(at+.16,.06,3.73,f*.5,f*.5,.063,.63-i*.42)
    tone(at,.018,2.1,f*2.038,f*2.026,.019)
  }
  air(10.37,1.54,.201,115,1450,.59,.29)
  tone(10.78,1.07,.18,72,146,.32)
  return ctx.startRendering()
}
