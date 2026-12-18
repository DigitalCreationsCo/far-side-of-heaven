import { describe, expect, it, vi } from 'vitest';
import {
  createQualityController, estimateRenderTargetBytes, QUALITY_TIERS, IMPOSTOR_OVERSCAN, impostorFov,
  rememberImpostorRefresh, qualityTierIndex, coverageScaleForCell, renderScaleForCell, selectRenderLayers, shouldRefreshImpostor,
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

  it('permits repeated uses of one world at different cell poses', () => {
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

  it('keeps the closest active seam on camera turns even when the farther neighbour has higher opacity', () => {
    const current = { i: 0, j: 0, weight: 1 };
    const north = { i: 0, j: -1, active: true, weight: 0.001, distance: 2 };
    const south = { i: 0, j: 1, active: true, weight: 0.9, distance: 10 };
    const slots = [current, north, south];
    for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      expect(selectRenderLayers(slots, current, { heading })).toEqual([current, north]);
    }
  });

  it('selects the closest edge neighbour at the beginning of its zero-opacity reveal', () => {
    const current = { i: 0, j: 0, weight: 1 };
    const north = { i: 0, j: -1, active: true, weight: 0, distance: 30 };
    const diagonal = { i: 1, j: -1, active: true, weight: 1, distance: 32 };
    expect(selectRenderLayers([current, diagonal, north], current)).toEqual([current, north]);
  });

  it('holds a sky-only seam contributor until its crossing transition ends', () => {
    const current = { i: 0, j: 0, weight: 1 };
    const north = { i: 0, j: -1, weight: 1, active: true, distance: 2 };
    const sky = { i: 0, j: 1, weight: 0, skyWeight: 0.3 };
    expect(selectRenderLayers([current, north, sky], current)).toEqual([current, sky]);
    expect(selectRenderLayers([current, north, { ...sky, skyWeight: 0 }], current)).toEqual([current, north]);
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
    // A 5ms/23ms alternation averages 14ms. Even though individual expensive frames exceed the
    // good-frame threshold, the sustained average is fast enough to justify careful recovery.
    for (let frame = 0; frame < 220; frame++) {
      controller.observe(frame % 2 ? 23 : 5, changedAt + 100 + frame * 40);
    }
    expect(controller.tierIndex()).toBe(0);

    const locked = createQualityController({ initialTier: 3, locked: true });
    for (let frame = 0; frame < 300; frame++) locked.observe(1, frame * 4);
    expect(locked.tierIndex()).toBe(3);
  });

  it('keeps only the occupied or shared colour pipeline at full resolution', () => {
    const quality = QUALITY_TIERS[0];
    expect(renderScaleForCell({ isCurrent: true, quality })).toBe(1);
    expect(renderScaleForCell({ sameWorldAsCurrent: true, quality })).toBe(1);
    expect(renderScaleForCell({ quality })).toBeCloseTo(quality.impostorScale * IMPOSTOR_OVERSCAN);
    expect(coverageScaleForCell({ isCurrent: true, quality })).toBe(1);
    expect(coverageScaleForCell({ quality })).toBe(renderScaleForCell({ quality }));
    expect(Math.tan(impostorFov(60) * Math.PI / 360) / Math.tan(Math.PI / 6)).toBeCloseTo(IMPOSTOR_OVERSCAN);
  });
});

describe('view-dependent impostor refresh', () => {
  const quality = QUALITY_TIERS[0];
  const pose = { x: 0, y: 1.7, z: 0, heading: 0, pitch: 0 };

  it('refreshes the first frame, then only after motion, rotation, or staleness', () => {
    expect(shouldRefreshImpostor(null, pose, 0, quality)).toBe(true);
    const state = rememberImpostorRefresh({}, pose, 0);
    expect(shouldRefreshImpostor(state, { ...pose, x: 10 }, 50, quality)).toBe(false);
    expect(shouldRefreshImpostor(state, { ...pose, x: 0.1 }, 100, quality)).toBe(false);
    expect(shouldRefreshImpostor(state, { ...pose, x: 0.3 }, 100, quality)).toBe(true);

    const turned = rememberImpostorRefresh({}, pose, 0);
    expect(shouldRefreshImpostor(turned, { ...pose, heading: 0.03 }, 100, quality)).toBe(true);
    expect(shouldRefreshImpostor(turned, pose, 286, quality)).toBe(true);
  });

  it('refreshes high-weight impostors sooner near the seam', () => {
    const state = rememberImpostorRefresh({}, pose, 0);
    const moved = { ...pose, x: quality.impostorDistanceMeters * 0.8 };
    expect(shouldRefreshImpostor(state, moved, quality.impostorIntervalMs, quality, 0)).toBe(false);
    expect(shouldRefreshImpostor(state, moved, quality.impostorIntervalMs * 0.55, quality, 0.9)).toBe(true);
  });

  it.each(QUALITY_TIERS)('keeps $name impostors legible and responsive to small turns near the seam', quality => {
    expect(renderScaleForCell({ quality })).toBeGreaterThanOrEqual(0.42);
    const state = rememberImpostorRefresh({}, pose, 0);
    expect(shouldRefreshImpostor(state, { ...pose, pitch: 0.04 }, 85, quality, 1)).toBe(true);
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

it.each(QUALITY_TIERS)('keeps full-size film impostors on the colour and depth grid at $name', quality => {
  const options = { isCurrent: false, sameWorldAsCurrent: false, quality, fullSizeImpostor: true };
  expect(renderScaleForCell(options)).toBe(1);
  expect(coverageScaleForCell(options)).toBe(1);
});

it('targets 60 Hz without reallocating for one stall and responds to recurring missed frames', () => {
  const c = createQualityController();
  expect(c.frameBudgetMs()).toBeCloseTo(16.66667);
  for (let i = 0; i < 30; i++) c.observe(i === 10 ? 600 : 1000 / 60, i * 17);
  expect(c.quality().name).toBe('high');
  for (let i = 30; i < 40; i++) c.observe(1000 / 30, i * 17);
  expect(c.quality().name).toBe('balanced');
});
