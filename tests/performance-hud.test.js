import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { createPerformanceHud } from '../src/performance-hud.js';

function snapshot({ fps = 60, heap = 64 * 1024 ** 2 } = {}) {
  return {
    fps,
    frame: {
      avgMs: 1000 / fps, p50Ms: 16, p95Ms: 18, p99Ms: 22, maxMs: 30,
      cpuAvgMs: 6, cpuP95Ms: 9, compositorAvgMs: 0.5, compositorP95Ms: 0.8,
    },
    render: { calls: 100, callsAvg: 95, triangles: 500000, trianglesAvg: 450000, points: 0, lines: 0 },
    memory: { geometries: 50, textures: 70, programs: 20, renderTargetBytes: 96 * 1024 ** 2, renderTargetCount: 8, jsHeapBytes: heap },
    layers: {
      rendered: 2, live: 1, impostor: 1, waiting: 0, updates: 1,
      entries: [
        { id: 'alpha', cellKey: '0,0', mode: 'live', weight: 1, updated: true, drawMs: 8.25, coverageMs: 1.5 },
        { id: 'beta', cellKey: '1,0', mode: 'impostor', weight: 0.1, updated: false, coverageMs: 0 },
      ],
    },
    worlds: [
      { id: 'alpha', status: 'ready', mode: 'live', drawEmaMs: 8.25, weight: 1, visible: true },
      { id: 'beta', status: 'loading', mode: 'waiting', drawEmaMs: 0, weight: 0.1, visible: false },
    ],
    quality: { name: 'high' },
    resolution: { width: 1600, height: 900, pixelRatio: 1.5 },
  };
}

function domHarness(initiallyVisible = false) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  const document = dom.window.document;
  const hud = createPerformanceHud({ document, getSnapshot: () => snapshot(), initiallyVisible, updateIntervalMs: 100 });
  return { dom, document, hud };
}

describe('performance HUD', () => {
  it('toggles with the P key and renders frame, raster, memory, quality and world rows', () => {
    const { dom, document, hud } = domHarness(false);
    expect(hud.element.hidden).toBe(true);
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }));
    expect(hud.element.hidden).toBe(false);
    expect(hud.element.querySelector('[data-m="fps"]').textContent).toBe('60.0');
    expect(hud.element.querySelector('[data-m="budget"]').textContent).toBe('16.7ms');
    expect(hud.element.querySelector('[data-m="quality"]').textContent).toBe('high');
    expect(hud.element.textContent).toContain('js heap (page)');
    expect(hud.element.querySelector('[data-m="heap"]').parentElement.title).toContain('whole page');
    expect(hud.element.querySelector('[data-m="heap"]').parentElement.title).toContain('GPU memory is reported separately');
    expect(hud.element.querySelector('[data-m="resolution"]').textContent).toContain('1,600×900');
    expect(hud.element.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(hud.element.querySelector('tbody tr').textContent).toContain('alpha · 0,0');
    expect(hud.element.querySelector('tbody tr').textContent).toContain('8.3');
    expect(hud.element.querySelector('tbody tr').title).toBe('coverage 1.50ms');
    expect(hud.element.querySelectorAll('tbody tr')[1].textContent).toContain('cache');
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }));
    expect(hud.element.hidden).toBe(true);
    hud.dispose();
    expect(document.querySelector('.perf-hud')).toBeNull();
  });

  it('opens initially when requested, marks low fps, and throttles non-forced updates', () => {
    const { hud } = domHarness(true);
    expect(hud.visible()).toBe(true);
    const calls = [];
    hud.dispose();

    const dom = new JSDOM('<!doctype html><html><body></body></html>');
    let current = snapshot({ fps: 30 });
    const metered = createPerformanceHud({
      document: dom.window.document, initiallyVisible: true, updateIntervalMs: 250,
      getSnapshot: () => { calls.push(1); return current; },
    });
    const firstReads = calls.length;
    const base = performance.now();
    metered.update(base + 10);
    expect(calls.length).toBe(firstReads);
    metered.update(base + 260);
    expect(calls.length).toBe(firstReads + 1);
    expect(metered.element.querySelector('[data-m="fps"]').classList.contains('perf-bad')).toBe(true);
    metered.dispose();
  });

  it('ignores modified keys and editable targets, and traps rendering errors', () => {
    const dom = new JSDOM('<!doctype html><html><body><input></body></html>');
    const document = dom.window.document;
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hud = createPerformanceHud({
      document, initiallyVisible: false,
      getSnapshot() { throw new Error('snapshot exploded'); },
    });
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'KeyP', ctrlKey: true, bubbles: true }));
    expect(hud.visible()).toBe(false);
    hud.show();
    expect(warning).toHaveBeenCalled();
    hud.hide();
    const input = document.querySelector('input');
    input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }));
    expect(hud.visible()).toBe(false);
    hud.dispose();
    warning.mockRestore();
  });
});
