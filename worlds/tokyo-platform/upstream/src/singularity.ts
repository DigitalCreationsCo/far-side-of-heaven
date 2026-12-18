import * as T from 'three'
import {
  Fn, If, Loop, abs, asin, atan, clamp, cos, cross, dot, exp, exp2, float, floor,
  fract, length, log, mat2, max, mix, mod, normalize, pow, select, sin, smoothstep,
  texture, vec2, vec3
} from 'three/tsl'
import { random } from './parts'
import { reveal } from './transit'

// Periodic random samples used at different spatial scales for the glowing
// filaments, the cold sky behind them and the lensed background stars.
export function turbulence() {
  const rng=random(4413)
  const pixels=new Uint8Array(256*256*4)
  for(let i=0;i<pixels.length;i++)pixels[i]=Math.floor(rng()*256)
  const map=new T.DataTexture(pixels,256,256)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function createEclipseSky(eddies:T.DataTexture, sunDirNode:any, transitNode:any) {
  const lod0=float(0)
  const cloud=Fn(([pIn]:[any])=>{
    const p=pIn.toVar()
    const v=float(0).toVar()
    const spin:any=mat2(1.73,1.27,-1.27,1.73)
    Loop(6,({i})=>{
      v.addAssign(texture(eddies,p.div(256)).r.mul(exp2(float(i).mul(-.8))))
      p.assign(vec2(spin.mul(p)).add(vec2(4.7,3.2)))
    })
    return v.mul(.457)
  })

  const stars=Fn(([uvIn]:[any])=>{
    const tile=floor(uvIn)
    const s=texture(eddies,mod(tile,256).add(.5).div(256)).level(lod0)
    const d=fract(uvIn).sub(.14).sub(s.xy.mul(.72))
    const mag=pow(s.z,26).mul(exp(dot(d,d).mul(-116)))
    return mix(vec3(.33,.66,1),vec3(1,.74,.57),s.w).mul(mag).mul(2.6)
  })

  // Increasing orbital period with radius shears the texture into streamers.
  // Each image of the disc samples the same co-rotating field.
  const plasma=Fn(([r,phi,t,strength]:[any,any,any,any])=>{
    const inner=smoothstep(1.42,1.84,r)
    const outer=exp(max(0,r.sub(2.18)).mul(-.43)).mul(smoothstep(7,11,r).oneMinus())
    const orbit=phi.sub(t.mul(3.8).mul(pow(max(r,1.35),-1.29)))
    const p=vec2(cos(orbit),sin(orbit))
    const jitter=texture(eddies,p.mul(r).mul(1.42).add(9).div(256)).level(lod0).r.sub(.5)
    const band=log(max(1,r)).add(jitter.mul(.042))
    const f=vec2(band.mul(69),p.x.mul(4).add(p.y.mul(3)))
    const a=texture(eddies,f.div(256)).level(lod0).rgb
    const b=texture(eddies,f.mul(3.3).add(vec2(0,t.mul(.38))).div(256)).level(lod0).rgb
    const gas=a.r.mul(.5).add(b.g.mul(.3)).add(texture(eddies,f.mul(8.7).div(256)).level(lod0).b.mul(.2))
    const edge=float(.67).add(exp(abs(r.sub(1.86)).mul(-2.6)).mul(2.4))
    const e=inner.mul(outer).mul(edge).mul(strength).mul(float(.27).add(gas.mul(gas).mul(3.7)))
    const heat=mix(vec3(1,.158,.024),vec3(1,.74,.4),smoothstep(.25,3.9,e))
    return heat.mul(e)
  })

  return Fn(([ray,daylight]:[any,any])=>{
    const out=daylight.toVar()
    const night=transitNode.y
    If(night.greaterThan(0),()=>{
      const t=transitNode.x
      const size=transitNode.z
      const center:any=normalize(sunDirNode.add(vec3(.041,.061,.03).mul(size)))
      const east:any=normalize(cross(center,vec3(0,1,0)))
      const up:any=cross(east,center)
      const side=dot(ray,center)
      const v=vec2(dot(east,ray),dot(up,ray))
      const dist=length(v)
      const radius=size.mul(.136)
      const bend=smoothstep(0,.8,side).mul(radius).mul(radius).div(max(.0001,dist.mul(dist)))
      const bent:any=normalize(ray.sub(east.mul(v.x).add(up.mul(v.y)).mul(bend)))
      const sky=vec2(atan(bent.z,bent.x),asin(clamp(bent.y,-1,1)))
      const haze=cloud(sky.mul(vec2(4,7)).add(vec2(t.mul(.024),0))).toVar()
      const wisps=cloud(sky.mul(vec2(11,24)).add(haze.mul(2))).toVar()
      const cold=mix(vec3(.044,.129,.176),vec3(.001,.004,.019),smoothstep(-.14,.56,ray.y)).toVar()
      cold.mulAssign(float(.62).add(haze.mul(.92)))
      cold.addAssign(vec3(.017,.116,.173).mul(smoothstep(.43,.76,haze.mul(.56).add(wisps.mul(.44)))))
      cold.addAssign(stars(sky.mul(114)).add(stars(sky.mul(232)).mul(.44)).mul(smoothstep(.07,.37,ray.y)))
      cold.mulAssign(float(.34).add(size.mul(.66)))
      const color=cold.toVar()
      If(side.greaterThan(0).and(size.greaterThan(.003)),()=>{
        // Project into a tilted equatorial plane in angular sky coordinates.
        const tiltMat:any=mat2(.985,.173,-.173,.985)
        const p=vec2(tiltMat.mul(v)).div(max(radius,.0001)).toVar()
        const d=max(.001,length(p))
        const rim=abs(d.sub(1))
        const eastGlow=float(.93).sub(clamp(p.x.mul(.51),-1,1).mul(.48))
        const cloudLight=float(.35).add(wisps.mul(.95)).add(haze.mul(.45))
        const fire=vec3(1,.292,.058)
        color.addAssign(fire.mul(cloudLight).mul(exp(rim.mul(-1.91)).mul(.35).add(exp(d.mul(-.6)).mul(.095))))
        color.addAssign(vec3(1,.45,.138).mul(.128).mul(exp(abs(p.y).mul(-4.6))).mul(exp(abs(p.x).mul(-.21))))
        // The far side wraps over and below the shadow. Inverting the impact
        // parameter gives the highly compressed underside of the disk.
        const imagePos=p.mul(float(1).sub(float(1).div(d.mul(d)))).toVar()
        imagePos.y.mulAssign(select(p.y.greaterThan(0),float(5.3),float(13)))
        const farR=length(imagePos)
        const phi=atan(abs(imagePos.y),imagePos.x)
        const farStr=eastGlow.mul(select(p.y.greaterThan(0),float(1.21),float(.42)))
        color.addAssign(plasma(farR,phi,t,farStr).mul(smoothstep(1,1.04,d)))
        color.mulAssign(smoothstep(.986,1.009,d))
        const flare=texture(eddies,p.mul(.054).add(vec2(t.mul(.024),t.mul(.006)))).level(lod0).r
        color.addAssign(vec3(1,.56,.227).mul(float(.52).add(flare)).mul(eastGlow).mul(
          exp(rim.mul(-166)).mul(8.4).add(exp(rim.mul(-24)).mul(.87))
        ))
        // Near side of the disk crosses the silhouette in front of the lens.
        const front=vec2(p.x,p.y.add(.015).mul(8.7))
        const r=length(front)
        const phiNear=atan(front.y,front.x)
        const dust=plasma(r,phiNear,t,eastGlow.mul(1.97)).toVar()
        const nearness=smoothstep(-.036,.022,p.y).oneMinus()
        color.assign(mix(color,color.mul(exp(dust.r.mul(-.82))).add(dust),nearness))
        color.addAssign(fire.mul(cloudLight).mul(.077).mul(exp(abs(p.y.add(.18)).mul(-2))).mul(smoothstep(.8,1.5,d)))
        const pulse=t.sub(reveal)
        color.addAssign(fire.mul(exp(abs(dist.sub(pulse.mul(.85))).mul(-54))).mul(exp(max(0,pulse).mul(-2))).mul(2.3))
        color.assign(mix(cold,color,smoothstep(0,.59,side)))
      })
      out.assign(mix(daylight,color,night))
    })
    return out
  })
}
