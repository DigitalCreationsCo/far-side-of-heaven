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
  'KeyQ', 'KeyE', 'KeyC', 'ShiftLeft', 'ShiftRight', 'Space']);

const finite = value => typeof value === 'number' && Number.isFinite(value);
// A reported floor this close to the water plane is the water surface acting as support,
// not solid ground. Feet within this band above the plane still count as surface swimming.
const WATER_FLOOR_EPSILON = 0.02;
const SWIM_SURFACE_BAND = 0.4;
const validPosition = position => position && Number.isInteger(position.i) && Number.isInteger(position.j)
  && finite(position.u) && finite(position.v);

/** Reads a prior location. Storage failures are deliberately non-fatal. */
export function readPlayerState(storage, key) {
  try {
    const saved = JSON.parse(storage?.getItem(key));
    if (saved?.version !== PLAYER_STATE_VERSION || !validPosition(saved.position)
      || !finite(saved.heading) || !finite(saved.pitch) || !finite(saved.lift)) return null;
    return {
      ...(finite(saved.localHeight) ? { localHeight: saved.localHeight } : {}),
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
      lift: state.lift, localHeight: state.localHeight,
    }));
  } catch { /* Storage can be disabled or full. */ }
}

export function createPlayer(canvas, plotAt, start = {}, placement) {
  const gameplay = start.gameplay;
  const settings = start.settings ?? CONFIG.position;
  const state = {
    position: { i: 0, j: 0, u: 0, v: 0, ...start.position },
    heading: start.heading ?? 0, pitch: start.pitch ?? 0, lift: start.lift ?? 0, speed: 0,
    localHeight: start.localHeight, elevation: undefined, verticalSpeed: 0, grounded: false, flying: false, swimming: false, submerged: false, diveDepth: 0, swimEyeOffset: 0, eyeBob: 0,
  };
  const keys = new Set(), touches = new Map();
  let suspended = false;
  let spaceHeld = 0, jumpRequested = false;
  let joystickX = 0, joystickY = 0, dragging = false;
  let verticalInput = 0, liftRate = 0, gaitRate = 0, stride = 0, bobWeight = 0, previousFloor;
  const reducedMotion = start.reducedMotion ?? false;
  const debugSpeed = import.meta.env.DEV && start.debugSpeed === true;
  const clampPitch = pitch => {
    const limit = settings.pitchLimit ?? PITCH_LIMIT;
    return Math.max(-limit, Math.min(limit, pitch));
  };
  const look = (dx, dy, sensitivity) => {
    state.heading -= dx * sensitivity;
    state.pitch = clampPitch(state.pitch - dy * sensitivity);
  };
  const isTyping = () => (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') || document.activeElement?.isContentEditable);
  const release = () => { keys.clear(); spaceHeld = 0; jumpRequested = false; touches.clear(); joystickX = joystickY = 0; dragging = false; verticalInput = 0; };

  const listeners = [
    [window, 'blur', release],
    [document, 'visibilitychange', () => { if (document.hidden) release(); }],
    [document, 'keydown', event => {
      if (suspended || !(KEYS_HANDLED.has(event.code) || (debugSpeed && event.code === 'KeyB')) || event.metaKey || event.ctrlKey || event.altKey || isTyping()) return;
      if (event.code === 'Space' && !event.repeat && !keys.has('Space')) {
        jumpRequested = true;
        spaceHeld = 0;
      }
      event.preventDefault(); keys.add(event.code);
    }],
    [document, 'keyup', event => {
      keys.delete(event.code);
    }],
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
    if (!finite(state.elevation)) gameplay?.spawn(state);
    const pressed = (...codes) => Number(codes.some(code => keys.has(code)));
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + joystickY;
    const strafe = pressed('KeyD') - pressed('KeyA') + joystickX;
    state.heading += (pressed('KeyQ', 'ArrowLeft') - pressed('KeyE', 'ArrowRight')) * dt * (settings.arrowTurnSpeed ?? ARROW_TURN_SPEED);
    const walkSpeed = settings.walkSpeed ?? WALK_SPEED;
    const sprintFactor = settings.sprintFactor ?? SPRINT_FACTOR;
    const liftSpeed = settings.liftSpeed ?? LIFT_SPEED;
    const sprinting = Boolean(pressed('ShiftLeft', 'ShiftRight'));
    const travelSpeed = walkSpeed * (sprinting ? sprintFactor : 1) * (debugSpeed && keys.has('KeyB') ? 5 : 1);
    const speed = state.swimming ? walkSpeed * .65 : travelSpeed;
    const length = Math.max(1, Math.hypot(forward, strafe));
    const sin = Math.sin(state.heading), cos = Math.cos(state.heading);
    // Heading 0 faces -z (north); +x is east.
    const stepX = ((-sin * forward + cos * strafe) / length) * speed * dt;
    const stepZ = ((-cos * forward - sin * strafe) / length) * speed * dt;
    const before = state.position;
    if (stepX || stepZ) state.position = gameplay?.move(state, stepX, stepZ) ?? advance(state.position, stepX, stepZ, plotAt, placement);
    state.speed = dt > 0 && before !== state.position ? Math.hypot(stepX, stepZ) / dt : 0;
    // Preserve the walking cadence and amplitude; sprinting increases cadence by only 30%,
    // independently of the horizontal speed multiplier. Analog movement still scales the gait.
    gaitRate = (state.speed / speed) * (walkSpeed / 1.5) * (sprinting ? 1.3 : 1);
    spaceHeld = keys.has('Space') ? spaceHeld + dt : 0;
    verticalInput = Number(spaceHeld >= .22) - pressed('KeyC');
    liftRate = liftSpeed * (travelSpeed / walkSpeed);
    gameplay?.tick(state, dt, { forward, strafe, vertical: verticalInput, sprinting });
    return state;
  }

  // The authoritative vertical coordinate is the player's foot elevation in atlas metres.
  // A finite floor is a collision surface, null is free space, undefined is not loaded yet.
  // 'lift' is only a derived clearance for persistence and backwards-compatible spawn URLs.
  //
  // Vertical motion is Newtonian: gravity plus quadratic drag in air (a true terminal
  // velocity per posture) and in water (hydrodynamic drag blended in by the submerged
  // fraction of the body), with net buoyancy once submerged. Integration is sub-stepped
  // so large frame deltas cannot overshoot the quadratic terms. The water plane is a
  // fluid boundary, never a support: nothing clamps the feet to it or zeroes fall speed.
  function updateElevation(dt, floor, freeFlightDatum = 0, waterSurface = null) {
    if (floor === undefined) return state;
    const hasFloor = finite(floor);
    const waterY = finite(waterSurface) ? waterSurface : null;
    // Worlds report the water plane itself as the walking support where the bed lies below
    // it. That support is fluid, not solid: the feet may pass through it and submerge.
    const floorIsWater = hasFloor && waterY !== null && Math.abs(floor - waterY) <= WATER_FLOOR_EPSILON;
    const solidFloor = hasFloor && !floorIsWater ? floor : null;
    if (!finite(state.elevation)) {
      // Only spawning/teleporting uses the local reference. A walk across a seam keeps
      // the absolute altitude, even when the destination's opening shot is higher.
      state.elevation = hasFloor ? floor + Math.max(0, state.lift) : freeFlightDatum + state.lift;
      state.flying = !hasFloor || state.lift > 0;
      state.grounded = hasFloor && !state.flying;
    }

    const wasGrounded = state.grounded;
    const gravity = settings.gravity ?? CONFIG.position.gravity;
    const terminalUpright = settings.terminalVelocityUpright ?? settings.terminalVelocity ?? CONFIG.position.terminalVelocityUpright;
    const terminalStreamlined = settings.terminalVelocityStreamlined ?? CONFIG.position.terminalVelocityStreamlined;
    const stepDown = settings.stepDownMeters ?? CONFIG.position.stepDownMeters;
    const bodyHeight = settings.playerHeightMeters ?? CONFIG.position.playerHeightMeters;
    const dragWaterUpright = settings.waterDragUpright ?? CONFIG.position.waterDragUpright;
    const dragWaterStreamlined = settings.waterDragStreamlined ?? CONFIG.position.waterDragStreamlined;
    const buoyancy = settings.waterBuoyancy ?? CONFIG.position.waterBuoyancy;
    const waterLinearDrag = settings.waterLinearDrag ?? CONFIG.position.waterLinearDrag;
    const swimThrust = settings.swimThrust ?? CONFIG.position.swimThrust;
    const substepMax = settings.physicsSubstepSeconds ?? CONFIG.position.physicsSubstepSeconds;
    const wadeSpeed = settings.waterEntrySpeed ?? CONFIG.position.waterEntrySpeed;

    // Landing or entering a raised solid surface: never add its height to an airborne offset.
    // The water plane is excluded, so entries keep their momentum instead of snapping.
    if (solidFloor !== null && state.elevation <= solidFloor) {
      state.elevation = solidFloor;
      state.verticalSpeed = 0;
      state.grounded = true;
      state.flying = false;
    }

    // A tap between frames still jumps. A sustained press takes over from the
    // jump after a short delay and engages flight. Water is not a take-off surface.
    const inWater = waterY !== null && state.elevation < waterY;
    const jumping = jumpRequested && state.grounded && !floorIsWater && !inWater && verticalInput === 0;
    jumpRequested = false;
    if (jumping) {
      state.verticalSpeed = Math.sqrt(2 * gravity * .55);
      state.grounded = false;
      state.flying = false;
    }

    const verticalControl = verticalInput;

    // Semi-implicit Euler sub-steps: quadratic drag stays stable and water entry keeps its
    // momentum across the surface boundary instead of teleporting or snapping.
    function integrateVertical() {
      // Holding descend (KeyC) is the tuck/dive posture: it trades drag area for speed in
      // both air and water. Space/C also act as swim thrust once submerged.
      const streamlined = keys.has('KeyC');
      const terminalVelocity = streamlined ? terminalStreamlined : terminalUpright;
      const kAir = gravity / (terminalVelocity * terminalVelocity);
      const kWater = streamlined ? dragWaterStreamlined : dragWaterUpright;
      const swimInput = Number(keys.has('Space')) - Number(keys.has('KeyC'));
      let remaining = Math.max(0, dt), impactSpeed = 0, landed = false;
      while (remaining > 1e-9 && !landed) {
        const h = Math.min(substepMax, remaining);
        remaining -= h;
        // Drag and buoyancy ramp in with the submerged fraction of the body height, so the
        // surface boundary decelerates the body smoothly instead of as a hard switch.
        const submergence = waterY === null ? 0 : Math.max(0, Math.min(1, (waterY - state.elevation) / bodyHeight));
        const dragK = kAir * (1 - submergence) + kWater * submergence;
        // Swim thrust is constant once any part of the body is wet: it must exceed the
        // residual weight near the surface or the swimmer could never breach to breathe.
        const thrust = submergence > 0 ? swimThrust * swimInput : 0;
        const acceleration = -gravity + (gravity + buoyancy) * submergence
          - dragK * state.verticalSpeed * Math.abs(state.verticalSpeed)
          - waterLinearDrag * submergence * state.verticalSpeed + thrust;
        state.verticalSpeed += acceleration * h;
        const previousElevation = state.elevation;
        state.elevation += state.verticalSpeed * h;
        if (waterY !== null && previousElevation >= waterY && state.elevation < waterY && state.verticalSpeed < 0) {
          impactSpeed = Math.max(impactSpeed, -state.verticalSpeed);
        }
        if (solidFloor !== null && state.elevation <= solidFloor) {
          state.elevation = solidFloor;
          state.verticalSpeed = 0;
          landed = true;
        }
      }
      if (impactSpeed > 0) emitSplash(impactSpeed, waterY, terminalUpright, wadeSpeed);
      return landed || (solidFloor !== null && state.elevation === solidFloor && state.verticalSpeed === 0);
    }

    if (verticalControl > 0 && !inWater) {
      const rise = gameplay?.rise(state.position, state.elevation, liftRate * dt) ?? liftRate * dt;
      state.elevation += rise;
      state.verticalSpeed = dt > 0 ? rise / dt : 0;
      state.grounded = false;
      state.flying = true;
    } else if (!hasFloor && waterY === null) {
      // No artificial floor or gravity in space. Preserve free flight.
      state.verticalSpeed = verticalControl < 0 ? -liftRate : 0;
      state.elevation += state.verticalSpeed * dt;
      state.grounded = false;
      state.flying = true;
    } else if (state.flying && verticalControl === 0 && !inWater) {
      state.verticalSpeed = 0; // Intentional flight holds altitude, not height above terrain.
      state.grounded = false;
    } else {
      // Descending cancels hover; gravity and drag continue until touchdown or a new ascent.
      // Keep feet attached to small steps and slopes while walking off a ledge.
      const gap = solidFloor === null ? Infinity : state.elevation - solidFloor;
      const steppedDown = verticalControl === 0 && wasGrounded && !state.flying
        && solidFloor !== null && state.elevation > solidFloor && gap <= stepDown;
      if (steppedDown) {
        state.elevation = solidFloor;
        state.verticalSpeed = 0;
        state.grounded = true;
      } else {
        state.flying = false;
        state.grounded = integrateVertical();
      }
    }
    previousFloor = floor;
    state.lift = state.elevation - (hasFloor ? floor : freeFlightDatum);

    // Water state: the feet may rest below the plane while the head stays at the surface.
    // `swimming` covers wading, floating and submerged travel for speed and camera rules;
    // `diveDepth` is the camera's depth below the surface for the underwater overlay.
    state.submerged = waterY !== null && state.elevation < waterY;
    state.swimming = waterY !== null && !state.flying && state.elevation <= waterY + SWIM_SURFACE_BAND;
    const eyeHeight = settings.eyeHeightMeters ?? CONFIG.position.eyeHeightMeters;
    state.diveDepth = waterY === null ? 0 : Math.max(0, waterY - state.elevation - eyeHeight - state.eyeBob);
    // The camera height now follows the real submerged elevation; no artificial offset remains.
    state.swimEyeOffset = 0;

    // Input-driven, low-amplitude first-person gait. No changes to travel speed or
    // collision elevation, and no bob while hovering, falling or stationary.
    const walking = state.grounded && !state.swimming && state.speed > 0 && !reducedMotion;
    bobWeight += (Number(walking) - bobWeight) * (1 - Math.exp(-dt * 14));
    if (walking) stride += gaitRate * dt * Math.PI * 2;
    state.eyeBob = (state.grounded ? bobWeight : 0) * (settings.headBobMeters ?? CONFIG.position.headBobMeters)
      * (1 - Math.cos(stride)) / 2;
    return state;
  }

  // Water entry splash: particle count/size and audio gain scale with impact kinetic
  // energy (v^2). `plunge` marks entries faster than a gentle wade.
  function emitSplash(impactSpeed, waterY, terminalUpright, wadeSpeed) {
    const energy = impactSpeed * impactSpeed;
    const intensity = Math.min(1, energy / (terminalUpright * terminalUpright));
    const detail = {
      intensity, energy, speed: impactSpeed,
      plunge: impactSpeed > wadeSpeed,
      position: { ...state.position },
      waterY,
      particleCount: Math.round(6 + 30 * intensity),
      particleSize: 0.5 + 2.5 * intensity,
      audioGain: 0.15 + 0.85 * intensity,
    };
    try { window.dispatchEvent(new CustomEvent('watersplash', { detail })); } catch { /* non-DOM hosts */ }
    try { start.onSplash?.(detail); } catch { /* observer must not break physics */ }
  }

  function dispose() { for (const [target, type, listener] of listeners) target.removeEventListener(type, listener); }

  /** Teleports the player to an atlas position (fast travel). Keeps heading, pitch and lift. */
  function setPosition(position) {
    if (!validPosition(position)) return false;
    state.position = { ...position };
    jumpRequested = false; spaceHeld = 0;
    state.localHeight = undefined;
    state.elevation = undefined;
    state.verticalSpeed = 0;
    state.grounded = false;
    previousFloor = undefined;
    state.swimming = false;
    state.submerged = false;
    state.diveDepth = 0;
    state.swimEyeOffset = 0;
    bobWeight = 0; state.eyeBob = 0;
    return true;
  }

  return { state, update, updateElevation, dispose, setPosition, suspend(value) { suspended = value; release(); } };
}
