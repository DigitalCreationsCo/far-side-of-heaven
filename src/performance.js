// First-principles performance policy for the multi-world compositor. The module is pure and
// testable: main.js supplies positions/weights, while these functions decide how much work is
// worth paying for each layer on the current frame.
import { CONFIG, subscribeConfig } from './config.js';

export const TARGET_FPS = CONFIG.performance.targetFps;
export const FRAME_BUDGET_MS = 1000 / TARGET_FPS;
export const MAX_RENDER_LAYERS = CONFIG.performance.maxRenderLayers;
export const IMPOSTOR_OVERSCAN = CONFIG.performance.impostorOverscan;
export const QUALITY_TIER_NAMES = Object.freeze(['high', 'balanced', 'low', 'critical']);
export const QUALITY_CONTROLLER_DEFAULTS = Object.freeze({
  downgradeCooldownMs: CONFIG.performance.downgradeCooldownMs,
  upgradeCooldownMs: CONFIG.performance.upgradeCooldownMs,
  sampleWindow: CONFIG.performance.sampleWindow,
  minSamples: CONFIG.performance.minSamples,
  downgradeThreshold: CONFIG.performance.downgradeThreshold,
  upgradeThreshold: CONFIG.performance.upgradeThreshold,
});
export const VIEW_BOUNDS_DEFAULTS = Object.freeze({
  headingRadians: CONFIG.performance.viewBoundsHeadingRad,
  pitchRadians: CONFIG.performance.viewBoundsPitchRad,
  distanceMeters: CONFIG.performance.viewBoundsDistanceMeters,
});
export const IMPOSTOR_REFRESH_DEFAULTS = Object.freeze({
  intervalUrgencyFactor: CONFIG.performance.impostorUrgencyIntervalFactor,
  distanceUrgencyFactor: CONFIG.performance.impostorUrgencyDistanceFactor,
  angleUrgencyFactor: CONFIG.performance.impostorUrgencyAngleFactor,
  forceRefreshMultiplier: CONFIG.performance.impostorForceRefreshMultiplier,
});

export const impostorFov = (fov, overscan = CONFIG.performance.impostorOverscan) =>
  2 * Math.atan(Math.tan(fov * Math.PI / 360) * overscan) * 180 / Math.PI;

// Quality tiers are intentionally coarse. Render targets are reallocated when a tier or bucket
// changes, so fine-grained continuous scaling would create GPU churn and hitches of its own.
export const QUALITY_TIERS = Object.freeze(
  QUALITY_TIER_NAMES.map(name => ({ name, ...CONFIG.performance.tiers[name] })),
);

export function syncQualityTiers(perfConfig = CONFIG.performance) {
  for (const tier of QUALITY_TIERS) {
    const next = perfConfig?.tiers?.[tier.name];
    if (next) Object.assign(tier, next);
  }
  return QUALITY_TIERS;
}

subscribeConfig(config => syncQualityTiers(config.performance));

export function qualityTierIndex(name) {
  return Math.max(0, QUALITY_TIERS.findIndex(tier => tier.name === name));
}

export function getQualityTier(name, perfConfig = CONFIG.performance) {
  const tierName = QUALITY_TIER_NAMES.includes(name) ? name : QUALITY_TIER_NAMES[0];
  return { name: tierName, ...(perfConfig?.tiers?.[tierName] ?? QUALITY_TIERS[0]) };
}

/**
 * Adaptive quality is driven by sustained frame-time evidence, not a single spike. Degrading is
 * intentionally faster than recovering; recovering too quickly causes oscillation and reallocates
 * targets repeatedly. An explicit quality override locks the tier for deterministic profiling.
 */
