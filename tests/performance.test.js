import { describe, expect, it, vi } from 'vitest';
import {
  createQualityController, estimateRenderTargetBytes, layerModeForCell, layerModeWithHysteresis, QUALITY_TIERS,
  rememberImpostorRefresh, qualityTierIndex, coverageScaleForCell, renderScaleForCell, renderScaleForNeighbor, selectRenderLayers, shouldRefreshImpostor,
} from '../src/performance.js';

describe('render layer selection', () => {
  it('keeps the current world, prefers the strongest cardinal neighbour, and caps at two', () => {
    const slots = [
      { i: 0, j: 0, id: 'current', weight: 1 },
      { i: -1, j: 0, id: 'west', weight: 0.3 },
      { i: 1, j: -1, id: 'diagonal', weight: 0.5 },
      { i: 1, j: 0, id: 'east', weight: 0.5 },
      { i: 0, j: -1, id: 'north', weight: 0.5 },
    ];
    const selected = selectRenderLayers(slots, { i: 0, j: 0 });
    expect(selected.map(slot => slot.id)).toEqual(['current', 'east']);
  });

  it('permits repeated uses of one world at different cell poses and ignores negligible weights', () => {
    const slots = [
      { i: 0, j: 0, id: 'current', weight: 1 },
      { i: 1, j: 1, id: 'east', weight: 0.4 },
      { i: 1, j: 0, id: 'east', weight: 0.3 },
      { i: 0, j: 1, id: 'south', weight: 0.005 },
    ];
    const selected = selectRenderLayers(slots, { i: 0, j: 0 });
    expect(selected.map(slot => `${slot.i},${slot.j}:${slot.id}`)).toEqual(['0,0:current', '1,1:east']);
  });

  it('can select a diagonal when it is materially stronger than cardinal alternatives', () => {
    const slots = [
      { i: 0, j: 0, id: 'current', weight: 1 },
      { i: 1, j: 0, id: 'east', weight: 0.1 },
      { i: 1, j: 1, id: 'diagonal', weight: 0.45 },
    ];
    expect(selectRenderLayers(slots, { i: 0, j: 0 })[1].id).toBe('diagonal');
  });
});

describe('quality tiers and representation modes', () => {
  it('resolves tier names and exposes deterministic controller metadata', () => {
    expect(qualityTierIndex('critical')).toBe(3);
    expect(qualityTierIndex('unknown-tier')).toBe(0);
    const controller = createQualityController({ targetFps: 50, initialTier: 2, locked: true });
    expect(controller.locked()).toBe(true);
    expect(controller.targetFps()).toBe(50);
    expect(controller.frameBudgetMs()).toBe(20);
    expect(controller.observe(Number.NaN, 0).name).toBe('low');
  });

  it('uses balanced as the mobile baseline and degrades on a sustained over-budget average', () => {
    const onChange = vi.fn();
    const controller = createQualityController({ mobile: true, onChange });
    expect(controller.quality().name).toBe('balanced');

    const desktop = createQualityController({ mobile: false, onChange });
    expect(desktop.quality().name).toBe('high');
    for (let frame = 0; frame < 29; frame++) desktop.observe(25, frame * 16.7);
    expect(desktop.tierIndex()).toBe(0);
    desktop.observe(25, 29 * 16.7);
    expect(desktop.tierIndex()).toBe(1);
    expect(onChange).toHaveBeenCalledWith(QUALITY_TIERS[1], 1);
  });

  it('recovers from alternating cheap/expensive frame patterns and honours locked tiers', () => {
    const controller = createQualityController({ mobile: false });
    for (let frame = 0; frame < 30; frame++) controller.observe(30, frame * 20);
    expect(controller.tierIndex()).toBe(1);
    const changedAt = 29 * 20;
    // A 5ms/25ms alternation averages 15ms. Even though individual expensive frames exceed the
    // good-frame threshold, the sustained average is fast enough to justify careful recovery.
    for (let frame = 0; frame < 220; frame++) {
      controller.observe(frame % 2 ? 25 : 5, changedAt + 100 + frame * 40);
    }
    expect(controller.tierIndex()).toBe(0);

    const locked = createQualityController({ initialTier: 3, locked: true });
    for (let frame = 0; frame < 300; frame++) locked.observe(1, frame * 4);
    expect(locked.tierIndex()).toBe(3);
  });

  it('applies hysteresis around the live threshold and quantizes neighbour scales', () => {
    const quality = QUALITY_TIERS[0];
    expect(layerModeWithHysteresis(undefined, quality.liveWeight - 0.001, quality)).toBe('impostor');
    expect(layerModeWithHysteresis(undefined, quality.liveWeight, quality)).toBe('live');
    expect(layerModeWithHysteresis('live', quality.liveWeight * 0.7, quality)).toBe('live');
    expect(layerModeWithHysteresis('live', quality.liveWeight * 0.5, quality)).toBe('impostor');

    expect(renderScaleForNeighbor(0.2, quality)).toBe(quality.neighborScaleMid);
    expect(renderScaleForNeighbor(0.5, quality)).toBe(0.75);
    expect(renderScaleForNeighbor(0.9, quality)).toBe(1);

    expect(layerModeForCell({ isCurrent: true, sameWorldAsCurrent: false, weight: 0, quality })).toBe('live');
    expect(layerModeForCell({ isCurrent: false, sameWorldAsCurrent: true, weight: 1, quality })).toBe('impostor');
    expect(layerModeForCell({ isCurrent: false, sameWorldAsCurrent: false, weight: 1, quality })).toBe('live');

    expect(renderScaleForCell({ isCurrent: true, sameWorldAsCurrent: false, mode: 'live', weight: 0, quality })).toBe(1);
    expect(renderScaleForCell({ isCurrent: false, sameWorldAsCurrent: true, mode: 'impostor', weight: 0.5, quality })).toBe(1);
    expect(renderScaleForCell({ isCurrent: false, sameWorldAsCurrent: false, mode: 'impostor', weight: 0.5, quality })).toBe(quality.impostorScale);
    expect(renderScaleForCell({ isCurrent: false, sameWorldAsCurrent: false, mode: 'live', weight: 0.5, quality })).toBe(0.75);

    expect(coverageScaleForCell({ isCurrent: true, mode: 'live', weight: 1, quality })).toBe(quality.currentCoverageScale);
    expect(coverageScaleForCell({ isCurrent: false, mode: 'impostor', weight: 1, quality })).toBe(quality.impostorScale);
    expect(coverageScaleForCell({ isCurrent: false, mode: 'live', weight: 0.9, quality })).toBe(1);
  });
});

