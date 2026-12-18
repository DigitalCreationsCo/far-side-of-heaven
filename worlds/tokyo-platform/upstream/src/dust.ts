import * as T from 'three'
import { NodeMaterial } from 'three/webgpu'
import {
  Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp,
  cos, dot, float, instanceIndex, length, max, normalize, positionGeometry, pow,
  sin, smoothstep, texture, uniform, uv, varyingProperty, vec2, vec3, vec4, viewportSize
} from 'three/tsl'
import { random } from './parts'

// Only a few of the airborne specks between the viewer and the sun
// catch the light. The same occluders shadow surfaces and particles.
export function dust(scene:T.Scene,sun:T.DirectionalLight){
  const rand=random(4338)
  const count=2300
  const points=new Float32Array(count*3)
  for(let i=0;i<count;i++) {
    points.set([rand()*9-4.5,rand()*3.4+.13,rand()*108-54],i*3)
  }
  const plane=new T.PlaneGeometry(1,1)
  const geometry=new T.InstancedBufferGeometry()
  geometry.index=plane.index
  geometry.attributes={position:plane.attributes.position,uv:plane.attributes.uv}
  geometry.setAttribute('origin',new T.InstancedBufferAttribute(points,3))
  geometry.instanceCount=count

  const seconds=uniform(0)
  const sunDir=uniform(sun.position.clone().normalize())
  const worldToSun=uniform(sun.shadow.matrix)
  const sunDepth=sun.shadow.map!.depthTexture!
  const vShadowUV=varyingProperty('vec3','vDustShadowUV')
  const vLight=varyingProperty('float','vDustLight')

  const material=new NodeMaterial()
  material.transparent=true
  material.depthWrite=false
  material.blending=T.AdditiveBlending
  material.fog=false
  material.vertexNode=Fn(()=>{
    const origin=attribute('origin','vec3')
    const id=float(instanceIndex)
    const t=seconds.mul(.45).add(id.mul(2.684))
    const p=origin.add(vec3(cos(t).mul(.22),sin(t.mul(1.5)).mul(.092),sin(t.mul(.57)).mul(.46)))
    const v=p.sub(cameraPosition)
    const d=length(v)
    const sc=worldToSun.mul(vec4(p,1)).xyz
    vShadowUV.assign(vec3(sc.x,sc.y.oneMinus(),sc.z))
    const phase=float(.031).add(pow(max(0,dot(normalize(v),sunDir)),9).mul(.65))
    vLight.assign(phase.mul(smoothstep(3,10,d).oneMinus()).mul(smoothstep(.15,1.15,d)).mul(float(.7).add(sin(t.mul(5)).mul(.3))))
    const pointSize=clamp(float(3.6).div(max(.15,d)),1.3,6)
    const clip=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p,1)))
    const offset=positionGeometry.xy.mul(pointSize).mul(2).div(viewportSize).mul(clip.w)
    return vec4(clip.xy.add(offset),clip.z,clip.w)
  })()
  material.fragmentNode=Fn(()=>{
    const glow=smoothstep(0,.5,length(uv().sub(.5))).oneMinus()
    const lit:any=texture(sunDepth,vShadowUV.xy).compare(vShadowUV.z)
    const alpha:any=glow.mul(vLight).mul(lit)
    return vec4(1,.821,.59,alpha)
  })()
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  scene.add(mesh)
  return (t:number)=>{seconds.value=t}
}
