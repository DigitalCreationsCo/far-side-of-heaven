import * as T from 'three'
import { abs as tslAbs, float, renderGroup, select, texture, uniform, vec2 } from 'three/tsl'
import { yieldPage } from './startup'

// The platform datum is the top of the paving. Surface runoff is separated
// from the flooded right of way by the concrete curb.
export const trackLevel=-.5
export const puddleLevel=.008
export const waterExtinction=new T.Vector3(.66,.28,.19)
export const reflectionFloor=uniform(-1000).setGroup(renderGroup)
export const waterSSR=uniform(true)
const width=384,length=4096
const {sin,cos,abs,max,min}=Math

// Irregular depressions, with smaller satellite pools along the same cracks.
// Keep a spatial index so the CPU can query exactly the same shapes at heels
// and plant roots as the texture used by the fragment shader.
const pockets=new Map<number,number[][]>()
function pocket(x:number,z:number,r:number,long:number,lean:number){
  const k=r/long
  for(let j=Math.floor(z-long-.7/k);j<=z+long+.7/k;j++){
    if(!pockets.has(j))pockets.set(j,[])
    pockets.get(j)!.push([x,z,r,k,lean])
  }
}
for(const side of [-1,1]){
  for(let i=-8;i<=8;i++){
    const phase=i*4.41+side*2.5
    const z=i*6.32+sin(phase)*.87+(side<0?1.14:0)
    const x=side*(2.13+.54*sin(phase*1.62))
    if(i===1||i===0)continue
    const r=.75+.26*cos(phase*1.41)
    pocket(x,z,r,1.63+.48*sin(phase),.2*cos(phase))
    pocket(x-.67*side,z+.82,.34,.83,-.31)
    pocket(x+.44*side,z-2.41,.34,.44,.17)
  }
}
pocket(2.08,5.24,1.06,2.14,-.14)
pocket(1.29,6.31,.47,.55,.11)
pocket(2.53,9.17,.61,.68,0)
pocket(1.78,.1,.72,1.17,.23)
pocket(2.64,-.43,.33,.58,.09)
pocket(-2.17,6.44,1.02,1.72,.32)
pocket(-2.76,8.34,.57,.47,.02)
pocket(-1.45,3.55,.38,.51,0)
pocket(-2.53,.15,.91,1.92,-.25)
const empty:number[][]=[]
export function waterMargin(x:number,z:number){
  let shore=-.66
  for(const [cx,cz,r,k,lean] of pockets.get(Math.floor(z))??empty){
    const dx=x-cx-(z-cz)*lean,dz=(z-cz)*k
    shore=max(shore,r-Math.sqrt(dx*dx+dz*dz))
  }
  if(abs(shore)<.56)shore+=.123*sin(z*4.34+x*3.2)+.081*cos(x*11.53-z*6.48)+
    .046*sin(z*13.7+sin(x*17.9)*2.6)+.033*cos(x*29.4+z*24.6)
  return min(shore,3.98-abs(x),53.57-abs(z),max(abs(x)-1.19,z+11.81,-19.93-z))
}

export async function bankTexture(){
  const data=new Uint8Array(width*length)
  for(let j=0;j<length;j++){
    if(j%512===0)await yieldPage()
    const z=((j+.5)/length-.5)*108
    for(let i=0;i<width;i++){
      const x=((i+.5)/width-.5)*8.5
      data[i+width*j]=T.MathUtils.clamp(127.5+waterMargin(x,z)*205,0,255)
    }
  }
  const map=new T.DataTexture(data,width,length,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function waterMarginTSL(bank:T.Texture, p:any) {
  const outside=tslAbs(p.x).greaterThan(4.25).or(tslAbs(p.y).greaterThan(54))
  const uv=p.div(vec2(8.5,108)).add(.5)
  return select(outside,float(-.62),texture(bank,uv).r.sub(.5).mul(1.244))
}

// World-space impulses persist when the camera turns away from a footprint.
export const ripples=Array.from({length:6},()=>new T.Vector3(0,0,-10))
let index=0
export function splash(x:number,z:number,t:number){
  ripples[index].set(x,z,t)
  index=(index+1)%ripples.length
}
