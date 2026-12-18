import { describe, expect, it, vi } from 'vitest';
import { advance, metersInCell } from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { cellCameraFrame, createPortalTransition, followGround, heightInScene, neighborRangeMeters, rasterReveal, surfaceElevation, FLOOR_HEIGHT_METERS } from '../src/transitions.js';
import { createStreamingPlan } from '../src/streaming.js';

const slotAt = (state, i, j) => state.blend.slots.find(slot => slot.i === i && slot.j === j);
const weightAt = (state, i, j) => slotAt(state, i, j)?.weight ?? 0;

describe('neighbor discovery and departure', () => {
  const at = (distance, radius = 300) => ({ i: 0, j: 0, u: 1 - distance / radius, v: 0 });
  const across = (distance, radius = 300) => ({ i: 1, j: 0, u: -1 + distance / radius, v: 0 });

  it('triggers precisely at the earlier of the outer 20% and 30m from the seam', () => {
    expect(neighborRangeMeters(100, 1, 0)).toBe(30);
    expect(neighborRangeMeters(300, 1, 0)).toBe(60);
    expect(neighborRangeMeters({ west: 50, east: 450, north: 80, south: 200 }, 1, 0)).toBe(90);
    expect(neighborRangeMeters({ west: 50, east: 450, north: 80, south: 200 }, 1, 1)).toBe(40);
    const portal = createPortalTransition(() => 300);
    expect(slotAt(portal(at(60.01), 0), 1, 0)).toBeUndefined();
    expect(slotAt(portal(at(60), 10), 1, 0)).toMatchObject({ active: true, weight: 0 });
    expect(weightAt(portal(at(60), 135), 1, 0)).toBeCloseTo(0.5);
    expect(weightAt(portal(at(60), 260), 1, 0)).toBe(1);
    expect(weightAt(portal(at(58), 500), 1, 0)).toBe(1);
  });

  it('uses metric authored edges rather than raw scene units or destination diameter', () => {
    const plot = createBoundaryPlot({ shape: {
      type: 'rect', center: [0, 0], width: 1600, depth: 400, rotation: 0.3,
    }, plot: { center: [0, 0], yaw: -0.3 } }, { unitsPerMeter: 2 });
    expect(neighborRangeMeters(plot, 1, 0)).toBeCloseTo(80);
    expect(neighborRangeMeters(plot, 0, 1)).toBe(30);
    const portal = createPortalTransition(i => i === 0 ? plot : 1);
    expect(slotAt(portal(at(80.01, 400), 0), 1, 0)).toBeUndefined();
    expect(slotAt(portal(at(79.99, 400), 100), 1, 0)?.active).toBe(true);
  });

  it('applies boundary portal overrides to neighbor distance and fade duration', () => {
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 250 },
      portal: { minNeighborRangeMeters: 200, impostorFadeSeconds: 2 } }, {});
    const portal = createPortalTransition(i => i === 0 ? plot : 250);
    expect(slotAt(portal(at(201, 250), 0), 1, 0)).toBeUndefined();
    expect(slotAt(portal(at(199, 250), 100), 1, 0)?.active).toBe(true);
    expect(weightAt(portal(at(199, 250), 1100), 1, 0)).toBeCloseTo(0.5);
  });

  it('holds the departed layer at full opacity until leaving the receiving edge band', () => {
    const portal = createPortalTransition(i => i === 0 ? 100 : 300);
    portal(at(1, 100), 0);
    const entry = portal(across(1), 300);
    expect(entry.departedCell).toEqual({ i: 0, j: 0 });
    expect(weightAt(entry, 0, 0)).toBe(1);
    expect(weightAt(portal(across(59), 2300), 0, 0)).toBe(1);
    expect(weightAt(portal(across(60.01), 2400), 0, 0)).toBe(1);
    expect(weightAt(portal(across(60.01), 2525), 0, 0)).toBeCloseTo(0.5);
    const far = portal(across(60.01), 2650);
    expect(slotAt(far, 0, 0)).toBeUndefined();
    expect(far.departedCell).toBeNull();
    expect(far.departingOutsideRange).toEqual({ i: 0, j: 0 });
    expect(portal(across(60.01), 3000)).toBe(far);
  });

  it('reverses either geometry fade without jumping and finishes at rest', () => {
    const portal = createPortalTransition(() => 300);
    portal(at(60), 0);
    expect(weightAt(portal(at(61), 125), 1, 0)).toBeCloseTo(0.5);
    expect(weightAt(portal(at(60), 175), 1, 0)).toBeCloseTo(0.216);
    expect(weightAt(portal(at(60), 350), 1, 0)).toBe(1);
    portal(at(61), 400);
    expect(weightAt(portal(at(61), 525), 1, 0)).toBeCloseTo(0.5);
    expect(slotAt(portal(at(61), 650), 1, 0)).toBeUndefined();
  });

  it('keeps diagonal reveals confined to the relevant corner', () => {
    const portal = createPortalTransition(() => 300);
    const position = { i: 0, j: 0, u: 0.9, v: 0 };
    expect(slotAt(portal(position, 0), 1, 1)).toBeUndefined();
    const corner = { ...position, v: 0.9 };
    expect(slotAt(portal(corner, 10), 1, 1)?.active).toBe(true);
    expect(weightAt(portal(corner, 260), 1, 1)).toBe(1);
  });

  it('requests at zero opacity and releases after both the departure and sky finish', () => {
    const garden = { id: 'garden', plot: 100 };
    const orbit = { id: 'orbit', plot: 300 };
    const atlas = { worldAt: (i, j) => (i === 0 && j === 0) ? garden : orbit };
    const portal = createPortalTransition((i,j) => atlas.worldAt(i,j).plot);
    const plan = createStreamingPlan(atlas);
    const near = at(29, 100);
    expect(plan(near, portal(near, 0).blend)).toContain(orbit.id);
    const entry = across(1);
    expect(plan(entry, portal(entry, 300).blend)).toContain(garden.id);
    const far = across(100);
    expect(plan(far, portal(far, 400).blend)).toContain(garden.id);
    const skyOnly = portal(far, 650);
    expect(slotAt(skyOnly, 0, 0)).toMatchObject({ weight: 0 });
    expect(plan(far, skyOnly.blend)).toContain(garden.id);
    const finished = portal(far, 2200);
    expect(plan(far, finished.blend, undefined, finished.departingOutsideRange)).toEqual([orbit.id]);
  });
});

