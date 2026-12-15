import { describe, expect, it, vi } from 'vitest';
import { advance, metersInCell } from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { cellCameraFrame, createPortalTransition, followGround, heightInScene, rasterReveal } from '../src/transitions.js';
import { createStreamingPlan } from '../src/streaming.js';

describe('neighbor discovery and departure', () => {
  const a = { i: 0, j: 0, u: 0.99, v: 0 };
  const b = { i: 1, j: 0, u: -1 + 31 / 300, v: 0 };
  const garden = { id: 'seijaku', plot: 15 };
  const orbit = { id: 'lanternfall', plot: createBoundaryPlot({
    shape: { type: 'circle', center: [0, 0], radius: 300 },
  }, {}) };
  const atlas = { worldAt: (i, j) => (i + j) % 2 === 0 ? garden : orbit };
  const plotAt = (i, j) => atlas.worldAt(i, j).plot;
  const oldWeight = ({ blend }) => blend.slots.find(slot => slot.i === 0 && slot.j === 0)?.weight ?? 0;

  it('discovers the next world 25 m before the seam even in a narrow starting plot', () => {
    const plotAt = (i, j) => i === 0 && j === 0
      ? { west: 20, east: 20, north: 2, south: 26 }
      : 300;
    const portal = createPortalTransition(plotAt);
    const weight = v => portal({ i: 0, j: 0, u: 0, v }).blend.slots
      .find(slot => slot.i === 0 && slot.j === 1)?.weight ?? 0;
    expect(weight(1 / 26)).toBeGreaterThan(0);
    expect(weight(16 / 26)).toBeGreaterThan(0.5);
    expect(weight(1)).toBeCloseTo(1);
  });

  it('uses the same range on approach and departure from a small circular footprint', () => {
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 10 } }, {});
    const portal = createPortalTransition(i => i === 0 ? plot : 100);
    const atDistance = distance => ({ i: 1, j: 0, u: -1 + distance / 100, v: 0 });
    expect(oldWeight(portal(atDistance(16.01)))).toBe(0);
    expect(oldWeight(portal(atDistance(8)))).toBeCloseTo(0.5);
    portal(a);
    expect(oldWeight(portal(atDistance(8)))).toBeCloseTo(0.5);
    expect(oldWeight(portal(atDistance(15.9)))).toBeGreaterThan(0);
    expect(oldWeight(portal(atDistance(16.01)))).toBe(0);
  });

  it('holds at the same distance and releases beyond the garden footprint fade', () => {
    const portal = createPortalTransition(plotAt);
    const plan = createStreamingPlan(atlas);
    plan(a, portal(a, 0).blend);
    const near = { ...b, u: -1 + 0.5 / 300 };
    const crossing = portal(near, 1000);
    expect(crossing.departedCell).toEqual({ i: 0, j: 0 });
    expect(plan(near, crossing.blend)).toContain(garden.id);
    expect(portal(near, 1400)).toBe(crossing);
    const middle = { ...b, u: -1 + 15 / 300 };
    const midway = portal(middle, 1450);
    expect(oldWeight(midway)).toBeCloseTo(0.5);
    expect(oldWeight(midway)).toBeLessThan(oldWeight(crossing));
    expect(plan(middle, midway.blend)).toContain(garden.id);
    const stopped = portal(b, 1300);
    expect(stopped.departedCell).toBeNull();
    expect(oldWeight(stopped)).toBe(0);
    expect(plan(b, stopped.blend, undefined, stopped.departingOutsideRange)).toEqual([orbit.id]);
    expect(portal(b, 1400)).toBe(stopped);
    expect(oldWeight(portal({ ...b, v: 0.01 }))).toBe(0);
    expect(oldWeight(portal(near, 1700))).toBeGreaterThan(0);
  });

  it('treats the cell just exited as a neighbour even on immediate reversal', () => {
    const portal = createPortalTransition(() => 10);
    portal(a);
    const near = { ...b, u: -0.99 };
    expect(portal(near).departedCell).toEqual({ i: 0, j: 0 });
    expect(portal(a).departedCell).toEqual({ i: 1, j: 0 });
    expect(portal(a).blend.slots.find(slot => slot.i === 1 && slot.j === 0).weight).toBeGreaterThan(0.99);
  });

  it('does not keep the garden loaded in a different cell beside a curved boundary', () => {
    const portal = createPortalTransition(plotAt);
    const plan = createStreamingPlan(atlas);
    plan(a, portal(a, 0).blend);
    const onWestSeam = { ...b, u: -0.999 };
    plan(onWestSeam, portal(onWestSeam, 50).blend);
    const farWest = { ...onWestSeam, u: -0.89 };
    const { blend } = portal(farWest, 350);
    expect(blend.slots.filter(slot => slot.visible)).toEqual([{ i: 1, j: 0, visible: true, weight: 1 }]);
    expect(plan(farWest, blend)).toEqual([orbit.id]);
  });

  it('caps large worlds at 30 m independent of the receiving plot size', () => {
    const sample = (receiving, distance) => {
      const portal = createPortalTransition(i => i === 0 ? orbit.plot : receiving);
      portal(a);
      return oldWeight(portal({ ...b, u: -1 + distance / receiving }));
    };
    expect(sample(20, 15)).toBeCloseTo(0.5);
    expect(sample(300, 15)).toBeCloseTo(0.5);
    expect(sample(300, 29.99)).toBeGreaterThan(0);
    expect(sample(300, 30.01)).toBe(0);
  });

  it('uses authored diameter in metres for a rotated rectangular plot', () => {
    const rectangle = createBoundaryPlot({ shape: {
      type: 'rect', center: [0, 0], width: 12, depth: 16, rotation: 0.3,
    }, plot: { center: [0, 0], yaw: -0.3 } }, { unitsPerMeter: 2 });
    const portal = createPortalTransition(i => i === 0 ? rectangle : 100);
    expect(oldWeight(portal({ ...b, u: -0.96 }))).toBeCloseTo(0.5); // 4 m from a 10 m diameter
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
    for (const position of [a, { ...b, u: -0.8 }, { ...b, u: -0.89 }]) {
      const { blend, departingOutsideRange } = portal(position);
      const ids = plan(position, blend, undefined, departingOutsideRange);
      if (departingOutsideRange) expect(ids).toEqual([orbit.id]);
    }
  });
});

