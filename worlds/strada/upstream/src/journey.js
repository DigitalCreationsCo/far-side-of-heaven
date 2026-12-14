import {LENGTH} from './route.js'

const key='strada-passo-sera-road-bookmark'
const valid=d=>Number.isInteger(d)&&d>=100&&d<LENGTH-40

// A free-drive bookmark is a position on the road, never a timed run or a
// serialized vehicle state. Restarting there uses fresh traffic, a stopped
// car and the current garage selection. No network or clock is involved.
export class Journey{
  constructor(offline=false){
    this.staging=offline
    this.saved=0
    this.last=0
    this.available=false
    if(offline)return
    try{
      const d=Number(localStorage.getItem(key))
      if(valid(d)){this.saved=d;this.available=true}
      this.last=this.saved
    }catch{}
  }
  begin(s){
    this.origin=s.d
    this.last=s.d
    this.available=!!this.saved
  }
  checkpoint(s,closing=false){
    if(this.staging||s.racing||s.competing||!s.started||s.wrecked||s.finished)return
    const d=Math.floor(s.d)
    if(!valid(d)||s.d-(this.origin??s.entry)<80)return
    if(!closing&&Math.abs(d-this.last)<180)return
    if(s.vel<0||s.bodyWear>.68||Math.abs(s.yaw)>.43||s.hitTimer>0)return
    if(d===this.saved)return
    this.last=d
    try{
      localStorage.setItem(key,String(d))
      this.saved=d
      this.available=false
    }catch{}
  }
  option(s){
    return this.available&&!s.racing&&!s.competing&&!s.finished&&Math.abs(s.d-this.saved)>55?this.saved:0
  }
  finish(s){
    if(s.racing||s.competing||this.staging||!s.started||!s.finished||!this.saved)return
    // A quick jump to the last sector must not erase a separate long drive.
    if(this.available&&s.entry>this.saved+55)return
    try{localStorage.removeItem(key)}catch{}
    this.saved=0;this.available=false;this.last=0
  }
}
