// First-person controls shared by every world. Distances are metres; the atlas maps them to cells.
import { advance } from './atlas.js';

const WALK_SPEED = 3, SPRINT_FACTOR = 4, LIFT_SPEED = 3, LIFT_MIN = -0.9;
const MOUSE_SENSITIVITY = 0.0022, TOUCH_SENSITIVITY = 0.004, PITCH_LIMIT = 1.45;
const KEYS_HANDLED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'Space']);

const PLAYER_STATE_VERSION = 1;

const finite = value => typeof value === 'number' && Number.isFinite(value);
const validPosition = position => position && Number.isInteger(position.i) && Number.isInteger(position.j)
  && finite(position.u) && finite(position.v) && Math.abs(position.u) <= 1 && Math.abs(position.v) <= 1;

/** Reads a prior location. Storage failures are deliberately non-fatal. */
export function readPlayerState(storage, key) {
  try {
    const saved = JSON.parse(storage?.getItem(key));
    if (saved?.version !== PLAYER_STATE_VERSION || !validPosition(saved.position)
      || !finite(saved.heading) || !finite(saved.pitch) || !finite(saved.lift)) return null;
    return {
      position: { ...saved.position }, heading: saved.heading, pitch: saved.pitch, lift: saved.lift,
    };
  } catch { return null; }
}

/** Writes enough state to resume the same atlas cell and first-person pose. */
export function writePlayerState(storage, key, state) {
  if (!validPosition(state?.position) || !finite(state.heading) || !finite(state.pitch) || !finite(state.lift)) return;
  try {
    storage?.setItem(key, JSON.stringify({
      version: PLAYER_STATE_VERSION,
      position: state.position,
      heading: state.heading,
      pitch: state.pitch,
      lift: state.lift,
    }));
  } catch { /* Storage can be disabled or full. */ }
}

export function createPlayer(canvas, halfSizeAt, start = {}) {
  const state = {
    position: { i: 0, j: 0, u: 0, v: 0, ...start.position },
    heading: start.heading ?? 0, pitch: start.pitch ?? 0, lift: start.lift ?? 0, speed: 0,
  };
  const keys = new Set(), touches = new Map();
  let joystickX = 0, joystickY = 0, dragging = false;
  const clampPitch = pitch => Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
  const look = (dx, dy, sensitivity) => {
    state.heading -= dx * sensitivity;
    state.pitch = clampPitch(state.pitch - dy * sensitivity);
  };
  const isTyping = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
  const release = () => { keys.clear(); touches.clear(); joystickX = joystickY = 0; dragging = false; };

  const listeners = [
    [window, 'blur', release],
    [document, 'visibilitychange', () => { if (document.hidden) release(); }],
    [document, 'keydown', event => {
      if (!KEYS_HANDLED.has(event.code) || event.metaKey || event.ctrlKey || event.altKey || isTyping()) return;
      event.preventDefault(); keys.add(event.code);
    }],
    [document, 'keyup', event => keys.delete(event.code)],
    [canvas, 'pointerdown', event => {
      if (event.pointerType === 'mouse') {
        if (event.button !== 0) return;
        dragging = true;
        if (document.pointerLockElement !== canvas) {
          try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* pointer lock is optional: dragging also looks */ }
        }
        return;
      }
      touches.set(event.pointerId, { moves: event.clientX < canvas.clientWidth / 2, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY });
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointers cannot be captured */ }
    }],
    [window, 'pointermove', event => {
      if (event.pointerType === 'mouse') {
        if (dragging || document.pointerLockElement === canvas) look(event.movementX, event.movementY, MOUSE_SENSITIVITY);
        return;
      }
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      if (touch.moves) {
        const span = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.13;
        joystickX = Math.max(-1, Math.min(1, (event.clientX - touch.startX) / span));
        joystickY = Math.max(-1, Math.min(1, (touch.startY - event.clientY) / span));
      } else look(event.clientX - touch.x, event.clientY - touch.y, TOUCH_SENSITIVITY);
      touch.x = event.clientX; touch.y = event.clientY;
    }],
    [window, 'pointerup', event => {
      if (event.pointerType === 'mouse') { dragging = false; return; }
      if (touches.get(event.pointerId)?.moves) joystickX = joystickY = 0;
      touches.delete(event.pointerId);
    }],
    [window, 'pointercancel', event => { if (touches.get(event.pointerId)?.moves) joystickX = joystickY = 0; touches.delete(event.pointerId); }],
  ];
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener);

  function update(dt) {
    const pressed = (...codes) => Number(codes.some(code => keys.has(code)));
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + joystickY;
    const strafe = pressed('KeyD') - pressed('KeyA') + joystickX;
    state.heading += (pressed('ArrowLeft') - pressed('ArrowRight')) * dt * 1.5;
    const speed = WALK_SPEED * (pressed('ShiftLeft', 'ShiftRight') ? SPRINT_FACTOR : 1);
    const length = Math.max(1, Math.hypot(forward, strafe));
    const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
    // Heading 0 faces -z (north); +x is east.
    const stepX = ((-sin * forward + cos * strafe) / length) * speed * dt;
    const stepZ = ((-cos * forward - sin * strafe) / length) * speed * dt;
    if (stepX || stepZ) state.position = advance(state.position, stepX, stepZ, halfSizeAt);
    state.speed = dt > 0 ? Math.hypot(stepX, stepZ) / dt : 0;
    state.lift = Math.max(LIFT_MIN, state.lift + (pressed('KeyE', 'Space') - pressed('KeyQ')) * LIFT_SPEED * (speed / WALK_SPEED) * dt);
    return state;
  }

  function dispose() { for (const [target, type, listener] of listeners) target.removeEventListener(type, listener); }
  return { state, update, dispose };
}