describe('sky seam transition', () => {
  const slotAt = (state, i, j) => state.blend.slots.find(slot => slot.i === i && slot.j === j);

  it('crossfades 10 m on either side of an asymmetric seam and reverses without a reset', () => {
    const portal = createPortalTransition(i => i === 0 ? 50 : 100);
    const at = distance => distance <= 0
      ? { i: 0, j: 0, u: 1 + distance / 50, v: 0 }
      : { i: 1, j: 0, u: -1 + distance / 100, v: 0 };
    const share = distance => {
      const neighbor = slotAt(portal(at(distance)), distance > 0 ? 0 : 1, 0)?.skyWeight ?? 0;
      return distance <= 0 ? neighbor : 1 - neighbor;
    };
    expect(slotAt(portal(at(-15)), 1, 0).weight).toBeCloseTo(0.5);
    expect(share(-15)).toBe(0);
    expect(share(-10)).toBe(0);
    expect(share(-5)).toBeCloseTo(0.15625);
    expect(share(0)).toBeCloseTo(0.5);
    expect(share(0.001)).toBeCloseTo(0.5);
    expect(share(5)).toBeCloseTo(0.84375);
    expect(share(10)).toBeCloseTo(1);
    expect(share(-5)).toBeCloseTo(0.15625);
  });

  it('uses the actual gate and does not crossfade through closed walls or non-overlapping seams', () => {
    const gated = { west: 25, east: 25, north: 25, south: 25, openings: [{ side: 'south', span: [-1, 1] }] };
    const portal = createPortalTransition((i, j) => i === 0 && j === 0 ? gated : 5);
    const origin = { i: 0, j: 0, u: 0, v: 0 };
    expect(slotAt(portal({ ...origin, v: -1 }), 0, -1).skyWeight).toBeUndefined();
    expect(slotAt(portal({ ...origin, v: 1, u: 0.52 }), 0, 1)?.skyWeight).toBeUndefined();
    expect(slotAt(portal({ ...origin, v: 1, u: 0.2 }), 0, 1).skyWeight).toBeLessThan(0.5);
    expect(slotAt(portal({ ...origin, v: 1 }), 0, 1).skyWeight).toBeCloseTo(0.5);
    expect(slotAt(portal({ ...origin, j: 1, v: -0.999 }), 0, 0).skyWeight).toBeCloseTo(0.5);
  });

  it('can render a sky-only neighbour when its geometry has a shorter discovery range', () => {
    const portal = createPortalTransition(i => i === 0 ? 50 : 1);
    const slot = slotAt(portal({ i: 0, j: 0, u: 0.9, v: 0 }), 1, 0);
    expect(slot).toMatchObject({ weight: 0, skyWeight: 0.15625 });
  });

  it('keeps the just-crossed sky at an adjacent corner', () => {
    const portal = createPortalTransition(() => 50);
    portal({ i: 0, j: 0, u: 0.99, v: 1 });
    const state = portal({ i: 1, j: 0, u: -0.9, v: 1 });
    expect(slotAt(state, 0, 0).skyWeight).toBeCloseTo(0.15625);
    expect(slotAt(state, 1, 1).skyWeight).toBeUndefined();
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
