import { describe, it, expect } from 'vitest';
import { advance, blendAt } from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { selectRenderLayers } from '../src/performance.js';
import { createPortalTransition } from '../src/transitions.js';
import {
  assetPrefetchDepths, createAssetPrefetchPlan, createStreamingPlan, plotRadius, prefetchDepth,
  prefetchDepths, TRANSITION_OUTER_FRACTION,
} from '../src/streaming.js';

function mapWithPlot(plot, idPrefix = 'cell') {
  const atlas = { worldAt: (i, j) => ({ id: `${idPrefix}:${i},${j}`, plot }) };
  const plotAt = () => plot;
  const plan = createStreamingPlan(atlas);
  const visit = (position, enteredFrom) => {
    const blend = blendAt(position, plotAt, undefined, enteredFrom, true);
    return { ids: plan(position, blend), visible: blend.slots.filter(slot => slot.visible) };
  };
  return { atlas, plotAt, visit };
}

describe('streaming prefetch boundaries', () => {
  it('preloads at least as early as an overridden reveal range', () => {
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 250 },
      portal: { minNeighborRangeMeters: 200 } }, {});
    expect(prefetchDepths({ plot }).east).toBeGreaterThanOrEqual(200);
    expect(assetPrefetchDepths({ plot }).east).toBeGreaterThanOrEqual(200);
  });
  it('starts positional preload outside the visual fade band on every side', () => {
    const plot = { edges: { west: 10, east: 20, north: 30, south: 40 }, bands: { west: 2, east: 4, north: 6, south: 8 } };
    const depths = { west: 8, east: 16, north: 24, south: 32 };
    const cases = [
      ['u', -1, 'west'], ['u', 1, 'east'], ['v', -1, 'north'], ['v', 1, 'south'],
    ];
    for (const [axis, sign, side] of cases) {
      const { visit } = mapWithPlot(plot);
      const edge = plot.edges[side], depth = depths[side];
      const coordinateFor = distance => sign * (edge - distance) / edge;
      const centre = { i: 0, j: 0, u: 0, v: 0 };
      expect(visit(centre).ids.length).toBe(1);
      expect(visit({ ...centre, [axis]: coordinateFor(depth + 0.05) }).ids.length, `${side} outside preload`).toBe(1);
      expect(visit({ ...centre, [axis]: coordinateFor(depth - 0.05) }).ids.length, `${side} inside preload`).toBe(2);
    }
  });

  it('maintains a build and fetch lead before the new reveal threshold on large plots', () => {
    expect(prefetchDepths({ halfSize: 220 }).east).toBe(164);
    expect(assetPrefetchDepths({ halfSize: 220 }).east).toBe(209);
    expect(prefetchDepths({ halfSize: 300 }).east).toBe(180);
    expect(assetPrefetchDepths({ halfSize: 300 }).east).toBe(240);
    expect(prefetchDepths({ halfSize: 10000 }).east).toBe(2120);
    expect(assetPrefetchDepths({ halfSize: 10000 }).east).toBe(2180);
  });

  it('keeps legacy scalar prefetch behaviour compatible', () => {
    const atlas = { worldAt: (i, j) => ({ id: `${i},${j}`, halfSize: 100 }) };
    expect(prefetchDepths(atlas.worldAt(0, 0))).toEqual({ west: 80, east: 80, north: 80, south: 80 });
    expect(prefetchDepth(atlas.worldAt(0, 0))).toBe(80);
    expect(plotRadius({ plot: { west: 10, east: 20, north: 30, south: 40 } })).toBeCloseTo(41.2);
    expect(TRANSITION_OUTER_FRACTION).toBe(0.2);
  });

  it('does not cancel proximity preload while stationary before the first motion sample', () => {
    const plot = { edges: { west: 10, east: 10, north: 10, south: 10 }, bands: { west: 2, east: 2, north: 2, south: 2 } };
    const { visit } = mapWithPlot(plot);
    const nearEastEdge = { i: 0, j: 0, u: 0.3, v: 0 };
    expect(visit(nearEastEdge).ids).toEqual(['cell:0,0', 'cell:1,0']);
    expect(visit(nearEastEdge).ids).toEqual(['cell:0,0', 'cell:1,0']);
    expect(visit({ ...nearEastEdge, u: 0.1 }).ids).toEqual(['cell:0,0']);
  });

  it('does not reprefetch the departed edge while walking away, but admits it when approached again', () => {
    const plot = { edges: { west: 10, east: 10, north: 10, south: 10 }, bands: { west: 2, east: 2, north: 2, south: 2 } };
    const { plotAt, visit } = mapWithPlot(plot);
    let position = { i: 0, j: 0, u: 1, v: 0 };
    let enteredFrom;
    const walk = dx => {
      const before = position;
      position = advance(position, dx, 0, plotAt);
      enteredFrom = position.i !== before.i || position.j !== before.j ? before : enteredFrom;
      return visit(position, enteredFrom).ids;
    };
    expect(walk(0.3)).toEqual(['cell:1,0', 'cell:0,0']);
    expect(walk(1.2)).toEqual(['cell:1,0', 'cell:0,0']);
    expect(walk(1)).toEqual(['cell:1,0']);
    expect(walk(-1)).toEqual(['cell:1,0', 'cell:0,0']);
  });

  it('keeps the actual direction of a diagonal step entering a narrower plot', () => {
    const atlas = { worldAt: (i, j) => ({ id: `${i},${j}`, plot: i === 0 ? 100 : 50 }) };
    const prefetch = createAssetPrefetchPlan(atlas);
    const before = { i: 0, j: 1, u: 1, v: 0.8 };
    prefetch(before);
    const crossed = advance(before, 1, 1, (i, j) => atlas.worldAt(i, j).plot);
    expect(prefetch(crossed)).toEqual(['1,2']);
  });

  it('keeps the nearest portal neighbour resident as the player moves around a corner', () => {
    const { atlas, plotAt } = mapWithPlot(10);
    const position = { i: 1, j: 0, u: -0.87, v: 0.99 };
    const plan = createStreamingPlan(atlas, { maxResidentWorlds: 2 });
    const portal = createPortalTransition(plotAt);
    const sample = (point, now) => {
      const { blend } = portal(point, now);
      const layers = selectRenderLayers(blend.slots, point);
      const neighbor = layers.find(slot => slot.i !== point.i || slot.j !== point.j);
      return plan(point, blend, neighbor);
    };
    expect(sample(position, 0)).toEqual(['cell:1,0', 'cell:1,1']);
    expect(sample({ ...position, u: -0.99, v: 0.87 }, 260)).toEqual(['cell:1,0', 'cell:0,0']);
  });

  it('uses a broader byte-fetch ring before scene construction', () => {
    const plot = { edges: { west: 10, east: 10, north: 10, south: 10 }, bands: { west: 2, east: 2, north: 2, south: 2 } };
    expect(prefetchDepths({ plot }).east).toBeCloseTo(8);
    expect(assetPrefetchDepths({ plot }).east).toBeCloseTo(9.5);

    const atlas = { worldAt: (i, j) => ({ id: `${i},${j}`, plot }) };
    const plan = createAssetPrefetchPlan(atlas);
    const centre = { i: 0, j: 0, u: 0, v: 0 };
    expect(plan(centre)).toEqual([]);
    // 9m from the east edge is inside the byte ring but outside the 8m scene-build ring.
    expect(plan({ i: 0, j: 0, u: 0.1, v: 0 })).toEqual(['1,0']);
  });
});
