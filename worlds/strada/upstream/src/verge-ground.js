// Distances (m) from the centreline at which the shoulder is triangulated.
// Terrain, placement and the route map use these same survey stations.
import {altitude,bank,bridges,groundPoint,heading,ranges,roadPoint,smooth} from './route.js'

export const cuts=[4.235,4.54,4.97,5.57,6.24,7.19,8.35,9.43,11.02,13.43,16.58,20.64,25.9,32,36.4,41,46.6,53,59.7,66,71,79.7,88,97,108.5,121,135,150.5,167,182,202,331,468]
const {sin,cos,abs,min,max}=Math
function inTriangle(x,z,a,b,c){
  const u=b.x-a.x,v=b.z-a.z,w=c.x-a.x,t=c.z-a.z
  const area=u*t-w*v
  const i=((x-a.x)*t-(z-a.z)*w)/area
  const j=(u*(z-a.z)-v*(x-a.x))/area
  if(i< -1e-6||j< -1e-6||i+j>1.000001)return -Infinity
  return a.y+i*(b.y-a.y)+j*(c.y-a.y)
}

// Exact vertical intersection with a road worker triangle. A low post skirt
// covers 36 mm below grade, so sampling a continuous surface instead can
// leave an air gap on the steep, snow-covered verges. d is an even station.
export function socketHeight(d,l,yaw,offset,depth=.1){
  const parent=roadPoint(d,l),s=Math.sign(l),a=heading(d)
  const x=parent.x+offset*cos(yaw)+depth*sin(yaw)
  const z=parent.z+offset*sin(yaw)-depth*cos(yaw)
  const v=d-offset*sin(yaw-a)+depth*cos(yaw-a)
  const u=l+offset*cos(yaw-a)+depth*sin(yaw-a)
  const start=v<d?d-2:d
  let k=0
  while(k<cuts.length-2&&cuts[k+1]<abs(u))k++
  const tryCell=(station,j)=>{
    if(j<0||j>=cuts.length-1)return -Infinity
    const l0=s*cuts[s>0?j:j+1],l1=s*cuts[s>0?j+1:j]
    const b=groundPoint(station,l1),e=groundPoint(station+2,l0)
    const h=inTriangle(x,z,groundPoint(station,l0),b,e)
    return Number.isFinite(h)?h:inTriangle(x,z,b,groundPoint(station+2,l1),e)
  }
  let y=tryCell(start,k)
  if(!Number.isFinite(y))for(const shift of [0,-2,2]){
    y=max(tryCell(start+shift,k-1),tryCell(start+shift,k),tryCell(start+shift,k+1))
    if(Number.isFinite(y))break
  }
  // Match the widening abutment and raised footway in art/bridges.py.
  const span=ranges(v,bridges,24)
  if(span){
    const deckWidth=[7.94,6.59,6.74,7.59,6.85,6.63,6.39,6.87,8.34,6.76,7.83][bridges.indexOf(span)]
    const t=smooth(0,20,min(v-span[0]+24,span[1]+24-v))
    const width=4.974+(deckWidth-4.974)*t
    if(abs(u)<width){
      const onRight=s>0&&(v<span[0]-2||v>span[1]+4)
      const inner=onRight?4.608:4.66
      const h=onRight?.121:.127+.01*t
      const p=abs(u)-inner
      const rise=h+(.121+.051*min(1,t*3)-h)*min(1,p/(width-.236-inner))
      const lip=.124+.119*min(1,t*3)
      y=max(y,altitude(v)+u*bank(v)+(abs(u)>=width-.224?lip:rise))
    }
  }
  return (Number.isFinite(y)?y:groundPoint(v,u).y)-parent.y
}