describe('view-dependent impostor refresh', () => {
  const quality = QUALITY_TIERS[0];
  const pose = { x: 0, y: 1.7, z: 0, heading: 0, pitch: 0 };

  it('refreshes the first frame, then only after motion, rotation, or staleness', () => {
    expect(shouldRefreshImpostor(null, pose, 0, quality)).toBe(true);
    const state = rememberImpostorRefresh({}, pose, 0);
    expect(shouldRefreshImpostor(state, { ...pose, x: 10 }, 100, quality)).toBe(false);
    expect(shouldRefreshImpostor(state, { ...pose, x: 0.5 }, 250, quality)).toBe(false);
    expect(shouldRefreshImpostor(state, { ...pose, x: 1.2 }, 250, quality)).toBe(true);

    const turned = rememberImpostorRefresh({}, pose, 0);
    expect(shouldRefreshImpostor(turned, { ...pose, heading: 0.2 }, 250, quality)).toBe(true);
    expect(shouldRefreshImpostor(turned, pose, quality.impostorIntervalMs * 4, quality)).toBe(true);
  });

  it('refreshes high-weight impostors sooner as they approach the live threshold', () => {
    const state = rememberImpostorRefresh({}, pose, 0);
    const moved = { ...pose, x: quality.impostorDistanceMeters * 0.8 };
    expect(shouldRefreshImpostor(state, moved, quality.impostorIntervalMs, quality, 0)).toBe(false);
    expect(shouldRefreshImpostor(state, moved, quality.impostorIntervalMs * 0.55, quality, quality.liveWeight * 0.9)).toBe(true);
  });
});

describe('render-target memory estimates', () => {
  it('accounts for colour, depth and multisampling in a stable relative model', () => {
    expect(estimateRenderTargetBytes(100, 50, { depth: false, samples: 0 })).toBe(20_000);
    expect(estimateRenderTargetBytes(100, 50, { depth: true, samples: 0 })).toBe(40_000);
    expect(estimateRenderTargetBytes(100, 50, { depth: true, samples: 4 })).toBe(180_000);
    expect(estimateRenderTargetBytes(100, 50, { depth: true, samples: 0, type: 1016 })).toBe(60_000);
  });
});
