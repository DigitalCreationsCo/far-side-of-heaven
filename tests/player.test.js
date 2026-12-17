// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayer, readPlayerState, writePlayerState } from '../src/player.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

function key(code, type = 'keydown', options = {}) {
  document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...options }));
}

function pointer(target, type, properties) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  for (const [name, value] of Object.entries(properties)) Object.defineProperty(event, name, { value });
  target.dispatchEvent(event);
}

describe('player state persistence', () => {
  it('round-trips a valid pose and ignores malformed or incompatible state', () => {
    const storage = memoryStorage();
    const state = {
      position: { i: 2, j: -1, u: 0.25, v: -0.5 },
      heading: 1.2, pitch: -0.2, lift: 0.4,
    };
    writePlayerState(storage, 'pose', state);
    expect(readPlayerState(storage, 'pose')).toEqual(state);

    writePlayerState(storage, 'bad-position', { ...state, position: { i: 0, j: 0, u: Infinity, v: 0 } });
    expect(readPlayerState(storage, 'bad-position')).toBeNull();
    writePlayerState(storage, 'bad-number', { ...state, heading: NaN });
    expect(readPlayerState(storage, 'bad-number')).toBeNull();
    storage.setItem('old', JSON.stringify({ version: 0, position: state.position, heading: 0, pitch: 0, lift: 0 }));
    expect(readPlayerState(storage, 'old')).toBeNull();
  });

  it('restores a continuous entry just outside a shorter edge', () => {
    const storage = memoryStorage();
    const state = { position: { i: 1, j: 0, u: -0.9, v: 1.15 }, heading: 0, pitch: 0, lift: 0 };
    writePlayerState(storage, 'pose', state);
    expect(readPlayerState(storage, 'pose')).toEqual(state);
  });

  it('rejects invalid writes and survives storage failures', () => {
    const throwingStorage = {
      getItem() { throw new Error('denied'); },
      setItem() { throw new Error('full'); },
    };
    expect(readPlayerState(throwingStorage, 'pose')).toBeNull();
    expect(() => writePlayerState(throwingStorage, 'pose', {
      position: { i: 0, j: 0, u: 0, v: 0 }, heading: 0, pitch: 0, lift: 0,
    })).not.toThrow();
    expect(() => writePlayerState(memoryStorage(), 'pose', { position: null, heading: 0, pitch: 0, lift: 0 })).not.toThrow();
    const storage = memoryStorage();
    storage.setItem('broken', '{');
    expect(readPlayerState(storage, 'broken')).toBeNull();
  });
});

