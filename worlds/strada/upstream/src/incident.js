import {clamp,smooth} from './route.js'

// Critical hits in free drive can briefly dilate the game clock. The
// underlying contact solver always advances in uniform 120 Hz steps.
export const wreckDuration=4.8
const rate=t=>.302+.698*smooth(.074,.86,t)
const ticks=120
const last=Math.round(wreckDuration*ticks)
const remaining=new Float64Array(last+1)
for(let i=last-1;i>=0;i--)remaining[i]=remaining[i+1]+1/(ticks*rate(i/ticks))
export function impactRate(s){
  if(!s.wrecked||s.racing||s.competing||!s.incident)return 1
  return rate(s.wreckTime)
}
export function timeToRepair(s){
  if(!s.incident||s.racing||s.competing)return Math.max(0,wreckDuration-s.wreckTime)
  return remaining[clamp(Math.round(s.wreckTime*ticks),0,last)]
}
export function captureImpact(s,hit,enabled){
  if(!enabled||s.racing||s.competing||!hit.critical)return null
  const x=hit.point?.[0]??hit.side??1,z=hit.point?.[2]??0
  // At a barrier the free side of the road takes priority. When the car
  // is near the centre, favour a view of the crumpled quarter.
  const side=Math.abs(s.l)>1.24?Math.sign(s.l):x>0?-1:1
  const end=clamp(-z/1.53,-1,1)
  return {side,end,angle:clamp(s.yaw,-.45,.45),incident:true,azimuth:0,pitch:.279,height:.842,radius:5.8,fov:49}
}
export function impactView(s){
  if(!s.wrecked||s.racing||s.competing||!s.incident)return null
  const v=s.incident
  const t=clamp(s.wreckTime,0,wreckDuration)
  const drift=smooth(0,wreckDuration,t)
  const pull=smooth(0,1.26,t)
  const initial=Math.PI*.5+v.end*.497
  // A low tracking shot eases up above the road, clear of the plume.
  v.azimuth=v.side*(initial-.176+drift*.674)+v.angle*(.68-.477*drift)
  v.pitch=.246+.112*pull+.229*drift
  v.radius=5.56+.953*pull+.637*drift
  v.height=.867+.223*pull
  v.fov=49.7+4.49*pull-3.68*drift
  return v
}
