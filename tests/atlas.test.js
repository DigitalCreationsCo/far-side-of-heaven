import { describe, it, expect } from 'vitest';
import {
  hashCell, random01, smoothstep, tagsOf, similarity, bandMetersOf, createAtlas, advance, metersInCell,
  cellsNear, blendAt, toWorldFrame, validateWorldManifest, createCellPlacement, BAND_METERS, EYE_HEIGHT_METERS,
} from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';

const world = (id, biome, halfSize = 50, extra = {}) => ({ id, biome, halfSize, ...extra });
const worlds = [
  world('canopy', ['forest', 'water']), world('narrows', ['water', 'storm']), world('vespera', ['city', 'water']),
  world('lantern', ['space']), world('seijaku', ['house', 'garden']), world('sublevel', ['house', 'interior'], 10),
];

describe('edge height placement', () => {
  it('pins per-neighbor height alignment through crossing and reversal', () => {
    const base = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 100 } }, {});
    const road = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 100 },
      edgeHeights: { west: { default: 30, neighbors: { lake: 60 } } } }, {});
    const plotAt = i => i === 0 ? base : road;
    const placement = createCellPlacement(plotAt, { worldIdAt: i => i === 0 ? 'lake' : 'road' });
    const start = { i: 0, j: 0, u: 0.9, v: 0 };
    placement.enter(start);
    placement.project(start, 1, 0);
    expect(placement.height(start, 1, 0)).toBe(-60);
    const crossed = advance(start, 20, 0, plotAt, placement);
    expect(placement.height(crossed, 1, 0)).toBe(-60);
    expect(placement.height(crossed, 0, 0)).toBe(0);
    const back = advance(crossed, -20, 0, plotAt, placement);
    expect(placement.height(back, 0, 0)).toBe(0);
  });
});

describe('hashing and easing', () => {
  it('is deterministic and spreads cells over 32 bits', () => {
    expect(hashCell(3, -7)).toBe(hashCell(3, -7));
    expect(hashCell(3, -7)).not.toBe(hashCell(-7, 3));
    expect(hashCell(0, 0, 1)).not.toBe(hashCell(0, 0, 2));
    const r = random01(5, 9);
    expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(1);
  });
  it('smoothsteps with clamping', () => {
    expect(smoothstep(0, 1, -1)).toBe(0); expect(smoothstep(0, 1, 2)).toBe(1); expect(smoothstep(0, 1, 0.5)).toBe(0.5);
  });
});

describe('biome similarity', () => {
  it('normalises tags', () => {
    expect(tagsOf({ biome: ' Space ' })).toEqual(['space']);
    expect(tagsOf({})).toEqual([]);
    expect(tagsOf(null)).toEqual([]);
  });
  it('is a Jaccard index', () => {
    expect(similarity(worlds[0], worlds[1])).toBeCloseTo(1 / 3);
    expect(similarity(worlds[0], worlds[3])).toBe(0);
    expect(similarity(worlds[0], { biome: [] })).toBe(0);
  });
  it('caps the transition band for small worlds', () => {
    expect(bandMetersOf(1000)).toBe(BAND_METERS);
    expect(bandMetersOf(10)).toBeCloseTo(4.5);
  });
});

describe('createAtlas', () => {
  it('validates its input', () => {
    expect(() => createAtlas([])).toThrow(/at least one/);
    expect(() => createAtlas([{ halfSize: 1 }])).toThrow(/id/);
    expect(() => createAtlas([{ id: 'a' }])).toThrow(/halfSize/);
    expect(() => createAtlas(worlds, { matching: 'nope' })).toThrow(/matching/);
    expect(() => createAtlas(worlds, { start: 'missing' })).toThrow(/start/);
  });
  it('places the start world at the origin', () => {
    expect(createAtlas(worlds, { start: 'lantern' }).worldAt(0, 0).id).toBe('lantern');
  });
  it('never puts a world next to itself and is identical for every player', () => {
    for (const matching of ['similar', 'random']) {
      const atlasA = createAtlas(worlds, { matching }), atlasB = createAtlas([...worlds].reverse(), { matching });
      for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
        const here = atlasA.worldAt(i, j);
        expect(atlasB.worldAt(i, j).id).toBe(here.id);
        expect(atlasA.worldAt(i + 1, j)).not.toBe(here);
        expect(atlasA.worldAt(i, j + 1)).not.toBe(here);
      }
    }
  });
  it('prefers similar neighbours when asked to', () => {
    const score = matching => {
      const atlas = createAtlas(worlds, { matching, seed: 3 });
      let total = 0;
      for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) total += similarity(atlas.worldAt(i, j), atlas.worldAt(i + 1, j));
      return total;
    };
    expect(score('similar')).toBeGreaterThan(score('random'));
  });
  it('falls back to random repeats when there are too few worlds', () => {
    const atlas = createAtlas([world('a', 'x'), world('b', 'x')]);
    expect(['a', 'b']).toContain(atlas.worldAt(1, 0).id);
  });
});

