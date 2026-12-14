import { describe, expect, it, vi } from 'vitest';
import { advance, blendAt, metersInCell } from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { RENDER_WEIGHT_MIN } from '../src/performance.js';
import { cellCameraFrame, createPortalTransition, departureAfterMove, followGround, heightInScene, layerOpacity } from '../src/transitions.js';
import { createStreamingPlan } from '../src/streaming.js';

it('preserves the topmost cell through a crossing, stationary rotation, and immediate reversal', () => {
  const a = { i: 0, j: 0, u: 0.99, v: 0 };
  const b = { i: 1, j: 0, u: -0.99, v: 0 };
  expect(departureAfterMove(null, a, null)).toBeNull();
  const departing = departureAfterMove(a, b, null);
  expect(departing).toEqual({ i: 0, j: 0 });
  expect(departureAfterMove(b, { ...b, u: -0.97 }, departing)).toBe(departing);
  expect(departureAfterMove(b, a, departing)).toBeNull();
  expect(departureAfterMove(a, { i: 0, j: 1 }, null)).toEqual({ i: 0, j: 0 });
});

describe('departure lifecycle', () => {
  const a = { i: 0, j: 0, u: 0.99, v: 0 };
  const b = { i: 1, j: 0, u: -1 + 15 / 300, v: 0 };
  const garden = { id: 'seijaku', plot: 13 };
  const orbit = { id: 'lanternfall', plot: createBoundaryPlot({
    shape: { type: 'circle', center: [0, 0], radius: 300 },
  }, {}) };
  const atlas = { worldAt: (i, j) => (i + j) % 2 === 0 ? garden : orbit };
  const plotAt = (i, j) => atlas.worldAt(i, j).plot;
  const oldWeight = ({ blend }) => blend.slots.find(slot => slot.i === 0 && slot.j === 0)?.weight ?? 0;

  it('holds at the same distance and releases beyond the garden footprint fade', () => {
    const portal = createPortalTransition(plotAt);
    const plan = createStreamingPlan(atlas);
    plan(a, portal(a, 0).blend);
    const near = { ...b, u: -1 + 0.5 / 300 };
    const crossing = portal(near, 1000);
    expect(crossing.departedCell).toEqual({ i: 0, j: 0 });
    expect(plan(near, crossing.blend)).toContain(garden.id);
    expect(portal(near, 1400)).toBe(crossing);
    const middle = { ...b, u: -1 + 6 / 300 };
    const midway = portal(middle, 1450);
    expect(oldWeight(midway)).toBeGreaterThan(0.5);
    expect(oldWeight(midway)).toBeLessThan(oldWeight(crossing));
    expect(plan(middle, midway.blend)).toContain(garden.id);
    const stopped = portal(b, 1300);
    expect(stopped.departedCell).toBeNull();
    expect(oldWeight(stopped)).toBe(0);
    expect(plan(b, stopped.blend, undefined, stopped.departingOutsideRange)).toEqual([orbit.id]);
    expect(portal(b, 1400)).toBe(stopped);
    const away = { ...b, u: -0.94 };
    expect(oldWeight(portal(away, 1500))).toBe(0);
    expect(oldWeight(portal({ ...away, v: 0.01 }, 1600))).toBe(0);
    expect(oldWeight(portal(near, 1700))).toBeGreaterThan(0);
  });

  it('cancels on reversal and fades as the player moves away again', () => {
    const portal = createPortalTransition(() => 10);
    portal(a, 0);
    const near = { ...b, u: -0.99 };
    expect(portal(near, 10).departedCell).toEqual({ i: 0, j: 0 });
    expect(portal(a, 20).departedCell).toBeNull();
    portal(near, 30);
    expect(portal({ ...near, u: -0.5 }, 40).departedCell).toBeNull();
    expect(oldWeight(portal({ ...near, u: -0.95 }, 50))).toBeGreaterThan(0);
  });

  it('does not keep the garden loaded in a different cell beside a curved boundary', () => {
    const portal = createPortalTransition(plotAt);
    const plan = createStreamingPlan(atlas);
    plan(a, portal(a, 0).blend);
    const onWestSeam = { ...b, u: -0.999 };
    plan(onWestSeam, portal(onWestSeam, 50).blend);
    const farWest = { ...onWestSeam, u: -0.94 };
    const { blend } = portal(farWest, 350);
    expect(blend.slots.filter(slot => slot.visible)).toEqual([{ i: 1, j: 0, visible: true, weight: 1 }]);
    expect(plan(farWest, blend)).toEqual([orbit.id]);
  });

  it('fades over a longer distance in larger receiving plots, up to a 24 m cap', () => {
    const sample = (receiving, distance) => {
      const portal = createPortalTransition(i => i === 0 ? 13 : receiving);
      portal(a);
      return oldWeight(portal({ ...b, u: -1 + distance / receiving }));
    };
    expect(sample(8, 3)).toBe(0);
    expect(sample(300, 3)).toBeGreaterThan(0.8);
    expect(sample(3000, 12)).toBeCloseTo(0.5);
    expect(sample(3000, 24.01)).toBe(0);
  });

  it('keeps a nearby diagonal departure fading when the arrival slots point the other way', () => {
    const portal = createPortalTransition((i, j) => i === 0 && j === 0 ? 10 : 0.1);
    portal({ i: 0, j: 0, u: 0.99, v: 0.99 });
    const frame = portal({ i: 1, j: 1, u: 0.1, v: 0.1 });
    expect(frame.departedCell).toEqual({ i: 0, j: 0 });
    expect(oldWeight(frame)).toBeGreaterThan(0.1);
  });

  it('does not rebuild a departed scene on approach before entering its distance range', () => {
    const portal = createPortalTransition(plotAt);
    const plan = createStreamingPlan(atlas);
    for (const position of [a, { ...b, u: -0.9 }, { ...b, u: -0.95 }]) {
      const { blend, departingOutsideRange } = portal(position);
      const ids = plan(position, blend, undefined, departingOutsideRange);
      if (departingOutsideRange) expect(ids).toEqual([orbit.id]);
    }
  });
});

describe('first-raster reveal', () => {
  it.each(['impostor', 'live'])('starts a preloaded %s at zero and finishes without restarting on promotion', mode => {
    const runtime = { mode };
    const next = (presentable, dt = 0.125, isCurrent = false, weight = 0.75) =>
      layerOpacity(runtime, { presentable, dt, isCurrent, weight });
    expect(next(false, 10)).toBe(0);
    expect(next(true, 0.1)).toBe(0);
    expect(next(true)).toBeCloseTo(0.5 * (0.75 - RENDER_WEIGHT_MIN) / (1 - RENDER_WEIGHT_MIN));
    runtime.mode = 'live';
    expect(next(true, 0.125, true)).toBe(1);
    expect(next(true, 0.125, false, RENDER_WEIGHT_MIN)).toBe(0);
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
    for (const position of [start, across, returned]) {
      const from = position === across ? start : undefined;
      const slots = blendAt(position, plotAt, undefined, from, true).slots.filter(slot => slot.visible);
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
