import {DentSolver,wearPixels,prepareDentSource} from './damage-core.js'
import {measureParts} from './damage-components.js'
import {lensFaces} from './damage-lenses.js'
import {nearestVertices} from './crash-skin.js'

// The main thread owns the GPU buffers. A worker retains one independent
// mutable copy of each damaged shell and transfers only completed snapshots.
export function connectDamageWorker(port){
  const models=new Map()
  const sources=new Map()
  port.onmessage=({data})=>{
    const {id,source,frame,prepare,modelKey}=data
    // Messages from one port are FIFO. The following activation can use
    // the key immediately, even while the main thread awaits these tables.
    if(prepare){
      prepareDentSource(source)
      sources.set(prepare,source)
      const skin=nearestVertices(source.rest)
      const components=measureParts(source)
      const lenses=lensFaces(source)
      const buffers=components.filter(Boolean).map(part=>part.triangles.buffer)
      port.postMessage({prepared:prepare,components,skin,lenses},[skin.buffer,lenses.buffer,...buffers])
      return
    }
    if(modelKey){
      const base=sources.get(modelKey)
      if(!base){port.postMessage({missing:modelKey});return}
      models.set(id,new DentSolver(base))
      return
    }
    if(source){
      models.set(id,new DentSolver(source))
      if(data.survey){
        const components=measureParts(source)
        const buffers=components.filter(Boolean).map(part=>part.triangles.buffer)
        port.postMessage({id,components},buffers)
      }
      return
    }
    if(!frame){models.delete(id);return}
    const model=models.get(id)
    if(!model||!model.strike(frame)){
      port.postMessage({id,ticket:frame.ticket})
      return
    }
    const position=model.position.slice()
    const normal=model.normal.slice()
    const crease=model.crease.slice()
    const ranges=model.takeUploadRanges()
    port.postMessage({id,ticket:frame.ticket,position,normal,crease,ranges},[position.buffer,normal.buffer,crease.buffer])
  }
  const pixels=wearPixels()
  port.postMessage({pixels},[pixels.buffer])
}
