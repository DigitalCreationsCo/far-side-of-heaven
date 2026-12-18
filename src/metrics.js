import { estimateRenderTargetBytes, FRAME_BUDGET_MS } from './performance.js';

export function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1))];
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function pushSample(values, value, maximum) {
  values.push(value);
  if (values.length > maximum) values.splice(0, values.length - maximum);
}

/** Rolling renderer/frame metrics. Rendering code records facts; the HUD only formats them. */
export function createPerformanceMetrics({ sampleCount = 360 } = {}) {
  const frameTimes = [], cpuTimes = [], compositorTimes = [];
  const renderCallSamples = [], triangleSamples = [];
  const worldStats = new Map();
  let frameLayers = [];
  let renderInfoLatest = { calls: 0, triangles: 0, points: 0, lines: 0 };
  let memoryInfoLatest = { geometries: 0, textures: 0 };
  let programCountLatest = 0;
  let frameCount = 0;

  function beginFrame(renderer) {
    frameLayers = [];
    renderer?.info?.reset?.();
  }

  function recordLayer({
    id, cellKey, mode, weight, skyWeight = 0, updated = false, drawMs, coverageMs = 0, renderScale = 1, coverageScale = 1,
  }) {
    if (!id) return;
    const layer = { id, cellKey, mode, weight, skyWeight, updated, drawMs, coverageMs, renderScale, coverageScale };
    frameLayers.push(layer);
    let stats = worldStats.get(id);
    if (!stats) {
      stats = { draws: 0, updates: 0, drawEmaMs: 0, lastDrawMs: 0, coverageEmaMs: 0, lastCoverageMs: 0, mode, weight };
      worldStats.set(id, stats);
    }
    stats.mode = mode; stats.weight = weight;
    if (updated && Number.isFinite(drawMs)) {
      stats.updates++;
      stats.draws++;
      stats.lastDrawMs = drawMs;
      stats.drawEmaMs = stats.drawEmaMs ? stats.drawEmaMs * 0.82 + drawMs * 0.18 : drawMs;
      if (Number.isFinite(coverageMs)) {
        stats.lastCoverageMs = coverageMs;
        stats.coverageEmaMs = stats.coverageEmaMs ? stats.coverageEmaMs * 0.82 + coverageMs * 0.18 : coverageMs;
      }
    }
  }

  function recordCompositor(ms) {
    if (Number.isFinite(ms)) pushSample(compositorTimes, ms, sampleCount);
  }

  function recordFrame({ frameMs, cpuMs, renderer }) {
    frameCount++;
    if (Number.isFinite(frameMs) && frameMs > 0) pushSample(frameTimes, frameMs, sampleCount);
    if (Number.isFinite(cpuMs) && cpuMs >= 0) pushSample(cpuTimes, cpuMs, sampleCount);
    const render = renderer?.info?.render;
    if (render) {
      renderInfoLatest = {
        calls: render.calls ?? 0, triangles: render.triangles ?? 0,
        points: render.points ?? 0, lines: render.lines ?? 0,
      };
      pushSample(renderCallSamples, renderInfoLatest.calls, sampleCount);
      pushSample(triangleSamples, renderInfoLatest.triangles, sampleCount);
    }
    memoryInfoLatest = {
      geometries: renderer?.info?.memory?.geometries ?? 0,
      textures: renderer?.info?.memory?.textures ?? 0,
    };
    programCountLatest = renderer?.info?.programs?.length ?? 0;
  }

  function worldStatRows(host) {
    const rows = [];
    for (const world of host?.worlds?.values?.() ?? []) {
      const stats = worldStats.get(world.id) ?? {};
      rows.push({
        id: world.id,
        status: world.status,
        reveal: world.reveal ?? 0,
        loadMs: world.loadMs ?? 0,
        visible: world.visible === true,
        outputs: world.outputs?.length ?? 0,
        coverageMasks: world.coverageMasks?.length ?? 0,
        preview: Boolean(world.preview),
        prefetch: world.assetPrefetch
          ? {
            total: world.assetPrefetch.total, pending: world.assetPrefetch.pending,
            completed: world.assetPrefetch.completed, failed: world.assetPrefetch.failed,
          }
          : null,
        mode: stats.mode ?? (world.visible ? 'unknown' : 'resident'),
        weight: stats.weight ?? 0,
        drawEmaMs: stats.drawEmaMs ?? 0,
        lastDrawMs: stats.lastDrawMs ?? 0,
        coverageEmaMs: stats.coverageEmaMs ?? 0,
        lastCoverageMs: stats.lastCoverageMs ?? 0,
        draws: stats.draws ?? 0,
      });
    }
    return rows.sort((a, b) => a.id.localeCompare(b.id));
  }

  function targetMemory(host) {
    const targets = new Set();
    for (const world of host?.worlds?.values?.() ?? []) {
      for (const target of world.targets ?? []) targets.add(target);
      for (const target of world.outputs ?? []) targets.add(target);
      for (const target of world.coverageMasks ?? []) targets.add(target);
      if (world.preview) targets.add(world.preview);
    }
    let bytes = 0;
    for (const target of targets) {
      if (!target?.width || !target?.height) continue;
      bytes += estimateRenderTargetBytes(target.width, target.height, {
        depth: target.depthBuffer !== false, samples: target.samples ?? 0, type: target.texture?.type,
      });
    }
    return { bytes, targetCount: targets.size };
  }

  function snapshot({ host, renderer, quality, pixelRatio, drawingWidth, drawingHeight } = {}) {
    const frameAverage = average(frameTimes);
    const memory = targetMemory(host);
    return {
      frameCount,
      fps: frameAverage > 0 ? 1000 / frameAverage : 0,
      frame: {
        overBudget: frameTimes.reduce((n, ms) => n + Number(ms > FRAME_BUDGET_MS), 0),
        samples: frameTimes.length,
        avgMs: frameAverage, p50Ms: percentile(frameTimes, 0.5), p95Ms: percentile(frameTimes, 0.95),
        p99Ms: percentile(frameTimes, 0.99), maxMs: Math.max(0, ...frameTimes),
        cpuAvgMs: average(cpuTimes), cpuP95Ms: percentile(cpuTimes, 0.95),
        compositorAvgMs: average(compositorTimes), compositorP95Ms: percentile(compositorTimes, 0.95),
      },
      render: {
        calls: renderInfoLatest.calls, callsAvg: average(renderCallSamples),
        triangles: renderInfoLatest.triangles, trianglesAvg: average(triangleSamples),
        points: renderInfoLatest.points, lines: renderInfoLatest.lines,
      },
      memory: {
        ...memoryInfoLatest, programs: programCountLatest,
        renderTargetBytes: memory.bytes, renderTargetCount: memory.targetCount,
        jsHeapBytes: globalThis.performance?.memory?.usedJSHeapSize ?? null,
        jsHeapTotalBytes: globalThis.performance?.memory?.totalJSHeapSize ?? null,
        jsHeapScope: globalThis.performance?.memory ? 'page' : null,
      },
      layers: {
        rendered: frameLayers.length,
        live: frameLayers.filter(layer => layer.mode === 'live').length,
        impostor: frameLayers.filter(layer => layer.mode === 'impostor').length,
        waiting: frameLayers.filter(layer => layer.mode === 'waiting').length,
        updates: frameLayers.filter(layer => layer.updated).length,
        entries: frameLayers.map(layer => ({ ...layer })),
      },
      worlds: worldStatRows(host),
      quality: quality ? { ...quality } : null,
      resolution: {
        pixelRatio: pixelRatio ?? renderer?.getPixelRatio?.() ?? 1,
        width: drawingWidth ?? renderer?.domElement?.width ?? 0,
        height: drawingHeight ?? renderer?.domElement?.height ?? 0,
      },
    };
  }

  function reset() {
    frameTimes.length = 0; cpuTimes.length = 0; compositorTimes.length = 0;
    renderCallSamples.length = 0; triangleSamples.length = 0;
    worldStats.clear(); frameLayers = []; frameCount = 0;
  }

  return { beginFrame, recordLayer, recordCompositor, recordFrame, snapshot, reset };
}