export function createQualityController({
  mobile = false, initialTier, locked = false, targetFps = CONFIG.performance.targetFps, onChange,
  downgradeCooldownMs = CONFIG.performance.downgradeCooldownMs,
  upgradeCooldownMs = CONFIG.performance.upgradeCooldownMs,
  sampleWindow = CONFIG.performance.sampleWindow,
  minSamples = CONFIG.performance.minSamples,
  downgradeThreshold = CONFIG.performance.downgradeThreshold,
  upgradeThreshold = CONFIG.performance.upgradeThreshold,
  tiers = QUALITY_TIERS,
} = {}) {
  const budgetMs = () => 1000 / targetFps;
  const tierInitial = initialTier ?? (mobile ? 1 : 0);
  let tierIndex = Math.max(0, Math.min(tiers.length - 1, tierInitial));
  let lastChangeAt = -Infinity;
  const frameSamples = new Float64Array(sampleWindow);
  let cursor = 0, count = 0, sum = 0;
  let lateSamples = 0;
  const budget = budgetMs();
  const late = ms => ms > budget * downgradeThreshold ? 1 : 0;

  function changed(now) {
    frameSamples.fill(0);
    cursor = count = sum = lateSamples = 0;
    lastChangeAt = now;
    onChange?.(tiers[tierIndex], tierIndex);
  }

  function observe(frameMs, now) {
    if (locked || !Number.isFinite(frameMs) || frameMs <= 0) return tiers[tierIndex];
    // A suspended tab or one shader compile is not evidence of sustained
    // overload. The HUD and benchmark still record the uncapped interval.
    const sample = Math.min(frameMs, 2 * budget);
    sum += sample - frameSamples[cursor];
    lateSamples += late(sample) - late(frameSamples[cursor]);
    frameSamples[cursor] = sample;
    cursor = (cursor + 1) % sampleWindow;
    count = Math.min(count + 1, sampleWindow);
    if (count < minSamples) return tiers[tierIndex];
    const averageMs = sum / count;

    // Judge the sustained frame-rate average rather than consecutive-frame streaks. Temporal
    // rendering deliberately alternates cheap and expensive frames, so a consecutive-good-frames
    // rule can never recover even when the average comfortably beats the target.
    if (averageMs > budget * downgradeThreshold && lateSamples >= Math.min(2, sampleWindow) && tierIndex < tiers.length - 1 && now - lastChangeAt >= downgradeCooldownMs) {
      tierIndex++;
      changed(now);
    } else if (averageMs < budget * upgradeThreshold && tierIndex > 0 && now - lastChangeAt >= upgradeCooldownMs) {
      tierIndex--;
      changed(now);
    }
    return tiers[tierIndex];
  }

  return {
    observe,
    quality: () => tiers[tierIndex],
    tierIndex: () => tierIndex,
    setTierIndex(nextIndex) {
      const clamped = Math.max(0, Math.min(tiers.length - 1, Math.floor(nextIndex)));
      if (clamped !== tierIndex) {
        tierIndex = clamped;
        onChange?.(tiers[tierIndex], tierIndex);
      }
      return tiers[tierIndex];
    },
    locked: () => locked,
    targetFps: () => targetFps,
    frameBudgetMs: budgetMs,
  };
}

function cellKey(cell) {
  return `${cell.i},${cell.j}`;
}

/**
 * Picks at most `maxLayers` cells to rasterize. The current cell is mandatory. Repeated uses of
 * the same world in several atlas cells still represent different cell poses, so they cannot be
 * collapsed without punching holes in the transition; the host shares their memory but must be
 * allowed to rasterize both ordinals when one is selected. The portal supplies distances from
 * the player's position to the seams, independent of the dimensions of the destination plots.
 */
export function selectRenderLayers(slots, currentCell, {
  maxLayers = CONFIG.performance.maxRenderLayers,
} = {}) {
  const entries = slots.map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => slot && (slot.active || slot.weight > 0 || slot.skyWeight > 0));
  const keyCurrent = cellKey(currentCell);
  const current = entries.find(entry => cellKey(entry.slot) === keyCurrent);
  const candidates = entries
    .filter(entry => cellKey(entry.slot) !== keyCurrent)
    .sort((a, b) => {
      // Keep the sky pair together during the positional crossing transition.
      const skyDifference = (b.slot.skyWeight ?? 0) - (a.slot.skyWeight ?? 0);
      if (skyDifference) return skyDifference;
      // A newly entered reveal range takes priority over a retreating fade.
      const activeDifference = Number(Boolean(b.slot.active)) - Number(Boolean(a.slot.active));
      if (activeDifference) return activeDifference;
      const distanceDifference = (a.slot.distance ?? Infinity) - (b.slot.distance ?? Infinity);
      if (distanceDifference) return distanceDifference;
      const weightDifference = b.slot.weight - a.slot.weight;
      if (weightDifference) return weightDifference;
      const diagonalA = a.slot.i !== currentCell.i && a.slot.j !== currentCell.j ? 1 : 0;
      const diagonalB = b.slot.i !== currentCell.i && b.slot.j !== currentCell.j ? 1 : 0;
      if (diagonalA !== diagonalB) return diagonalA - diagonalB;
      return a.index - b.index;
    });

  const selected = [];
  if (current) selected.push(current);
  for (const candidate of candidates) {
    if (selected.length >= maxLayers) break;
    selected.push(candidate);
  }
  return selected.sort((a, b) => a.index - b.index).map(entry => entry.slot);
}

// Test the whole vertical extent of a finite material footprint against the horizontal
// projection of the view frustum. Keep the overscan band and never reject a vertical view.
export function footprintInView(shape, pose, pitch, fov, aspect) {
  if (!shape) return true;
  const half = Math.tan(fov * Math.PI / 360);
  const forward = Math.cos(pitch) - Math.abs(Math.sin(pitch)) * half;
  if (forward <= 0) return true;
  const lateral = half * aspect;
  const sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
  const x = shape.center[0] - pose.x, z = shape.center[1] - pose.z;
  const c = Math.cos(shape.rotation ?? 0), s = Math.sin(shape.rotation ?? 0);
  for (const side of [-1, 1]) {
    const nx = -sin * lateral + side * cos * forward;
    const nz = -cos * lateral - side * sin * forward;
    const support = shape.type === 'circle' ? shape.radius * Math.hypot(nx, nz)
      : (shape.width * Math.abs(nx * c + nz * s) + shape.depth * Math.abs(nz * c - nx * s)) / 2;
    if (nx * x + nz * z + support < -1e-4) return false;
  }
  return true;
}

