import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import {
  generateGpuMipChain, selectFormat,
  type EncoderConstructor, type TextureHint
} from 'gputex/three'
import { yieldPage } from './startup'

type MaterialSlot = 'map' | 'emissiveMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap' | 'alphaMap'
const SLOTS: readonly MaterialSlot[] = ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap']
const CHAIN_ALIGN = 256
const PARAMS_SIZE = 20

const REPACK_WGSL = /* wgsl */ `
struct RepackParams {
  srcBase: u32,
  dstBase: u32,
  srcStride: u32,
  dstStride: u32,
  rows: u32,
};
@group(0) @binding(0) var<storage, read> src: array<vec2<u32>>;
@group(0) @binding(1) var<storage, read_write> dst: array<vec2<u32>>;
@group(0) @binding(2) var<uniform> p: RepackParams;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= p.srcStride || gid.y >= p.rows) { return; }
  dst[p.dstBase + gid.y * p.dstStride + gid.x] = src[p.srcBase + gid.y * p.srcStride + gid.x];
}
`

export type ExtraCanvasTarget = {
  texture: T.CanvasTexture
  hint: TextureHint
  colorSpace: 'srgb' | 'linear'
  apply: (texture: T.Texture) => void
}

type Pending = {
  texture: T.CanvasTexture
  refs: { material: T.MeshStandardMaterial, slot: MaterialSlot }[]
  appliers: ((texture: T.Texture) => void)[]
  needsAlpha: boolean
  explicitHint?: TextureHint
  explicitColorSpace?: 'srgb' | 'linear'
}

type ChainGeom = {
  width: number
  height: number
  paddedWidth: number
  paddedHeight: number
  blocksX: number
  blocksY: number
  byteLen: number
  dstOffset: number
}

type EncoderInternal = {
  label: string
  bytesPerBlock: number
  workgroupSize: readonly [number, number, number]
  supportsSrgb: boolean
  supportsSampling: boolean
  gpuTextureFormat: (opts: { colorSpace?: 'srgb' | 'linear' }) => string
  ready: () => Promise<void>
  destroy: () => void
  _pipelineFor: (opaque: boolean) => Promise<{ pipeline: any, usesSampler: boolean }>
  _prepPipelineReady: Promise<any> | null
  _chainGeometry: (dims: { width: number, height: number }[]) => {
    geoms: ChainGeom[]
    byteSpan: number
    bands: { y0: number, rows: number }[]
  }
  _createChainParams: (geoms: ChainGeom[], bands: { y0: number, rows: number }[]) => any
  _createPrepPlanes: (w: number, h: number) => any[]
  _createPrepBindGroup: (prep: any, view: any, planes: any[], params: any, offset: number) => any
  prepDispatch: (blocksX: number, blocksY: number) => [number, number]
  _sampler?: any
}

const GPU_BUF = { COPY_SRC: 0x0004, COPY_DST: 0x0008, UNIFORM: 0x0040, STORAGE: 0x0080 }
const GPU_TEX = { COPY_DST: 0x02, TEXTURE_BINDING: 0x04, RENDER_ATTACHMENT: 0x10 }

let activeDevice: any = null
const encoders = new Map<EncoderConstructor, EncoderInternal>()
let repackPipelinePromise: Promise<any> | null = null
let scratchDst: any = null
let scratchAligned: any = null

function getDevice(renderer: WebGPURenderer): any {
  return (renderer.backend as unknown as { device?: any }).device ?? null
}

function getOrCreateEncoder(device: any, Ctor: EncoderConstructor): EncoderInternal {
  let enc = encoders.get(Ctor)
  if (!enc) {
    enc = new Ctor({ device, ownsDevice: false }) as unknown as EncoderInternal
    encoders.set(Ctor, enc)
  }
  return enc
}

function getRepackPipeline(device: any): Promise<any> {
  if (!repackPipelinePromise) {
    const module = device.createShaderModule({ label: 'gputex-repack256', code: REPACK_WGSL })
    repackPipelinePromise = device.createComputePipelineAsync({
      label: 'gputex-repack256-pipeline',
      layout: 'auto',
      compute: { module, entryPoint: 'main' }
    })
  }
  return repackPipelinePromise!
}

