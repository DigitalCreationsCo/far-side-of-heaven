// Orthogonal slopes, stored separately for gravity waves and short chop.
// A mip hierarchy filters displacements that are smaller than a pixel.
import * as T from 'three'
import {binary} from './asset.js'

export function parseOnda(data){
  if(data.byteLength<8)throw Error('Missing wind spectrum')
  const h=new DataView(data)
  const n=h.getUint16(4,true)
  if(h.getUint32(0)!==0x4f4e4431||n!==512||n!==h.getUint16(6,true)||n*n*4+8!==data.byteLength)
    throw Error('Invalid wind spectrum')
  const t=new T.DataTexture(new Uint8Array(data,8),n,n)
  t.name='Onda / wind spectrum'
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.anisotropy=4
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}
export async function ondaData(){
  const resource=await binary('./surface/onda.bin')
  if(!resource.ok)throw Error('Missing wind spectrum')
  return parseOnda(await resource.arrayBuffer())
}
