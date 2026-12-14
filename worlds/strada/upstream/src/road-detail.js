import {ranges,bridges,towns,tunnels,clamp,smooth} from './route.js'

// World-space stations shared by wheel contact, audio, and the streamed
// road. Both types of cover span the joint between two pavement triangles.
export const drainLane=4.187,buttonLane=4.056
export const drainStep=46,buttonStep=16
export const drainStart=22,buttonStart=10
export function drainAt(d){
  return d>=0&&(d-drainStart)%drainStep===0&&d<23920&&
    !ranges(d,tunnels,6)&&!ranges(d,towns,6)&&!ranges(d,bridges,6)
}
export function studAt(d){
  return d>=0&&(d-buttonStart)%buttonStep===0&&d<23914&&!drainAt(d)&&
    !ranges(d,tunnels,5)&&!ranges(d,towns,4)&&!ranges(d,bridges,6)
}
// Sweep each contact patch past the feature instead of testing a single
// wheel sample. Even at high speed the very short glass stud is felt once.
export function shoulderContact(previous,d,l,wheel){
  const lane=Math.abs(l)
  if(lane<3.86||lane>4.5)return 0
  const centre=.5*(previous+d),half=.5*Math.abs(previous-d)
  if(l>0&&lane>3.92){
    const c=drainStart+drainStep*Math.round((centre-drainStart)/drainStep)
    const gap=Math.max(0,Math.abs(centre-c)-half)
    if(gap<.346&&drainAt(c)){
      const lat=1-smooth(.056,.258,Math.abs(lane-drainLane))
      const weight=.826+.174*Math.cos(clamp(d-c,-.28,.28)*110.231)
      if(wheel&&lat>.05&&crosses(previous,d,c)){
        wheel.clacks++
        wheel.steel=true
        wheel.strength=lat
      }
      return (1-smooth(.219,.346,gap))*lat*weight
    }
  }
  const b=buttonStart+buttonStep*Math.round((centre-buttonStart)/buttonStep)
  const gap=Math.max(0,Math.abs(centre-b)-half)
  if(gap<.153&&studAt(b)){
    const lat=1-smooth(.051,.196,Math.abs(lane-buttonLane))
    if(wheel&&lat>.05&&crosses(previous,d,b)){
      wheel.clacks++
      wheel.steel=false
      wheel.strength=lat
    }
    return .873*(1-smooth(.022,.153,gap))*lat
  }
  return 0
}
function crosses(a,b,line){
  return a<line&&b>=line||a>line&&b<=line
}
