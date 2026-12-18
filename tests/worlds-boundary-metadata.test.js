import { describe, it, expect, vi } from 'vitest';
import { advance, createAtlas, createCellPlacement, metersInCell, plotForNeighbors, toWorldFrame } from '../src/atlas.js';
import { createBoundaryPlot, distanceToPlot, shapeContains, validateWorldBoundary } from '../src/boundaries.js';
import { createPortalTransition, neighborRangeMeters } from '../src/transitions.js';
import { selectRenderLayers } from '../src/performance.js';
import { boundary as frozenBoundary } from '../worlds/frozen-battle/world.js';
import frozenManifest from '../worlds/frozen-battle/world.json';
import { fetchBoundaryMetadata } from '../src/worlds.js';
import { boundary as lanternfallBoundary } from '../worlds/lanternfall/world.js';
import lanternfallManifest from '../worlds/lanternfall/world.json';
import { boundary as seijakuBoundary, create as createSeijaku } from '../worlds/seijaku/world.js';
import { boundary as vesperaBoundary } from '../worlds/vespera/world.js';
import vesperaManifest from '../worlds/vespera/world.json';
import { boundary as freeblockBoundary } from '../worlds/freeblock/world.js';
import freeblockManifest from '../worlds/freeblock/world.json';
import { boundary as canopyBoundary } from '../worlds/canopy-passage/world.js';
import canopyManifest from '../worlds/canopy-passage/world.json';
import { boundary as narrowsBoundary } from '../worlds/the-narrows/world.js';
import narrowsManifest from '../worlds/the-narrows/world.json';

describe('FreeBlock orbital impostors', () => {
  it.each([
    ['lanternfall', lanternfallBoundary, lanternfallManifest],
    ['frozen-battle', frozenBoundary, frozenManifest],
  ])('selects %s from the nearest seam despite a much smaller adjacent FreeBlock', (id, boundary, manifest) => {
    const freeblock = { ...freeblockManifest, id: 'freeblock', plot: createBoundaryPlot(freeblockBoundary, freeblockManifest) };
    const orbital = { ...manifest, id, plot: createBoundaryPlot(boundary, manifest) };
    const atlas = createAtlas([freeblock, orbital], { start: freeblock.id });
    const portal = createPortalTransition((i, j) => atlas.worldAt(i, j).plot);
    const position = { i: 0, j: 0, u: 0, v: 0.72 };
    expect(atlas.worldAt(0, 1).id).toBe(id);
    expect(atlas.worldAt(1, 0).id).toBe(freeblock.id);
    const { blend } = portal(position, 0);
    for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const layers = selectRenderLayers(blend.slots, position, { heading });
      expect(layers).toHaveLength(2);
      expect(layers.find(slot => slot.i === 0 && slot.j === 1)).toMatchObject({ active: true });
    }
    const east = { ...position, u: 0.9, v: 0 };
    const eastLayers = selectRenderLayers(portal(east, 260).blend.slots, east);
    expect(eastLayers.find(slot => slot.i === 1 && slot.j === 0)).toMatchObject({ active: true });
  });
});

