import * as T from 'three'
import { avatarVisibility } from './avatarShadow'
import type { Node, WebGPURenderer } from 'three/webgpu'
import {
  Fn, If, abs, clamp, cubeTexture, dot, exp, float, length,
  mat3, max, min, mix, normalize, pow, reflect, refract, select, smoothstep,
  texture, transpose, vec2, vec3, vec4
} from 'three/tsl'
import { traceWater } from './ssr'
import { createRippleTSL } from './ripples'
import { reflectionBounds } from './reflectionBounds'
import { trackLevel, puddleLevel, waterExtinction, reflectionFloor, waterSSR, waterMarginTSL } from './waterline'
import { StationNodeMaterial } from './materials'

// Each mirror has its own parallax and clipping height. The lower one can
// see the platform retaining wall and the old train's undercarriage.
export function reflectionView(bank:T.DataTexture, _useRG11B10:boolean){
  let bounds:ReturnType<typeof reflectionBounds>|undefined
  type ReflItem={mesh:T.Mesh,base:StationNodeMaterial,refl:StationNodeMaterial,clipped:StationNodeMaterial|null,minY:number}
  let clipCache:{scene:T.Scene,items:ReflItem[],underwater:T.Object3D[]}|undefined
  const mirror=new T.PerspectiveCamera()
  const opts={format:T.RGBAFormat,type:T.HalfFloatType}
  const track=new T.RenderTarget(1,1,opts)
  const puddle=track.clone()
  const trackMirror=texture(track.texture)
  const puddleMirror=texture(puddle.texture)
  return {
    track,puddle,
    trackMirror,puddleMirror,
    draw(renderer:WebGPURenderer, scene:T.Scene, camera:T.PerspectiveCamera,time:number){
      if(waterSSR.value) return
      const visible=bounds??=reflectionBounds(bank)
      if(!clipCache || clipCache.scene!==scene){
        const items:ReflItem[]=[]
        const underwater:T.Object3D[]=[]
        scene.traverse(o=>{
          if(o.userData.underwater)underwater.push(o)
          else if(o instanceof T.Mesh && o.material instanceof StationNodeMaterial){
            const box=o.geometry.boundingBox
            const swayPad=o.material.userData.organic?.07:0
            const minY=(o instanceof T.InstancedMesh || !box)?-Infinity:box.min.y-swayPad
            const refl=o.material.getReflection(false)
            // Only meshes that can dip below puddleLevel ever need floor clipping.
            const clipped=minY<puddleLevel?o.material.getReflection(true):null
            items.push({mesh:o,base:o.material,refl,clipped,minY})
          }
        })
        clipCache={scene,items,underwater}
      }
      const hidden:T.Object3D[]=[]
      for(const o of clipCache.underwater){
        if(o.visible){o.visible=false;hidden.push(o)}
      }
      mirror.copy(camera,false)
      mirror.coordinateSystem=camera.coordinateSystem
      ;(mirror as unknown as {_reversedDepth:boolean})._reversedDepth=(camera as unknown as {_reversedDepth:boolean})._reversedDepth
      const q=camera.quaternion
      mirror.quaternion.set(-q.x,q.y,-q.z,q.w)
      function reflectPass(level:number,target:T.RenderTarget){
        mirror.position.y=2*level-camera.position.y
        if(!visible(mirror,target,level,time))return
        reflectionFloor.value=level
        for(const item of clipCache!.items){
          item.mesh.material=(item.clipped && item.minY<level)?item.clipped:item.refl
        }
        renderer.setRenderTarget(target)
        renderer.render(scene,mirror)
      }
      try{
        reflectPass(trackLevel,track)
        reflectPass(puddleLevel,puddle)
      }finally{
        reflectionFloor.value=-1000
        for(const item of clipCache.items)item.mesh.material=item.base
        for(const o of hidden)o.visible=true
      }
    }
  }
}

export type WaterPassInputs={
  st:any
  point:(u:any)=>any
  depth:Node
  contact:(pixel:any,u:any,p:any)=>any
  rtUV:(u:any)=>any
  cameraWorld:any
  projScale:any
  sunDir:any
  shadowTex:any
  worldToSun:any
  time:any
  erosion:T.Texture
  bank:T.Texture
  waves:T.Texture
  steps:T.Vector3[]
  trackMirror:any
  puddleMirror:any
  stationProbe:T.Texture
  dry:any
}