// Compile gputex compute pipelines directly on Three.js's GPUDevice while assets load.
export function prewarmCompression(renderer: WebGPURenderer) {
  const device = getDevice(renderer)
  if (!device) return Promise.resolve()
  activeDevice = device
  const waits: Promise<unknown>[] = [getRepackPipeline(device)]
  const hints: { hint: TextureHint, colorSpace: 'srgb' | 'linear' }[] = [
    { hint: 'color', colorSpace: 'srgb' },
    { hint: 'colorWithAlpha', colorSpace: 'srgb' },
    { hint: 'singleChannel', colorSpace: 'linear' }
  ]
  for (const { hint, colorSpace } of hints) {
    const sel = selectFormat(device, hint, { colorSpace, quality: 'high' })
    if (sel.encoderClass) {
      waits.push(getOrCreateEncoder(device, sel.encoderClass).ready())
    }
  }
  return Promise.allSettled(waits).then(() => undefined)
}

export async function releaseCompression() {
  const device = activeDevice
  activeDevice = null
  repackPipelinePromise = null
  try {
    if (device?.queue) await device.queue.onSubmittedWorkDone()
  } catch {
    // Ignore lost device during shutdown.
  }
  for (const enc of encoders.values()) enc.destroy()
  encoders.clear()
  scratchDst?.destroy()
  scratchDst = null
  scratchAligned?.destroy()
  scratchAligned = null
}

function copySamplerProps(src: T.CanvasTexture, dst: T.Texture) {
  dst.wrapS = src.wrapS
  dst.wrapT = src.wrapT
  dst.anisotropy = src.anisotropy
  dst.repeat.copy(src.repeat)
  dst.offset.copy(src.offset)
  dst.center.copy(src.center)
  dst.rotation = src.rotation
  dst.matrixAutoUpdate = src.matrixAutoUpdate
  dst.name = src.name
}

function ensureScratchBuffer(device: any, current: any, size: number, label: string): any {
  if (current && current.size >= size) return current
  current?.destroy()
  return device.createBuffer({
    label,
    size,
    usage: GPU_BUF.STORAGE | GPU_BUF.COPY_SRC
  })
}

