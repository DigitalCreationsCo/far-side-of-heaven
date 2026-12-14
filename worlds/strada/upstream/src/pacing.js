// Pacing gates presentation only. The physics accumulator, controls and
// haptic events continue to run on every available animation callback.
export const frameRates=[60,30,0]
export class FramePacer {
  reset(){
    this.next=0
    this.step=0
    this.previous=null
    this.filtered=0
  }
  constructor(){this.reset()}
  present(now,rate,cut=false){
    const step=1000/rate
    const elapsed=this.previous==null?Infinity:now-this.previous
    this.previous=now
    if(!rate||step!==this.step||cut||elapsed>125||elapsed<=0){
      this.step=step
      this.next=now+step
      this.filtered=0
      return true
    }
    // A monitor near or below the requested cadence should never miss a
    // refresh because one timestamp happened to arrive slightly early.
    if(!this.filtered)this.filtered=elapsed
    else this.filtered+=(Math.min(elapsed,step*2.15)-this.filtered)*.152
    if(this.filtered>=step*.941){
      this.next=now+step
      return true
    }
    if(now<this.next-.7)return false
    this.next=now-this.next>=step?now+step:this.next+step
    return true
  }
}
// Intervals above 157 ms count towards the live readout, but usually
// indicate a browser pause. Pixel count alone cannot remove those stalls.
export function resolutionDelta(window,target=60){
  if(window.seconds<.59)return 0
  const factor=60/(target||60)
  const speed=window.steady/window.seconds*factor
  if(speed<38)return -.135
  if(speed<52&&window.lag>window.steady*.14)return -.071
  if(speed>58&&window.fast>window.steady*.94)return .044
  return 0
}
