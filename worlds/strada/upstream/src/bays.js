// Distances in metres along the route survey. A crossing can run either
// way when the player reverses onto a span.
export function nearestJoint(span,d){
  const first=span[0]+18
  const mark=first+32*Math.round((d-first)/32)
  if(mark>=first&&mark<span[1]-3&&Math.abs(d-mark)<Math.min(Math.abs(d-span[0]),Math.abs(d-span[1])))return mark
  return d<(span[0]+span[1])*.5?span[0]:span[1]
}
export function crossing(span,from,to){
  if(from===to)return null
  const a=Math.min(from,to),b=Math.max(from,to)
  const first=span[0]+18
  const next=first+Math.max(0,Math.floor((a-first)/32)+1)*32
  if(a<span[0]&&span[0]<=b)return span[0]
  if(next<span[1]-3&&next<=b)return next
  if(a<span[1]&&span[1]<=b)return span[1]
  return null
}
