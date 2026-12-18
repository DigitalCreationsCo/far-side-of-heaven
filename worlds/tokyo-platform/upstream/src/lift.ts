import * as T from 'three'
import { NodeMaterial } from 'three/webgpu'
import {
  Fn, If, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix,
  clamp, cos, distance, dot, exp, float, frontFacing, instanceIndex, length, mat2,
  max, mix, normalize, positionGeometry, pow, select, sin, smoothstep, texture, uv,
  varyingProperty, vec2, vec3, vec4, viewportSize
} from 'three/tsl'
import { random } from './parts'
import { collapse, transit } from './transit'

// These impossible return tickets are only visible between the two wave fronts.
function print() {
  const sheet=document.createElement('canvas')
  sheet.width=640
  sheet.height=320
  const c=sheet.getContext('2d')!
  c.fillStyle='#e7e7d7'
  c.fillRect(0,0,640,320)
  c.strokeStyle='#73969c4d'
  for(let i=-10;i<=20;i++){
    for(let j=0;j<25;j++){
      c.beginPath()
      c.ellipse(i*46+Math.sin(j*.23)*45,j*14,26,14,.68,0,Math.PI*2)
      c.stroke()
    }
  }
  c.fillStyle='#bb5839'
  c.fillRect(0,0,640,27)
  c.fillStyle='#23222b'
  c.font='bold 41px "Yu Gothic", sans-serif'
  c.fillText('乗 車 券',30,80)
  c.font='bold 55px "Yu Gothic", sans-serif'
  c.fillText('高円寺　→　高円寺',30,164)
  c.font='28px monospace'
  c.fillText('当日限り有効　　下車前途無効',30,226)
  c.fillText('17:24:46     0427－00　 高円寺駅発行',30,286)
  c.beginPath()
  c.arc(544,79,32,0,Math.PI*2)
  c.lineWidth=5
  c.strokeStyle=c.fillStyle='#b63e27'
  c.stroke()
  c.fillText('済',530,88)
  const texture=new T.CanvasTexture(sheet)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

function tickets() {
  const plane=new T.PlaneGeometry(1,.5,10,2)
  const geometry=new T.InstancedBufferGeometry()
  geometry.index=plane.index
  geometry.attributes=plane.attributes
  const rng=random(172446)
  const count=216
  const a=new Float32Array(count*4)
  for(let i=0;i<count;i++){
    const x=(i%2?1:-1)*(1.39+1.83*rng())
    const z=i*.5-52.5+rng()
    a.set([x,z,rng(),rng()],i*4)
  }
  a.set([2.38,9.46,.78,.95],0)
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(a,4))
  geometry.instanceCount=count
  const pass=print()
  const vTicketUV=varyingProperty('vec2','vTicketUV')
  const vLighting=varyingProperty('vec3','vTicketLighting')
  const rot=(a:any)=>{
    const s=sin(a),c=cos(a)
    return mat2(c,s,s.negate(),c)
  }
  const mat=new NodeMaterial()
  mat.side=T.DoubleSide
  mat.fog=false
  mat.vertexNode=Fn(()=>{
    const seed=attribute('seed','vec4')
    const tr=transit.field
    const lag=clamp(seed.y.sub(tr.w).mul(.021),-.5,.64)
    const t=tr.x.sub(.86).sub(lag.mul(.48)).sub(seed.w.mul(2.16))
    const rise=smoothstep(0,float(1.83).add(seed.z.mul(1.7)),t)
    const fall=max(0,tr.x.sub(collapse).add(lag.mul(.37)).add(seed.z.mul(.28)))
    const phase=seed.z.mul(161).add(t.mul(float(.45).add(seed.w.mul(.8))))
    const height=rise.mul(float(.36).add(seed.z.mul(2.29)).add(sin(phase).mul(.175)))
    const lift=max(0,height.sub(fall.mul(fall).mul(2.98))).toVar()
    const free=rise.mul(smoothstep(0,.96,fall).oneMinus())
    const center=vec3(
      seed.x.add(free.mul(sin(phase).mul(.22).add(cos(phase.mul(1.87)).mul(.13)))),
      lift.add(.013),
      seed.y.add(free.mul(cos(phase).mul(.54).sub(t.mul(.275))))
    ).toVar()
    // One ticket pauses on an updraft in the opening aisle. Its path
    // stays in world space if the viewer walks past it.
    const drift=tr.x.sub(5.12)
    If(instanceIndex.equal(0),()=>{
      center.x.assign(seed.x.add(sin(drift.mul(1.08)).mul(.286)))
      center.y.assign(float(.014).add(max(0,float(1.49).add(sin(drift.mul(.67)).mul(.45)).mul(smoothstep(0,1.46,t)).sub(fall.mul(fall).mul(2.98)))))
      center.z.assign(seed.y.sub(drift.mul(.117)).sub(max(0,drift.sub(.97)).mul(.43)))
      lift.assign(center.y.sub(.014))
    })
    const fade=smoothstep(0,.53,t).mul(smoothstep(.24,1.16,fall).oneMinus())
      .mul(smoothstep(.25,.69,distance(cameraPosition,center)))
    // Cylindrical bending across the long edge, with a light torsion
    // through the paper as it turns. Flatten on contact with the deck.
    const loose=smoothstep(0,.15,lift)
    const curve=loose.mul(sin(phase.mul(3)).mul(.34).add(.21))
    const p=vec3(
      positionGeometry.x,
      positionGeometry.y,
      curve.mul(positionGeometry.x).mul(positionGeometry.x).add(positionGeometry.x.mul(positionGeometry.y).mul(loose).mul(.078))
    ).toVar()
    const n=vec3(
      curve.mul(positionGeometry.x).mul(-2),
      positionGeometry.x.mul(loose).mul(-.078),
      1
    ).toVar()
    const spin=rot(phase.mul(3).add(seed.w.mul(7))).toVar()
    const roll=rot(float(-1.57).add(loose.mul(float(1.37).add(sin(phase.mul(1.81)).mul(1.23))))).toVar()
    const yaw=rot(phase.add(seed.z.mul(32))).toVar()
    If(instanceIndex.equal(0),()=>{
      spin.assign(rot(float(.26).add(drift.mul(.55))))
      roll.assign(rot(float(-1.57).add(loose.mul(float(1.42).add(sin(drift.mul(3.7)).mul(.29))))))
      yaw.assign(rot(float(.15).add(drift.mul(.53)).add(max(0,drift.sub(.85)).mul(1.47))))
    })
    p.xy.assign(spin.mul(p.xy)); n.xy.assign(spin.mul(n.xy))
    p.yz.assign(roll.mul(p.yz)); n.yz.assign(roll.mul(n.yz))
    p.xz.assign(yaw.mul(p.xz)); n.xz.assign(yaw.mul(n.xz))
    const world=center.add(p.mul(float(.103).add(seed.w.mul(.088))).mul(fade))
    const sun=normalize(vec3(.55,.29,-.8))
    const warm=pow(abs(dot(normalize(n),sun)),2)
    vLighting.assign(vec3(.145,.287,.364).add(vec3(1.41,.51,.109).mul(warm).mul(tr.z)).mul(mix(.4,1,loose)))
    vTicketUV.assign(uv())
    return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world,1)))
  })()
  mat.fragmentNode=Fn(()=>{
    const rawInk=texture(pass,vTicketUV).rgb
    const backInk=vec3(.26,.29,.3).mul(float(.59).add(rawInk.mul(.4)))
    const ink=select(frontFacing,rawInk,backInk)
    return vec4(ink.mul(vLighting),1)
  })()
  return new T.Mesh(geometry,mat)
}

