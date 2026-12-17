// Fast-travel transition. A screen-space golden spiral zooms a top-down snapshot from a rotated,
// zoomed-out state into the live 3D view, crossfading at the exact match moment. Pure math plus a
// small timeline state machine; the HUD draws the overlay using the returned transform each frame.

export const FADE_SECONDS = 0.15;
export const SPIRAL_SECONDS = 1.4;
export const CROSSFADE_SECONDS = 0.2;
export const START_SCALE = 3.2;
export const ROTATION_TOTAL = Math.PI * 1.5;
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.5 degrees

const clamp01 = value => Math.max(0, Math.min(1, value));

export function easeInOutCubic(t) {
  const p = clamp01(t);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/** The spiral zoom at progress `p` in [0, 1]: scale shrinks START_SCALE → 1, rotation unwinds → 0. */
export function spiralTransform(progress) {
  const eased = easeInOutCubic(progress);
  return {
    scale: START_SCALE * Math.pow(1 / START_SCALE, eased),
    rotation: ROTATION_TOTAL * (1 - eased),
  };
}

/**
 * Timeline: idle → fade (3D → snapshot) → spiral (zoom+rotate) → crossfade (snapshot → live 3D).
 * The player is teleported only when the spiral begins, so the departure world fades into the
 * destination's top-down snapshot before the camera commits to the new cell. `update(dt, worldReady)`
 * returns a draw descriptor; `worldReady` gates the final crossfade so a cold destination holds the
 * snapshot until its live raster is presentable.
 */
export function createTravel({ host, player, reducedMotion = false } = {}) {
  let phase = 'idle';
  let phaseElapsed = 0;
  let previousPosition = null;
  let pendingDestination = null;
  let teleported = false;

  const reset = () => {
    phase = 'idle'; phaseElapsed = 0; previousPosition = null; pendingDestination = null; teleported = false;
  };

  return {
    get active() { return phase !== 'idle'; },
    get currentPhase() { return phase; },
    begin(targetId, destination) {
      if (phase !== 'idle') return;
      host?.request?.([targetId]);
      previousPosition = { ...player?.state?.position };
      pendingDestination = destination;
      phaseElapsed = 0;
      phase = 'fade';
    },
    update(dt, worldReady = false) {
      if (phase === 'idle') return { done: true, snapshotAlpha: 0, scale: 1, rotation: 0 };
      phaseElapsed += dt;

      if (reducedMotion) {
        // No spiral: fade through the snapshot/black, teleporting at the midpoint. Alpha peaks at 1.
        const p = clamp01(phaseElapsed / (FADE_SECONDS * 2));
        if (p >= 0.5 && !teleported) { teleported = true; player?.setPosition?.(pendingDestination); }
        const done = p >= 1;
        if (done) reset();
        return { done, snapshotAlpha: p < 0.5 ? p * 2 : (1 - p) * 2, scale: 1, rotation: 0 };
      }

      if (phase === 'fade') {
        const alpha = clamp01(phaseElapsed / FADE_SECONDS);
        if (alpha >= 1) {
          teleported = true;
          player?.setPosition?.(pendingDestination);
          phase = 'spiral'; phaseElapsed = 0;
        }
        return { done: false, snapshotAlpha: alpha, scale: 1, rotation: 0 };
      }
      if (phase === 'spiral') {
        const progress = clamp01(phaseElapsed / SPIRAL_SECONDS);
        const { scale, rotation } = spiralTransform(progress);
        if (progress >= 1) {
          if (worldReady) { phase = 'crossfade'; phaseElapsed = 0; }
          else return { done: false, snapshotAlpha: 1, scale: 1, rotation: 0 };
        }
        return { done: false, snapshotAlpha: 1, scale, rotation };
      }
      // crossfade
      const alpha = 1 - clamp01(phaseElapsed / CROSSFADE_SECONDS);
      const done = alpha <= 0;
      if (done) reset();
      return { done, snapshotAlpha: alpha, scale: 1, rotation: 0 };
    },
    cancel() {
      if (teleported && previousPosition && player?.setPosition) player.setPosition(previousPosition);
      reset();
    },
  };
}