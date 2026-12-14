import { describe, it, expect, vi } from 'vitest';
import { advance, metersInCell, toWorldFrame } from '../src/atlas.js';
import { createBoundaryPlot, shapeContains } from '../src/boundaries.js';
import { fetchBoundaryMetadata } from '../src/worlds.js';
import { boundary as seijakuBoundary } from '../worlds/seijaku/world.js';

describe('Seijaku fence-aligned plot', () => {
  const plot = createBoundaryPlot(seijakuBoundary, { unitsPerMeter: 1 });
  const plotAt = (i, j) => i === 0 && j === 0 ? plot : 300;

  it.each([
    [{ i: 1, j: 0, u: -0.999, v: -0.3 }, -0.5, 0, { u: -1, v: -0.3 }],
    [{ i: -1, j: 0, u: 0.999, v: 0.3 }, 0.5, -0.2, { u: 1, v: 0.3 - 0.2 / 300 }],
    [{ i: 0, j: 1, u: 0.3, v: -0.999 }, 0, -0.5, { u: 0.3, v: -1 }],
    [{ i: 0, j: -1, u: -0.3, v: 0.999 }, 0.2, 0.5, { u: -0.3 + 0.2 / 300, v: 1 }],
  ])('does not skip Seijaku when crossing a non-overlapping seam from %o', (start, dx, dz, edge) => {
    const end = advance(start, dx, dz, plotAt);
    expect(end).toMatchObject({ i: start.i, j: start.j });
    expect(end.u).toBeCloseTo(edge.u);
    expect(end.v).toBeCloseTo(edge.v);
  });

  it('crosses only one cell when stepping from an inside corner toward a shared edge', () => {
    const start = { i: 0, j: 0, u: 0.99, v: 0.99 };
    const end = advance(start, 0.2, 0.2, plotAt);
    expect(end).toMatchObject({ i: 0, j: 1 });
    const fromGarden = metersInCell(end, 0, 0, plotAt);
    const startMeters = metersInCell(start, 0, 0, plotAt);
    expect(fromGarden.x - startMeters.x).toBeCloseTo(0.2);
    expect(fromGarden.z - startMeters.z).toBeCloseTo(0.2);
  });

  it('includes the wall caps and gate roof, but not the decorative lawn beyond them', () => {
    for (const [x, z] of [[-15.33, -27.33], [14.33, 31.33], [0.05, 31.99]]) {
      expect(shapeContains(plot.shape, x, z)).toBe(true);
    }
    expect(shapeContains(plot.shape, 0, 32.01)).toBe(false);
    expect(shapeContains(plot.shape, 14.35, 0)).toBe(false);
  });

  it.each([
    ['west', -1, 0, -0.84], ['east', 1, 0, -0.84],
    ['north', 0, -1, 0.85], ['south', 0, 1, 0.85],
  ])('crosses just outside the %s fence, even off the plot centreline', (side, di, dj, tangent) => {
    const position = { i: 0, j: 0, u: di || tangent, v: dj || tangent };
    const world = { origin: plot.frame.center, yaw: plot.frame.yaw };
    const before = toWorldFrame(world, metersInCell(position, 0, 0, plotAt), 0);
    expect(shapeContains(plot.shape, before.x, before.z), side).toBe(true);
    const crossed = advance(position, di * 0.05, dj * 0.05, plotAt);
    expect(crossed).toMatchObject({ i: di, j: dj });
    const after = toWorldFrame(world, metersInCell(crossed, 0, 0, plotAt), 0);
    expect(shapeContains(plot.shape, after.x, after.z), side).toBe(false);
  });
});

describe('fetchBoundaryMetadata', () => {
  it('imports world.js metadata and attaches validated plots before construction', async () => {
    const urls = [];
    const manifests = await fetchBoundaryMetadata(new URL('https://example.test/worlds/'), [
      { id: 'circle-world', unitsPerMeter: 2 },
      { id: 'rect-world', unitsPerMeter: 1, origin: [4, 5], yaw: 0.25 },
    ], async url => {
      urls.push(String(url));
      if (url.includes('circle-world')) {
        return { boundary: { shape: { type: 'circle', center: [0, 0], radius: 20 } } };
      }
      return {
        preload: ['upstream/model.glb', 42, ''],
        boundary: {
          plot: { center: [1, 2], yaw: 0.5 },
          shape: { type: 'rect', center: [1, 2], width: 30, depth: 10, rotation: 0.25 },
        },
      };
    });
    expect(urls).toEqual([
      'https://example.test/worlds/circle-world/world.js',
      'https://example.test/worlds/rect-world/world.js',
    ]);
    expect(manifests).toHaveLength(2);
    expect(manifests[0].plot.edges).toEqual({ west: 10, east: 10, north: 10, south: 10 });
    expect(manifests[0].plot.bands.east).toBeCloseTo(2);
    expect(manifests[1].plot.frame).toEqual({ center: [1, 2], yaw: 0.5, unitsPerMeter: 1 });
    expect(manifests[1].boundary.shape.type).toBe('rect');
    expect(manifests[1].preload).toEqual(['upstream/model.glb']);
  });

  it('skips missing or invalid boundaries and reports them', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const manifests = await fetchBoundaryMetadata(new URL('https://example.test/worlds/'), [
      { id: 'missing' }, { id: 'invalid' }, { id: 'outside' },
    ], async url => {
      if (url.includes('invalid')) return { boundary: { shape: { type: 'polygon' } } };
      if (url.includes('outside')) {
        return { boundary: { plot: { center: [99, 0] }, shape: { type: 'circle', center: [0, 0], radius: 10 } } };
      }
      return {};
    });
    expect(manifests).toEqual([]);
    expect(error).toHaveBeenCalledTimes(3);
    expect(error.mock.calls.map(call => String(call[1])).join('\n')).toMatch(/skipping world/);
    error.mockRestore();
  });
});