function embers() {
  const count=12000
  const rng=random(516)
  const dots=new Float32Array(count*3)
  for(let i=0;i<count;i++) dots.set([rng()*21-10.5,rng(),rng()*122-59],i*3)
  const plane=new T.PlaneGeometry(1,1)
  const geo=new T.InstancedBufferGeometry()
  geo.index=plane.index
  geo.attributes={position:plane.attributes.position,uv:plane.attributes.uv}
  geo.setAttribute('origin',new T.InstancedBufferAttribute(dots,3))
  geo.instanceCount=count

  const vBright=varyingProperty('float','vEmberBright')
  const vSlant=varyingProperty('float','vEmberSlant')
  const mat=new NodeMaterial()
  mat.transparent=true
  mat.blending=T.AdditiveBlending
  mat.depthWrite=false
  mat.fog=false
  mat.vertexNode=Fn(()=>{
    const origin=attribute('origin','vec3')
    const tr=transit.field
    const sec=tr.x
    const id=float(instanceIndex)
    const phase=id.mul(2.413)
    const air=smoothstep(3.9,4.6,abs(origin.x))
    const age=sec.sub(.78).sub(origin.y.mul(3.42))
    const v=clamp(age.mul(.19),0,1)
    const rush=smoothstep(10.93,12.93,sec)
    const k=v.mul(v).mul(float(3).sub(v.mul(2))).add(rush)
    const y=origin.y.mul(float(3.6).add(air.mul(15))).mul(k)
    const p=vec3(origin.x,y,origin.z).add(k.mul(vec3(
      sin(phase.add(age)).mul(.43).add(rush.mul(2.1)),
      cos(phase.add(age.mul(.81))).mul(.26),
      sin(phase.add(age.mul(.65))).mul(.53).sub(sec.mul(.232)).sub(rush.mul(4))
    )))
    const d=distance(p,cameraPosition)
    const rhythm=float(.61).add(sin(id.mul(.98).add(sec.mul(1.22))).mul(.39))
    const b0=tr.y.mul(smoothstep(6,23,d).oneMinus()).mul(smoothstep(.21,1,d)).mul(smoothstep(.02,.49,y))
    vBright.assign(b0.mul(rhythm).mul(rhythm).mul(float(1.14).add(origin.y.mul(5.2))))
    vSlant.assign(float(1).sub(rush.mul(.79)))
    const pointSize=clamp(origin.y.mul(37).add(7).div(max(d,.2)),3.1,26)
    const clip=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p,1)))
    const offset=positionGeometry.xy.mul(pointSize).mul(2).div(viewportSize).mul(clip.w)
    return vec4(clip.xy.add(offset),clip.z,clip.w)
  })()
  mat.fragmentNode=Fn(()=>{
    const p=uv().sub(.5)
    const r=length(p)
    const a=length(p.mul(vec2(1,vSlant)))
    const core=smoothstep(.011,.129,a).oneMinus()
    const spark=vec3(1,.283,.038).mul(exp(r.mul(-8)).mul(.24).add(core.mul(2.3)))
    return vec4(spark,vBright.mul(smoothstep(.33,.5,r).oneMinus()))
  })()
  return new T.Mesh(geo,mat)
}

export function suspendedDebris(scene:T.Scene) {
  const group=new T.Group()
  for(const o of [tickets(),embers()]){
    o.frustumCulled=false
    group.add(o)
  }
  scene.add(group)
  return ()=>group.visible=transit.seconds>.46 && transit.seconds<collapse+1.44
}
