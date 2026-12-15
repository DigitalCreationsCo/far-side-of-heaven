// First-principles performance policy for the multi-world compositor. The module is pure and
// testable: main.js supplies positions/weights, while these functions decide how much work is
// worth paying for each layer on the current frame.
export const TARGET_FPS = 44;
export const FRAME_BUDGET_MS = 1000 / TARGET_FPS;
export const MAX_RENDER_LAYERS = 2;

// Quality tiers are intentionally coarse. Render targets are reallocated when a tier or bucket
// changes, so fine-grained continuous scaling would create GPU churn and hitches of its own.
export const QUALITY_TIERS = Object.freeze([
  {
    name: 'high', pixelScale: 1,
    impostorScale: 0.52, impostorCoverageScale: 0.42, currentCoverageScale: 0.75,
    impostorIntervalMs: 95, impostorDistanceMeters: 0.25, impostorAngleRadians: 0.025,
    coverageInterval: 1, msaaSamples: 4,
    coverageRadiusMeters: 0,
  },
  {
    name: 'balanced', pixelScale: 0.85,
    impostorScale: 0.49, impostorCoverageScale: 0.38, currentCoverageScale: 0.65,
    impostorIntervalMs: 115, impostorDistanceMeters: 0.35, impostorAngleRadians: 0.032,
    coverageInterval: 2, msaaSamples: 2,
    coverageRadiusMeters: 0.2,
  },
  {
    name: 'low', pixelScale: 0.7,
    impostorScale: 0.45, impostorCoverageScale: 0.34, currentCoverageScale: 0.5,
    impostorIntervalMs: 145, impostorDistanceMeters: 0.45, impostorAngleRadians: 0.04,
    coverageInterval: 3, msaaSamples: 0,
    coverageRadiusMeters: 0.35,
  },
  {
    name: 'critical', pixelScale: 0.55,
    impostorScale: 0.42, impostorCoverageScale: 0.3, currentCoverageScale: 0.4,
    impostorIntervalMs: 180, impostorDistanceMeters: 0.55, impostorAngleRadians: 0.05,
    coverageInterval: 4, msaaSamples: 0,
    coverageRadiusMeters: 0.75,
  },
]);

export function qualityTierIndex(name) {
  return Math.max(0, QUALITY_TIERS.findIndex(tier => tier.name === name));
}

/**
 * Adaptive quality is driven by sustained frame-time evidence, not a single spike. Degrading is
 * intentionally faster than recovering; recovering too quickly causes oscillation and reallocates
 * targets repeatedly. An explicit quality override locks the tier for deterministic profiling.
 */
export function createQualityController({
  mobile = false, initialTier, locked = false, targetFps = TARGET_FPS, onChange,
  downgradeCooldownMs = 1200, upgradeCooldownMs = 8000,
} = {}) {
  const budgetMs = 1000 / targetFps;
  const tierInitial = initialTier ?? (mobile ? 1 : 0);
  let tierIndex = Math.max(0, Math.min(QUALITY_TIERS.length - 1, tierInitial));
  let lastChangeAt = -Infinity;
  const frameSamples = [];

  function changed(now) {
    frameSamples.length = 0;
    lastChangeAt = now;
    onChange?.(QUALITY_TIERS[tierIndex], tierIndex);
  }

  function observe(frameMs, now) {
    if (locked || !Number.isFinite(frameMs) || frameMs <= 0) return QUALITY_TIERS[tierIndex];
    frameSamples.push(frameMs);
    if (frameSamples.length > 90) frameSamples.splice(0, frameSamples.length - 90);
    if (frameSamples.length < 30) return QUALITY_TIERS[tierIndex];
    const averageMs = frameSamples.reduce((sum, sample) => sum + sample, 0) / frameSamples.length;

    // Judge the sustained frame-rate average rather than consecutive-frame streaks. Temporal
    // rendering deliberately alternates cheap and expensive frames, so a consecutive-good-frames
    // rule can never recover even when the average comfortably beats the target.
    if (averageMs > budgetMs * 1.03 && tierIndex < QUALITY_TIERS.length - 1 && now - lastChangeAt >= downgradeCooldownMs) {
      tierIndex++;
      changed(now);
    } else if (averageMs < budgetMs * 0.9 && tierIndex > 0 && now - lastChangeAt >= upgradeCooldownMs) {
      tierIndex--;
      changed(now);
    }
    return QUALITY_TIERS[tierIndex];
  }

  return {
    observe,
    quality: () => QUALITY_TIERS[tierIndex],
    tierIndex: () => tierIndex,
    locked: () => locked,
    targetFps: () => targetFps,
    frameBudgetMs: () => budgetMs,
  };
}