async function encodeCanvasToGpuTexture(
  device: any,
  encoder: EncoderInternal,
  canvas: HTMLCanvasElement,
  gpuFormat: string,
  flipY: boolean,
  generateMips: boolean,
  opaque: boolean
): Promise<{ gpuTexture: any, bytes: number }> {
  const width = canvas.width
  const height = canvas.height
  let srcTex: any
  if (generateMips) {
    srcTex = await generateGpuMipChain(device, canvas, { flipY })
  } else {
    srcTex = device.createTexture({
      label: 'gputex-src-0',
      size: [width, height, 1],
      format: 'rgba8unorm',
      mipLevelCount: 1,
      usage: GPU_TEX.COPY_DST | GPU_TEX.RENDER_ATTACHMENT | GPU_TEX.TEXTURE_BINDING
    })
    device.queue.copyExternalImageToTexture({ source: canvas, flipY }, { texture: srcTex }, [width, height, 1])
  }

  let params: any = null
  let repackParams: any = null
  let planeSets: any[][] | null = null
  try {
    const { pipeline, usesSampler } = await encoder._pipelineFor(opaque)
    const prepPipeline = encoder._prepPipelineReady ? await encoder._prepPipelineReady : null
    const dims: { width: number, height: number }[] = []
    for (let i = 0; i < srcTex.mipLevelCount; i++) {
      dims.push({ width: Math.max(1, width >> i), height: Math.max(1, height >> i) })
    }
    const { geoms, byteSpan, bands } = encoder._chainGeometry(dims)
    scratchDst = ensureScratchBuffer(device, scratchDst, byteSpan, 'gputex-gpu-dst')
    const dstBuf = scratchDst
    params = encoder._createChainParams(geoms, bands)
    if (usesSampler) {
      encoder._sampler ??= device.createSampler({
        label: `${encoder.label}-clamp-sampler`,
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge'
      })
    }
    planeSets = prepPipeline ? geoms.map(g => encoder._createPrepPlanes(g.paddedWidth, g.paddedHeight)) : null
    const prepBindGroups = prepPipeline && planeSets
      ? geoms.map((_, i) => encoder._createPrepBindGroup(
          prepPipeline,
          srcTex.createView({ baseMipLevel: i, mipLevelCount: 1 }),
          planeSets![i],
          params,
          i * CHAIN_ALIGN
        ))
      : null

    const makeBg = (i: number, slot: number) => {
      const g = geoms[i]
      const entries: any[] = [
        {
          binding: 0,
          resource: planeSets ? planeSets[i][0].createView() : srcTex.createView({ baseMipLevel: i, mipLevelCount: 1 })
        },
        { binding: 1, resource: { buffer: dstBuf, offset: g.dstOffset, size: g.byteLen } },
        { binding: 2, resource: { buffer: params, offset: slot * CHAIN_ALIGN, size: PARAMS_SIZE } }
      ]
      if (planeSets) {
        entries.push({ binding: 3, resource: planeSets[i][1].createView() })
      } else if (usesSampler) {
        entries.push({ binding: 3, resource: encoder._sampler })
      }
      return device.createBindGroup({
        label: `${encoder.label}-gpu-bg-${i}`,
        layout: pipeline.getBindGroupLayout(0),
        entries
      })
    }
    const bindGroups = geoms.map((_, i) => makeBg(i, i))
    const bandBindGroups = bands.map((_, b) => makeBg(0, geoms.length + b))

    // Plan GPU-to-GPU copyBufferToTexture layout. Levels whose row byte stride
    // is not a multiple of 256 are repacked on GPU into a 256-aligned scratch buffer.
    type CopyPlan = {
      level: number
      width: number
      height: number
      blocksY: number
      rowBytes: number
      alignedRowBytes: number
      srcOffset: number
      alignedOffset: number
      needsRepack: boolean
    }
    let alignedCursor = 0
    const plans: CopyPlan[] = geoms.map((g, i) => {
      const rowBytes = g.blocksX * encoder.bytesPerBlock
      const needsRepack = (rowBytes & 255) !== 0
      const alignedRowBytes = needsRepack ? ((rowBytes + 255) & ~255) : rowBytes
      const alignedOffset = needsRepack ? alignedCursor : g.dstOffset
      if (needsRepack) alignedCursor += alignedRowBytes * g.blocksY
      return {
        level: i,
        width: g.paddedWidth,
        height: g.paddedHeight,
        blocksY: g.blocksY,
        rowBytes,
        alignedRowBytes,
        srcOffset: g.dstOffset,
        alignedOffset,
        needsRepack
      }
    })
    const repackPlans = plans.filter(p => p.needsRepack)
    let repackPipeline: any = null
    let repackBindGroups: any[] = []
    if (repackPlans.length > 0) {
      repackPipeline = await getRepackPipeline(device)
      scratchAligned = ensureScratchBuffer(device, scratchAligned, alignedCursor, 'gputex-gpu-aligned')
      repackParams = device.createBuffer({
        label: 'gputex-repack-params',
        size: repackPlans.length * CHAIN_ALIGN,
        usage: GPU_BUF.UNIFORM | GPU_BUF.COPY_DST
      })
      const u32 = new Uint32Array((repackPlans.length * CHAIN_ALIGN) / 4)
      repackPlans.forEach((p, k) => {
        u32.set([p.srcOffset >> 3, p.alignedOffset >> 3, p.rowBytes >> 3, p.alignedRowBytes >> 3, p.blocksY], (k * CHAIN_ALIGN) / 4)
      })
      device.queue.writeBuffer(repackParams, 0, u32)
      const layout = repackPipeline.getBindGroupLayout(0)
      repackBindGroups = repackPlans.map((_, k) => device.createBindGroup({
        label: `gputex-repack-bg-${k}`,
        layout,
        entries: [
          { binding: 0, resource: { buffer: dstBuf } },
          { binding: 1, resource: { buffer: scratchAligned } },
          { binding: 2, resource: { buffer: repackParams, offset: k * CHAIN_ALIGN, size: PARAMS_SIZE } }
        ]
      }))
    }

    const outTex = device.createTexture({
      label: `gputex-${gpuFormat}-${width}x${height}`,
      size: [width, height, 1],
      mipLevelCount: geoms.length,
      format: gpuFormat,
      usage: GPU_TEX.TEXTURE_BINDING | GPU_TEX.COPY_DST
    })

    const [wgX, wgY] = encoder.workgroupSize
    const base = geoms[0]
    for (let b = 0; b < bands.length; b++) {
      const first = b === 0
      const last = b === bands.length - 1
      const enc = device.createCommandEncoder({ label: `gputex-gpu-chain-${b}` })
      if (first && prepPipeline && prepBindGroups) {
        const prepPass = enc.beginComputePass()
        prepPass.setPipeline(prepPipeline)
        for (let i = 0; i < geoms.length; i++) {
          const g = geoms[i]
          prepPass.setBindGroup(0, prepBindGroups[i])
          const [px, py] = encoder.prepDispatch(g.blocksX, g.blocksY)
          prepPass.dispatchWorkgroups(Math.ceil(px / wgX), Math.ceil(py / wgY), 1)
        }
        prepPass.end()
      }
      const pass = enc.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bandBindGroups[b])
      pass.dispatchWorkgroups(Math.ceil(base.blocksX / wgX), Math.ceil(bands[b].rows / wgY), 1)
      if (last) {
        for (let i = 1; i < geoms.length; i++) {
          const g = geoms[i]
          pass.setBindGroup(0, bindGroups[i])
          pass.dispatchWorkgroups(Math.ceil(g.blocksX / wgX), Math.ceil(g.blocksY / wgY), 1)
        }
      }
      pass.end()
      if (last) {
        if (repackPipeline && repackPlans.length > 0) {
          const rp = enc.beginComputePass()
          rp.setPipeline(repackPipeline)
          for (let k = 0; k < repackPlans.length; k++) {
            const p = repackPlans[k]
            rp.setBindGroup(0, repackBindGroups[k])
            rp.dispatchWorkgroups(Math.ceil((p.rowBytes >> 3) / 8), Math.ceil(p.blocksY / 8), 1)
          }
          rp.end()
        }
        for (const p of plans) {
          enc.copyBufferToTexture(
            {
              buffer: p.needsRepack ? scratchAligned : dstBuf,
              offset: p.alignedOffset,
              bytesPerRow: p.alignedRowBytes,
              rowsPerImage: p.blocksY
            },
            { texture: outTex, mipLevel: p.level },
            [p.width, p.height, 1]
          )
        }
      }
      device.queue.submit([enc.finish()])
    }

    const bytes = geoms.reduce((s, g) => s + g.byteLen, 0)
    return { gpuTexture: outTex, bytes }
  } finally {
    srcTex.destroy()
    params?.destroy()
    repackParams?.destroy()
    if (planeSets) for (const planes of planeSets) for (const t of planes) t.destroy()
  }
}

