import type * as T from 'three'
import {
  Fn, abs, exp, float, length, max, min, mix, sRGBTransferOETF, sin, smoothstep,
  texture, vec2, vec3, vec4
} from 'three/tsl'

// The front reaches the skyline first and then runs down the platform. Both
// frames store view distance in alpha, so foreground rubble and leaves catch
// the same advancing edge as the corresponding intact surfaces.
export function createTimeFrontTSL(
  st:any,
  rtUV:(u:any)=>any,
  present:T.Texture,
  ruins:T.Texture,
  erosion:T.Texture,
  age:any,
  time:any
){
  return Fn(()=>{
    const a=texture(present,rtUV(st))
    const b=texture(ruins,rtUV(st))
    const q=st.sub(.5)
    const u=q.mul(vec2(1.78,1))
    const terrain=max(0,min(a.a,b.a))
    const farField=exp(terrain.mul(-.117)).oneMinus()
    const d=length(u)
    const local=texture(erosion,u.mul(.59).add(vec2(time.mul(.04),time.mul(.012)))).r
    const edge=texture(erosion,u.mul(2.8).sub(vec2(time.mul(.02),time.mul(.1)))).r
    const travel=mix(float(-.28),float(1.31),age)
    const span=farField.oneMinus().mul(.72).add(d.mul(.18)).add(local.sub(.5).mul(.22)).add(edge.sub(.5).mul(.085)).add(.045)
    const x=travel.sub(span)
    const f=smoothstep(-.145,.145,x)
    const glow=exp(abs(x).mul(-16))
    const rim=exp(abs(x).mul(-66))
    const shift=vec2(.5).sub(st).mul(glow.mul(.041).add(rim.mul(.018))).mul(local.add(.8))
    const before=texture(present,rtUV(st.add(shift))).rgb
    const after=texture(ruins,rtUV(st.sub(shift))).rgb
    const c=mix(before,after,f).toVar()
    c.r.assign(mix(c.r,a.r,glow.mul(.43).mul(f.oneMinus())))
    c.b.assign(mix(c.b,b.b,glow.mul(.43).mul(f)))
    c.addAssign(vec3(1,.68,.27).mul(glow.mul(.41).add(rim.mul(.51))).mul(float(.22).add(edge.mul(.8))))
    c.addAssign(vec3(.055,.081,.093).mul(sin(age.mul(Math.PI))).mul(local.add(.65)))
    const srgb:any=sRGBTransferOETF(max(c,vec3(0)))
    return vec4(srgb,1)
  })()
}