describe('movement across worlds of different sizes', () => {
  const halfSizeAt = (i) => (i === 0 ? 50 : 10);
  it('moves inside a cell in metres', () => {
    expect(advance({ i: 0, j: 0, u: 0, v: 0 }, 25, -25, halfSizeAt)).toEqual({ i: 0, j: 0, u: 0.5, v: -0.5 });
  });
  it('carries the overshoot into the neighbour in metres', () => {
    const next = advance({ i: 0, j: 0, u: 0.9, v: 0 }, 10, 0, halfSizeAt);
    expect(next.i).toBe(1); expect(next.u).toBeCloseTo(-0.5);
    const back = advance(next, -10, 0, halfSizeAt);
    expect(back.i).toBe(0); expect(back.u).toBeCloseTo(0.9);
    const north = advance({ i: 0, j: 0, u: 0, v: -0.99 }, 0, -1, halfSizeAt);
    expect(north.j).toBe(-1);
    const south = advance({ i: 0, j: 0, u: 0, v: 0.99 }, 0, 1, halfSizeAt);
    expect(south.j).toBe(1);
  });

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])('crosses ordinary clipped seams toward (%i, %i)', (di, dj) => {
    const clipped = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 }, hardClip: true }, {});
    const plotAt = (i, j) => i === 0 && j === 0 ? clipped : 20;
    const end = advance({ i: 0, j: 0, u: di, v: dj }, di * 0.5, dj * 0.5, plotAt);
    expect(end).toEqual({ i: di, j: dj, u: -di * 0.975 || 0, v: -dj * 0.975 || 0 });
  });

  it('measures positions in a neighbouring cell with consistent metres', () => {
    const here = { i: 0, j: 0, u: 0.9, v: 0 };
    expect(metersInCell(here, 0, 0, halfSizeAt).x).toBeCloseTo(45);
    expect(metersInCell(here, 1, 0, halfSizeAt).x).toBeCloseTo(-15);   // 5 m short of the neighbour's edge
  });
  it('lists the cells to load near borders', () => {
    expect(cellsNear({ i: 0, j: 0, u: 0, v: 0 }, 10, halfSizeAt)).toEqual([[0, 0]]);
    expect(cellsNear({ i: 0, j: 0, u: 0.9, v: -0.9 }, 10, halfSizeAt)).toEqual([[0, 0], [1, 0], [0, -1], [1, -1]]);
    expect(cellsNear({ i: 0, j: 0, u: -0.9, v: 0.9 }, 10, halfSizeAt)).toEqual([[0, 0], [-1, 0], [0, 1], [-1, 1]]);
  });
});

describe('blending at borders', () => {
  const halfSizeAt = () => 100;
  it('shows only the own cell away from borders', () => {
    const blend = blendAt({ i: 0, j: 0, u: 0, v: 0 }, halfSizeAt);
    const visible = blend.slots.filter(slot => slot.visible);
    expect(visible).toEqual([{ i: 0, j: 0, visible: true, weight: 1 }]);
  });
  it('splits evenly on a border and fades across the band', () => {
    const onBorder = blendAt({ i: 0, j: 0, u: 1, v: 0 }, halfSizeAt);
    expect(onBorder.phaseX).toBeCloseTo(0);
    const weights = onBorder.slots.filter(slot => slot.visible).map(slot => slot.weight);
    expect(weights[0]).toBeCloseTo(0.5); expect(weights[1]).toBeCloseTo(0.5);
    const entering = blendAt({ i: 1, j: 0, u: -1 + 12 / 100, v: 0 }, halfSizeAt);
    expect(entering.phaseX).toBeCloseTo(0.5);
    expect(entering.slots[0].i).toBe(0); expect(entering.slots[1].i).toBe(1);
    const corner = blendAt({ i: 0, j: 0, u: 0.99, v: -0.99 }, halfSizeAt);
    expect(corner.slots.filter(slot => slot.visible)).toHaveLength(4);
    expect(corner.slots.reduce((sum, slot) => sum + slot.weight, 0)).toBeCloseTo(1);
  });
});

