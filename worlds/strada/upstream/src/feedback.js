import {clamp,smooth} from './route.js'

const {abs,exp,max,min}=Math

// Accumulate the sharpest part of a contact between controller updates.
// Long pulses do not queue up behind one another when the frame rate dips.
export class Feedback{
  driver=null
  weak=0
  strong=0
  weight=0
  next=0
  until=0
  failed=false
  serial=0
  attach(pad){
    const candidate=pad?.connected&&pad?.vibrationActuator
    const driver=candidate&&typeof candidate.playEffect==='function'?candidate:null
    if(driver===this.driver)return
    this.stop()
    this.driver=driver
    this.failed=false
  }
  stop(){
    this.serial++
    if(this.driver&&!this.failed&&this.until){
      try{this.driver.reset?.()?.catch?.(()=>{})}catch{}
    }
    this.weak=this.strong=this.weight=this.until=this.next=0
  }
  impact(data){
    if(!this.driver||this.failed||data.scrape)return
    const hit=clamp(data.deltaV/17,.02,1)
    this.weight=max(this.weight,hit)
    this.next=0
  }
  sample(s,dt){
    if(!this.driver||this.failed)return
    const speed=abs(s.vel)
    const running=smooth(2,14,speed)
    const r=s.ride,w=r.wheels
    const joint=max(w[0].joint,w[1].joint,w[2].joint,w[3].joint)
    const texture=min(.136,abs(r.vibration)*42)
    const edge=min(.44,r.shoulder*.27+texture)
    const tire=clamp(s.slip*.347+s.scrape*.411,0,.643)
    const absPulse=s.abs*(.26+.23*Math.cos(s.time*84.21))
    const shift=s.shift>0&&s.shiftLength>0?smooth(.61,.92,s.shift/s.shiftLength)*s.driveLoad*.21:0
    const weak=running*max(joint*.433,tire,edge,s.tcs*.38,absPulse)
    const strong=max(shift,this.weight*.82,running*max(joint*.196,tire*.361,edge*.463))
    this.weak=max(this.weak*exp(-dt*11.7),weak)
    this.strong=max(this.strong*exp(-dt*9.2),strong)
    this.weight*=exp(-dt*18.7)
  }
  flush(now){
    if(!this.driver||this.failed||now<this.next||max(this.weak,this.strong)<.046)return
    const strongMagnitude=min(.86,this.strong),weakMagnitude=min(.75,this.weak)
    this.next=now+46
    this.until=now+63
    const id=this.serial
    const fail=()=>{if(id===this.serial)this.failed=true}
    try{
      this.driver.playEffect('dual-rumble',{duration:63,startDelay:0,weakMagnitude,strongMagnitude})?.catch?.(fail)
    }catch{fail()}
  }
}
