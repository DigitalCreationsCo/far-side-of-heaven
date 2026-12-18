// Fast travel holds an atmospheric field until the destination has a presentable
// live raster. The captured departure and destination wireframes are drawn by the HUD.
export const DISSOLVE_SECONDS = 0.55;
export const FIELD_SECONDS = 0.5;
export const ASSEMBLY_SECONDS = 0.45;
export const BUILD_SECONDS = 0.55;

const clamp01 = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const p = clamp01(value);
  return p * p * (3 - 2 * p);
};

export function createTravel({ host, player, reducedMotion = false } = {}) {
  let phase = 'idle', elapsed = 0;
  let previousPosition, destination, teleported;

  const reset = () => {
    phase = 'idle';
    elapsed = 0;
    previousPosition = destination = null;
    teleported = false;
  };

  return {
    get active() { return phase !== 'idle'; },
    get currentPhase() { return phase; },
    begin(targetId, position) {
      if (phase !== 'idle') return;
      host?.request?.([targetId]);
      previousPosition = { ...player?.state?.position };
      destination = position;
      phase = 'dissolve';
      elapsed = 0;
    },
    update(dt, worldReady = false) {
      elapsed += dt;
      if (phase === 'dissolve') {
        const p = ease(elapsed / DISSOLVE_SECONDS);
        if (p >= 1) {
          phase = 'field';
          elapsed = 0;
          teleported = true;
          player?.setPosition?.(destination);
        }
        return { fieldAlpha: p, wireAlpha: reducedMotion ? 0 : p * .38, build: 0 };
      }
      if (phase === 'field') {
        const p = ease(elapsed / FIELD_SECONDS);
        if (p >= 1 && worldReady) {
          phase = 'build';
          elapsed = 0;
        }
        return { fieldAlpha: 1, wireAlpha: reducedMotion ? 0 : (1 - p) * .38, build: 0 };
      }
      if (phase === 'build') {
        if (reducedMotion) {
          const p = ease(elapsed / BUILD_SECONDS);
          if (p >= 1) reset();
          return { fieldAlpha: 1 - p, wireAlpha: 0, build: 0 };
        }
        const assembly = ease(elapsed / ASSEMBLY_SECONDS);
        const build = ease((elapsed - ASSEMBLY_SECONDS) / BUILD_SECONDS);
        if (build >= 1) reset();
        return { fieldAlpha: 1, wireAlpha: .32, assembly, build };
      }
      return { fieldAlpha: 0, wireAlpha: 0, build: 0 };
    },
    cancel() {
      if (teleported && previousPosition) player?.setPosition?.(previousPosition);
      reset();
    },
  };
}