export async function compressCanvases(roots: T.Object3D[], extras: ExtraCanvasTarget[] = []) {
  const device = activeDevice
  if (!device) return

  const targets = new Map<T.CanvasTexture, Pending>()
  const ensure = (texture: T.CanvasTexture) => {
    let entry = targets.get(texture)
    if (!entry) {
      entry = { texture, refs: [], appliers: [], needsAlpha: false }
      targets.set(texture, entry)
    }
    return entry
  }

  for (const root of roots) {
    root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      const materials = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of materials) {
        if (!(m instanceof T.MeshStandardMaterial)) continue
        for (const slot of SLOTS) {
          const tex = m[slot]
          if (!(tex instanceof T.CanvasTexture)) continue
          const entry = ensure(tex)
          entry.refs.push({ material: m, slot })
          if (
            slot === 'alphaMap' ||
            (slot === 'map' && (m.transparent || m.alphaTest > 0 || m.alphaToCoverage || m.aoMap === tex))
          ) {
            entry.needsAlpha = true
          }
        }
      }
    })
  }

  for (const extra of extras) {
    const entry = ensure(extra.texture)
    entry.explicitHint = extra.hint
    entry.explicitColorSpace = extra.colorSpace
    entry.appliers.push(extra.apply)
  }

  let pixelsSinceYield = 0
  for (const entry of targets.values()) {
    const src = entry.texture
    const canvas = src.image as HTMLCanvasElement | undefined
    if (!canvas || typeof canvas.width !== 'number' || typeof canvas.height !== 'number') continue
    const { width, height } = canvas
    // Skip tiny or non-block-aligned canvases so UVs are never skewed by padding.
    if (width < 16 || height < 16 || width % 4 !== 0 || height % 4 !== 0) continue

    const hint: TextureHint = entry.explicitHint ?? (entry.needsAlpha ? 'colorWithAlpha' : 'color')
    const colorSpace: 'srgb' | 'linear' =
      entry.explicitColorSpace ?? (src.colorSpace === T.SRGBColorSpace ? 'srgb' : 'linear')

    const sel = selectFormat(device, hint, { colorSpace, quality: 'high' })
    if (!sel.format || !sel.encoderClass) continue
    const encoder = getOrCreateEncoder(device, sel.encoderClass)
    if (!encoder.supportsSampling) continue
    const effectiveSrgb = colorSpace === 'srgb' && encoder.supportsSrgb
    const gpuFormat = encoder.gpuTextureFormat({ colorSpace: effectiveSrgb ? 'srgb' : 'linear' })
    const generateMips = src.generateMipmaps !== false

    let gpuTexture: any
    let bytes: number
    try {
      ;({ gpuTexture, bytes } = await encodeCanvasToGpuTexture(
        device,
        encoder,
        canvas,
        gpuFormat,
        src.flipY,
        generateMips,
        hint === 'color'
      ))
    } catch (err) {
      console.warn('[compress] GPU-direct compression failed, keeping RGBA8:', err)
      continue
    }

    const dst = new T.ExternalTexture(gpuTexture)
    ;(dst as unknown as { image: { width: number, height: number } }).image = { width, height }
    dst.colorSpace = (colorSpace === 'srgb' && encoder.supportsSrgb) ? T.SRGBColorSpace : T.LinearSRGBColorSpace
    dst.minFilter = generateMips ? T.LinearMipmapLinearFilter : T.LinearFilter
    dst.magFilter = T.LinearFilter
    dst.generateMipmaps = false
    dst.flipY = false
    copySamplerProps(src, dst)
    dst.userData.gputexFormat = sel.format
    dst.userData.compressedBytes = bytes
    const origDispose = dst.dispose.bind(dst)
    dst.dispose = () => {
      gpuTexture.destroy()
      origDispose()
    }

    for (const { material, slot } of entry.refs) {
      material[slot] = dst
    }
    for (const apply of entry.appliers) {
      apply(dst)
    }

    src.dispose()
    // Release 2D canvas backing storage immediately after GPU compression.
    canvas.width = 0
    canvas.height = 0

    pixelsSinceYield += width * height
    if (pixelsSinceYield >= 1024 * 1024) {
      pixelsSinceYield = 0
      await yieldPage()
    }
  }
}

