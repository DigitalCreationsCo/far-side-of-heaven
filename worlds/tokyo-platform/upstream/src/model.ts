import * as T from 'three'
import { buildCanopy, opposite } from './canopy'
import { buildDeck } from './deck'
import { buildStation } from './station'
import { buildRails } from './rails'
import { buildCity } from './city'
import { batchScene } from './batch'
import { afterCity } from './afterCity'
import { afterStation } from './afterStation'
import { afterRails } from './afterRails'
import { damageRoof } from './roofDecay'
import { reclaim } from './overgrowth'
import { yieldPage } from './startup'

export async function buildModel() {
  const raw=new T.Group()
  const local=opposite(raw)
  await yieldPage()
  buildDeck(raw)
  buildCanopy(raw)
  await yieldPage()
  buildRails(raw)
  await yieldPage()
  await buildCity(raw)
  await buildStation(raw,local)
  return raw
}

// Freeze the present geometry first. The ruined version can then break and
// reposition whole assemblies while retaining exactly the same walking space.
export async function futureModel(raw:T.Group) {
  damageRoof(raw)
  afterStation(raw)
  await yieldPage()
  afterRails(raw)
  await yieldPage()
  afterCity(raw)
  await yieldPage()
  await reclaim(raw)
  await yieldPage()
  const materials=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>()
  raw.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const source=o.material
    if(!materials.has(source)) {
      const m=source.clone()
      if(!m.userData.organic) {
        if(source.emissiveIntensity>1.8 && source.emissiveMap) m.color.multiplyScalar(.038)
        if(source.emissiveIntensity>1 && !source.map) m.color.setHex(0x8e8b79)
        m.emissiveIntensity=0
        m.emissiveMap=null
      }
      materials.set(source,m)
    }
    o.material=materials.get(source)!
  })
  return batchScene(raw)
}
