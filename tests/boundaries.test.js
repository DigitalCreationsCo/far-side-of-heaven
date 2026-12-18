import { describe, it, expect } from 'vitest';
import {
  EDGE_FADE_FRACTION, validateWorldBoundary, normalizeBoundaryShape, boundaryPlotFrame, shapeContains,
  rayDistanceToShape, plotAxes, scenePointFromPlotMeters, edgeDistancesAt, centerEdgeDistances,
  fadeBandsOf, createBoundaryPlot, uniformEdges, edgesOf, metersFromNormalised, normalisedFromMeters,
  distancesInPlot, bandsOf, clippingPlaneSpecs, seamIsOpen,
} from '../src/boundaries.js';

const rect = { type: 'rect', center: [0, 0], width: 20, depth: 10 };
const circle = { type: 'circle', center: [0, 0], radius: 10 };
const frame = (extra = {}) => ({ center: [0, 0], yaw: 0, unitsPerMeter: 1, ...extra });

describe('validateWorldBoundary', () => {
  it('accepts an opening without a span across the entire edge', () => {
    const plot = createBoundaryPlot({ shape: rect, openings: [{ side: 'west' }] }, {});
    expect(seamIsOpen(plot, 'west', -100)).toBe(true);
    expect(seamIsOpen(plot, 'west', 100)).toBe(true);
    expect(seamIsOpen(plot, 'east', 0)).toBe(false);
  });
  it('accepts complete rectangle and circle boundaries', () => {
    expect(validateWorldBoundary({ plot: { center: [0, 0], yaw: 0 }, shape: rect })).toEqual([]);
    expect(validateWorldBoundary({ plot: { center: [0, 0] }, shape: circle })).toEqual([]);
  });

  it('validates optional floor and neighbour clipping metadata without changing traversal geometry', () => {
    const plain = createBoundaryPlot({ shape: rect }, {});
    const elevated = createBoundaryPlot({ shape: rect, floor: 1, impostorClip: true, materialShape: 'unbounded' }, {});
    expect(plain.floor).toBe(0);
    expect(plain.impostorClip).toBe(false);
    expect(elevated.floor).toBe(1);
    expect(elevated.impostorClip).toBe(true);
    expect(elevated.edges).toEqual(plain.edges);
    expect(elevated.shape).toEqual(plain.shape);
    expect(elevated.materialShape).toBeNull();
    expect(validateWorldBoundary({ shape: rect, floor: '1', impostorClip: 1 })).toEqual([
      'floor must be a finite level', 'impostorClip must be boolean',
    ]);
  });

  it('validates and applies custom edgeFadeFraction', () => {
    const defaultPlot = createBoundaryPlot({ shape: rect }, {});
    const customPlot = createBoundaryPlot({ shape: rect, edgeFadeFraction: 0.4 }, {});
    expect(defaultPlot.edgeFadeFraction).toBe(EDGE_FADE_FRACTION);
    expect(customPlot.edgeFadeFraction).toBe(0.4);
    expect(customPlot.bands.west).toBe(10 * 0.4); // width/2 * fraction
    expect(defaultPlot.bands.west).toBe(10 * EDGE_FADE_FRACTION);
    expect(validateWorldBoundary({ shape: rect, edgeFadeFraction: -0.1 }))
      .toContain('edgeFadeFraction must be a number between 0 and 1');
    expect(validateWorldBoundary({ shape: rect, edgeFadeFraction: 1.5 }))
      .toContain('edgeFadeFraction must be a number between 0 and 1');
    expect(validateWorldBoundary({ shape: rect, edgeFadeFraction: '0.3' }))
      .toContain('edgeFadeFraction must be a number between 0 and 1');
  });

  it('reports malformed containers and rectangle fields', () => {
    expect(validateWorldBoundary(null)).toEqual(['boundary must be an object']);
    expect(validateWorldBoundary({ shape: null })).toEqual(['shape must be an object']);
    const problems = validateWorldBoundary({
      plot: { center: [0], yaw: 'no' },
      shape: { type: 'rect', center: [0], width: 0, depth: Number.NaN, rotation: 'turn' },
    });
    expect(problems).toContain('plot.center must be [x, z] in scene units');
    expect(problems).toContain('plot.yaw must be a number of radians');
    expect(problems).toContain('shape.center must be [x, z] in scene units');
    expect(problems).toContain('shape.width must be a positive number of scene units');
    expect(problems).toContain('shape.depth must be a positive number of scene units');
    expect(problems).toContain('shape.rotation must be a number of radians');
  });

  it('reports malformed circle fields and unknown shape types', () => {
    expect(validateWorldBoundary({ shape: { type: 'circle', center: [0, 0], radius: -1 } }))
      .toContain('shape.radius must be a positive number of scene units');
    expect(validateWorldBoundary({ shape: { type: 'polygon' } })).toContain('shape.type must be "rect" or "circle"');
    expect(validateWorldBoundary({ plot: null, shape: circle })).toContain('plot must be an object');
  });
});

