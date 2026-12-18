import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { Fn, If, abs, float, max, mix, normalWorldGeometry, positionWorld, renderGroup, shadow, texture, uniform, vec2, vec4 } from 'three/tsl'
import type { createAvatar } from './avatar'
import { isMobile } from './device'
import { sunDir, summerSun } from './daylight'
import { transit } from './transit'

// One depth-only map is reused across both worlds. The sun is low in
// 2026, so allow a long projection behind the 2.5 m wide caster volume.
function shadowMap(){
  const size=512
  const depth=new T.DepthTexture(size,size,T.FloatType)
  depth.name='Avatar shadow'
  depth.compareFunction=T.GreaterEqualCompare
  depth.minFilter=depth.magFilter=T.LinearFilter
  const target=new T.RenderTarget(size,size,{count:0,depthTexture:depth})
  const worldToAvatar=uniform(new T.Matrix4().multiplyScalar(0)).setGroup(renderGroup)
  return {target,worldToAvatar,caster:texture(depth)}
}
const map=isMobile?undefined:shadowMap()

function pcf(map:any,sc:any,radius:number,bias:number){
  const uv=vec2(sc.x,sc.y.oneMinus())
  const {width,height}=map.value.image
  const tap=(x:number,y:number)=>map.sample(uv.add(vec2(x*radius/width,y*radius/height))).compare(sc.z.add(bias))
  return tap(-1,-.5).add(tap(.5,-1)).add(tap(1,.5)).add(tap(-.5,1)).mul(.25)
}

// Only surfaces in the avatar's light-space footprint need texture taps.
// The initial off-screen matrix also excludes the avatar from probe bakes.
export function avatarVisibility(point:any){
  if(!map)return float(1)
  const {worldToAvatar,caster}=map
  const sc=worldToAvatar.mul(vec4(point,1)).xyz.toVar()
  const edge=abs(sc.sub(.5))
  const visibility=float(1).toVar()
  If(max(max(edge.x,edge.y),edge.z).lessThan(.5),()=>{
    visibility.assign(pcf(caster,sc,.95,.00045))
  })
  return visibility
}

export function avatarShadowPass(renderer:WebGPURenderer,avatar:ReturnType<typeof createAvatar>,
                                 stationDepth:any,worldToSun:any){
  if(!map)return
  const {target,worldToAvatar}=map
  const {root:player,key,softenOcclusion}=avatar
  const scene=new T.Scene()
  scene.name='Avatar shadow'
  const projection=key.shadow
  const camera=projection.camera
  Object.assign(camera,{left:-1.25,right:1.25,bottom:-1.25,top:1.25,near:.1,far:14,
    coordinateSystem:T.WebGPUCoordinateSystem,_reversedDepth:true})
  camera.updateProjectionMatrix()
  const pass=shadow(key)
  scene.overrideMaterial=pass.getShadowMaterial()
  scene.overrideMaterial.forceSinglePass=true
  const renderCaster:NonNullable<ReturnType<WebGPURenderer['getRenderObjectFunction']>>=(...args)=>{
    const material=args[4]
    if('isOutline' in material && material.isOutline)return
    if(material.transparent && !material.depthWrite && !material.alphaTest)return
    renderer.renderObject(...args)
  }

  // The custom MToon key keeps its own exposure. Only its direct light
  // is occluded, leaving sky fill, emission and the toon palette intact.
  key.castShadow=true
  const visibility=Fn(()=>{
    const p=positionWorld.add(normalWorldGeometry.mul(.008))
    const sc=worldToSun.mul(vec4(p,1)).xyz.toVar()
    const fixed=pcf(stationDepth,sc,.75,.000013)
    return fixed.mul(mix(avatarVisibility(p),1,softenOcclusion(positionWorld,.68,.42)))
  })()
  Object.assign(projection,{shadowNode:visibility})
  const sunset=new T.Color(0xffd6af),summer=new T.Color(0xfff9ea)
  return (after:boolean)=>{
    key.target.position.copy(player.position)
    key.target.position.y+=.85
    key.position.copy(key.target.position).addScaledVector(after?summerSun:sunDir,3)
    key.target.updateMatrixWorld()
    key.updateMatrixWorld()
    key.color.copy(after?summer:sunset)
    key.intensity=1.45*(after?1:1-.92*transit.field.value.y)
    projection.updateMatrices(key)
    worldToAvatar.value.copy(projection.matrix)

    // Culling the avatar for a very close chase camera must not turn off
    // its shadow. Render only the VRM, even during a time transition.
    const visible=player.visible
    const previous=renderer.getRenderObjectFunction()
    scene.add(player)
    player.visible=true
    renderer.setRenderTarget(target)
    renderer.setRenderObjectFunction(renderCaster)
    try{
      renderer.render(scene,camera)
    }finally{
      renderer.setRenderObjectFunction(previous)
      player.visible=visible
    }
  }
}