describe('asymmetric authoritative plots', () => {
  const westCell = { west: 10, east: 20, north: 30, south: 40 };
  const eastCell = { west: 5, east: 5, north: 10, south: 10 };
  const plotAt = i => (i === 0 ? westCell : eastCell);

  it('carries crossings in metres across direction-specific edge distances', () => {
    const entered = advance({ i: 0, j: 0, u: 0.5, v: 0 }, 15, 0, plotAt);
    expect(entered).toMatchObject({ i: 1, j: 0 });
    expect(entered.u).toBeCloseTo(0);
    const returned = advance(entered, -15, 0, plotAt);
    expect(returned.i).toBe(0);
    expect(returned.u).toBeCloseTo(0.5);
  });

  it('measures neighbours using the shared boundary rather than a symmetric centre scale', () => {
    expect(metersInCell({ i: 0, j: 0, u: 0.5, v: 0 }, 1, 0, plotAt).x).toBeCloseTo(-15);
    expect(cellsNear({ i: 0, j: 0, u: 0.9, v: 0 }, 5, plotAt)).toEqual([[0, 0], [1, 0]]);
  });

  it('fades over twenty percent of each asymmetric edge distance', () => {
    const blend = blendAt({ i: 0, j: 0, u: 0.9, v: 0 }, plotAt, undefined, undefined, true);
    const east = blend.slots.find(slot => slot.i === 1 && slot.j === 0);
    expect(east.weight).toBeCloseTo(0.5); // 2 m remain of the 4 m east fade band
  });

  it('uses the circular plot radius for the grid seam on the centreline', () => {
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 } }, { unitsPerMeter: 1 });
    const circular = () => plot;
    const blend = blendAt({ i: 0, j: 0, u: 0.9, v: 0 }, circular, undefined, undefined, true);
    const east = blend.slots.find(slot => slot.i === 1 && slot.j === 0);
    expect(east.weight).toBeCloseTo(0.5); // 1 m remain of the 2 m circular fade band
  });

  it('resumes arrival fades at the opposite edge after a departure fade is complete', () => {
    const uniform = () => 100;
    const opposite = blendAt({ i: 1, j: 0, u: 0.9, v: 0 }, uniform, 20, { i: 0, j: 0 }, true);
    expect(opposite.slots.find(slot => slot.i === 1 && slot.j === 0).weight).toBe(1);
    expect(opposite.slots.find(slot => slot.i === 2 && slot.j === 0).weight).toBeCloseTo(0.5);
    expect(opposite.slots.find(slot => slot.i === 0 && slot.j === 0)?.weight ?? 0).toBe(0);
  });

  it('fades a departure through the high-side edge when entered from that direction', () => {
    const uniform = () => 100;
    const enteredFromEast = blendAt({ i: 0, j: 0, u: 0.9, v: 0 }, uniform, 20, { i: 1, j: 0 }, true);
    expect(enteredFromEast.slots.find(slot => slot.i === 0 && slot.j === 0).weight).toBe(1);
    expect(enteredFromEast.slots.find(slot => slot.i === 1 && slot.j === 0).weight).toBeCloseTo(0.5);
  });

  it('measures reverse horizontal and vertical neighbour offsets across asymmetric plots', () => {
    const cells = new Map([
      ['0,0', { west: 10, east: 20, north: 30, south: 40 }],
      ['-1,0', { west: 3, east: 4, north: 30, south: 40 }],
      ['0,-1', { west: 10, east: 20, north: 5, south: 6 }],
    ]);
    const plotAt = (i, j) => cells.get(`${i},${j}`) ?? cells.get('0,0');
    const position = { i: 0, j: 0, u: -0.5, v: -0.5 };
    expect(metersInCell(position, -1, 0, plotAt).x).toBeCloseTo(9);   // centre gap is 10 + 4 m
    expect(metersInCell(position, 0, -1, plotAt).z).toBeCloseTo(21);  // centre gap is 30 + 6 m
  });
});

describe('toWorldFrame', () => {
  it('scales, rotates and offsets into world units and stands on the ground', () => {
    const pose = toWorldFrame({ unitsPerMeter: 0.5, yaw: Math.PI / 2, origin: [10, 20] }, { x: 4, z: 0 }, 0.1, 1, () => 3);
    expect(pose.x).toBeCloseTo(10); expect(pose.z).toBeCloseTo(18);
    expect(pose.y).toBeCloseTo(3 + (EYE_HEIGHT_METERS + 1) * 0.5);
    expect(pose.heading).toBeCloseTo(0.1 + Math.PI / 2);
  });
  it('uses defaults and ignores invalid ground', () => {
    const pose = toWorldFrame({}, { x: 1, z: 2 }, 0, 0, () => NaN);
    expect(pose).toMatchObject({ x: 1, z: 2, y: EYE_HEIGHT_METERS, heading: 0 });
  });
});

describe('validateWorldManifest', () => {
  const valid = { name: 'X', authors: [{ name: 'a' }], biome: 'forest', halfSize: 10 };
  it('accepts a minimal manifest', () => expect(validateWorldManifest(valid, 'x-1')).toEqual([]));
  it('reports every problem', () => {
    expect(validateWorldManifest(null, 'x')).toHaveLength(1);
    const problems = validateWorldManifest({ authors: [], unitsPerMeter: 0, origin: [1], yaw: 'a', source: {} }, 'Bad Name');
    expect(problems).toHaveLength(9);
  });
});
