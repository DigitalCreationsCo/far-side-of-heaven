import * as T from 'three'
import {
  If, abs, clamp, cos, cross, dFdx, dFdy, dot, float, fract, max, min, mix,
  normalWorldGeometry, normalize, positionLocal, positionView, pow, renderGroup, select, sign, sin,
  smoothstep, step, texture, uniform, uv, vec2, vec3
} from 'three/tsl'
import { random } from './parts'
import { surface } from './surface'
import { bankTexture, waterMarginTSL } from './waterline'
import { waveTexture } from './ripples'
import { yieldPage } from './startup'

// A seamless breakup field. Branching cracks and the broad lower-frequency
// weather pattern use different scales so consecutive slabs age differently.
async function decayMap(){
  const n=1024,rng=random(101027)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  const ctx=canvas.getContext('2d')!
  function fracture(x:number,y:number,a:number,d:number,w:number){
    for(let i=0;i<d;i++){
      a+=(rng()-.5)*1.18
      const px=x+Math.cos(a)*(3+15*rng()),py=y+Math.sin(a)*(3+15*rng())
      ctx.lineWidth=w*(1-i/d)+.36
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);ctx.stroke()
      if(w>1.12 && rng()<.17)fracture(px,py,a+(rng()<.5?-1:1),12+rng()*8,w*.52)
      x=px;y=py
    }
  }
  for(let i=0;i<22;i++)fracture(n*rng(),n*rng(),rng()*6.28,17+33*rng(),.97+3*rng())
  const data=ctx.getImageData(0,0,n,n).data
  const arr=new Uint8Array(data.length)
  const lerp=T.MathUtils.lerp
  const sum=new Float32Array(n*n)
  for(let j=0;j<8;j++){
    if(j%2===0)await yieldPage()
    const k=4<<j,step=n/k
    const field=Float32Array.from({length:k*k},()=>rng()-.5)
    const weight=158*Math.pow(.694,j)
    for(let y=0;y<n;y++){
      const y0=Math.floor(y/step),y1=(y0+1)%k
      const v=T.MathUtils.smoothstep(y/step-y0,0,1)
      for(let x=0;x<n;x++){
        const x0=Math.floor(x/step),x1=(x0+1)%k
        const u=T.MathUtils.smoothstep(x/step-x0,0,1)
        sum[y*n+x]+=weight*lerp(lerp(field[y0*k+x0],field[y0*k+x1],u),
          lerp(field[y1*k+x0],field[y1*k+x1],u),v)
      }
    }
  }
  for(let i=0;i<sum.length;i++){
    arr[4*i]=T.MathUtils.clamp(128+sum[i],0,255)
    arr[4*i+1]=data[4*i+3]
    arr[4*i+2]=rng()*255
    arr[4*i+3]=255
  }
  const tex=new T.DataTexture(arr,n,n)
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

export const breeze=uniform(0).setGroup(renderGroup)
// Generate the procedural fields while the compressed surfaces are in flight.
export async function ageMaps(surfaces:Promise<void>){
  const [erosion,bank,waves]=await Promise.all([decayMap(),bankTexture(),waveTexture(),surfaces])
  return {
    erosion,bank,waves,breeze,
    oxide:surface('rusty_metal_04'),moss:surface('concrete_moss'),litter:surface('forest_floor')
  }
}

export type AgeMaps=Awaited<ReturnType<typeof ageMaps>>