describe('shape math', () => {
  it('normalises copies and rejects unknown shapes', () => {
    const normalised = normalizeBoundaryShape({ ...rect, rotation: undefined });
    expect(normalised.rotation).toBe(0);
    expect(normalised.center).not.toBe(rect.center);
    expect(() => normalizeBoundaryShape({ type: 'mesh' })).toThrow(/rect.*circle/);
  });

  it('tests containment for circles and rotated rectangles', () => {
    expect(shapeContains(circle, 6, 8)).toBe(true);
    expect(shapeContains(circle, 7, 8)).toBe(false);
    const rotated = { ...rect, rotation: Math.PI / 2 };
    expect(shapeContains(rotated, 4, 9)).toBe(true);
    expect(shapeContains(rotated, 6, 2)).toBe(false);
  });

  it('raycasts rectangles, circles, misses and degenerate rays', () => {
    expect(rayDistanceToShape(rect, 0, 0, 1, 0)).toBeCloseTo(10);
    expect(rayDistanceToShape(rect, 0, 0, 0, -1)).toBeCloseTo(5);
    expect(rayDistanceToShape(circle, 3, 0, 1, 0)).toBeCloseTo(7);
    expect(rayDistanceToShape(circle, 20, 20, 1, 0)).toBe(Infinity);
    expect(rayDistanceToShape(circle, 0, 0, 0, 0)).toBe(Infinity);
    expect(rayDistanceToShape(rect, 0, 0, 0, 0)).toBe(Infinity);
    expect(rayDistanceToShape(rect, 20, 0, -1, 0)).toBeCloseTo(10);
    expect(rayDistanceToShape(rect, 20, 20, 1, 0)).toBe(Infinity);
    expect(rayDistanceToShape(rect, 20, 20, -1, 0)).toBe(Infinity);
  });
});

describe('plot frames and distances', () => {
  it('uses adapter plot metadata before legacy manifest placement', () => {
    const boundary = { plot: { center: [4, 6], yaw: 0.25 }, shape: circle };
    expect(boundaryPlotFrame({ origin: [1, 2], yaw: 0.5, unitsPerMeter: 3 }, boundary)).toEqual({
      center: [4, 6], yaw: 0.25, unitsPerMeter: 3,
    });
    expect(boundaryPlotFrame({ origin: [1, 2], yaw: 0.5, unitsPerMeter: 3 }, {})).toEqual({
      center: [1, 2], yaw: 0.5, unitsPerMeter: 3,
    });
    expect(boundaryPlotFrame({}, undefined)).toEqual({ center: [0, 0], yaw: 0, unitsPerMeter: 1 });
  });

  it('computes yaw-aware axes and scene points', () => {
    const yawFrame = frame({ yaw: Math.PI / 2, unitsPerMeter: 2, center: [10, 20] });
    expect(plotAxes(yawFrame).east[0]).toBeCloseTo(0);
    expect(plotAxes(yawFrame).east[1]).toBeCloseTo(-2);
    expect(plotAxes(yawFrame).south[0]).toBeCloseTo(2);
    expect(plotAxes(yawFrame).south[1]).toBeCloseTo(0);
    const [x, z] = scenePointFromPlotMeters(yawFrame, 3, 4);
    expect(x).toBeCloseTo(18);
    expect(z).toBeCloseTo(14);
  });

  it('accounts for unitsPerMeter exactly once', () => {
    const edges = edgeDistancesAt(rect, frame({ unitsPerMeter: 2 }), 0, 0);
    expect(edges).toEqual({ west: 5, east: 5, north: 2.5, south: 2.5 });
    expect(centerEdgeDistances(rect, frame())).toEqual({ west: 10, east: 10, north: 5, south: 5 });
    expect(fadeBandsOf(edges)).toEqual({ west: 1, east: 1, north: 0.5, south: 0.5 });
    expect(EDGE_FADE_FRACTION).toBe(0.2);
  });

  it('raycasts shape edges from off-centre positions', () => {
    const distances = edgeDistancesAt(circle, frame(), 3, 0);
    expect(distances.west).toBeCloseTo(13);
    expect(distances.east).toBeCloseTo(7);
    expect(distances.north).toBeCloseTo(Math.sqrt(91));
    expect(distances.south).toBeCloseTo(Math.sqrt(91));
    expect(edgeDistancesAt(circle, frame(), 20, 0).east).toBe(0);
  });

  it('uses rectangular cell topology when a circle corner is outside the circular footprint', () => {
    // (8, 8) is outside a radius-10 circle but still inside the atlas cell corner. Exact circle
    // raycasts are zero on two sides there, which would make every neighbouring world fully opaque.
    const distances = edgeDistancesAt(circle, frame(), 8, 8);
    expect(distances).toEqual({ west: 18, east: 2, north: 18, south: 2 });
  });

  it('uses the same virtual cell topology outside a rotated rectangular footprint', () => {
    const rotated = { type: 'rect', center: [0, 0], width: 20, depth: 10, rotation: Math.PI / 4 };
    const rotatedFrame = frame({ yaw: Math.PI / 8 });
    const centre = centerEdgeDistances(rotated, rotatedFrame);
    const outside = edgeDistancesAt(rotated, rotatedFrame, centre.east * 0.9, centre.south * 0.9);
    expect(shapeContains(rotated, ...scenePointFromPlotMeters(rotatedFrame, centre.east * 0.9, centre.south * 0.9))).toBe(false);
    expect(outside.west).toBeCloseTo(centre.west + centre.east * 0.9);
    expect(outside.east).toBeCloseTo(centre.east * 0.1);
    expect(outside.north).toBeCloseTo(centre.north + centre.south * 0.9);
    expect(outside.south).toBeCloseTo(centre.south * 0.1);
  });
});

