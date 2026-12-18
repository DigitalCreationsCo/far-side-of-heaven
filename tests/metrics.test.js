import { describe, expect, it } from 'vitest';
import { createPerformanceMetrics, percentile } from '../src/metrics.js';

function fakeRenderer() {
  return {
    info: {
      render: { calls: 7, triangles: 12345, points: 2, lines: 1 },
      memory: { geometries: 11, textures: 13 },
      programs: [1, 2, 3],
      resets: 0,
      reset() { this.resets++; },
    },
    domElement: { width: 800, height: 450 },
    getPixelRatio: () => 1.25,
  };
}

function fakeHost() {
  const output = { width: 100, height: 50, depthBuffer: true, samples: 0 };
  const mask = { width: 50, height: 25, depthBuffer: true, samples: 0 };
  return {
    worlds: new Map([
      ['alpha', {
        id: 'alpha', status: 'ready', reveal: 1, visible: true,
        outputs: [output], coverageMasks: [mask], targets: new Set([output]), preview: null,
      }],
      ['beta', {
        id: 'beta', status: 'loading', reveal: 0, visible: false,
        outputs: [], coverageMasks: [], targets: new Set(), preview: { width: 32, height: 16, depthBuffer: false, samples: 0 },
      }],
    ]),
  };
}

describe('performance metrics', () => {
  it('computes percentiles using nearest-rank semantics', () => {
    expect(percentile([], 0.95)).toBe(0);
    expect(percentile([10, 1, 5], 0.5)).toBe(5);
    expect(percentile([10, 1, 5], 0.95)).toBe(10);
  });

  it('aggregates frame, raster, layer, world and memory facts into one snapshot', () => {
    const metrics = createPerformanceMetrics();
    const renderer = fakeRenderer(), host = fakeHost();
    metrics.beginFrame(renderer);
    expect(renderer.info.resets).toBe(1);
    metrics.recordLayer({ id: 'alpha', cellKey: '0,0', mode: 'live', weight: 1, updated: true, drawMs: 10, renderScale: 1 });
    metrics.recordLayer({ id: 'beta', cellKey: '1,0', mode: 'impostor', weight: 0.1, updated: false, renderScale: 0.3 });
    metrics.recordCompositor(2.5);
    metrics.recordFrame({ frameMs: 16, cpuMs: 5, renderer });

    const snapshot = metrics.snapshot({ host, renderer, quality: { name: 'high' } });
    expect(snapshot.fps).toBeCloseTo(62.5);
    expect(snapshot.frame.p95Ms).toBe(16);
    expect(snapshot.frame.cpuAvgMs).toBe(5);
    expect(snapshot.frame.compositorAvgMs).toBe(2.5);
    expect(snapshot.render.calls).toBe(7);
    expect(snapshot.render.triangles).toBe(12345);
    expect(snapshot.layers).toMatchObject({ rendered: 2, live: 1, impostor: 1, updates: 1 });
    expect(snapshot.worlds.find(row => row.id === 'alpha')).toMatchObject({ mode: 'live', drawEmaMs: 10, outputs: 1 });
    expect(snapshot.worlds.find(row => row.id === 'beta')).toMatchObject({ mode: 'impostor', status: 'loading' });
    expect(snapshot.memory.geometries).toBe(11);
    expect(snapshot.memory.programs).toBe(3);
    expect(snapshot.memory.jsHeapBytes).toBeNull();
    expect(snapshot.memory.jsHeapTotalBytes).toBeNull();
    expect(snapshot.memory.jsHeapScope).toBeNull();
    expect(snapshot.memory.renderTargetCount).toBe(3);
    expect(snapshot.memory.renderTargetBytes).toBe(40_000 + 10_000 + 2_048);
    expect(snapshot.resolution).toMatchObject({ width: 800, height: 450, pixelRatio: 1.25 });
  });

  it('bounds samples and can be reset for deterministic profiling runs', () => {
    const metrics = createPerformanceMetrics({ sampleCount: 3 });
    const renderer = fakeRenderer();
    for (const frameMs of [10, 20, 30, 40]) metrics.recordFrame({ frameMs, cpuMs: 1, renderer });
    expect(metrics.snapshot({ renderer }).frame).toMatchObject({ avgMs: 30, overBudget: 3, samples: 3 });
    metrics.reset();
    expect(metrics.snapshot({ renderer }).frame.avgMs).toBe(0);
  });
});
