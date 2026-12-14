// Reusable Ghost Mode free-fly camera controller (L2, zero upward dependencies).
// Supports one-key toggle between collision walking and wall-clipping 3D flight,
// vertical ascend/descend (E/Q or Space/C), selectable speed tiers, and optional active guard.
import { MathUtils, Vector3 } from 'three';

const DEFAULT_SPEED_TIERS = Object.freeze([
  { id: 'slow', label: 'Slow', speed: 3.5 },
  { id: 'cruise', label: 'Cruise', speed: 8.5 },
  { id: 'fast', label: 'Fast', speed: 18.0 },
]);

function isTextInput(target) {
  return Boolean(target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || ''));
}

export function createGhostModeController({
  camera,
  canvas = null,
  toggleCode = 'KeyG',
  speedTiers = DEFAULT_SPEED_TIERS,
  initialTier = 1,
  minY = -2,
  maxY = 80,
  isActiveGuard = null,
  onToggle = null,
  onSpeedChange = null,
  onUserInput = null,
} = {}) {
  if (!camera) throw new Error('createGhostModeController requires a Three.js camera');
  const tiers = speedTiers.length ? speedTiers : DEFAULT_SPEED_TIERS;
  let enabled = false;
  let tierIndex = MathUtils.clamp(initialTier, 0, tiers.length - 1);
  let yaw = camera.rotation.y || 0;
  let pitch = camera.rotation.x || 0;
  let dragging = false;
  let lastPointer = { x: 0, y: 0 };

  const keys = new Set();
  const forward = new Vector3();
  const right = new Vector3();
  const up = new Vector3(0, 1, 0);
  const listeners = new AbortController();
  const sig = { signal: listeners.signal };

  function isGuardAllowed() {
    return typeof isActiveGuard === 'function' ? Boolean(isActiveGuard()) : true;
  }

  function syncCameraRotation() {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  function setEnabled(next, { syncFromCamera = true } = {}) {
    const target = Boolean(next);
    if (enabled === target) return enabled;
    enabled = target;
    keys.clear();
    dragging = false;
    if (enabled && syncFromCamera) {
      camera.rotation.order = 'YXZ';
      yaw = camera.rotation.y;
      pitch = MathUtils.clamp(camera.rotation.x, -1.45, 1.45);
      syncCameraRotation();
    }
    onToggle?.(enabled, getState());
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function setSpeedTier(index) {
    tierIndex = MathUtils.clamp(Number(index) || 0, 0, tiers.length - 1);
    onSpeedChange?.(tiers[tierIndex], tierIndex);
    return tiers[tierIndex];
  }

  function cycleSpeedTier(delta = 1) {
    const next = (tierIndex + delta + tiers.length) % tiers.length;
    return setSpeedTier(next);
  }

  function setPose(position, nextYaw = yaw, nextPitch = pitch) {
    if (Array.isArray(position)) camera.position.fromArray(position);
    else if (position && typeof position === 'object') {
      camera.position.set(position.x, position.y, position.z);
    }
    yaw = Number.isFinite(nextYaw) ? nextYaw : yaw;
    pitch = MathUtils.clamp(Number.isFinite(nextPitch) ? nextPitch : pitch, -1.45, 1.45);
    syncCameraRotation();
  }

  function clearInput() {
    keys.clear();
    dragging = false;
  }

  function step(dt, input = null) {
    if (!enabled) return false;
    const clampedDt = MathUtils.clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const moveF =
      input?.moveF ??
      ((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0));
    const moveR =
      input?.moveR ??
      ((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0));
    const moveY =
      input?.moveY ??
      ((keys.has('KeyE') || keys.has('Space') ? 1 : 0) - (keys.has('KeyQ') || keys.has('KeyC') ? 1 : 0));
    const boost = input?.boost ?? (keys.has('ShiftLeft') || keys.has('ShiftRight'));

    if (!moveF && !moveR && !moveY) return false;
    const baseSpeed = tiers[tierIndex].speed;
    const speed = baseSpeed * (boost ? 1.8 : 1.0) * clampedDt;

    syncCameraRotation();
    camera.getWorldDirection(forward);
    right.crossVectors(forward, up).normalize();

    camera.position.addScaledVector(forward, moveF * speed);
    camera.position.addScaledVector(right, moveR * speed);
    camera.position.y = MathUtils.clamp(camera.position.y + moveY * speed, minY, maxY);
    return true;
  }

  function getState() {
    return {
      enabled,
      tierIndex,
      speedTier: tiers[tierIndex],
      position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      yaw,
      pitch,
    };
  }

  if (typeof globalThis.window !== 'undefined') {
    globalThis.window.addEventListener(
      'keydown',
      event => {
        if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || isTextInput(event.target)) return;
        if (!isGuardAllowed()) return;
        if (event.code === toggleCode && !event.repeat) {
          event.preventDefault();
          onUserInput?.('toggle');
          toggle();
          return;
        }
        if (!enabled) return;
        if (event.code === 'BracketRight' && !event.repeat) {
          event.preventDefault();
          onUserInput?.('speed');
          cycleSpeedTier(1);
          return;
        }
        if (event.code === 'BracketLeft' && !event.repeat) {
          event.preventDefault();
          onUserInput?.('speed');
          cycleSpeedTier(-1);
          return;
        }
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyC', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
          keys.add(event.code);
          onUserInput?.('move');
          if (event.code === 'Space') event.preventDefault();
        }
      },
      sig,
    );
    globalThis.window.addEventListener('keyup', event => keys.delete(event.code), sig);
    globalThis.window.addEventListener('blur', () => {
      keys.clear();
      dragging = false;
    }, sig);
  }

  if (canvas) {
    canvas.addEventListener(
      'pointerdown',
      event => {
        if (!enabled || !isGuardAllowed() || event.button !== 0) return;
        dragging = true;
        lastPointer = { x: event.clientX, y: event.clientY };
        onUserInput?.('look');
        canvas.setPointerCapture?.(event.pointerId);
      },
      sig,
    );
    canvas.addEventListener(
      'pointermove',
      event => {
        if (!enabled || !dragging || !isGuardAllowed()) return;
        const dx = event.clientX - lastPointer.x;
        const dy = event.clientY - lastPointer.y;
        lastPointer = { x: event.clientX, y: event.clientY };
        yaw -= dx * 0.004;
        pitch = MathUtils.clamp(pitch - dy * 0.0036, -1.45, 1.45);
        syncCameraRotation();
      },
      sig,
    );
    const stopDrag = () => {
      dragging = false;
    };
    canvas.addEventListener('pointerup', stopDrag, sig);
    canvas.addEventListener('pointercancel', stopDrag, sig);
  }

  return {
    get enabled() { return enabled; },
    get speedTier() { return tiers[tierIndex]; },
    get tiers() { return tiers; },
    setEnabled,
    toggle,
    setSpeedTier,
    cycleSpeedTier,
    setPose,
    clearInput,
    step,
    getState,
    dispose() {
      listeners.abort();
      keys.clear();
    },
  };
}