export function agedSurfaceTSL(
  atStation:any,
  diffuseRGB:any,
  roughnessVar:any,
  metalnessVar:any,
  weather:AgeMaps,
  aggregate:T.Texture,
  walkway:boolean,
  namePlate:boolean
){
  const direction=abs(normalWorldGeometry).toVar()
  const sideQ=select(direction.x.greaterThan(.7),vec2(atStation.z,atStation.y.negate()),vec2(atStation.x,atStation.y.negate()))
  const q=select(direction.y.greaterThan(.68),atStation.xz,sideQ).toVar()
  const stain=texture(weather.erosion,q.mul(.143)).r.toVar()
  const detail=texture(weather.erosion,q.mul(.851)).rgb.toVar()
  const runs=texture(weather.erosion,q.mul(vec2(2.64,.149))).r.toVar()
  const grainWear=texture(aggregate,q.mul(.7)).r.toVar()
  const mossBase=texture(weather.moss,q.mul(.39)).rgb.mul(vec3(1.08,1.77,.94))
  const velvet=vec3(.098,.233,.019).mul(float(.26).add(detail.r.mul(.85)).add(grainWear.mul(2.24)))
  const mossColor=mix(mossBase,velvet,.43).toVar()
  const shadeMap=stain.mul(.58).add(detail.r.mul(.35)).add(runs.mul(.26)).add(detail.b.mul(.076)).add(.052).add(grainWear.mul(.63)).toVar()
  const seam=texture(weather.erosion,q.mul(.151)).g.toVar()
  const original=diffuseRGB.toVar()
  const solid=smoothstep(.08,.52,metalnessVar).toVar()
  const paintLoss=smoothstep(.77,1.08,shadeMap.add(solid.mul(.078))).toVar()
  if(walkway){
    // Walkway completely overwrites patina, metalness and roughness below,
    // so skip oxide fetch, faded pow, scaleColor, matGrowth and track checks.
    const edge=abs(atStation.x)
    const banks=smoothstep(.21,1.23,min(edge,abs(edge.sub(3.86)))).oneMinus()
    const margin=waterMarginTSL(weather.bank,q).toVar()
    const rim=smoothstep(.015,.35,abs(margin)).oneMinus()
    const soil=stain.mul(.57).add(detail.r.mul(.46)).add(grainWear.mul(.69)).add(banks.mul(.29)).add(rim.mul(.31))
    const growth=smoothstep(.623,.851,soil)
    const duff=texture(weather.litter,q.mul(.364)).rgb
    const ground=mix(mossColor,duff,smoothstep(.7,.95,stain).mul(.47))
    const pool=smoothstep(-.022,.091,margin)
    const patina=mix(original.mul(1.27).mul(float(.57).add(detail.r)),ground,growth.mul(float(1).sub(pool.mul(.81))))
      .mul(float(1).sub(seam.mul(.81))).toVar()
    const baseRelief=grainWear.mul(.002).add(detail.r.mul(.0014)).add(paintLoss.mul(.00085)).sub(seam.mul(.002))
    const relief=baseRelief.add(growth.mul(.006)).add(dot(patina,vec3(.3,.62,.08)).mul(.006)).sub(seam.mul(.009))
      .mul(float(1).sub(pool.mul(.7)))
    metalnessVar.mulAssign(float(.24).mul(paintLoss.oneMinus()))
    roughnessVar.assign(.9)
    diffuseRGB.assign(patina)
    return relief
  }
  const elevation=abs(atStation.y)
  const horizontal=step(.68,direction.y)
  const atGround=smoothstep(.05,.89,elevation).oneMinus()
  const rust=texture(weather.oxide,q.mul(vec2(.445,.42))).rgb.toVar()
  const worn=smoothstep(.47,.99,shadeMap)
  const fadedBase=mix(original,vec3(dot(original,vec3(.26,.6,.14))),.43)
  const faded=pow(max(fadedBase,vec3(.001)),vec3(.84)).mul(vec3(.89,.93,.887)).toVar()
  const corrosion=clamp(float(.07).add(solid.mul(.84)).add(step(2.8,atStation.y).mul(.26)),0,.89).toVar()
  if(namePlate){
    paintLoss.mulAssign(.47)
    corrosion.assign(.3)
    faded.mulAssign(1.14)
  }
  const scaleColor=mix(vec3(.115,.124,.103).mul(grainWear.mul(4).add(.5)),rust,corrosion)
  const baseCol=mix(faded,scaleColor,paintLoss.mul(.94)).mul(
    clamp(float(.89).add(grainWear.mul(.22)).add(detail.r.mul(.26)).sub(worn.mul(.35)).sub(seam.mul(.25)),.14,1.05)
  )
  const matGrowth=smoothstep(.92,1.21,shadeMap.add(atGround.mul(.348)).add(horizontal.mul(.141)))
  const patina=mix(baseCol,mossColor,matGrowth.mul(.94)).toVar()
  // Retain the scanned gravel and the rust beneath the water. Wet streaks
  // spread along the ties, algae accumulate between clips and stones.
  const xTrack=abs(atStation.x)
  const bankDistance=min(xTrack.sub(4.25),float(8.35).sub(xTrack))
  const trackWeight=smoothstep(.002,.03,bankDistance)
  If(trackWeight.greaterThan(0).and(atStation.y.lessThan(-1.07)),()=>{
    const gauge=abs(xTrack.sub(5.99))
    const isRail=abs(gauge.sub(.5675)).lessThan(.083).and(atStation.y.greaterThan(-1.27))
    const track=vec3(0).toVar()
    If(isRail,()=>{
      const steel=mix(vec3(.17,.062,.019),vec3(.51,.24,.078),detail.r.mul(.66).add(detail.b.mul(.24)))
      track.assign(mix(steel,rust,.48).mul(float(.74).add(grainWear).add(stain.mul(.24))))
    }).Else(()=>{
      const algae=smoothstep(.54,.87,detail.r.mul(.66).add(stain.mul(.41)).add(grainWear.mul(.22)))
      const tie=step(abs(fract(atStation.z.div(.625)).sub(.5)),.199).mul(step(gauge,1.045))
      const stone=original.mul(vec3(1.47,1.34,1.14))
      const timber=mix(original.mul(vec3(1.37,1.01,.76)),rust,.18).mul(float(.58).add(runs.mul(.66)).add(detail.b.mul(.16)))
      track.assign(mix(mix(stone,timber,tie),mossColor.mul(vec3(.84,1.17,.71)),algae.mul(.72)))
    })
    patina.assign(mix(patina,track,trackWeight))
  })
  const relief=grainWear.mul(.002).add(detail.r.mul(.0014)).add(paintLoss.mul(.00085)).sub(seam.mul(.002))
  metalnessVar.mulAssign(float(.24).mul(paintLoss.oneMinus()))
  roughnessVar.assign(clamp(float(.66).add(detail.r.mul(.27)).sub(solid.mul(.14)),.47,1))
  diffuseRGB.assign(patina)
  return relief
}

export function applyReliefNormalTSL(normalIn:any, relief:any){
  // Screen-space surface gradient of the accumulations, measured in metres.
  const sx=dFdx(positionView), sy=dFdy(positionView)
  const rx=cross(sy,normalIn), ry=cross(normalIn,sx)
  const det=dot(sx,rx)
  const grad=sign(det).mul(rx.mul(dFdx(relief)).add(ry.mul(dFdy(relief))))
  return normalize(normalIn.sub(grad.div(max(abs(det),.000001))))
}

export function flutterTSL(){
  const stem=fract(uv().y.mul(2))
  const wave=sin(positionLocal.x.mul(2.48).add(positionLocal.z.mul(1.76)).add(breeze.mul(2.3)))
  const ripple=sin(positionLocal.z.mul(4.61).sub(breeze.mul(4.1)))
  return positionLocal.add(vec3(
    stem.mul(wave.mul(.014).add(ripple.mul(.008))),
    stem.mul(wave.mul(.006)),
    stem.mul(.012).mul(cos(positionLocal.x.add(positionLocal.z).add(breeze.mul(2))))
  ))
}