describe('sky seam transition', () => {
  const a = { i: 0, j: 0, u: 1, v: 0 };
  const b = { i: 1, j: 0, u: -0.999, v: 0 };
  it('does not change sky before crossing; completes a 1.9s shift even at rest', () => {
    const portal = createPortalTransition(i => i === 0 ? 50 : 100);
    expect(slotAt(portal({ ...a, u: 0.9 }, 0), 1, 0).skyWeight).toBeUndefined();
    expect(slotAt(portal(a, 500), 1, 0).skyWeight).toBeUndefined();
    expect(slotAt(portal(b, 1000), 0, 0).skyWeight).toBe(1);
    expect(slotAt(portal(b, 1950), 0, 0).skyWeight).toBeCloseTo(0.5);
    expect(slotAt(portal(b, 2899), 0, 0).skyWeight).toBeGreaterThan(0);
    expect(slotAt(portal(b, 2900), 0, 0).skyWeight).toBeUndefined();
  });

  it('reverses the same seam from the current sky mixture', () => {
    const portal = createPortalTransition(() => 100);
    portal(a, 0);
    portal(b, 100);
    const share = slotAt(portal(b, 575), 0, 0).skyWeight;
    expect(share).toBeCloseTo(0.84375);
    expect(slotAt(portal(a, 575), 1, 0).skyWeight).toBeCloseTo(1 - share);
    expect(slotAt(portal(a, 1525), 1, 0).skyWeight).toBeCloseTo((1 - share) / 2);
    expect(slotAt(portal(a, 2475), 1, 0).skyWeight).toBeUndefined();
  });

  it('does not change sky at a closed wall, but starts as soon as a gate is crossed', () => {
    const gated = { west: 25, east: 25, north: 25, south: 25, openings: [{ side: 'south', span: [-1, 1] }] };
    const plotAt = (i, j) => i === 0 && j === 0 ? gated : 50;
    const portal = createPortalTransition(plotAt);
    const wall = { ...a, u: 0.5, v: 1 };
    const blocked = advance(wall, 0, 1, plotAt);
    portal(wall, 0);
    expect(blocked).toEqual(wall);
    expect(portal(blocked, 100).blend.slots.every(slot => !slot.skyWeight)).toBe(true);
    const gate = { ...wall, u: 0 };
    portal(gate, 200);
    const entered = advance(gate, 0, 1, plotAt);
    expect(slotAt(portal(entered, 300), 0, 0).skyWeight).toBe(1);
  });

  it('does not start a sky transition when fast travel jumps to an adjacent cell', () => {
    const portal = createPortalTransition(() => 100);
    portal(a, 0);
    expect(portal(b, 100, { crossedBorder: false }).blend.slots.every(slot => !slot.skyWeight)).toBe(true);
  });

  it('retains sky independent of geometry and does not start transitions on distant teleports', () => {
    const portal = createPortalTransition(() => 100);
    portal(a, 0);
    expect(slotAt(portal(b, 100), 0, 0).skyWeight).toBe(1);
    const far = { ...b, u: 0 };
    portal(far, 200);
    expect(slotAt(portal(far, 450), 0, 0)).toMatchObject({ weight: 0, skyWeight: expect.any(Number) });
    expect(portal({ ...b, i: 10 }, 500).blend.slots.every(slot => !slot.skyWeight)).toBe(true);
  });
});

