import { describe, expect, it, vi } from 'vitest';
import { ASSEMBLY_SECONDS, BUILD_SECONDS, createTravel, DISSOLVE_SECONDS, FIELD_SECONDS } from '../src/travel.js';

const origin = { i: 0, j: 0, u: .1, v: .2 };
const destination = { i: 1, j: 0, u: 0, v: 0 };

function setup(reducedMotion = false) {
  const host = { request: vi.fn() };
  const player = { state: { position: origin }, setPosition: vi.fn() };
  const travel = createTravel({ host, player, reducedMotion });
  travel.begin('destination', destination);
  return { travel, host, player };
}

describe('architectural fast travel', () => {
  it('dissolves before teleporting and keeps the field opaque until a live raster is ready', () => {
    const { travel, host, player } = setup();
    expect(host.request).toHaveBeenCalledWith(['destination']);
    expect(travel.update(DISSOLVE_SECONDS / 2).fieldAlpha).toBeCloseTo(.5);
    expect(player.setPosition).not.toHaveBeenCalled();
    expect(travel.update(DISSOLVE_SECONDS / 2).fieldAlpha).toBe(1);
    expect(player.setPosition).toHaveBeenCalledExactlyOnceWith(destination);
    expect(travel.currentPhase).toBe('field');
    expect(travel.update(FIELD_SECONDS * 10, false)).toMatchObject({ fieldAlpha: 1, wireAlpha: 0 });
    expect(travel.currentPhase).toBe('field');
    travel.update(.01, true);
    expect(travel.currentPhase).toBe('build');
    expect(travel.update(ASSEMBLY_SECONDS / 2)).toMatchObject({ assembly: .5, build: 0 });
    travel.update(ASSEMBLY_SECONDS / 2);
    expect(travel.update(BUILD_SECONDS / 2).build).toBeCloseTo(.5);
    travel.update(BUILD_SECONDS);
    expect(travel.active).toBe(false);
  });

  it('holds the field in reduced-motion mode too and uses opacity for the final reveal', () => {
    const { travel } = setup(true);
    expect(travel.update(DISSOLVE_SECONDS).wireAlpha).toBe(0);
    expect(travel.update(FIELD_SECONDS, false).fieldAlpha).toBe(1);
    travel.update(.1, true);
    expect(travel.update(BUILD_SECONDS / 2)).toMatchObject({ fieldAlpha: .5, wireAlpha: 0, build: 0 });
    travel.update(BUILD_SECONDS);
    expect(travel.active).toBe(false);
  });

  it('restores the original cell on cancellation after teleporting', () => {
    const { travel, player } = setup();
    travel.update(DISSOLVE_SECONDS);
    travel.cancel();
    expect(player.setPosition).toHaveBeenLastCalledWith(origin);
    expect(travel.active).toBe(false);
  });
});
