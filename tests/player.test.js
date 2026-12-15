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

    key('ArrowLeft');
    const headingBefore = player.state.heading;
    player.update(0.5);
    expect(player.state.heading).toBeGreaterThan(headingBefore);
    key('ArrowLeft', 'keyup');

    key('KeyE');
    player.update(0.5);
    expect(player.state.lift).toBeCloseTo(1.5);
    key('KeyE', 'keyup');
    key('KeyQ');
    player.update(1);
    expect(player.state.lift).toBeGreaterThanOrEqual(-0.9);
    key('KeyQ', 'keyup');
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
