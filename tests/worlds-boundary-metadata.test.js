import { describe, it, expect, vi } from 'vitest';
import { fetchBoundaryMetadata } from '../src/worlds.js';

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
