import { CanvasTexture, CompressedTexture, Mesh, type Object3D, type Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

const uploaded=new WeakSet<Texture>()

// A microtask would continue inside the same long task. Return control to
// the browser between CPU batches so input and the loading sign can update.
export function yieldPage() {
  return new Promise<void>(resolve=>setTimeout(resolve,0))
}

// Upload the generated signs, posters and foliage while shaders compile. Large
// canvas transfers between draw calls would stall the next pipeline compile.
export async function uploadCanvases(renderer:WebGPURenderer,root:Object3D) {
  const maps=new Set<Texture>()
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    const map=o.material.map
    if(map instanceof CanvasTexture || map instanceof CompressedTexture)maps.add(map)
  })
  let pixels=0
  for(const map of maps){
    if(uploaded.has(map))continue
    uploaded.add(map)
    renderer.initTexture(map)
    const img=map.image as {width?:number,height?:number}|undefined
    const w=img?.width??map.mipmaps?.[0]?.width??0
    const h=img?.height??map.mipmaps?.[0]?.height??0
    pixels+=w*h
    if(pixels>=4*1024*1024){
      pixels=0
      await yieldPage()
    }
  }
  await gpuReady(renderer)
}

// Don't queue another whole scene behind outstanding GPU work. Wait for
// submitted GPU work without forcing a synchronous readback.
export async function gpuReady(renderer:WebGPURenderer) {
  const backend=renderer.backend as unknown as {device?:{queue?:{onSubmittedWorkDone:()=>Promise<void>}}}
  if(backend.device?.queue) await backend.device.queue.onSubmittedWorkDone()
}