/**
 * Repeated ordinals of the current world share one adapter and often one post-processing pipeline.
 * They must therefore agree on scale; resizing the pipeline between two passes in a frame costs more
 * than rasterizing the occasional impostor at the current world's established scale.
 */
export function renderScaleForCell({
  isCurrent,
  sameWorldAsCurrent,
  quality,
  impostorOverscan = CONFIG.performance.impostorOverscan,
  fullSizeImpostor = false,
  sameWorldUseCurrentScale = CONFIG.performance.sameWorldUseCurrentScale,
}) {
  if (isCurrent || fullSizeImpostor || (sameWorldUseCurrentScale && sameWorldAsCurrent)) return 1;
  return Math.min(1, quality.impostorScale * impostorOverscan);
}

/** Keep the material mask on the same pixel grid as its colour raster.
 * A smaller mask erases narrow ship silhouettes and creates occluders on empty pixels. */
export function coverageScaleForCell(options) {
  return renderScaleForCell(options);
}

function angularDifference(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/**
 * Screen-space impostors are view dependent. They therefore refresh when the camera has turned,
 * translated, or simply been stale for several intervals.
 */

export function exceedsViewBounds(state, pose, {
  headingRadians = CONFIG.performance.viewBoundsHeadingRad,
  pitchRadians = CONFIG.performance.viewBoundsPitchRad,
  distanceMeters = CONFIG.performance.viewBoundsDistanceMeters,
} = {}) {
  return angularDifference(state.heading, pose.heading) > headingRadians
    || Math.abs(state.pitch - pose.pitch) > pitchRadians
    || Math.hypot(state.x - pose.x, state.y - pose.y, state.z - pose.z) > distanceMeters;
}

export function shouldRefreshImpostor(state, pose, now, quality, weight = 0, {
  intervalUrgencyFactor = CONFIG.performance.impostorUrgencyIntervalFactor,
  distanceUrgencyFactor = CONFIG.performance.impostorUrgencyDistanceFactor,
  angleUrgencyFactor = CONFIG.performance.impostorUrgencyAngleFactor,
  forceRefreshMultiplier = CONFIG.performance.impostorForceRefreshMultiplier,
} = {}) {
  if (!state || !Number.isFinite(state.updatedAt)) return true;
  // Impostors are cheap, but they are still full scene renders. Scale their refresh cadence with
  // visual contribution: near a seam the neighbour needs tighter motion tracking.
  const urgency = weight;
  const intervalMs = quality.impostorIntervalMs * (1 - intervalUrgencyFactor * urgency);
  const distanceMeters = quality.impostorDistanceMeters * (1 - distanceUrgencyFactor * urgency);
  const angleRadians = quality.impostorAngleRadians * (1 - angleUrgencyFactor * urgency);
  const elapsed = now - state.updatedAt;
  if (elapsed < intervalMs) return false;
  if (elapsed >= intervalMs * forceRefreshMultiplier) return true;
  const dx = pose.x - state.x, dy = (pose.y ?? 0) - (state.y ?? 0), dz = pose.z - state.z;
  const distance = Math.hypot(dx, dy, dz);
  return distance >= distanceMeters
    || angularDifference(pose.heading ?? 0, state.heading ?? 0) >= angleRadians
    || Math.abs((pose.pitch ?? 0) - (state.pitch ?? 0)) >= angleRadians;
}

export function rememberImpostorRefresh(state, pose, now) {
  state.updatedAt = now;
  state.x = pose.x; state.y = pose.y ?? 0; state.z = pose.z;
  state.heading = pose.heading ?? 0; state.pitch = pose.pitch ?? 0;
  return state;
}

// Numeric three.js texture types. Kept numeric so this policy module remains independent of three.
const TEXTURE_CHANNEL_BYTES = { 1009: 1, 1010: 1, 1011: 2, 1012: 2, 1013: 4, 1014: 4, 1015: 4, 1016: 2 };

/** A deliberately rough VRAM estimate; it is for relative regression tracking, not accounting. */
export function estimateRenderTargetBytes(width, height, { depth = true, samples = 0, type = 1009 } = {}) {
  const pixels = Math.max(0, width) * Math.max(0, height);
  const multisampleCount = Math.max(1, samples || 1);
  const bytesPerChannel = TEXTURE_CHANNEL_BYTES[type] ?? 1;
  const colorBytes = 4 * bytesPerChannel + (multisampleCount > 1 ? 4 * bytesPerChannel * multisampleCount : 0);
  const depthBytes = depth ? 4 * multisampleCount : 0;
  return Math.round(pixels * (colorBytes + depthBytes));
}
