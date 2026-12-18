import * as T from 'three'
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu'
import { buildModel, futureModel } from './model'
import { batchScene, setMaxAtlasSize } from './batch'
import { isMobile } from './device'
import { sectionStation } from './visibility'
import { ageMaps, breeze } from './patina'
import { stationUI, StartupError } from './ui'
import { illuminate } from './illumination'
import { trainSpeed } from './daylight'
import { checkTextureSupport, readTexture } from './ktx'
import { loadSurfaces, scuffMap, setScuffMap } from './surface'
import { compressCanvases, prewarmCompression, releaseCompression, releaseUploadedCpuMemory } from './compress'
import { perfMonitor } from './perf'
import { lightMaterials, loadProbes } from './materials'
import { optics } from './optics'
import { walker } from './walk'
import { passingTrain } from './train'
import { dust } from './dust'
import { windfall } from './windfall'
import { pondPlants } from './pond'
import { riverGrass } from './rivergrass'
import { shoals } from './fish'
import { transit } from './transit'
import { suspendedDebris } from './lift'
import { yieldPage } from './startup'

const params=new URLSearchParams(location.search)
const startInFuture=params.get('year')==='2126'
const showPerf=params.get('perf')==='1'
const ui=stationUI(startInFuture)

async function boot() {
  const canvas=document.querySelector('canvas')!
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(61,innerWidth/innerHeight,.045,420)
  camera.coordinateSystem=T.WebGPUCoordinateSystem
  ;(camera as unknown as {_reversedDepth:boolean})._reversedDepth=true
  let renderer:WebGPURenderer
  try {
    renderer=new WebGPURenderer({canvas,powerPreference:'high-performance',reversedDepthBuffer:true,trackTimestamp:true})
    await renderer.init()
  } catch(error) {
    throw new StartupError('webgpu', '', error)
  }
  if(!(renderer.backend as {isWebGPUBackend?:boolean}).isWebGPUBackend)throw new StartupError('webgpu')
  // Post-processing film/crossing passes perform display sRGB encoding and
  // sRGB-space grain themselves, so write directly to the swapchain.
  renderer.outputColorSpace=T.LinearSRGBColorSpace
  // A lost WebGPU device can leave pending startup work unanswered.
  let lost=false
  const onLost=()=>{
    lost=true
    ui.fail(new StartupError('lost'))
  }
  renderer.onDeviceLost=onLost
  checkTextureSupport(renderer)
  // Keep the VRM loader, model and tracking code out of mobile startup.
  const avatar=isMobile?undefined:(await import('./avatar')).createAvatar()
  const maxTexDim=(renderer.backend as unknown as {device?:{limits?:{maxTextureDimension2D?:number}}}).device?.limits?.maxTextureDimension2D??4096
  setMaxAtlasSize(isMobile?Math.min(4096,maxTexDim):maxTexDim)
  const compressionReady=prewarmCompression(renderer)
  ui.progress(2)
  let loaded=0
  function loadedAsset<A extends T.Texture>(asset:A){
    loaded++
    ui.progress(2+2*loaded)
    return asset
  }
  const texture=(name:string)=>readTexture(name).then(loadedAsset)
  const [sky,summer,probes,afterlight,weather]=await Promise.all([
    texture('sunrise'),texture('summer'),loadProbes().then(loadedAsset),loadProbes(true).then(loadedAsset),
    ageMaps(loadSurfaces(texture))
  ])
  ui.progress(39)
  await yieldPage()
  const raw=await buildModel()
  ui.progress(45)
  await yieldPage()
  const model=await batchScene(raw)
  ui.progress(48)
  await yieldPage()
  const ruins=await futureModel(raw)
  ui.progress(55)
  await yieldPage()
  pondPlants(ruins)
  await yieldPage()
  await riverGrass(ruins)
  const fish=shoals(ruins)
  fish(0)
  const leaves=windfall(ruins)
  leaves(0)
  await compressionReady
  const scuffs=scuffMap()
  await compressCanvases(
    [model,ruins],
    scuffs instanceof T.CanvasTexture
      ? [{texture:scuffs,hint:'singleChannel',colorSpace:'linear',apply:setScuffMap}]
      : []
  )
  await yieldPage()
  lightMaterials(model,probes)
  lightMaterials(ruins,afterlight,false,weather)
  scene.add(model)
  const later=new T.Scene()
  later.add(ruins)
  ui.progress(58)
  await yieldPage()
  const filter=new PMREMGenerator(renderer)
  const sun=await illuminate(scene,renderer,sky,await sectionStation(model),filter,i=>ui.progress(62+4*i))
  ui.progress(72)
  await yieldPage()
  const futureSun=await illuminate(later,renderer,summer,await sectionStation(ruins),filter,i=>ui.progress(76+4*i),true)
  filter.dispose()
  ui.progress(86)
  await yieldPage()
  const train=await passingTrain(scene,probes)
  await releaseCompression()
  const particles=dust(scene,sun)
  const pollen=dust(later,futureSun)
  const lift=suspendedDebris(scene)
  ui.progress(88)
  await yieldPage()
  await avatar?.ready
  const film=optics(renderer,camera,{scene,sun},{scene:later,sun:futureSun},weather,avatar)
  const perf=perfMonitor(renderer,showPerf,layout)
  ui.bindPerf(()=>perf.toggle())
  document.getElementById('toggleStats')!.onclick=()=>ui.togglePerf()
  ui.syncPerf(showPerf)
  const walk=walker(canvas,camera,ui,avatar)
  if(startInFuture){
    transit.travel()
    transit.age.value=1
  }
  function layout() {
    const vw=window.visualViewport?.width??innerWidth
    const vh=window.visualViewport?.height??innerHeight
    camera.aspect=vw/vh
    camera.fov=camera.aspect<1
      ? T.MathUtils.clamp(68+(1-camera.aspect)*28,67,84)
      : T.MathUtils.clamp(68-(camera.aspect-1)*9,52,67)
    camera.updateProjectionMatrix()
    const auto=Math.min(isMobile?1.35:1.6,devicePixelRatio,Math.sqrt((isMobile?1250000:3500000)/(vw*vh)))
    const scale=(!isMobile && perf.pixelRatio) || auto
    film.resize(vw,vh,Math.min(scale,maxTexDim/Math.max(vw,vh)))
  }
  const width=innerWidth,height=innerHeight,dpr=devicePixelRatio
  layout()
  // Compile both sets of shaders and allocate the transition targets before
  // the first crossing, while the loading sign still covers the canvas.
  walk.update(0,0)
  ui.progress(90)
  await film.prepare(i=>ui.progress(91+2*i))
  // Keep the skinned model's CPU attributes intact.
  avatar?.root.removeFromParent()
  releaseUploadedCpuMemory(
    renderer,
    [scene,later],
    [sky,summer,probes,afterlight,weather.erosion,weather.bank,weather.waves]
  )
  renderer.onDeviceLost=()=>{}
  if(lost)return
  if(width!==innerWidth||height!==innerHeight||dpr!==devicePixelRatio)layout()
  window.addEventListener('resize',layout)
  window.visualViewport?.addEventListener('resize',layout)
  let prev=performance.now(),elapsed=0,dustTime=0
  function frame(now:number) {
    const dt=Math.max(0,Math.min((now-prev)*.001,.072))
    prev=now
    if(document.hidden) {
      requestAnimationFrame(frame)
      return
    }
    elapsed+=dt
    transit.advance(dt,walk.z,walk.streaming)
    breeze.value=elapsed
    ui.display(elapsed,transit.age.value,transit.future)
    dustTime+=dt*(transit.running?transit.velocity.value/trainSpeed:1)
    if(transit.age.value<1){
      train(transit.railSeconds)
      lift()
      particles(dustTime)
    }
    if(transit.age.value>0){
      pollen(elapsed)
      leaves(elapsed)
      fish(elapsed)
    }
    const speed=walk.update(dt,elapsed)
    perf.setFuture(transit.age.value>=.5)
    perf.begin(now)
    film.draw(elapsed,speed)
    perf.end(now)
    requestAnimationFrame(frame)
  }
  frame(prev)
  ui.progress(100)
  ui.ready()
}
boot().catch(error=>{
  void releaseCompression()
  console.error(error)
  ui.fail(error)
})