describe('Frozen Battle → Lanternfall', () => {
  const frozen = createBoundaryPlot(frozenBoundary, frozenManifest);
  const lantern = createBoundaryPlot(lanternfallBoundary, lanternfallManifest);
  const plotAt = (i, j) => i === 0 && j === 0 ? frozen : lantern;

  it('keeps orbital traversal bounds finite while allowing full authored material depth', () => {
    expect(frozen.floor).toBe(1);
    expect(lantern.floor).toBe(1);
    expect(frozen.impostorClip).toBe(false);
    expect(lantern.impostorClip).toBe(false);
    expect(frozen.materialShape).toBeNull();
    expect(lantern.materialShape).toBeNull();
    expect(frozen.edges.east).toBeCloseTo(220);
    expect(lantern.edges.east).toBeCloseTo(300);
  });

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])(
    'reveals the orbital neighbour at the correct metric distance (%i, %i)', (di, dj) => {
      const portal = createPortalTransition(plotAt);
      expect(neighborRangeMeters(frozen, di, dj)).toBeCloseTo(44);
      const outside = { i: 0, j: 0, u: di * 0.79, v: dj * 0.79 };
      const inside = { i: 0, j: 0, u: di * 0.81, v: dj * 0.81 };
      expect(portal(outside, 0).blend.slots).toHaveLength(1);
      const enter = portal(inside, 10);
      const layers = selectRenderLayers(enter.blend.slots, inside);
      expect(layers[1]).toMatchObject({ i: di, j: dj, active: true, weight: 0 });
      expect(portal(inside, 260).blend.slots[1].weight).toBe(1);
      const crossing = advance({ ...inside, u: di, v: dj }, di, dj, plotAt);
      const state = portal(crossing, 500);
      expect(state.blend.slots.find(s => s.i === 0 && s.j === 0)).toMatchObject({ weight: 1, skyWeight: 1 });
      expect(neighborRangeMeters(lantern, -di, -dj)).toBeCloseTo(60);
    },
  );

  it.each([
    ['canopy-passage', canopyBoundary, canopyManifest, true],
    ['the-narrows', narrowsBoundary, narrowsManifest, false],
  ])('uses the %s approach with the intended one-way or outer boundary', (id, boundary, manifest, inner) => {
    const city = createBoundaryPlot(vesperaBoundary, vesperaManifest);
    const source = { ...manifest, id, plot: createBoundaryPlot(boundary, manifest) };
    const pairAt = i => i === 0 ? source.plot : plotForNeighbors(city, { west: id });
    const placement = createCellPlacement(pairAt, { worldIdAt: i => i === 0 ? id : 'vespera' });
    const start = { i: 0, j: 0, u: 1, v: 0 };
    const preview = placement.project(start, 1, 0);
    const expected = inner ? city.entryShapes[0].edges.west : city.edges.west;
    expect(preview.x).toBeCloseTo(-expected);
    const expectedHeight = inner ? 0 : narrowsBoundary.floor * 64 + 1.14 / .24;
    expect(placement.height(start, 1, 0)).toBeCloseTo(expectedHeight);
    const entered = advance(start, 1, 0, pairAt, placement);
    expect(entered.i).toBe(1);
    expect(placement.project(entered, 1, 0).x).toBeCloseTo(preview.x + 1);
    const back = advance(entered, -2, 0, pairAt, placement);
    expect(back.i).toBe(inner ? 1 : 0);
    if (inner) {
      placement.retain([{ i: 1, j: 0 }]);
      const shore = { ...back, u: -.999, v: 0 };
      const outward = advance(shore, -2, 0, pairAt, placement);
      expect(outward.i).toBe(0);
      expect(placement.height(outward, 0, 0)).toBeCloseTo(-1.14 / .24);
    }
  });
});

