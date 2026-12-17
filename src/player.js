// First-person controls shared by every world. Distances are metres; the atlas maps them to cells.
import { advance } from './atlas.js';
import { CONFIG } from './config.js';

export const WALK_SPEED = CONFIG.position.walkSpeed;
export const SPRINT_FACTOR = CONFIG.position.sprintFactor;
export const LIFT_SPEED = CONFIG.position.liftSpeed;
export const LIFT_MIN = CONFIG.position.liftMin;
export const MOUSE_SENSITIVITY = CONFIG.position.mouseSensitivity;
export const TOUCH_SENSITIVITY = CONFIG.position.touchSensitivity;
export const PITCH_LIMIT = CONFIG.position.pitchLimit;
export const ARROW_TURN_SPEED = CONFIG.position.arrowTurnSpeed;
export const PLAYER_STATE_VERSION = 1;
const KEYS_HANDLED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyQ', 'KeyE', 'KeyR', 'KeyC', 'ShiftLeft', 'ShiftRight', 'Space']);

const finite = value => typeof value === 'number' && Number.isFinite(value);
const validPosition = position => position && Number.isInteger(position.i) && Number.isInteger(position.j)
  && finite(position.u) && finite(position.v);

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

export function createPlayer(canvas, plotAt, start = {}, placement) {
  const settings = start.settings ?? CONFIG.position;
  const state = {
    position: { i: 0, j: 0, u: 0, v: 0, ...start.position },
    heading: start.heading ?? 0, pitch: start.pitch ?? 0, lift: start.lift ?? 0, speed: 0,
    elevation: undefined, verticalSpeed: 0, grounded: false, flying: false, eyeBob: 0,
  };
  const keys = new Set(), touches = new Map();
  let suspended = false;
  let joystickX = 0, joystickY = 0, dragging = false;
  let verticalInput = 0, liftRate = 0, gaitRate = 0, stride = 0, bobWeight = 0, previousFloor;
  const reducedMotion = start.reducedMotion ?? false;
  const clampPitch = pitch => {
    const limit = settings.pitchLimit ?? PITCH_LIMIT;
    return Math.max(-limit, Math.min(limit, pitch));
  };
  const look = (dx, dy, sensitivity) => {
    state.heading -= dx * sensitivity;
    state.pitch = clampPitch(state.pitch - dy * sensitivity);
  };
  const isTyping = () => (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') || document.activeElement?.isContentEditable);
  const release = () => { keys.clear(); touches.clear(); joystickX = joystickY = 0; dragging = false; verticalInput = 0; };

  const listeners = [
    [window, 'blur', release],
    [document, 'visibilitychange', () => { if (document.hidden) release(); }],
    [document, 'keydown', event => {
      if (suspended || !KEYS_HANDLED.has(event.code) || event.metaKey || event.ctrlKey || event.altKey || isTyping()) return;
      event.preventDefault(); keys.add(event.code);
    }],
    [document, 'keyup', event => keys.delete(event.code)],
    [canvas, 'pointerdown', event => {
      if (suspended) return;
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
      if (suspended) return;
      if (event.pointerType === 'mouse') {
        if (dragging || document.pointerLockElement === canvas) look(event.movementX, event.movementY, settings.mouseSensitivity ?? MOUSE_SENSITIVITY);
        return;
      }
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      if (touch.moves) {
        const span = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.13;
        joystickX = Math.max(-1, Math.min(1, (event.clientX - touch.startX) / span));
        joystickY = Math.max(-1, Math.min(1, (touch.startY - event.clientY) / span));
      } else look(event.clientX - touch.x, event.clientY - touch.y, settings.touchSensitivity ?? TOUCH_SENSITIVITY);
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
    state.heading += (pressed('KeyQ', 'ArrowLeft') - pressed('KeyE', 'ArrowRight')) * dt * (settings.arrowTurnSpeed ?? ARROW_TURN_SPEED);
    const walkSpeed = settings.walkSpeed ?? WALK_SPEED;
    const sprintFactor = settings.sprintFactor ?? SPRINT_FACTOR;
    const liftSpeed = settings.liftSpeed ?? LIFT_SPEED;
    const sprinting = Boolean(pressed('ShiftLeft', 'ShiftRight'));
    const speed = walkSpeed * (sprinting ? sprintFactor : 1);
    const length = Math.max(1, Math.hypot(forward, strafe));
    const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
    // Heading 0 faces -z (north); +x is east.
    const stepX = ((-sin * forward + cos * strafe) / length) * speed * dt;
    const stepZ = ((-cos * forward - sin * strafe) / length) * speed * dt;
    if (stepX || stepZ) state.position = advance(state.position, stepX, stepZ, plotAt, placement);
    state.speed = dt > 0 ? Math.hypot(stepX, stepZ) / dt : 0;
    // Preserve the walking cadence and amplitude; sprinting increases cadence by only 30%,
    // independently of the horizontal speed multiplier. Analog movement still scales the gait.
    gaitRate = (state.speed / speed) * (walkSpeed / 1.5) * (sprinting ? 1.3 : 1);
    verticalInput = pressed('Space', 'KeyR') - pressed('KeyC');
    liftRate = liftSpeed * (speed / walkSpeed);
    return state;
  }

  // The authoritative vertical coordinate is the player's foot elevation in atlas metres.
  // A finite floor is a collision surface, null is free space, undefined is not loaded yet.
  // 'lift' is only a derived clearance for persistence and backwards-compatible spawn URLs.
  function updateElevation(dt, floor, freeFlightDatum = 0) {
    if (floor === undefined) return state;
    const hasFloor = finite(floor);
    if (!finite(state.elevation)) {
      // Only spawning/teleporting uses the local reference. A walk across a seam keeps
      // the absolute altitude, even when the destination's opening shot is higher.
      state.elevation = hasFloor ? floor + Math.max(0, state.lift) : freeFlightDatum + state.lift;
      state.flying = !hasFloor || state.lift > 0;
      state.grounded = hasFloor && !state.flying;
    }

    const wasGrounded = state.grounded;
    const gravity = settings.gravity ?? CONFIG.position.gravity;
    const terminal = settings.terminalVelocity ?? CONFIG.position.terminalVelocity;
    const stepDown = settings.stepDownMeters ?? CONFIG.position.stepDownMeters;
    if (hasFloor && state.elevation <= floor) {
      // Landing or entering a raised surface: never add its height to an airborne offset.
      state.elevation = floor;
      state.verticalSpeed = 0;
      state.grounded = true;
      state.flying = false;
    }

    if (verticalInput > 0) {
      state.elevation += liftRate * dt;
      state.verticalSpeed = liftRate;
      state.grounded = false;
      state.flying = true;
    } else if (!hasFloor) {
      // No artificial floor or gravity in space. Preserve free flight.
      state.verticalSpeed = verticalInput < 0 ? -liftRate : 0;
      state.elevation += state.verticalSpeed * dt;
      state.grounded = false;
      state.flying = true;
    } else if (state.elevation > floor) {
      const gap = state.elevation - floor;
      if (verticalInput === 0 && state.flying) {
        state.verticalSpeed = 0; // Intentional flight holds altitude, not height above terrain.
      } else if (verticalInput === 0 && wasGrounded && finite(previousFloor) && gap <= stepDown) {
        state.elevation = floor; // Keep feet attached to small steps and slopes.
        state.verticalSpeed = 0;
        state.grounded = true;
      } else {
        // Descending cancels hover; gravity continues until touchdown or a new ascent.
        state.flying = false;
        state.grounded = false;
        const initial = Math.max(0, Math.min(terminal, -state.verticalSpeed));
        const accelerating = Math.min(dt, Math.max(0, (terminal - initial) / gravity));
        const final = Math.min(terminal, initial + gravity * dt);
        const distance = initial * accelerating + 0.5 * gravity * accelerating ** 2 + terminal * (dt - accelerating);
        state.elevation = Math.max(floor, state.elevation - distance);
        state.grounded = state.elevation === floor;
        state.verticalSpeed = state.grounded ? 0 : -final;
      }
    }
    previousFloor = floor;
    state.lift = state.elevation - (hasFloor ? floor : freeFlightDatum);

    // Input-driven, low-amplitude first-person gait. No changes to travel speed or
    // collision elevation, and no bob while hovering, falling or stationary.
    const walking = state.grounded && state.speed > 0 && !reducedMotion;
    bobWeight += (Number(walking) - bobWeight) * (1 - Math.exp(-dt * 14));
    if (walking) stride += gaitRate * dt * Math.PI * 2;
    state.eyeBob = (state.grounded ? bobWeight : 0) * (settings.headBobMeters ?? CONFIG.position.headBobMeters)
      * (1 - Math.cos(stride)) / 2;
    return state;
  }

  function dispose() { for (const [target, type, listener] of listeners) target.removeEventListener(type, listener); }

  /** Teleports the player to an atlas position (fast travel). Keeps heading, pitch and lift. */
  function setPosition(position) {
    if (!validPosition(position)) return false;
    state.position = { ...position };
    state.elevation = undefined;
    state.verticalSpeed = 0;
    state.grounded = false;
    previousFloor = undefined;
    bobWeight = 0; state.eyeBob = 0;
    return true;
  }

  return { state, update, updateElevation, dispose, setPosition, suspend(value) { suspended = value; release(); } };
}
