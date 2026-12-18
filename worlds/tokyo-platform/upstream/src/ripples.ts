import * as T from 'three'
import {
  If, Loop, abs, cos, dot, exp, float, floor, fract, length, max, mod,
  select, smoothstep, texture, uniformArray, vec2
} from 'three/tsl'
import { random } from './parts'
import { yieldPage } from './startup'

// Periodic wave slopes. Trace a regular sheet of rays through those slopes
// onto a receiver below, concentrating light where refracted rays converge.
// RG stores direction, B stores the resulting caustic intensity.
export async function waveTexture(){
  const n=384
  const rng=random(51512)
  const dx=new Float32Array(n*n),dz=new Float32Array(n*n)
  const light=new Float32Array(n*n)
  const data=new Uint8Array(n*n*4)
  const ix=(x:number,y:number)=>((x+n)%n)+((y+n)%n)*n
  for(let i=0;i<26;i++){
    if(i%4===0)await yieldPage()
    const a=rng()*6.283,frequency=2+rng()**1.55*21
    const kx=Math.round(Math.cos(a)*frequency),ky=Math.round(Math.sin(a)*frequency)
    const phi=rng()*6.283,weight=.33/(1+frequency*.025)
    for(let z=0;z<n;z++){
      for(let x=0;x<n;x++){
        const w=weight*Math.sin((kx*x+ky*z)*2*Math.PI/n+phi)
        dx[z*n+x]+=w*kx/frequency
        dz[z*n+x]+=w*ky/frequency
      }
    }
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x
    const u=x-dx[i]*6.4,v=z-dz[i]*6.4
    const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b
    light[ix(a,b)]+=(1-s)*(1-t)
    light[ix(a+1,b)]+=s*(1-t)
    light[ix(a,b+1)]+=(1-s)*t
    light[ix(a+1,b+1)]+=s*t
    data[i*4]=T.MathUtils.clamp(128+dx[i]*66,0,255)
    data[i*4+1]=T.MathUtils.clamp(128+dz[i]*66,0,255)
    data[i*4+3]=255
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x
    const sum=light[i]*4+light[ix(x-1,z)]+light[ix(x+1,z)]+light[ix(x,z+1)]+light[ix(x,z-1)]
    data[i*4+2]=Math.min(255,sum*5.6)
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

function noise2D(p:any){
  return fract(fract(dot(p,vec2(.06711056,.00583715))).mul(52.9829189))
}

export function createRippleTSL(waves:T.Texture, steps:T.Vector3[], timeNode:any){
  const stepArr=uniformArray(steps,'vec3')
  const lod0=float(0)

  function ring(d:any,age:any,speed:any){
    const r=length(d)
    const u=r.sub(age.mul(speed))
    const band=exp(abs(u).mul(-11)).add(exp(abs(u.add(.19)).mul(-6)).mul(.44))
    const f=cos(u.mul(59)).mul(band).mul(smoothstep(0,.09,age)).mul(smoothstep(.17,1.68,age).oneMinus())
    return d.mul(f).div(max(r,.014))
  }

  function waterSlope(p:any,flooded:any){
    const wind=select(flooded,float(1),float(.33))
    const drift=vec2(.028,-.052).mul(timeNode)
    const a=texture(waves,p.mul(vec2(.33,.51)).add(drift)).level(lod0).rg.sub(.5)
    const b=texture(waves,p.yx.mul(vec2(.61,.38)).sub(drift.mul(.77))).level(lod0).gr.sub(.5)
    const c=texture(waves,p.mul(vec2(1.64,2.1)).add(drift.mul(1.62))).level(lod0).rg.sub(.5)
    const slope=a.mul(.047).add(b.mul(.031)).add(c.mul(.015)).mul(wind).toVar()
    // A few drops falling from the canopy, with jittered start times.
    const cell=floor(p.mul(.48))
    const seed=noise2D(cell)
    const age=mod(timeNode.add(seed.mul(24)),4.8)
    const origin=cell.add(.3).add(vec2(seed,noise2D(cell.add(16))).mul(.4)).div(.48)
    slope.addAssign(ring(p.sub(origin),age,.47).mul(.023))
    // A footfall in a puddle cannot disturb the channel below the platform.
    If(flooded.not(),()=>{
      Loop(6,({i})=>{
        const s:any=stepArr.element(i)
        const t=timeNode.sub(s.z)
        If(t.lessThan(1.68),()=>{
          slope.addAssign(ring(p.sub(s.xy),t,.9).mul(.13))
        })
      })
    })
    return slope
  }

  function caustic(p:any){
    const drift=vec2(.019,-.031).mul(timeNode)
    const uv=p.mul(.446)
    const a=texture(waves,uv.add(drift)).level(lod0).b
    const b=texture(waves,uv.yx.mul(1.38).sub(drift.mul(.81))).level(lod0).b
    return a.mul(b).mul(1.8).add(a.add(b).mul(.54))
  }

  return {waterSlope,caustic}
}
