import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js'
import {
  read, KHR_SUPERCOMPRESSION_ZSTD, VK_FORMAT_BC5_UNORM_BLOCK,
  VK_FORMAT_BC6H_UFLOAT_BLOCK, VK_FORMAT_BC7_SRGB_BLOCK
} from 'ktx-parse'
import { decodeBCToGpuTexture } from './bcDecode'
import { forceNoBC, isMobile } from './device'

// Native desktop blocks on BC-capable GPUs; automatic WGSL GPU decode fallback
// on mobile GPUs (iOS/Android) that lack `texture-compression-bc`.
const decoder=new ZSTDDecoder()
const formats=new Map<number,T.CompressedPixelFormat>([
  [VK_FORMAT_BC5_UNORM_BLOCK,T.RED_GREEN_RGTC2_Format],
  [VK_FORMAT_BC6H_UFLOAT_BLOCK,T.RGB_BPTC_UNSIGNED_Format],
  [VK_FORMAT_BC7_SRGB_BLOCK,T.RGBA_BPTC_Format]
])

let useNativeBC=true
let gpuDevice:any=null

export function checkTextureSupport(renderer:WebGPURenderer){
  useNativeBC=!forceNoBC && renderer.hasFeature('texture-compression-bc')
  gpuDevice=(renderer.backend as unknown as {device?:unknown}).device ?? null
}

export async function readTexture(name:string):Promise<T.Texture>{
  const url=import.meta.env.BASE_URL+'textures/'+name+'.ktx2'
  const [bytes]=await Promise.all([
    fetch(url).then(r=>{if(!r.ok)throw Error('読込エラー '+url);return r.arrayBuffer()}),
    decoder.init()
  ])
  const file=read(new Uint8Array(bytes))
  const {pixelWidth:w,pixelHeight:h,vkFormat}=file
  const format=formats.get(vkFormat)
  if(!format||file.supercompressionScheme!==KHR_SUPERCOMPRESSION_ZSTD)
    throw Error('未対応のKTX2形式 '+name)
  const hdr=vkFormat===VK_FORMAT_BC6H_UFLOAT_BLOCK
  const levels=file.levels.map(({levelData,uncompressedByteLength},i)=>{
    const width=Math.max(1,w>>i),height=Math.max(1,h>>i)
    const size=16*Math.ceil(width/4)*Math.ceil(height/4)
    if(uncompressedByteLength!==size)throw Error('KTX2ブロック数エラー '+name)
    const data=decoder.decode(levelData,size)
    if(data.length!==size)throw Error('KTX2展開エラー '+name)
    return {data,width,height}
  })

  if(!useNativeBC && gpuDevice){
    const kind=vkFormat===VK_FORMAT_BC5_UNORM_BLOCK?'bc5':hdr?'bc6h':'bc7'
    const decoded=await decodeBCToGpuTexture(gpuDevice,kind,levels,isMobile || !useNativeBC)
    const map=new T.ExternalTexture(decoded.gpuTexture)
    ;(map as unknown as {image:{width:number,height:number}}).image={width:decoded.width,height:decoded.height}
    map.name=name
    map.colorSpace=hdr?T.LinearSRGBColorSpace:vkFormat===VK_FORMAT_BC7_SRGB_BLOCK?T.SRGBColorSpace:T.NoColorSpace
    map.wrapS=T.RepeatWrapping
    map.generateMipmaps=false
    map.flipY=false
    if(hdr){
      map.minFilter=T.LinearFilter
      map.magFilter=T.LinearFilter
    }else{
      map.wrapT=T.RepeatWrapping
      map.minFilter=decoded.mipLevelCount>1?T.LinearMipmapLinearFilter:T.LinearFilter
      map.magFilter=T.LinearFilter
      map.anisotropy=isMobile?4:8
    }
    const origDispose=map.dispose.bind(map)
    map.dispose=()=>{decoded.gpuTexture.destroy();origDispose()}
    return map
  }

  const map=new T.CompressedTexture(levels,w,h,format)
  map.name=name
  map.colorSpace=hdr?T.LinearSRGBColorSpace:vkFormat===VK_FORMAT_BC7_SRGB_BLOCK?T.SRGBColorSpace:T.NoColorSpace
  map.wrapS=T.RepeatWrapping
  if(hdr)map.minFilter=T.LinearFilter
  else{
    map.wrapT=T.RepeatWrapping
    map.anisotropy=8
  }
  map.needsUpdate=true
  return map
}
