import { describe, expect, it } from 'vitest';
import { createPlayerShadow } from '../src/player-shadow.js';

describe('player contact shadow', () => {
  const shadow = { x: 5, z: 6, floor: 10, clearance: 0, unitsPerMeter: 1 };
  it('uses the local surface and writes no occluding depth', () => {
    const contact = createPlayerShadow();
    expect(contact.configure(shadow, { groundAt: () => 10 })).toBe(true);
    expect(contact.mesh.position.y).toBeCloseTo(10.025);
    expect(contact.mesh.scale.x).toBeCloseTo(0.48);
    expect(contact.mesh.material.depthWrite).toBe(false);
    expect(contact.mesh.userData.coverageExclude).toBe(true);
    contact.dispose();
  });
  it('avoids floorless space, water, ledges and high flight', () => {
    const contact = createPlayerShadow();
    expect(contact.configure(shadow, {})).toBe(false);
    expect(contact.configure(shadow, { groundAt: () => 10, shadowGroundAt: false })).toBe(false);
    expect(contact.configure(shadow, { groundAt: () => 10, shadowGroundAt: () => null })).toBe(false);
    expect(contact.configure(shadow, { groundAt: x => x > 5 ? 0 : 10 })).toBe(false);
    expect(contact.configure({ ...shadow, clearance: 5 }, { groundAt: () => 10 })).toBe(false);
    contact.dispose();
  });
});