describe('Vespera shoreline plot', () => {
  const city = createBoundaryPlot(vesperaBoundary, vesperaManifest);
  const orbit = createBoundaryPlot(lanternfallBoundary, lanternfallManifest);
  const plotAt = (i, j) => i === 0 && j === 0 ? city : orbit;

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])(
    'shows the same central seam before crossing and on return from FreeBlock (%i, %i)', (di, dj) => {
      const street = { ...freeblockManifest, id: 'freeblock', plot: createBoundaryPlot(freeblockBoundary, freeblockManifest) };
      const side = di > 0 ? 'west' : di < 0 ? 'east' : dj > 0 ? 'north' : 'south';
      const entry = plotForNeighbors(city, { [side]: 'freeblock' });
      const pairAt = (i, j) => i === 0 && j === 0 ? street.plot : entry;
      const placement = createCellPlacement(pairAt, { worldIdAt: (i, j) => i === 0 && j === 0 ? 'freeblock' : 'vespera' });
      const start = { i: 0, j: 0, u: di, v: dj };
      const projected = placement.project(start, di, dj);
      const scene = toWorldFrame({ origin: city.frame.center, unitsPerMeter: city.frame.unitsPerMeter }, projected, 0);
      expect(scene.x).toBeCloseTo(24 - di * (di > 0 ? 12 : 9.6));
      expect(scene.z).toBeCloseTo(-8 - dj * 15);
      const entered = advance(start, di, dj, pairAt, placement);
      const after = placement.project(entered, di, dj);
      expect(after.x - projected.x).toBeCloseTo(di);
      expect(after.z - projected.z).toBeCloseTo(dj);
      const back = advance(entered, -2 * di, -2 * dj, pairAt, placement);
      expect(back).toMatchObject({ i: 0, j: 0 });
      const returned = placement.project(back, di, dj);
      expect(returned.x - projected.x).toBeCloseTo(-di);
      expect(returned.z - projected.z).toBeCloseTo(-dj);
    },
  );

  it('retains the surveyed headlands in its outer traversal and material envelopes', () => {
    for (const [x, z] of [[124.69, 34], [-120.35, 31], [51, -109.33], [6, 105.58]]) {
      expect(shapeContains(city.materialShape, x, z), `${x},${z}`).toBe(true);
    }
    expect(shapeContains(city.materialShape, 0, 110)).toBe(false);
    expect(city.shape).toEqual(city.materialShape);
  });

  it('keeps the FreeBlock inner edge and Narrows outer edge in the same cell', () => {
    const plot = plotForNeighbors(city, { west: 'freeblock', east: 'the-narrows', north: 'canopy-passage' });
    expect(plot.edges.west).toBeCloseTo(city.entryShapes[0].edges.west);
    expect(plot.edges.east).toBeCloseTo(city.edges.east);
    expect(plot.edges.north).toBeCloseTo(city.edges.north);
  });

  it('resolves each actual atlas neighbour into its matching Vespera edge', () => {
    const worlds = [
      { ...vesperaManifest, id: 'vespera', plot: city },
      { ...freeblockManifest, id: 'freeblock', plot: createBoundaryPlot(freeblockBoundary, freeblockManifest) },
      { ...narrowsManifest, id: 'the-narrows', plot: createBoundaryPlot(narrowsBoundary, narrowsManifest) },
    ];
    const atlas = createAtlas(worlds, { start: 'vespera' });
    const resolved = atlas.worldAt(0, 0).plot;
    for (const [side, di, dj] of [['west', -1, 0], ['east', 1, 0], ['north', 0, -1], ['south', 0, 1]]) {
      const neighbor = atlas.worldAt(di, dj).id;
      expect(resolved.edges[side]).toBeCloseTo(neighbor === 'freeblock'
        ? city.entryShapes[0].edges[side] : city.edges[side]);
    }
  });

  it('spawns on the east promenade, not the structure over the central canal', () => {
    const start = { i: 0, j: 0, u: 0, v: 0 };
    const sceneAt = position => toWorldFrame({
      origin: city.frame.center, unitsPerMeter: city.frame.unitsPerMeter,
    }, metersInCell(position, 0, 0, plotAt), 0);
    expect(sceneAt(start)).toMatchObject({ x: 24, z: -8 });
    expect(sceneAt(advance(start, 0, -3, plotAt)).z).toBeCloseTo(-8.72);
  });

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])(
    'crosses and immediately returns at the shared center of seam (%i, %i)',
    (di, dj) => {
      const start = { i: 0, j: 0, u: di, v: dj };
      const entered = advance(start, di, dj, plotAt);
      expect(entered).toMatchObject({ i: di, j: dj });
      const back = advance(entered, -di * 1.01, -dj * 1.01, plotAt);
      expect(back).toMatchObject({ i: 0, j: 0 });
      expect(back.u).toBeCloseTo(di ? di * (1 - .01 / (di > 0 ? city.edges.east : city.edges.west)) : 0, 6);
      expect(back.v).toBeCloseTo(dj ? dj * (1 - .01 / (dj > 0 ? city.edges.south : city.edges.north)) : 0, 6);
    },
  );

  it.each([
    [1, 0, 0.92], [-1, 0, -0.92], [0, 1, -0.92], [0, -1, 0.92], [1, 0, 1],
  ])('crosses the full cardinal edge (%i, %i) at transverse fraction %f', (di, dj, fraction) => {
    const start = { i: 0, j: 0, u: di || fraction, v: dj || fraction };
    const portal = createPortalTransition(plotAt);
    expect(portal(start, 0).blend.slots.find(slot => slot.i === di && slot.j === dj)?.skyWeight).toBeUndefined();
    const crossed = advance(start, di, dj, plotAt);
    expect(crossed).toMatchObject({ i: di, j: dj });
    expect(portal(crossed, 100).blend.slots.find(slot => slot.i === 0 && slot.j === 0)?.skyWeight).toBe(1);
    expect(di ? crossed.v : crossed.u).toBeCloseTo(fraction);
    const meters = metersInCell(crossed, di, dj, plotAt);
    expect(di ? meters.x + di * orbit.edges.west : meters.z + dj * orbit.edges.north).toBeCloseTo(di || dj);
    const back = advance(crossed, -di * 2, -dj * 2, plotAt);
    expect(back).toMatchObject({ i: 0, j: 0 });
    expect(di ? back.v : back.u).toBeCloseTo(fraction);
  });

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]])(
    'keeps the render placement of neighbor (%i, %i) fixed when strafing',
    (di, dj) => {
      const start = { i: 0, j: 0, u: 0.4, v: -0.3 };
      const moved = advance(start, 7, 12, plotAt);
      const before = metersInCell(start, di, dj, plotAt);
      const after = metersInCell(moved, di, dj, plotAt);
      expect(after.x - before.x).toBeCloseTo(7);
      expect(after.z - before.z).toBeCloseTo(12);
    },
  );

  it('triggers at the traversal edge even where a rounded footprint leaves a gap', () => {
    const portal = createPortalTransition(plotAt);
    const { slots } = portal({ i: 0, j: 0, u: 1, v: 0.3 }).blend;
    expect(slots.find(slot => slot.i === 1 && slot.j === 0)).toMatchObject({ weight: 0, active: true });
    expect(slots.find(slot => slot.i === 1 && slot.j === 0).skyWeight).toBeUndefined();
  });

  it.each([[1, 0], [-1, 0], [0, 1], [0, -1]])(
    'pins approach placement through strafing, crossing, reversal and unload on (%i, %i)',
    (di, dj) => {
      const axis = di ? 'z' : 'x', normal = di ? 'x' : 'z';
      const placement = createCellPlacement(plotAt);
      const portal = createPortalTransition(plotAt, placement);
      const at = fraction => ({ i: 0, j: 0, u: di || fraction, v: dj || fraction });
      const project = (position, i = di, j = dj) => placement.project(position, i, j, { pin: false });
      const approach = at(0.82);
      portal(approach, 0);
      const shown = project(approach);
      expect(shown[axis]).toBeCloseTo(0.82 * 300);
      const seam = advance(approach, 8 * dj, 8 * di, plotAt, placement);
      portal(seam, 300);
      const preview = project(seam);
      expect(preview[axis] - shown[axis]).toBeCloseTo(8 * (di || dj));

      const arrived = advance(seam, di, dj, plotAt, placement);
      const from = project(seam, 0, 0);
      expect(portal(arrived, 400).departedCell).toEqual({ i: 0, j: 0 });
      expect(project(arrived)[axis]).toBeCloseTo(preview[axis]);
      expect(project(arrived, 0, 0)[axis]).toBeCloseTo(from[axis]);
      expect(project(arrived)[normal] - preview[normal]).toBeCloseTo(di || dj);
      expect(project(arrived, 0, 0)[normal] - from[normal]).toBeCloseTo(di || dj);
      expect(placement.delta(seam, arrived)).toEqual({ x: di, z: dj });
      const reversed = advance(arrived, -di * 2, -dj * 2, plotAt, placement);
      portal(reversed, 500);
      expect(project(reversed)[axis]).toBeCloseTo(preview[axis]);

      const far = advance(reversed, -di * 150, -dj * 150, plotAt, placement);
      portal(far, 600);
      expect(portal(far, 2500).blend.slots.some(slot => slot.i === di && slot.j === dj)).toBe(false);
      const later = at(0.2);
      portal(later, 2600);
      expect(project(later)[axis]).toBeCloseTo(60);
    },
  );

  it('enters beyond the short edge without moving the preview or bouncing back to the seam', () => {
    const pairAt = plotAt;
    const placement = createCellPlacement(pairAt);
    const portal = createPortalTransition(pairAt, placement);
    const initial = { i: 0, j: 0, u: 1, v: 0.55 };
    portal(initial);
    const corner = { ...initial, v: 0.98 };
    portal(corner);
    const preview = placement.project(corner, 1, 0);
    expect(preview.z).toBeGreaterThan(orbit.edges.south);
    const entered = advance(corner, 1, 0, pairAt, placement);
    expect(entered.i).toBe(1);
    expect(entered.v * orbit.edges.south).toBeCloseTo(preview.z);
    portal(entered);
    const inward = advance(entered, 0, -1, pairAt, placement);
    expect(inward).toMatchObject({ i: 1, j: 0 });
    expect(inward.v * orbit.edges.south).toBeCloseTo(preview.z - 1);
    const straight = advance(entered, 2, 1e-15, pairAt, placement);
    expect(straight).toMatchObject({ i: 1, j: 0 });
    expect(straight.v).toBeCloseTo(entered.v);
  });
});

