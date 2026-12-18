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

  it('boosts movement only while the development debug control is enabled and held', () => {
    const normal = createPlayer(canvas, () => 100);
    key('KeyW'); key('KeyB');
    normal.update(1);
    expect(normal.state.speed).toBeCloseTo(3);
    normal.dispose();

    const debug = createPlayer(canvas, () => 100, { debugSpeed: true });
    key('KeyW'); key('KeyB'); key('Space');
    debug.update(1); debug.updateElevation(1, 0);
    expect(debug.state.speed).toBeCloseTo(15);
    expect(debug.state.lift).toBeCloseTo(15);
    key('ShiftLeft');
    debug.update(1);
    expect(debug.state.speed).toBeCloseTo(60);
    key('KeyB', 'keyup');
    debug.update(1);
    expect(debug.state.speed).toBeCloseTo(12);
    debug.dispose();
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
  it('floats at the surface, swims below it and returns to walking on land', () => {
    const player = playerAt();
    const step = (dt, floor = 0, water = 0) => {
      player.update(dt);
      player.updateElevation(dt, floor, 0, water);
    };
    // Settle at the damped float equilibrium before asserting the parked depth.
    for (let n = 0; n < 90; n++) step(.1);
    expect(player.state.swimming).toBe(true);
    expect(player.state.submerged).toBe(true);
    // Buoyancy parks the feet below the plane while the head stays at the surface.
    expect(player.state.elevation).toBeLessThan(0);
    expect(player.state.elevation).toBeGreaterThan(-2.2);
    expect(player.state.diveDepth).toBeLessThan(.4);
    expect(player.state.swimEyeOffset).toBe(0);
    key('KeyW');
    player.update(.1);
    const swimSpeed = player.state.speed;
    step(.1, 3, 0);
    expect(player.state.swimming).toBe(false);
    expect(player.state.elevation).toBe(3);
    expect(player.state.swimEyeOffset).toBeCloseTo(0);
    player.update(.1);
    expect(player.state.speed).toBeGreaterThan(swimSpeed);
    key('KeyW', 'keyup');
    step(.1, 3, 3);
    key('Space');
    step(.3, 3, 3);
    step(.3, 3, 3);
    step(.3, 3, 3);
    expect(player.state.swimming).toBe(false);
    expect(player.state.flying).toBe(true);
    key('Space', 'keyup');
    player.dispose();
  });

  it('dives with momentum, buoyancy resurfaces and Space breaches into flight', () => {
    const player = playerAt();
    const step = (dt, floor = 0, water = 0) => {
      player.update(dt);
      player.updateElevation(dt, floor, 0, water);
    };
    // Let the float reach its damped equilibrium before using it as the reference.
    for (let n = 0; n < 90; n++) step(.1);
    const floatElevation = player.state.elevation;
    expect(floatElevation).toBeLessThan(0);
    key('KeyC');
    for (let n = 0; n < 50; n++) step(.1);
    expect(player.state.diveDepth).toBeGreaterThan(1);
    expect(player.state.submerged).toBe(true);
    const deepest = player.state.elevation;
    expect(deepest).toBeLessThan(floatElevation - 2);
    key('KeyC', 'keyup');
    // With thrust released, net buoyancy carries the swimmer back toward the surface.
    for (let n = 0; n < 200; n++) step(.1);
    expect(player.state.elevation).toBeGreaterThan(deepest + 2);
    for (let n = 0; n < 400; n++) step(.1);
    expect(player.state.elevation).toBeCloseTo(floatElevation, 1);
    expect(player.state.swimming).toBe(true);
    key('Space');
    for (let n = 0; n < 30; n++) step(.1);
    expect(player.state.flying).toBe(true);
    key('Space', 'keyup');
    player.dispose();
  });

  it('clears diving when reaching dry land or teleporting', () => {
    const player = playerAt();
    const step = (dt, floor = 0, water = 0) => {
      player.update(dt);
      player.updateElevation(dt, floor, 0, water);
    };
    for (let n = 0; n < 30; n++) step(.1);
    key('KeyC');
    for (let n = 0; n < 15; n++) step(.1);
    expect(player.state.diveDepth).toBeGreaterThan(0);
    key('KeyC', 'keyup');
    step(.1, 2, 0);
    expect(player.state.diveDepth).toBe(0);
    expect(player.state.elevation).toBe(2);
    key('KeyC');
    for (let n = 0; n < 30; n++) step(.1, 2, 2);
    expect(player.state.diveDepth).toBeGreaterThan(0);
    key('KeyC', 'keyup');
    player.setPosition({ i: 0, j: 0, u: 0, v: 0 });
    expect(player.state.diveDepth).toBe(0);
    player.dispose();
  });

  it('jumps on a short tap and lands without hovering', () => {
    const player = playerAt();
    key('Space'); key('Space', 'keyup');
    const step = () => { player.update(.016); player.updateElevation(.016, 0); };
    step();
    expect(player.state.elevation).toBeGreaterThan(0);
    expect(player.state.flying).toBe(false);
    for (let n = 0; n < 60; n++) step();
    expect(player.state.grounded).toBe(true);
    expect(player.state.elevation).toBe(0);
    player.dispose();
  });
  it('transitions a held jump into sustained flight', () => {
    const player = playerAt();
    key('Space');
    player.update(.025); player.updateElevation(.025, 0);
    expect(player.state.elevation).toBeCloseTo(Math.sqrt(2 * 9.81 * .55) * .025 - 9.81 * .025 ** 2 / 2);
    expect(player.state.flying).toBe(false);
    for (let n = 0; n < 7; n++) { player.update(.025); player.updateElevation(.025, 0); }
    expect(player.state.flying).toBe(false);
    for (let n = 0; n < 12; n++) { player.update(.025); player.updateElevation(.025, 0); }
    expect(player.state.flying).toBe(true);
    const altitude = player.state.elevation;
    key('Space', 'keyup');
    player.update(.3); player.updateElevation(.3, 0);
    expect(player.state.elevation).toBe(altitude);
    player.dispose();
  });
  it('lands on a raised bridge without adding the previous flight clearance', () => {
    const player = playerAt(5);
    player.update(0); player.updateElevation(0, 0);
    player.update(0.1); player.updateElevation(0.1, 10);
    expect(player.state.elevation).toBe(10);
    expect(player.state.lift).toBe(0);
    expect(player.state.grounded).toBe(true);
    player.dispose();
  });
  it('holds absolute flight elevation above lower surfaces and supports held Space ascent', () => {
    const player = playerAt(10);
    player.update(0); player.updateElevation(0, 0);
    player.update(0.2); player.updateElevation(0.2, 3);
    expect(player.state.elevation).toBe(10);
    expect(player.state.lift).toBe(7);
    key('Space');
    player.update(1); player.updateElevation(1, 3);
    expect(player.state.elevation).toBe(13);
    key('Space', 'keyup');
    player.dispose();
  });
  it('falls under quadratic drag, approaches terminal velocity and stops on contact', () => {
    const player = playerAt();
    player.update(0); player.updateElevation(0, 1000);
    player.update(1); player.updateElevation(1, 0);
    // v(t) = -v_term * tanh(g t / v_term) with v_term = 53 m/s upright.
    expect(player.state.verticalSpeed).toBeCloseTo(-53 * Math.tanh(9.81 / 53), 1);
    expect(player.state.elevation).toBeGreaterThan(994);
    expect(player.state.elevation).toBeLessThan(996);
    for (let n = 0; n < 15; n++) { player.update(1); player.updateElevation(1, 0); }
    // Terminal velocity is an asymptote: fast, but never exceeded.
    expect(Math.abs(player.state.verticalSpeed)).toBeLessThanOrEqual(53);
    expect(Math.abs(player.state.verticalSpeed)).toBeGreaterThan(50);
    player.update(100); player.updateElevation(100, 0);
    expect(player.state.elevation).toBe(0);
    expect(player.state.verticalSpeed).toBe(0);
    expect(player.state.grounded).toBe(true);
    player.dispose();
  });
  it('falls faster in the streamlined tuck posture', () => {
    const fall = streamlined => {
      document.body.innerHTML = '<canvas></canvas>';
      const player = createPlayer(document.querySelector('canvas'), () => 100);
      player.update(0); player.updateElevation(0, 1000);
      if (streamlined) key('KeyC');
      for (let i = 0; i < 10; i++) { player.update(1); player.updateElevation(1, 0); }
      const speed = player.state.verticalSpeed;
      key('KeyC', 'keyup');
      player.dispose();
      return speed;
    };
    const upright = fall(false), tucked = fall(true);
    expect(tucked).toBeLessThan(upright);
    expect(tucked).toBeGreaterThan(-80);
    expect(upright).toBeGreaterThan(-53);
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

  it('carries momentum through the surface, bleeds it with quadratic drag and resurfaces', () => {
    const player = playerAt();
    player.update(0); player.updateElevation(0, 10);
    expect(player.state.elevation).toBe(10);
    const splashes = [];
    const onSplash = event => splashes.push(event.detail);
    window.addEventListener('watersplash', onSplash);
    let deepest = 0;
    for (let n = 0; n < 120; n++) {
      player.update(.1); player.updateElevation(.1, 0, 0, 0);
      deepest = Math.max(deepest, -player.state.elevation);
    }
    window.removeEventListener('watersplash', onSplash);
    // The feet pass the plane with real speed: no snap, no zeroed velocity.
    expect(splashes).toHaveLength(1);
    expect(splashes[0].plunge).toBe(true);
    expect(splashes[0].speed).toBeGreaterThan(10);
    expect(splashes[0].speed).toBeLessThan(20);
    expect(splashes[0].particleCount).toBeGreaterThan(6);
    expect(splashes[0].audioGain).toBeGreaterThan(0.15);
    // A 10 m drop penetrates a few metres before drag and buoyancy win.
    expect(deepest).toBeGreaterThan(2);
    expect(deepest).toBeLessThan(5);
    // Buoyancy then returns the swimmer to the surface float.
    for (let n = 0; n < 60; n++) { player.update(.1); player.updateElevation(.1, 0, 0, 0); }
    expect(player.state.elevation).toBeGreaterThan(-2.5);
    expect(player.state.elevation).toBeLessThan(-1);
    expect(player.state.swimming).toBe(true);
    expect(player.state.submerged).toBe(true);
    player.dispose();
  });

  it('scales the splash with impact energy and treats slow wading as gentle', () => {
    const player = playerAt();
    player.updateElevation(.1, 0, 0, 0);
    player.state.elevation = 0.2;
    player.state.flying = false;
    player.state.grounded = false;
    player.state.verticalSpeed = -0.5;
    const splashes = [];
    const onSplash = event => splashes.push(event.detail);
    window.addEventListener('watersplash', onSplash);
    for (let n = 0; n < 10; n++) player.updateElevation(.05, 0, 0, 0);
    window.removeEventListener('watersplash', onSplash);
    expect(splashes).toHaveLength(1);
    expect(splashes[0].plunge).toBe(false);
    expect(splashes[0].speed).toBeLessThan(2.5);
    expect(splashes[0].intensity).toBeLessThan(.01);
    player.dispose();
  });

  it('integrates frame hitches in stable substeps without overshooting', () => {
    const player = playerAt();
    player.update(0); player.updateElevation(0, 1000);
    player.updateElevation(.1, 0);
    expect(Number.isFinite(player.state.elevation)).toBe(true);
    expect(player.state.verticalSpeed).toBeGreaterThan(-2);
    expect(player.state.elevation).toBeGreaterThan(998);
    // A high splash-down in one large frame still resolves through substeps, not a teleport.
    player.state.elevation = 10;
    player.state.verticalSpeed = 0;
    player.state.grounded = true;
    player.state.flying = false;
    for (let n = 0; n < 8; n++) player.updateElevation(.5, 0, 0, 0);
    expect(Number.isFinite(player.state.elevation)).toBe(true);
    expect(player.state.elevation).toBeLessThan(0);
    expect(player.state.swimming).toBe(true);
    player.dispose();
  });
});