function cellKey(cell) {
  return `${cell.i},${cell.j}`;
}

/**
 * Picks at most `maxLayers` cells to rasterize. The current cell is mandatory. Repeated uses of
 * the same world in several atlas cells still represent different cell poses, so they cannot be
 * collapsed without punching holes in the transition; the host shares their memory but must be
 * allowed to rasterize both ordinals when one is selected. Cardinal neighbours beat diagonals at
 * equal weight because they are the portals the player can actually cross next.
 */
export function selectRenderLayers(slots, currentCell, {
  maxLayers = MAX_RENDER_LAYERS, heading,
} = {}) {
  const entries = slots.map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => slot && (slot.weight > 0 || slot.skyWeight > 0));
  const keyCurrent = cellKey(currentCell);
  const current = entries.find(entry => cellKey(entry.slot) === keyCurrent);
  const viewX = -Math.sin(heading ?? 0), viewZ = -Math.cos(heading ?? 0);
  const facing = slot => {
    const di = slot.i - currentCell.i, dj = slot.j - currentCell.j;
    return heading !== undefined && (di * viewX + dj * viewZ) / Math.hypot(di, dj) > 0.1;
  };
  const candidates = entries
    .filter(entry => cellKey(entry.slot) !== keyCurrent)
    .sort((a, b) => {
      // Keep the sky pair together while crossing, regardless of camera heading.
      const skyDifference = (b.slot.skyWeight ?? 0) - (a.slot.skyWeight ?? 0);
      if (skyDifference) return skyDifference;
      // A fading world behind the player shouldn't hide a discovery ahead.
      const viewDifference = Number(facing(b.slot)) - Number(facing(a.slot));
      if (viewDifference) return viewDifference;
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

/**
 * Repeated ordinals of the current world share one adapter and often one post-processing pipeline.
 * They must therefore agree on scale; resizing the pipeline between two passes in a frame costs more
 * than rasterizing the occasional impostor at the current world's established scale.
 */
export function renderScaleForCell({ isCurrent, sameWorldAsCurrent, quality }) {
  if (isCurrent || sameWorldAsCurrent) return 1;
  return quality.impostorScale;
}

/** Coverage is an independent binary mask and can stay cheap even when a shared colour pipeline cannot. */
export function coverageScaleForCell({ isCurrent, quality }) {
  return isCurrent ? quality.currentCoverageScale : quality.impostorCoverageScale;
}

function angularDifference(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/**
 * Screen-space impostors are view dependent. They therefore refresh when the camera has turned,
 * translated, or simply been stale for several intervals. Requiring the base interval first caps
 * the worst-case refresh rate during sprinting or rapid mouse movement.
 */
export function shouldRefreshImpostor(state, pose, now, quality, weight = 0) {
  if (!state || !Number.isFinite(state.updatedAt)) return true;
  // Impostors are cheap, but they are still full scene renders. Scale their refresh cadence with
  // visual contribution: near a seam the neighbour needs tighter motion tracking.
  const urgency = weight;
  const intervalMs = quality.impostorIntervalMs * (1 - 0.55 * urgency);
  const distanceMeters = quality.impostorDistanceMeters * (1 - 0.45 * urgency);
  const angleRadians = quality.impostorAngleRadians * (1 - 0.35 * urgency);
  const elapsed = now - state.updatedAt;
  if (elapsed < intervalMs) return false;
  if (elapsed >= intervalMs * 3) return true;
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