describe('Seijaku fence-aligned plot', () => {
  const plot = createBoundaryPlot(seijakuBoundary, { unitsPerMeter: 1 });
  const plotAt = (i, j) => i === 0 && j === 0 ? plot : 300;

  it('keeps the front gate connected when debugging with just Seijaku and Lanternfall', () => {
    const atlas = createAtlas([{ id: 'seijaku', halfSize: 28, plot }, { id: 'lanternfall', halfSize: 300 }],
      { start: 'seijaku' });
    expect(atlas.worldAt(0, 1).id).toBe('lanternfall');
  });

  it('does not open a wall to force a crossing in a Seijaku-only preview', () => {
    const atlas = createAtlas([{ id: 'seijaku', halfSize: 28, plot }]);
    const start = { i: 0, j: 0, u: -1.75 / plot.edges.west, v: 1 };
    expect(advance(start, 0, 0.5, (i, j) => atlas.worldAt(i, j).plot)).toEqual(start);
  });

  it.each(['similar', 'random'])('keeps open-world routes connected in the two-world %s map', matching => {
    const atlas = createAtlas([{ id: 'seijaku', halfSize: 28, plot }, { id: 'lanternfall', halfSize: 300 }],
      { matching, start: 'seijaku' });
    const atlasPlotAt = (i, j) => atlas.worldAt(i, j).plot ?? 300;
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      if (atlas.worldAt(i, j).id === 'seijaku') {
        const start = { i, j, u: -1.75 / plot.edges.west, v: 1 };
        const outside = advance(start, 0, 0.5, atlasPlotAt);
        expect(outside).toMatchObject({ i, j: j + 1 });
        continue;
      }
      // Require an exit to another open world, not a dead end through a courtyard gate.
      const exits = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([di, dj]) => {
        const end = advance({ i, j, u: di, v: dj }, di * 0.5, dj * 0.5, atlasPlotAt);
        return (end.i !== i || end.j !== j) && atlas.worldAt(end.i, end.j).id === 'lanternfall';
      });
      expect(exits.length, `open-world exits from (${i}, ${j})`).toBeGreaterThanOrEqual(2);
    }
  });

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

  it('keeps an inside corner sealed in both directions', () => {
    const start = { i: 0, j: 0, u: 0.99, v: 0.99 };
    expect(advance(start, 0.2, 0.2, plotAt)).toEqual({ i: 0, j: 0, u: 1, v: 1 });
  });

  it('includes the wall caps but excludes the gate overhang and decorative lawn', () => {
    // Inner wall face: [[-15.2, -27.2], [14.2, -27.2], [14.2, 31.2], [-15.2, 31.2]]
    for (const [x, z] of [[-15.15, -27.15], [14.15, 31.15], [0.05, 31.15]]) {
      expect(shapeContains(plot.shape, x, z)).toBe(true);
    }
    expect(shapeContains(plot.shape, 0.05, 31.25)).toBe(false);
    expect(shapeContains(plot.shape, 14.25, 0)).toBe(false);
  });

  it('measures the actual corner distance to the wall rather than a single axis', () => {
    expect(distanceToPlot(plot, plot.edges.east + 3, plot.edges.south + 4)).toBeCloseTo(5);
    expect(distanceToPlot(plot, 0, 0)).toBe(0);
  });

  it('rejects malformed gate and hard-clip metadata', () => {
    expect(validateWorldBoundary({ ...seijakuBoundary, hardClip: 'yes', openings: [null] })).toHaveLength(2);
    expect(validateWorldBoundary({ ...seijakuBoundary, openings: [{ side: 'north', span: [2, 1] }] })).toHaveLength(1);
  });

  it.each([
    ['west', -1, 0, -0.84], ['east', 1, 0, -0.84],
    ['north', 0, -1, 0.85], ['south', 0, 1, 0.85],
  ])('does not cross solid wall at the %s fence', (side, di, dj, tangent) => {
    const position = { i: 0, j: 0, u: di || tangent, v: dj || tangent };
    const world = { origin: plot.frame.center, yaw: plot.frame.yaw };
    const before = toWorldFrame(world, metersInCell(position, 0, 0, plotAt), 0);
    expect(shapeContains(plot.shape, before.x, before.z), side).toBe(true);
    expect(advance(position, di * 0.05, dj * 0.05, plotAt)).toEqual(position);
  });

  it('preserves transverse position and overshoot through the gate, then back again', () => {
    const start = { i: 0, j: 0, u: -1.75 / plot.edges.west, v: 0.9 };
    const entered = advance(start, 0, 0.2, plotAt);
    expect(entered).toMatchObject({ i: 0, j: 1 });
    const before = metersInCell(start, 0, 0, plotAt), after = metersInCell(entered, 0, 0, plotAt);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.z - before.z).toBeCloseTo(0.2);
    expect(advance(entered, 0, -0.2, plotAt).v).toBeCloseTo(start.v);
    expect(advance({ ...entered, u: 0 }, 0, -0.2, plotAt)).toEqual({ ...entered, u: 0, v: -1 });
  });

  it('uses the same authored gate during a placed round trip and still blocks the wall', () => {
    const placement = createCellPlacement(plotAt);
    const portal = createPortalTransition(plotAt, placement);
    const gate = { i: 0, j: 0, u: -1.75 / plot.edges.west, v: 1 };
    const wall = { ...gate, u: 0.5 };
    portal(wall);
    expect(advance(wall, 0, 0.2, plotAt, placement)).toEqual(wall);
    portal(gate);
    const entered = advance(gate, 0, 0.2, plotAt, placement);
    expect(entered).toMatchObject({ i: 0, j: 1 });
    portal(entered);
    expect(placement.project(entered, 0, 0).x).toBeCloseTo(-1.75);
    const back = advance(entered, 0, -0.4, plotAt, placement);
    expect(back).toMatchObject({ i: 0, j: 0 });
    expect(back.u).toBeCloseTo(gate.u);
  });
});