// Drop CPU-side TypedArrays for static buffers and textures that are already
// resident on the GPU. Keeps array constructor, count, and bounds intact so
// pipeline creation and frustum culling continue working normally.
export function releaseUploadedCpuMemory(
  renderer: WebGPURenderer,
  roots: T.Object3D[],
  extraTextures: T.Texture[] = []
) {
  const backend = renderer.backend as unknown as {
    get: (obj: unknown) => { buffer?: unknown, texture?: unknown } | undefined
    getBufferAttribute: (attr: T.BufferAttribute | T.InterleavedBufferAttribute) => T.BufferAttribute | T.InterleavedBuffer
  }
  const textures = new Set<T.Texture>(extraTextures)
  const geometries = new Set<T.BufferGeometry>()

  for (const root of roots) {
    root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      if (o.geometry) geometries.add(o.geometry)
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        if (!m) continue
        for (const v of Object.values(m)) {
          if (v && (v as T.Texture).isTexture) textures.add(v as T.Texture)
        }
        const opts = (m as unknown as { opts?: Record<string, unknown> }).opts
        if (opts) {
          for (const v of Object.values(opts)) {
            if (v && (v as T.Texture).isTexture) textures.add(v as T.Texture)
          }
        }
      }
    })
  }

  for (const g of geometries) {
    // Ensure culling bounds are cached before discarding position arrays.
    if (!g.boundingSphere && g.attributes.position) g.computeBoundingSphere()
    for (const attr of [...Object.values(g.attributes), g.index]) {
      if (!attr || !('array' in attr) || !attr.array || attr.array.byteLength === 0) continue
      if ((attr as T.BufferAttribute).usage === T.DynamicDrawUsage) continue
      const ba = backend.getBufferAttribute(attr)
      if (!backend.get(ba)?.buffer) continue
      const Ctor = attr.array.constructor as new (len: number) => T.TypedArray
      ;(attr as { array: T.TypedArray }).array = new Ctor(0)
    }
  }

  for (const tex of textures) {
    if (!backend.get(tex)?.texture) continue
    if (tex instanceof T.CompressedTexture && Array.isArray(tex.mipmaps)) {
      for (const mip of tex.mipmaps) {
        if (mip.data && mip.data.byteLength > 0) mip.data = new Uint8Array(0)
      }
    } else if (tex instanceof T.DataTexture || tex instanceof T.Data3DTexture) {
      const data = tex.image?.data as T.TypedArray | undefined
      if (data && data.byteLength > 0) {
        const Ctor = data.constructor as new (len: number) => T.TypedArray
        tex.image.data = new Ctor(0)
      }
    }
  }
}
