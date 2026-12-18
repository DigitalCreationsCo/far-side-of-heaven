import type { WebGPURenderer } from 'three/webgpu'
import { waterSSR } from './waterline'

type PerfMemory = { usedJSHeapSize: number }

const HISTORY = 72
const GRAPH_W = 172
const GRAPH_H = 26
const REFRESH_MS = 200

export function perfMonitor(renderer: WebGPURenderer, initialVisible: boolean, resize: () => void) {
  const root = document.getElementById('perf')!
  const toggle = document.getElementById('toggleStats')!
  const ratio = document.querySelector<HTMLSelectElement>('#pixelRatio')!
  const ratioKey = 'koenji.pixelRatio'
  try { ratio.value = localStorage.getItem(ratioKey) ?? '' } catch { /* Storage may be blocked. */ }
  if (ratio.selectedIndex < 0) ratio.selectedIndex = 0
  ratio.onchange = () => {
    resize()
    try { localStorage.setItem(ratioKey, ratio.value) } catch { /* Use this page only. */ }
  }
  const fpsEl = document.getElementById('perfFps')!
  const modeEl = document.getElementById('perfMode')!
  const frameEl = document.getElementById('perfFrame')!
  const gpuEl = document.getElementById('perfGpu')!
  const cpuEl = document.getElementById('perfCpu')!
  const drawsEl = document.getElementById('perfDraws')!
  const heapRow = document.getElementById('perfHeapRow')!
  const heapEl = document.getElementById('perfHeap')!
  const resEl = document.getElementById('perfRes')!
  const ref60El = document.getElementById('perfRef60')!
  const fillEl = document.getElementById('perfFill')!
  const lineEl = document.getElementById('perfLine')!

  const backend = renderer.backend as unknown as { trackTimestamp?: boolean }
  const hasTimestamp = !!backend.trackTimestamp
  const perfMem = (performance as unknown as { memory?: PerfMemory }).memory
  if (!perfMem) {
    heapRow.hidden = true
    heapEl.hidden = true
  }

  let visible = initialVisible
  let inFuture = false
  let prevAutoReset = true
  let frameStart = 0
  let lastFrameNow = 0
  let lastPaint = 0

  // Running accumulators over each 200 ms display window
  let frames = 0
  let sumFrameMs = 0
  let sumCpuMs = 0
  let gpuMs: number | null = null
  let gpuResolving = false
  let lastCalls = 0
  let lastTris = 0

  const history = new Float32Array(HISTORY)
  let head = 0
  let filled = 0

  function syncVisibility() {
    document.body.classList.toggle('perf', visible)
    root.setAttribute('aria-hidden', String(!visible))
    toggle.setAttribute('aria-expanded', String(visible))
    if (hasTimestamp) backend.trackTimestamp = visible
    if (!visible) {
      frames = 0
      sumFrameMs = 0
      sumCpuMs = 0
      lastFrameNow = 0
    }
  }
  syncVisibility()

  function formatTris(n: number) {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
    if (n >= 1_000) return Math.round(n / 1_000) + 'K'
    return String(n)
  }

  function drawGraph(maxScale: number, avgFrame: number) {
    const y60 = (GRAPH_H - Math.min(GRAPH_H - 2, (16.67 / maxScale) * (GRAPH_H - 3))).toFixed(1)
    ref60El.setAttribute('y1', y60)
    ref60El.setAttribute('y2', y60)
    if (filled < 2) return
    const step = GRAPH_W / (HISTORY - 1)
    const startIdx = HISTORY - filled
    const pts: string[] = []
    for (let i = 0; i < filled; i++) {
      const idx = (head - filled + i + HISTORY) % HISTORY
      const v = history[idx]
      const x = ((startIdx + i) * step).toFixed(1)
      const y = (GRAPH_H - Math.max(1, Math.min(GRAPH_H - 1.5, (v / maxScale) * (GRAPH_H - 3)))).toFixed(1)
      pts.push(`${x},${y}`)
    }
    const linePts = pts.join(' ')
    const x0 = (startIdx * step).toFixed(1)
    const x1 = GRAPH_W.toFixed(1)
    lineEl.setAttribute('points', linePts)
    fillEl.setAttribute('points', `${x0},${GRAPH_H} ${linePts} ${x1},${GRAPH_H}`)
    const stroke = avgFrame > 25 ? '#f57c5e' : avgFrame > 17.5 ? '#ffce91' : '#85dba0'
    const fill = avgFrame > 25 ? '#f57c5e28' : avgFrame > 17.5 ? '#ffce9128' : '#85dba028'
    lineEl.setAttribute('stroke', stroke)
    fillEl.setAttribute('fill', fill)
  }

  function paint(now: number) {
    const avgFrame = frames > 0 ? sumFrameMs / frames : 0
    const avgCpu = frames > 0 ? sumCpuMs / frames : 0
    const fps = avgFrame > 0 ? 1000 / avgFrame : 0

    fpsEl.textContent = fps > 0 ? `${Math.round(fps)} FPS` : '-- FPS'
    const refTag = inFuture ? (waterSSR.value ? ' · SSR' : ' · Planar') : ''
    modeEl.textContent = `WebGPU · TRAA${refTag}`
    frameEl.textContent = avgFrame > 0 ? `${avgFrame.toFixed(1)} ms` : '—'
    gpuEl.textContent = gpuMs !== null ? `${gpuMs.toFixed(2)} ms` : '—'
    cpuEl.textContent = `${avgCpu.toFixed(2)} ms`
    drawsEl.textContent = `${lastCalls} / ${formatTris(lastTris)}`
    if (perfMem) {
      heapEl.textContent = `${(perfMem.usedJSHeapSize / 1048576).toFixed(0)} MiB`
    }
    const cw = renderer.domElement.width
    const ch = renderer.domElement.height
    const scale = cw / (window.visualViewport?.width ?? innerWidth)
    resEl.textContent = `${cw}×${ch} · ${scale.toFixed(2)}×`

    let peak = 33.4
    for (let i = 0; i < filled; i++) {
      const v = history[(head - filled + i + HISTORY) % HISTORY]
      if (v > peak) peak = v
    }
    drawGraph(Math.min(66.7, peak * 1.15), avgFrame)

    frames = 0
    sumFrameMs = 0
    sumCpuMs = 0
    lastPaint = now
  }

  return {
    get pixelRatio() { return Number(ratio.value) },
    setVisible(show: boolean) {
      visible = show
      syncVisibility()
    },
    toggle() {
      visible = !visible
      syncVisibility()
      return visible
    },
    setFuture(future: boolean) {
      inFuture = future
    },
    begin(now: number) {
      if (!visible) return
      if (lastFrameNow > 0) {
        const interval = now - lastFrameNow
        if (interval > 0 && interval < 500) {
          sumFrameMs += interval
          frames++
          history[head] = interval
          head = (head + 1) % HISTORY
          if (filled < HISTORY) filled++
        }
      }
      lastFrameNow = now
      frameStart = performance.now()
      prevAutoReset = renderer.info.autoReset
      renderer.info.autoReset = false
      renderer.info.reset()
    },
    end(now: number) {
      if (!visible) return
      sumCpuMs += performance.now() - frameStart
      lastCalls = renderer.info.render.drawCalls
      lastTris = renderer.info.render.triangles
      renderer.info.autoReset = prevAutoReset

      if (hasTimestamp && !gpuResolving) {
        gpuResolving = true
        renderer.resolveTimestampsAsync('render').then(dur => {
          if (typeof dur === 'number' && Number.isFinite(dur) && dur >= 0) {
            gpuMs = gpuMs === null ? dur : gpuMs * 0.8 + dur * 0.2
          }
        }).catch(() => { /* ignore */ }).finally(() => {
          gpuResolving = false
        })
      }

      if (now - lastPaint >= REFRESH_MS) {
        paint(now)
      }
    }
  }
}