it('opens the authored gate while preserving the sky and making custom effects honor clipping', async () => {
  const effect = { isShaderMaterial: true, uniforms: {}, vertexShader: 'vertex', fragmentShader: 'fragment' };
  const sky = { isShaderMaterial: true, uniforms: { uPano: {} } };
  const scenery = { isShaderMaterial: false };
  const page = {
    window: {
      __scene: {
        traverse: visit => visit({ material: [effect, sky, scenery] }),
        traverseVisible: visit => visit({ material: [effect, sky, scenery] }),
        updateMatrixWorld: vi.fn(),
      },
    },
    dispose: vi.fn(),
  };
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  try {
    const loadPage = vi.fn(async () => page);
    expect(await createSeijaku({ loadPage, quality: 'critical' })).toBe(page);
    const [path, options] = loadPage.mock.calls[0];
    expect(path).toContain('noao');
    expect(options.readyWhen({ document: { getElementById: () => null } })).toBe(true);
    const gate = 'const geos = [], cx = sx * (lw / 2 + 0.01); g.add(leaf);'
      + 'const sill = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w + 0.5, 0.1, 0.56)';
    expect(options.transform(gate)).toContain('leafOffset.add(leaf)');
    expect(() => options.transform('')).toThrow(/front gate/);
    expect(effect.clipping).toBe(true);
    expect(effect.fragmentShader).toContain('#include <clipping_planes_fragment>');
    expect(sky.clipping).toBeUndefined();
    expect(scenery.clipping).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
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