export function createShallowsTSL(inp:WaterPassInputs){
  const {
    st,point,depth,contact,rtUV,cameraWorld,projScale,sunDir,shadowTex,worldToSun,
    time,erosion,bank,waves,steps,trackMirror,puddleMirror,stationProbe,dry
  }=inp
  const lod0=float(0)
  const {waterSlope,caustic}=createRippleTSL(waves,steps,time)
  const extinction=vec3(waterExtinction.x,waterExtinction.y,waterExtinction.z)
  const camRot:any=mat3(cameraWorld)
  const camRotInv:any=transpose(camRot)
  const invProjHalf=vec2(.5).div(projScale)

  const projectView=(v:any)=>v.xy.mul(invProjHalf).div(max(v.z.negate(),.001)).add(.5)

  const sampleShadow=(worldPos:any)=>{
    const sc=worldToSun.mul(vec4(worldPos,1)).xyz.toVar()
    return shadowTex.sample(vec2(sc.x,sc.y.oneMinus())).compare(sc.z).mul(avatarVisibility(worldPos))
  }

  // Trace both water levels against the same pre-water HDR frame. The summer
  // probe fills in off-screen rays and surfaces hidden from the main camera.
  const screenReflection=Fn(([start,reflected]:[any,any])=>{
    const hitColor=vec3(0).toVar()
    const hitWeight=float(0).toVar()
    If(reflected.y.greaterThan(0),()=>{
      const trace=traceWater({depth,origin:start,dir:vec3(camRotInv.mul(reflected)),scale:invProjHalf})
      const hit=(trace as Node<'vec3'>).toVar()
      hitWeight.assign(hit.z)
      If(hit.z.greaterThan(0),()=>{
        hitColor.assign(dry.sample(rtUV(hit.xy)).level(lod0).rgb)
      })
    })
    const out=hitColor.toVar()
    If(hitWeight.lessThan(1),()=>{
      const fallback=cubeTexture(stationProbe as T.CubeTexture,reflected,float(.95)).rgb
      out.assign(mix(fallback,hitColor,hitWeight))
    })
    return out
  })

  return Fn(()=>{
    const p:any=point(st).toVar()
    const delta:any=vec3(camRot.mul(p)).toVar()
    const eye:any=cameraWorld.mul(vec4(0,0,0,1)).xyz
    const bottom:any=eye.add(delta)
    const flooded=bottom.y.lessThan(trackLevel)
    const level=select(flooded,float(trackLevel),float(puddleLevel))
    const d=level.sub(eye.y).div(min(delta.y,-.0001))
    const hit:any=eye.add(delta.mul(d))
    const xz:any=hit.xz
    const loc:any=abs(xz)
    // Sample bank texture outside non-uniform branch for WGSL uniformity.
    const puddleMargin=waterMarginTSL(bank,xz)
    const stairs=loc.x.lessThan(.96).and(hit.z.lessThan(-12)).and(hit.z.greaterThan(-19.5))
    const inChannel=loc.x.lessThan(8.35).and(loc.y.lessThan(177)).and(loc.x.greaterThan(4.25).or(loc.y.greaterThan(54)).or(stairs))
    const inPuddle=bottom.y.lessThan(level).and(bottom.y.greaterThan(-.014)).and(loc.x.lessThan(4.25)).and(loc.y.lessThan(54))
    const wet=select(flooded,select(inChannel,float(1),float(0)),select(inPuddle,smoothstep(-.018,.026,puddleMargin),float(0))).toVar()

    // Compute refracted UV before contact AO so every pixel runs contact() once
    // in a unified, non-divergent path instead of three separate branch copies.
    const aoUV:any=st.toVar()
    const aoP:any=p.toVar()
    const ray:any=vec3(0).toVar()
    const range=float(0).toVar()
    const n:any=vec3(0,1,0).toVar()
    const refracted:any=vec3(0,-1,0).toVar()
    const wetPoint:any=bottom.toVar()
    If(wet.greaterThan(0),()=>{
      ray.assign(normalize(delta))
      range.assign(length(eye.sub(hit)))
      const slope=waterSlope(xz,flooded).mul(smoothstep(6,25,range).mul(.83).oneMinus())
      n.assign(normalize(vec3(slope.x,1,slope.y)))
      If(flooded,()=>{
        // A continuous reference plane avoids splitting a rail into two images
        // at its depth discontinuity. Reject lookups crossing the waterline.
        refracted.assign(refract(ray,n,.751))
        const path=float(.69).div(max(refracted.y.negate(),.3))
        const bent=mix(st,projectView(vec3(camRotInv.mul(hit.add(refracted.mul(path)).sub(eye)))),.24).add(slope.mul(.116))
        const candidate:any=point(bent)
        const candWorld:any=eye.add(vec3(camRot.mul(candidate)))
        const inside=min(bent.x,bent.y).greaterThan(.001).and(max(bent.x,bent.y).lessThan(.999))
        If(inside.and(candWorld.y.lessThan(level)).and(abs(candWorld.x).lessThanEqual(8.36)),()=>{
          aoUV.assign(bent)
          aoP.assign(candidate)
          wetPoint.assign(candWorld)
        })
      })
    })

    const baseColor:any=contact(dry.sample(rtUV(aoUV)).level(lod0).rgb,aoUV,aoP).toVar()
    const outColor=vec4(baseColor,max(1,p.z.negate())).toVar()

    If(wet.greaterThan(0),()=>{
      const reflected:any=reflect(ray,n)
      const reflection=vec3(0).toVar()
      If(waterSSR,()=>{
        reflection.assign(screenReflection(p.mul(d),reflected))
      }).Else(()=>{
        const ruv0=projectView(vec3(camRotInv.mul(reflected.mul(vec3(1,-1,1)))))
        const ruv=rtUV(vec2(ruv0.x,ruv0.y.oneMinus()))
        reflection.assign(select(flooded,trackMirror.sample(ruv).level(lod0).rgb,puddleMirror.sample(ruv).level(lod0).rgb))
      })
      const incidence=clamp(dot(n,ray.negate()),0,1)
      const fresnel=float(.024).add(pow(incidence.oneMinus(),4.7).mul(.957))
      const sun=sampleShadow(hit.add(vec3(0,.019,0)))
      const water=vec3(0).toVar()
      If(flooded,()=>{
        // Caustic light modulates the albedo so even the bright filaments carry
        // the colour of rusty iron, wood or leaves instead of bleaching them.
        const depth=clamp(level.sub(wetPoint.y),0,2)
        const ct=caustic(wetPoint.xz.add(sunDir.xz.mul(depth).mul(.72)))
        const lit=sampleShadow(wetPoint.add(vec3(0,.045,0)))
        const shimmer=min(2.6,ct.mul(1.43)).mul(lit).mul(smoothstep(0,.34,depth))
        const bed=baseColor.mul(float(.93).add(shimmer))
        const trans=exp(extinction.negate().mul(depth).div(max(refracted.y.negate(),.3)))
        const tint=texture(erosion,xz.mul(.123)).level(lod0).r
        const scatter=mix(vec3(.009,.153,.205),vec3(.016,.47,.54),sun)
          .mul(mix(vec3(.86,1.17,.83),vec3(.81,.82,1.17),tint))
        const transmitted=bed.mul(trans).add(scatter.mul(trans.oneMinus()).mul(float(.74).add(shimmer.mul(.49))))
        const amount=min(.94,float(.047).add(fresnel.mul(.86)))
        water.assign(mix(transmitted,reflection.mul(vec3(.88,.99,1.04)),amount))
      }).Else(()=>{
        // Shallow runoff has essentially no optical path through coloured water.
        const film=mix(baseColor.mul(vec3(.53,.59,.61)),reflection,min(.96,float(.25).add(fresnel.mul(.95))))
        water.assign(mix(baseColor,film,wet))
      })
      const spec=max(dot(reflected,sunDir),0)
      water.addAssign(vec3(1,.99,.91).mul(sun).mul(wet).mul(pow(spec,1860).mul(17).add(pow(spec,140).mul(.67))))
      water.assign(mix(water,vec3(.255,.529,.83),exp(range.mul(range).mul(-.000045)).oneMinus()))
      outColor.assign(vec4(water,max(1,p.z.negate().mul(d))))
    })
    return outColor
  })()
}
