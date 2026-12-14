// First-principles performance policy for the multi-world compositor. The module is pure and
// testable: main.js supplies positions/weights, while these functions decide how much work is
// worth paying for each layer on the current frame.
export const TARGET_FPS = 44;
export const FRAME_BUDGET_MS = 1000 / TARGET_FPS;
export const MAX_RENDER_LAYERS = 2;
export const RENDER_WEIGHT_MIN = 0.015;

// Quality tiers are intentionally coarse. Render targets are reallocated when a tier or bucket
// changes, so fine-grained continuous scaling would create GPU churn and hitches of its own.
export const QUALITY_TIERS = Object.freeze([
  {
    name: 'high', pixelScale: 1,
    neighborScaleMid: 0.65, impostorScale: 0.35, currentCoverageScale: 0.75,
    liveWeight: 0.14, impostorIntervalMs: 240, impostorDistanceMeters: 1, impostorAngleRadians: 0.08,
    coverageInterval: 1, msaaSamples: 4, currentLiveInterval: 1, neighborLiveInterval: 1,
    coverageRadiusMeters: 0,
  },
  {
    name: 'balanced', pixelScale: 0.85,
    neighborScaleMid: 0.55, impostorScale: 0.3, currentCoverageScale: 0.65,
    liveWeight: 0.18, impostorIntervalMs: 320, impostorDistanceMeters: 1.25, impostorAngleRadians: 0.1,
    coverageInterval: 2, msaaSamples: 2, currentLiveInterval: 1, neighborLiveInterval: 1,
    coverageRadiusMeters: 0.2,
  },
  {
    name: 'low', pixelScale: 0.7,
    neighborScaleMid: 0.45, impostorScale: 0.25, currentCoverageScale: 0.5,
    liveWeight: 0.26, impostorIntervalMs: 430, impostorDistanceMeters: 1.6, impostorAngleRadians: 0.13,
    coverageInterval: 3, msaaSamples: 0, currentLiveInterval: 1, neighborLiveInterval: 2,
    coverageRadiusMeters: 0.35,
  },
  {
    name: 'critical', pixelScale: 0.55,
    neighborScaleMid: 0.35, impostorScale: 0.2, currentCoverageScale: 0.4,
    liveWeight: 0.36, impostorIntervalMs: 560, impostorDistanceMeters: 2, impostorAngleRadians: 0.17,
    coverageInterval: 4, msaaSamples: 0, currentLiveInterval: 1, neighborLiveInterval: 2,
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
  maxLayers = MAX_RENDER_LAYERS, minWeight = RENDER_WEIGHT_MIN, departedCell,
} = {}) {
  const entries = slots.map((slot, index) => ({ slot, index })).filter(entry => entry.slot?.weight > 0);
  const keyCurrent = cellKey(currentCell);
  const current = entries.find(entry => cellKey(entry.slot) === keyCurrent);
  const departedKey = departedCell ? cellKey(departedCell) : null;
  const candidates = entries
    .filter(entry => cellKey(entry.slot) !== keyCurrent && entry.slot.weight >= minWeight)
    .sort((a, b) => {
      // At a corner, finish the floor/foreground handoff before giving the second raster to
      // another portal. Otherwise the just-walked world can disappear at nearly full opacity.
      const departure = Number(cellKey(b.slot) === departedKey) - Number(cellKey(a.slot) === departedKey);
      if (departure) return departure;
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

/** Hysteresis prevents live/impostor oscillation when the fade weight sits near the threshold. */
export function layerModeWithHysteresis(previousMode, weight, quality) {
  if (previousMode === 'live') return weight >= quality.liveWeight * 0.65 ? 'live' : 'impostor';
  return weight >= quality.liveWeight ? 'live' : 'impostor';
}

/**
 * One adapter instance is stateful even when its geometry is shared: vegetation uniforms, reflections,
 * shadow state and post-processing pipelines are all mutated for the camera pose being drawn. Rendering
 * that instance live at two independent cell poses in one frame therefore thrashes those systems. Keep
 * the current cell live and represent repeated poses of the same world as view-dependent impostors.
 */
export function layerModeForCell({ isCurrent, sameWorldAsCurrent, previousMode, weight, quality }) {
  if (isCurrent) return 'live';
  if (sameWorldAsCurrent) return 'impostor';
  return layerModeWithHysteresis(previousMode, weight, quality);
}

/** Quantized output scale for a live neighbour. The current world is always scale 1. */
export function renderScaleForNeighbor(weight, quality) {
  if (weight >= 0.85) return 1;
  if (weight >= 0.45) return Math.max(0.75, quality.neighborScaleMid);
  return quality.neighborScaleMid;
}

/**
 * Repeated ordinals of the current world share one adapter and often one post-processing pipeline.
 * They must therefore agree on scale; resizing the pipeline between two passes in a frame costs more
 * than rasterizing the occasional impostor at the current world's established scale.
 */
export function renderScaleForCell({ isCurrent, sameWorldAsCurrent, mode, weight, quality }) {
  if (isCurrent || sameWorldAsCurrent) return 1;
  return mode === 'impostor' ? quality.impostorScale : renderScaleForNeighbor(weight, quality);
}

/** Coverage is an independent binary mask and can stay cheap even when a shared colour pipeline cannot. */
export function coverageScaleForCell({ isCurrent, mode, weight, quality }) {
  if (isCurrent) return quality.currentCoverageScale;
  return mode === 'impostor' ? quality.impostorScale : renderScaleForNeighbor(weight, quality);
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
  // visual contribution: a distant 3% sliver may be fairly stale, while a neighbour about to become
  // live needs much tighter motion tracking or the boundary appears to jump disorientingly.
  const urgency = quality.liveWeight > 0 ? Math.max(0, Math.min(1, weight / quality.liveWeight)) : 0;
  const intervalMs = quality.impostorIntervalMs * (1 - 0.55 * urgency);
  const distanceMeters = quality.impostorDistanceMeters * (1 - 0.45 * urgency);
  const angleRadians = quality.impostorAngleRadians * (1 - 0.35 * urgency);
  const elapsed = now - state.updatedAt;
  if (elapsed < intervalMs) return false;
  if (elapsed >= intervalMs * 4) return true;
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