describe('first-person player controls', () => {
  let canvas;
  beforeEach(() => {
    document.body.innerHTML = '<canvas></canvas><input>';
    canvas = document.querySelector('canvas');
  });

  it('walks, strafes, turns, sprints and clamps lift deterministically', () => {
    const player = createPlayer(canvas, () => 100);
    key('KeyW');
    player.update(1);
    expect(player.state.position.v).toBeCloseTo(-0.03);
    expect(player.state.speed).toBeCloseTo(3);

    key('ShiftLeft');
    key('KeyW', 'keyup');
    key('KeyD');
    player.update(0.5);
    expect(player.state.position.u).toBeCloseTo(0.06);
    key('ShiftLeft', 'keyup');

    key('KeyQ');
    const headingBefore = player.state.heading;
    player.update(0.5);
    expect(player.state.heading).toBeGreaterThan(headingBefore);
    key('KeyQ', 'keyup');

    key('KeyE');
    player.update(0.5);
    expect(player.state.heading).toBeCloseTo(headingBefore);
    key('KeyE', 'keyup');
    key('Space');
    player.update(0.5); player.updateElevation(0.5, 0);
    expect(player.state.lift).toBeCloseTo(1.5);
    key('Space', 'keyup');
    key('KeyC');
    player.update(1); player.updateElevation(1, 0);
    expect(player.state.lift).toBe(0);
    key('KeyC', 'keyup');
    player.dispose();
  });

  it('normalizes diagonal input and carries movement across cell boundaries', () => {
    const player = createPlayer(canvas, () => 10, { position: { i: 0, j: 0, u: 0.99, v: 0 } });
    key('KeyW'); key('KeyD');
    player.update(1);
    expect(Math.hypot(player.state.position.u, player.state.position.v)).toBeLessThanOrEqual(1);
    expect(Number.isInteger(player.state.position.i)).toBe(true);
    player.dispose();
  });

  it('ignores modified keys and editable text targets', () => {
    const player = createPlayer(canvas, () => 100);
    const input = document.querySelector('input');
    input.focus();
    key('KeyW');
    key('KeyD', 'keydown', { ctrlKey: true });
    player.update(1);
    expect(player.state.position).toMatchObject({ i: 0, j: 0, u: 0, v: 0 });
    player.dispose();
  });

  it('looks with mouse drag or pointer lock and releases state on blur', () => {
    const player = createPlayer(canvas, () => 100);
    pointer(canvas, 'pointerdown', { pointerType: 'mouse', button: 0 });
    pointer(window, 'pointermove', { pointerType: 'mouse', movementX: 100, movementY: -50 });
    expect(player.state.heading).toBeLessThan(0);
    expect(player.state.pitch).toBeGreaterThan(0);
    key('KeyW');
    window.dispatchEvent(new Event('blur'));
    player.update(1);
    expect(player.state.position.u).toBe(0);
    pointer(window, 'pointerup', { pointerType: 'mouse' });
    player.dispose();
  });

  it('uses the left half as a touch joystick and the right half as a look surface', () => {
    Object.defineProperty(canvas, 'clientWidth', { value: 800, configurable: true });
    Object.defineProperty(canvas, 'clientHeight', { value: 600, configurable: true });
    const player = createPlayer(canvas, () => 100);
    pointer(canvas, 'pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 300 });
    pointer(window, 'pointermove', { pointerType: 'touch', pointerId: 1, clientX: 130, clientY: 250 });
    player.update(0.5);
    expect(player.state.position.u).toBeGreaterThan(0);
    expect(player.state.position.v).toBeLessThan(0);

    pointer(canvas, 'pointerdown', { pointerType: 'touch', pointerId: 2, clientX: 700, clientY: 300 });
    pointer(window, 'pointermove', { pointerType: 'touch', pointerId: 2, clientX: 740, clientY: 260 });
    expect(player.state.heading).not.toBe(0);
    pointer(window, 'pointercancel', { pointerType: 'touch', pointerId: 1 });
    pointer(window, 'pointerup', { pointerType: 'touch', pointerId: 2 });
    player.dispose();
  });

  it('clears pressed keys when the page becomes hidden and removes listeners on dispose', () => {
    const player = createPlayer(canvas, () => 100);
    key('KeyW');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    player.update(1);
    expect(player.state.position.v).toBe(0);
    player.dispose();
    key('KeyW');
    player.update(1);
    expect(player.state.position.v).toBe(0);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });
});

describe('absolute player elevation', () => {
  function playerAt(lift = 0) {
    document.body.innerHTML = '<canvas></canvas>';
    return createPlayer(document.querySelector('canvas'), () => 100, { lift });
  }
  it('lands on a raised bridge without adding the previous flight clearance', () => {
    const player = playerAt(5);
    player.update(0); player.updateElevation(0, 0);
    player.update(0.1); player.updateElevation(0.1, 10);
    expect(player.state.elevation).toBe(10);
    expect(player.state.lift).toBe(0);
    expect(player.state.grounded).toBe(true);
    player.dispose();
  });
  it('holds absolute flight elevation above lower surfaces and supports R ascent', () => {
    const player = playerAt(10);
    player.update(0); player.updateElevation(0, 0);
    player.update(0.2); player.updateElevation(0.2, 3);
    expect(player.state.elevation).toBe(10);
    expect(player.state.lift).toBe(7);
    key('KeyR');
    player.update(1); player.updateElevation(1, 3);
    expect(player.state.elevation).toBe(13);
    key('KeyR', 'keyup');
    player.dispose();
  });
  it('falls under gravity, caps at terminal velocity and stops on contact', () => {
    const player = playerAt();
    player.update(0); player.updateElevation(0, 1000);
    player.update(1); player.updateElevation(1, 0);
    expect(player.state.verticalSpeed).toBeCloseTo(-12);
    expect(player.state.elevation).toBeCloseTo(994);
    for (let i = 0; i < 10; i++) { player.update(1); player.updateElevation(1, 0); }
    expect(player.state.verticalSpeed).toBe(-60);
    player.update(100); player.updateElevation(100, 0);
    expect(player.state.elevation).toBe(0);
    expect(player.state.verticalSpeed).toBe(0);
    expect(player.state.grounded).toBe(true);
    player.dispose();
  });
  it('does not invent ground or falling motion while loading or floating in space', () => {
    const player = playerAt(5);
    player.update(1); player.updateElevation(1, undefined);
    expect(player.state.elevation).toBeUndefined();
    player.updateElevation(1, null);
    player.update(1); player.updateElevation(1, null);
    expect(player.state.elevation).toBe(5);
    expect(player.state.eyeBob).toBe(0);
    player.dispose();
  });
  it('keeps absolute altitude when crossing a raised floorless world and restores the same local pose on reload', () => {
    const player = playerAt();
    player.update(0); player.updateElevation(0, 0);
    player.update(0); player.updateElevation(0, null, 64);
    expect(player.state.elevation).toBe(0);
    expect(player.state.lift).toBe(-64);
    const storage = memoryStorage();
    writePlayerState(storage, 'player', player.state);
    const restored = playerAt(readPlayerState(storage, 'player').lift);
    restored.update(0); restored.updateElevation(0, null, 64);
    expect(restored.state.elevation).toBe(0);
    const fresh = playerAt();
    fresh.update(0); fresh.updateElevation(0, null, 64);
    expect(fresh.state.elevation).toBe(64);
    expect(fresh.state.lift).toBe(0);
    fresh.update(0); fresh.updateElevation(0, 0);
    expect(fresh.state.elevation).toBe(64);
    expect(fresh.state.lift).toBe(64);
    for (const p of [player, restored, fresh]) p.dispose();
  });

  it('increases sprint bob cadence by only 30% while maintaining 4x movement speed', () => {
    const dt = 0.1;
    const sample = sprinting => {
      const player = playerAt();
      player.updateElevation(0, 0);
      key('KeyW');
      if (sprinting) key('ShiftLeft');
      player.update(dt); player.updateElevation(dt, 0);
      const { speed, eyeBob } = player.state;
      key('KeyW', 'keyup');
      key('ShiftLeft', 'keyup');
      player.dispose();
      return { speed, eyeBob };
    };
    const walk = sample(false), sprint = sample(true);
    const amplitude = 0.035 * (1 - Math.exp(-dt * 14));
    const cadence = eyeBob => Math.acos(1 - 2 * eyeBob / amplitude) / (dt * Math.PI * 2);
    expect(walk.speed).toBeCloseTo(3);
    expect(sprint.speed).toBeCloseTo(12);
    expect(cadence(walk.eyeBob)).toBeCloseTo(2);
    expect(cadence(sprint.eyeBob) / cadence(walk.eyeBob)).toBeCloseTo(1.3);
  });
  it('adds subtle gait motion only while grounded and traversing', () => {
    const player = playerAt();
    player.updateElevation(0, 0);
    key('KeyW');
    player.update(0.125); player.updateElevation(0.125, 0);
    expect(player.state.speed).toBe(3);
    expect(player.state.eyeBob).toBeGreaterThan(0);
    expect(player.state.eyeBob).toBeLessThanOrEqual(0.035);
    key('KeyW', 'keyup');
    player.update(1); player.updateElevation(1, 0);
    expect(player.state.eyeBob).toBeLessThan(0.0001);
    player.dispose();
  });
});
