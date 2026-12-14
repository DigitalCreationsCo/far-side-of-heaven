import * as T from 'three'
import {impactPrograms} from './damage.js'

// Queue a small number of programs per submission. WebGL separates the
// variants for linear offscreen targets and the final sRGB presentation.
// Wrapping the meshes for compilation avoids reparenting the live scene.
export function gatherPrograms(roots,seen=new Set()){
  const items=[]
  const visit=o=>{
    if(!o?.isMesh&&!o?.isPoints&&!o?.isLine)return
    const list=Array.isArray(o.material)?o.material:[o.material]
    for(const material of list){
      if(!material?.isMaterial)continue
      const key=material.id+'/'+Number(!!o.isInstancedMesh)+'/'+Number(!!o.instanceColor)
      if(seen.has(key))continue
      seen.add(key)
      const proxy=Object.create(o)
      proxy.material=material
      proxy.children=[]
      items.push(proxy)
    }
  }
  for(const root of roots)root?.traverse(visit)
  return items
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))

// Texture upload and program linking are the two steps that can otherwise
// stall the very first drive. No animation or frame is drawn in this stage.
export async function warmDevice(g,progress,interior=false){
  const r=g.r,trace=globalThis.__stradaBootTrace
  if(!r.compileAsync)return
  const scene=g.scene
  const [resolve,isolate,scatter,film,air]=g.optics.passes
  const seen=new Set()
  const main=[g.car,g.reflector,g.stage,g.sky,g.nature.root,g.basin.root,g.sprigs?.root,g.ivy?.root,
    g.trails?.mesh,g.leaves?.mesh,g.precipitation?.mesh]
  if(g.crashes){
    g.crashes.prepareBodies?.([g.car.data,...(g.trafficData??[])])
    g.impactPrograms??=impactPrograms([g.car,g.reflector],g.crashes)
    main.splice(2,0,...g.impactPrograms,g.crashes.root)
  }
  // Link the complete driver view early. A late cabin batch otherwise
  // leaves one heavy program running on its own at the end of startup.
  if(interior||g.cockpit?.root)main.splice(main.indexOf(g.stage),0,g.cockpit?.root)
  // Only a few of the tunnels, timing gates, waterfalls and houses are
  // visible at the first corner. Include their hidden meshes nevertheless.
  main.push(scene,g.cockpit?.sunMap?.scene)
  if(g.materials?.stream)main.push(new T.Mesh(g.sky.geometry,g.materials.stream))
  const programs=gatherPrograms([...main,resolve,isolate,scatter,air],seen)
  // Override materials for the two shadow passes.
  const rock=g.nature.sets[5]
  if(rock){
    const instance=Object.create(rock)
    instance.material=g.nature.depth;instance.children=[]
    programs.push(instance)
  }
  programs.push(new T.Mesh(g.sky.geometry,g.shadowDepth))
  const jobs=[]
  const size=5
  let row=[]
  for(const item of programs){
    // A material can be compiled with several different vertex layouts.
    if(row.length===size||row.some(o=>o.material===item.material)||
       row.length&&item.material===g.impactPrograms?.[0]?.material){
      jobs.push([row,g.mainTarget]);row=[]
    }
    row.push(item)
  }
  if(row.length)jobs.push([row,g.mainTarget])
  jobs.push([[film],null])
  const textures=new Set()
  if(g.crashes?.wear?.image)textures.add(g.crashes.wear)
  for(const name of g.preloadMaps??[]){
    const t=g.u[name]?.value
    if(t?.isTexture&&t.image&&!t.isRenderTargetTexture)textures.add(t)
  }
  for(const item of programs){
    for(const entry of Object.values(item.material.uniforms??{})){
      const t=entry?.value
      if(t?.isTexture&&t.version>0&&t.image&&!t.isRenderTargetTexture&&!t.isDepthTexture&&!t.isCubeTexture)
        textures.add(t)
    }
  }
  let done=0
  const total=textures.size+jobs.length*2
  const step=(n,stage)=>progress?.((done+=n)/total,stage)
  trace?.('ready to link',programs.length,textures.size)
  // Keep the large coachwork and impact programs in flight together
  // on drivers that report completion asynchronously. On larger CPUs
  // one additional lane can service the scenery while both are busy.
  // Each submission restores the render target before yielding.
  // Three tracks the current program by material, so a shared material
  // must be fully queried before compiling its next instance variant.
  const owner=new Set()
  const overlap=!!r.extensions?.has?.('KHR_parallel_shader_compile')
  const rows=jobs.map((_,i)=>i)
  const lanes=!overlap?1:jobs.length>9&&globalThis.navigator?.hardwareConcurrency>=8?3:2
  trace?.('pipeline',lanes)
  const compile=async()=>{
    while(rows.length){
      const j=rows.findIndex(i=>jobs[i][0].every(o=>!owner.has(o.material)))
      if(j===-1)break
      const job=rows.splice(j,1)[0]
      const [items,target]=jobs[job]
      for(const o of items)owner.add(o.material)
      const group=new T.Group()
      group.children=items
      const back=r.getRenderTarget()
      let task
      try{
        r.setRenderTarget(target)
        task=r.compileAsync(group,g.camera,scene)
      }finally{r.setRenderTarget(back)}
      trace?.('queued',job,items.map(i=>i.name||i.material.name||i.material.id).join('/'))
      await task
      trace?.('linked',job)
      // The graphics driver has linked these, but reflection on the first
      // drawn object can still force a synchronous program log query.
      // Complete it outside the simulation, especially for crash effects.
      for(const proxy of items){
        const program=r.properties?.get(proxy.material)?.currentProgram
        program?.getUniforms()
        program?.getAttributes()
      }
      for(const o of items)owner.delete(o.material)
      trace?.('queried',job)
      step(2,'Preparing the light')
      await tick()
    }
  }
  const upload=async()=>{
    for(const texture of textures){
      await tick()
      if(r.getContext().isContextLost())throw Error('WebGL context unavailable')
      r.initTexture(texture)
      trace?.('uploaded',texture.name||texture.id)
      step(1,'Preparing the light')
    }
  }
  await Promise.all([...Array.from({length:lanes},compile),upload()])
  trace?.('warmed')
}
export function loaderProgress(root,label,offline){
  const start=offline?.21:.03
  let value=start
  return (amount,stage)=>{
    const pct=start+(1-start)*Math.min(1,Math.max(0,amount))
    if(pct<value)return
    value=pct
    root.style.setProperty('--loaded',String(value))
    if(label.textContent!==stage)label.textContent=stage
  }
}
