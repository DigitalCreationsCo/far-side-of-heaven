import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Fn, distance, lights, mix, smoothstep, uniform, vec4 } from 'three/tsl'
import { MToonMaterialLoaderPlugin, VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { MToonNodeMaterial } from '@pixiv/three-vrm/nodes'
import { transit } from './transit'
import { gait } from './gait'
import type { StepCycle } from './steps'
import { puppet, type StreamPose } from './puppet'
import { webcam } from './webcam'

const sample='AvatarSample_L.vrm'

async function parse(data:ArrayBuffer){
  // A dropped VRM is self-contained. Don't resolve external glTF resources.
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/i.test(url))throw new Error('Expected embedded VRM resources')
    return url
  })
  const loader=new GLTFLoader(manager)
  loader.register(parser=>new VRMLoaderPlugin(parser,{
    mtoonMaterialPlugin:new MToonMaterialLoaderPlugin(parser,{materialType:MToonNodeMaterial})
  }))
  const gltf=await loader.parseAsync(data,'')
  const vrm:VRM|undefined=gltf.userData.vrm
  try{
    if(!vrm)throw new Error('Missing VRM extension')
    VRMUtils.rotateVRM0(vrm)
    vrm.scene.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(vrm.scene,true)
    const height=bounds.max.y-bounds.min.y
    if(!(height>0 && Number.isFinite(height)))throw new Error('Invalid avatar bounds')
    const scale=1.69/height
    vrm.scene.scale.setScalar(scale)
    vrm.scene.position.y=.012-bounds.min.y*scale
    vrm.scene.traverse(o=>{
      if(o instanceof T.Mesh){
        o.frustumCulled=false
        o.receiveShadow=true
      }
    })
    const head=vrm.humanoid.getNormalizedBoneNode('head')!
    const neck=vrm.humanoid.getNormalizedBoneNode('neck')
    const left=vrm.humanoid.getNormalizedBoneNode('leftEye')
    const right=vrm.humanoid.getNormalizedBoneNode('rightEye')
    // Normalized eye pivots can sit well behind the eye surface. Keep the
    // focus in front of the head pivot, including on rigs without eye bones.
    const front=vrm.meta.metaVersion==='0'?-1:1
    const eyes=new T.Vector3(0,.055/scale,0)
    if(left && right)eyes.lerpVectors(left.position,right.position,.5)
    eyes.z=front*Math.max(.065/scale,front*eyes.z)
    const throat=new T.Vector3(0,.016,front*.028).divideScalar(scale)
    return {vrm,pose:gait(vrm),perform:puppet(vrm,eyes),head,eyes,neck,throat}
  }catch(error){
    VRMUtils.deepDispose(gltf.scene)
    throw error
  }
}

export function createAvatar(){
  const root=new T.Group()
  const eyeCenter=uniform(new T.Vector3(0,-100,0))
  const neckCenter=uniform(new T.Vector3(0,-100,0))
  const headCenter=uniform(new T.Vector3(0,-100,0))
  const previousHead=new T.Matrix4()
  const toPreviousHead=uniform(new T.Matrix4())
  // The face moves nearly rigidly with the head bone. Reproject that
  // region with its actual transform, feathering towards the collar.
  const previousPosition=Fn(([world]:[any])=>{
    const head=smoothstep(.145,.235,distance(world,headCenter)).oneMinus()
    return mix(world,toPreviousHead.mul(vec4(world,1)).xyz,head)
  })
  // Keep some contact under the chin without stacking full AO and
  // self-shadow on the narrow strip of skin between jaw and collar.
  const softenOcclusion=(world:any,eyes:number,neck:number)=>{
    const fringe=smoothstep(.055,.145,distance(world,eyeCenter)).oneMinus()
    const throat=smoothstep(.052,.089,distance(world,neckCenter)).oneMinus()
    return fringe.mul(eyes).max(throat.mul(neck))
  }
  // MToon uses the full key intensity even on surfaces facing away from it.
  const key=new T.DirectionalLight()
  const fill=new T.HemisphereLight(0xdbe9ff,0xe6cbb5)
  fill.updateMatrixWorld()
  const lighting=lights([key,fill])
  let current:Awaited<ReturnType<typeof parse>>|undefined
  let reset=true,request=0
  const status=document.getElementById('avatarStatus')!
  let timeout=0
  const ja=()=>document.documentElement.lang==='ja'
  function message(text:string,ms=0){
    clearTimeout(timeout)
    status.textContent=text
    if(ms)timeout=window.setTimeout(()=>{status.textContent=''},ms)
  }

  async function load(file?:File){
    const id=++request
    if(file)message(ja()?'VRM を読み込み中…':'Loading VRM…')
    try{
      const data=file?await file.arrayBuffer():await fetch(import.meta.env.BASE_URL+sample).then(r=>{
        if(!r.ok)throw new Error(r.statusText)
        return r.arrayBuffer()
      })
      if(id!==request)return
      const next=await parse(data)
      if(id!==request){
        VRMUtils.deepDispose(next.vrm.scene)
        return
      }
      for(const m of next.vrm.materials??[]){
        if(m instanceof MToonNodeMaterial)m.lightsNode=lighting
      }
      if(current){
        current.vrm.scene.removeFromParent()
        VRMUtils.deepDispose(current.vrm.scene)
      }
      current=next
      root.add(next.vrm.scene)
      reset=true
      if(file)message(file.name,2400)
    }catch(error){
      if(id!==request)return
      console.warn('VRM load failed',error)
      message(ja()?'読み込めませんでした。別の VRM をドロップしてください。':'Could not load avatar. Drop another VRM file.',file?5000:0)
    }
  }

  const ready=load()
  window.addEventListener('dragover',e=>{
    if(!e.dataTransfer?.types.includes('Files'))return
    e.preventDefault()
    e.dataTransfer.dropEffect='copy'
    document.body.classList.add('dropping')
  })
  window.addEventListener('dragleave',e=>{
    if(!e.relatedTarget)document.body.classList.remove('dropping')
  })
  window.addEventListener('drop',e=>{
    e.preventDefault()
    document.body.classList.remove('dropping')
    const file=e.dataTransfer?.files[0]
    if(!file || !/\.vrm$/i.test(file.name)){
      message(ja()?'.vrm ファイルをドロップしてください。':'Drop a .vrm file.',3500)
      return
    }
    void ready.then(()=>load(file))
  })

  return {
    root,ready,key,softenOcclusion,previousPosition,opacity:1,cam:webcam(),
    restart(){reset=true},
    update(dt:number,t:number,steps:StepCycle,crouch:number,stream?:StreamPose){
      root.visible=!!current && this.opacity>0
      if(!current)return
      const {vrm,pose}=current
      const age=transit.age.value
      const dark=transit.field.value.y*(1-age)
      fill.intensity=1.15*(1-.73*dark)
      pose(t,steps,crouch,root,stream?.blend)
      current.perform(stream,dt,steps.weight)
      if(reset){
        vrm.humanoid.update()
        root.updateMatrixWorld(true)
        vrm.springBoneManager?.reset()
      }
      vrm.update(dt)
      current.head.localToWorld(eyeCenter.value.copy(current.eyes))
      if(current.neck)current.neck.localToWorld(neckCenter.value.copy(current.throat))
      else neckCenter.value.set(0,-100,0)
      const matrix=current.head.matrixWorld
      headCenter.value.setFromMatrixPosition(matrix).lerp(eyeCenter.value,.4)
      if(reset)toPreviousHead.value.identity()
      else toPreviousHead.value.copy(matrix).invert().premultiply(previousHead)
      previousHead.copy(matrix)
      reset=false
    }
  }
}