describe('first-raster reveal', () => {
  it.each(['impostor', 'live'])('starts a preloaded %s at zero and finishes without restarting on promotion', mode => {
    const runtime = { mode };
    const next = (presentable, dt = 0.125) => rasterReveal(runtime, { presentable, dt });
    expect(next(false, 10)).toBe(0);
    expect(next(true, 0.1)).toBe(0);
    expect(next(true)).toBeCloseTo(0.5);
    runtime.mode = 'live';
    expect(next(true)).toBe(1);
    expect(next(false)).toBe(0);
    expect(next(true)).toBe(0);
  });
});

describe('shared atlas elevation', () => {
  const garden = { id: 'garden', plot: { frame: { center: [12, 8], yaw: 0.2, unitsPerMeter: 2 } } };
  const film = { id: 'film', unitsPerMeter: 4 };
  const filmWorld = { adoption: { anchor: { x: 1, y: 350000, z: 3, heading: -1 } } };
  const terraced = { origin: [-32, 6], yaw: 1 };
  const terracedWorld = { instance: { groundDatum: 7, groundAt: vi.fn(() => 9) } };

  it.each([0, 1, -1])('projects the same eye elevation into rotated and offset scenes with lift %s', lift => {
    const meters = { x: 0, z: 0 };
    const a = cellCameraFrame(garden, null, meters, 0);
    const b = cellCameraFrame(film, filmWorld, meters, 0);
    const c = cellCameraFrame(terraced, terracedWorld, meters, 0);
    expect(a.pose).toMatchObject({ x: 12, z: 8, heading: 0.2 });
    expect(b.pose).toMatchObject({ x: 1, z: 3, heading: -1 });
    expect(c.pose).toMatchObject({ x: -32, z: 6, heading: 1 });
    expect(heightInScene(a, 0, lift)).toBeCloseTo((1.7 + lift) * 2);
    expect(heightInScene(b, 0, lift)).toBeCloseTo(350000 + lift * 4);
    expect(heightInScene(c, 0, lift)).toBeCloseTo(7 + 1.7 + lift);
  });

  it('uses floor levels to lift an entire scene while preserving its authored opening view and metric scale', () => {
    const meters = { x: 0, z: 0 };
    const orbital = { ...film, plot: { floor: 1 } };
    const a = cellCameraFrame(garden, null, meters, 0);
    const b = cellCameraFrame(orbital, filmWorld, meters, 0);
    expect(b.floorMeters).toBe(FLOOR_HEIGHT_METERS);
    expect(heightInScene(b, FLOOR_HEIGHT_METERS, 0)).toBeCloseTo(filmWorld.adoption.anchor.y);
    // At a ground-world seam the orbital scene's authored eye is a full floor above the camera.
    expect((filmWorld.adoption.anchor.y - heightInScene(b, 0, 0)) / b.unitsPerMeter).toBeCloseTo(FLOOR_HEIGHT_METERS);
    expect((heightInScene(a, FLOOR_HEIGHT_METERS, 0) - heightInScene(a, 0, 0)) / a.unitsPerMeter).toBeCloseTo(FLOOR_HEIGHT_METERS);
    expect(surfaceElevation(b, {})).toBeNull(); // An elevated orbit still has no collision floor.
    const raised = cellCameraFrame({ ...terraced, plot: { floor: 1 } }, terracedWorld, meters, 0);
    expect(surfaceElevation(raised, terracedWorld.instance)).toBe(FLOOR_HEIGHT_METERS + 2);
    expect(heightInScene(raised, FLOOR_HEIGHT_METERS + 2, 0)).toBeCloseTo(10.7);
    const ground = vi.fn(() => 9);
    expect(surfaceElevation(raised, { groundAt: ground }, { i: 2, j: -3 })).toBe(FLOOR_HEIGHT_METERS + 2);
    expect(ground).toHaveBeenCalledWith(-32, 6, 2, -3);
  });

  it('uses only the current walkable surface and smooths in metres, not in per-scene units', () => {
    const meters = { x: 0, z: 0 };
    const a = cellCameraFrame(terraced, terracedWorld, meters, 0);
    const b = cellCameraFrame(garden, { instance: { groundDatum: NaN } }, meters, 0);
    const currentGround = followGround(undefined, a, terracedWorld.instance, 0.05);
    expect(currentGround).toBe(2);
    expect(terracedWorld.instance.groundAt).toHaveBeenCalledWith(-32, 6);
    expect(heightInScene(a, currentGround, 0) - a.datum).toBeCloseTo(3.7);
    expect((heightInScene(b, currentGround, 0) - b.datum) / b.unitsPerMeter).toBeCloseTo(3.7);
    expect(followGround(currentGround, b, { groundAt: () => NaN }, 0)).toBe(2);
    expect(followGround(currentGround, b, null, 0.05)).toBeCloseTo(2 * Math.exp(-0.45));
  });

  it.each([
    ['east', { i: 0, j: 0, u: 0.99, v: 0 }, 0.5, 0],
    ['west', { i: 0, j: 0, u: -0.99, v: 0 }, -0.5, 0],
    ['south', { i: 0, j: 0, u: 0, v: 0.99 }, 0, 0.5],
    ['north', { i: 0, j: 0, u: 0, v: -0.99 }, 0, -0.5],
  ])('holds vertical alignment across the %s seam and on immediate reversal', (_side, start, dx, dz) => {
    const plotAt = (i, j) => i === 0 && j === 0 ? 10 : 45;
    const across = advance(start, dx, dz, plotAt);
    const returned = advance(across, -dx, -dz, plotAt);
    expect(returned).toMatchObject({ i: start.i, j: start.j });
    expect(returned.u).toBeCloseTo(start.u);
    expect(returned.v).toBeCloseTo(start.v);
    const portal = createPortalTransition(plotAt);
    for (const position of [start, across, returned]) {
      const slots = portal(position).blend.slots.filter(slot => (slot.i === 0 && slot.j === 0)
        || (slot.i === dx / 0.5 && slot.j === dz / 0.5));
      expect(slots).toHaveLength(2);
      for (const slot of slots) {
        const meters = metersInCell(position, slot.i, slot.j, plotAt);
        const camera = slot.i === 0 && slot.j === 0
          ? cellCameraFrame(garden, null, meters, 0)
          : cellCameraFrame(film, filmWorld, meters, 0);
        expect((heightInScene(camera, 0, 2) - camera.datum) / camera.unitsPerMeter).toBeCloseTo(3.7);
      }
    }
  });
});