describe('boundary plots and coordinate conversion', () => {
  it('creates validated plots with asymmetric edges and exact distance callbacks', () => {
    const plot = createBoundaryPlot(
      { plot: { center: [0, 0], yaw: 0 }, shape: { type: 'rect', center: [5, 0], width: 20, depth: 10 } },
      { unitsPerMeter: 1 },
    );
    expect(plot.edges.west).toBeCloseTo(5);
    expect(plot.edges.east).toBeCloseTo(15);
    expect(plot.bands.west).toBeCloseTo(1);
    expect(plot.distancesAt(1, 0).east).toBeCloseTo(14);
  });

  it('rejects invalid boundaries, outside plot centres and zero-width geometry', () => {
    expect(() => createBoundaryPlot(null, {})).toThrow(/boundary must be an object/);
    expect(() => createBoundaryPlot({ plot: { center: [30, 0] }, shape: rect }, {})).toThrow(/inside the boundary/);
    expect(() => createBoundaryPlot({ shape: circle }, { unitsPerMeter: 0 })).toThrow(/edge distance/);
  });

  it('converts asymmetric normalised and metric coordinates in both directions', () => {
    const edges = { west: 10, east: 20, north: 30, south: 40 };
    expect(metersFromNormalised(-0.5, 0.5, edges)).toEqual({ x: -5, z: 20 });
    expect(normalisedFromMeters(10, -15, edges)).toEqual({ u: 0.5, v: -0.5 });
    expect(metersFromNormalised(0, 0, 10)).toEqual({ x: 0, z: 0 });
    expect(uniformEdges(7)).toEqual({ west: 7, east: 7, north: 7, south: 7 });
    expect(edgesOf({ edges })).toEqual(edges);
    expect(() => edgesOf({ west: 1, east: 1, north: 1 })).toThrow(/south/);
  });

  it('uses exact boundary distance callbacks or linear legacy distances', () => {
    const exact = { edges: uniformEdges(10), distancesAt: () => ({ west: 1, east: 2, north: 3, south: 4 }) };
    expect(distancesInPlot(exact, 0, 0)).toEqual({ west: 1, east: 2, north: 3, south: 4 });
    expect(distancesInPlot({ west: 10, east: 20, north: 30, south: 40 }, 5, -10)).toEqual({
      west: 15, east: 15, north: 20, south: 50,
    });
    expect(bandsOf(uniformEdges(10), 4)).toEqual({ west: 4, east: 4, north: 4, south: 4 });
    expect(bandsOf(uniformEdges(10), { east: 2 })).toEqual({ east: 2 });
    expect(bandsOf(uniformEdges(10))).toEqual({ west: 2, east: 2, north: 2, south: 2 });
  });
});

describe('clipping plane specs', () => {
  const signedDistance = (plane, x, z) => plane.normal[0] * x + plane.normal[2] * z + plane.constant;

  it('creates inward rectangle planes in rotated scene space', () => {
    const rotated = { ...rect, rotation: Math.PI / 2 };
    const planes = clippingPlaneSpecs(rotated);
    expect(planes).toHaveLength(4);
    for (const plane of planes) expect(signedDistance(plane, 0, 0)).toBeGreaterThan(0);
    expect(Math.min(...planes.map(plane => signedDistance(plane, 6, 0)))).toBeLessThan(0);
    expect(Math.min(...planes.map(plane => signedDistance(plane, 0, 11)))).toBeLessThan(0);
    expect(Math.min(...planes.map(plane => signedDistance(plane, 0, 9)))).toBeGreaterThanOrEqual(0);
  });

  it('inscribes circle clipping polygons conservatively', () => {
    const planes = clippingPlaneSpecs(circle, 16);
    expect(planes).toHaveLength(16);
    for (const plane of planes) expect(signedDistance(plane, 0, 0)).toBeGreaterThan(0);
    expect(Math.min(...planes.map(plane => signedDistance(plane, 10.1, 0)))).toBeLessThan(0);
    expect(Math.min(...planes.map(plane => signedDistance(plane, 5, 5)))).toBeGreaterThanOrEqual(0);
    expect(clippingPlaneSpecs(circle, 2)).toHaveLength(8);
  });
});
