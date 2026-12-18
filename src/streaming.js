import {
  bandsOf, distancesToCellSeams, edgesOf, EDGE_FADE_FRACTION, metersFromNormalised,
} from './boundaries.js';
import { movementDelta } from './atlas.js';
import { neighborRangeMeters } from './transitions.js';
import { CONFIG } from './config.js';

// Used by older callers that need a small loading margin. Boundary plots are
// authoritative for runtime movement, transitions and streaming.
export const EDGE_METERS = CONFIG.streaming.edgeMeters;
export const TRANSITION_OUTER_FRACTION = EDGE_FADE_FRACTION;
export const PRELOAD_LEAD_METERS = CONFIG.streaming.preloadLeadMeters;
export const PRELOAD_EDGE_FRACTION = CONFIG.streaming.preloadEdgeFraction;
export const ASSET_PREFETCH_LEAD_METERS = CONFIG.streaming.assetPrefetchLeadMeters;
export const ASSET_PREFETCH_EDGE_FRACTION = CONFIG.streaming.assetPrefetchEdgeFraction;
export const MAX_RESIDENT_WORLDS = CONFIG.streaming.maxResidentWorlds;
export const MAX_ASSET_PREFETCH_WORLDS = CONFIG.streaming.maxAssetPrefetchWorlds;
export const plotOfWorld = manifest => manifest?.plot ?? manifest?.halfSize;
export const plotRadius = (manifest, edgeMeters = CONFIG.streaming.edgeMeters) =>
  Math.max(...Object.values(edgesOf(plotOfWorld(manifest)))) + edgeMeters;

/**
 * Positional scene preload begins well before the visual fade. The lead is capped both in meters
 * and as a fraction of the plot so small worlds do not end up with every neighbour permanently
 * resident. Measure the lead before the new reveal threshold (not before the seam): at sprint
 * speed, 120m buys about ten seconds for construction, compile and upload.
 */
export function preloadDepths(manifest, {
  preloadLeadMeters = CONFIG.streaming.preloadLeadMeters,
  preloadEdgeFraction = CONFIG.streaming.preloadEdgeFraction,
  portalConfig = CONFIG.portal,
} = {}) {
  const plot = plotOfWorld(manifest);
  const edges = edgesOf(plot), bands = bandsOf(plot);
  const depths = {};
  for (const side of ['west', 'east', 'north', 'south']) {
    const revealDepth = neighborRangeMeters(plot, ...directions[side], { ...portalConfig, ...plot.portal,
      edgeFadeFraction: plot.portal?.edgeFadeFraction ?? plot.edgeFadeFraction ?? portalConfig.edgeFadeFraction });
    depths[side] = Math.max(bands[side], plot.portal ? revealDepth : 0,
      Math.min(revealDepth + preloadLeadMeters, edges[side] * preloadEdgeFraction));
  }
  return depths;
}

/** Outer byte-fetch ring. This warms the worker cache before any scene construction is allowed. */
export function assetPrefetchDepths(manifest, {
  assetPrefetchLeadMeters = CONFIG.streaming.assetPrefetchLeadMeters,
  assetPrefetchEdgeFraction = CONFIG.streaming.assetPrefetchEdgeFraction,
  preloadLeadMeters = CONFIG.streaming.preloadLeadMeters,
  preloadEdgeFraction = CONFIG.streaming.preloadEdgeFraction,
  portalConfig = CONFIG.portal,
} = {}) {
  const plot = plotOfWorld(manifest);
  const edges = edgesOf(plot), preload = preloadDepths(manifest, { preloadLeadMeters, preloadEdgeFraction, portalConfig });
  const depths = {};
  for (const side of ['west', 'east', 'north', 'south']) {
    const revealDepth = neighborRangeMeters(plot, ...directions[side], { ...portalConfig, ...plot.portal,
      edgeFadeFraction: plot.portal?.edgeFadeFraction ?? plot.edgeFadeFraction ?? portalConfig.edgeFadeFraction });
    depths[side] = Math.max(preload[side], Math.min(revealDepth + assetPrefetchLeadMeters, edges[side] * assetPrefetchEdgeFraction));
  }
  return depths;
}

// Compatibility name used by earlier boundary streaming tests and debugging probes.
export const prefetchDepths = preloadDepths;
export const prefetchDepth = manifest => Math.max(...Object.values(preloadDepths(manifest)));

const directions = {
  west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1],
};

function createDirectionalTracker(atlas, placement) {
  const plotAt = (i, j) => plotOfWorld(atlas.worldAt(i, j));
  let previous = null;
  let motionEstablished = false;
  return position => {
    const velocity = previous
      ? (placement ? placement.delta(previous, position) : movementDelta(previous, position, plotAt))
      : { x: 0, z: 0 };
    // A stationary first frame after spawning does not tell us which edge is behind the player.
    // Keep proximity-based prefetching until real translation establishes a direction; after that,
    // standing still no longer keeps speculative worlds alive.
    if (Math.abs(velocity.x) >= 1e-9 || Math.abs(velocity.z) >= 1e-9) motionEstablished = true;
    previous = { ...position };
    return { velocity, hasVelocitySample: motionEstablished };
  };
}

function directionalCandidates(atlas, position, depths, movement) {
  const { i, j } = position;
  const plot = plotOfWorld(atlas.worldAt(i, j));
  if (!plot) return [];
  const meters = metersFromNormalised(position.u, position.v, plot);
  const distances = distancesToCellSeams(plot, meters.x, meters.z);
  const approachingSide = side => {
    // On the first sample after a teleport/spawn there is no trustworthy velocity, so use
    // proximity alone. After that, preload only edges the player is moving toward; this is what
    // lets a departed world actually leave memory once its visual fade has completed.
    if (!movement.hasVelocitySample) return true;
    if (Math.abs(movement.velocity.x) < 1e-9 && Math.abs(movement.velocity.z) < 1e-9) return false;
    if (side === 'east') return movement.velocity.x > 1e-9;
    if (side === 'west') return movement.velocity.x < -1e-9;
    if (side === 'south') return movement.velocity.z > 1e-9;
    return movement.velocity.z < -1e-9;
  };
  const candidates = [];
  for (const [side, [di, dj]] of Object.entries(directions)) {
    if (distances[side] < depths[side] && approachingSide(side)) {
      candidates.push({ side, distance: distances[side], i: i + di, j: j + dj, id: atlas.worldAt(i + di, j + dj).id });
    }
  }
  return candidates.sort((a, b) => a.distance - b.distance || a.side.localeCompare(b.side));
}

/**
 * Residency and rasterization are deliberately different policies. This plan keeps at most three
 * worlds resident: the current world, the strongest visible neighbour/departing world, and one
 * positional preload candidate. main.js further rasterizes at most two layers, so cheap residency
 * does not imply a full-scene render every frame.
 */
export function createStreamingPlan(atlas, {
  maxResidentWorlds,
  placement,
  streamingConfig = CONFIG.streaming,
  portalConfig = CONFIG.portal,
} = {}) {
  const movement = createDirectionalTracker(atlas, placement);
  return function plan(position, blend, rasterNeighbor, departingOutsideRange) {
    const limit = maxResidentWorlds ?? streamingConfig.maxResidentWorlds ?? MAX_RESIDENT_WORLDS;
    const { i, j } = position;
    const current = atlas.worldAt(i, j);
    const movementSample = movement(position);
    const ids = [];
    const add = id => {
      if (id && !ids.includes(id) && ids.length < limit) ids.push(id);
    };
    add(current.id);

    const visibleNeighbours = blend.slots
      .filter(slot => slot.visible && (slot.active || slot.weight > 0 || slot.skyWeight > 0) && !(slot.i === i && slot.j === j))
      .sort((a, b) => b.weight - a.weight || a.i - b.i || a.j - b.j);
    const priorityNeighbor = rasterNeighbor ?? visibleNeighbours[0];
    if (priorityNeighbor) add(atlas.worldAt(priorityNeighbor.i, priorityNeighbor.j).id);

    for (const candidate of directionalCandidates(atlas, position, preloadDepths(current, {
      preloadLeadMeters: streamingConfig.preloadLeadMeters,
      preloadEdgeFraction: streamingConfig.preloadEdgeFraction,
      portalConfig,
    }), movementSample)) {
      if (candidate.i === departingOutsideRange?.i && candidate.j === departingOutsideRange?.j) continue;
      add(candidate.id);
    }

    // Fill any spare residency slot with stronger visible worlds before weaker speculative work.
    for (const slot of visibleNeighbours) add(atlas.worldAt(slot.i, slot.j).id);
    return ids;
  };
}

/**
 * Asset-only prefetch is broader and cheaper than scene residency. It is limited to adapter-
 * declared large assets. Once scene construction starts those bytes are needed rather than
 * speculative, so in-flight prefetches continue and the worker deduplicates adapter requests.
 */
export function createAssetPrefetchPlan(atlas, {
  maxPrefetchWorlds,
  placement,
  streamingConfig = CONFIG.streaming,
  portalConfig = CONFIG.portal,
} = {}) {
  const movement = createDirectionalTracker(atlas, placement);
  return function prefetchPlan(position) {
    const limit = maxPrefetchWorlds ?? streamingConfig.maxAssetPrefetchWorlds ?? MAX_ASSET_PREFETCH_WORLDS;
    const current = atlas.worldAt(position.i, position.j);
    const movementSample = movement(position);
    const ids = [];
    for (const candidate of directionalCandidates(atlas, position, assetPrefetchDepths(current, {
      assetPrefetchLeadMeters: streamingConfig.assetPrefetchLeadMeters,
      assetPrefetchEdgeFraction: streamingConfig.assetPrefetchEdgeFraction,
      preloadLeadMeters: streamingConfig.preloadLeadMeters,
      preloadEdgeFraction: streamingConfig.preloadEdgeFraction,
      portalConfig,
    }), movementSample)) {
      if (!ids.includes(candidate.id) && ids.length < limit) ids.push(candidate.id);
    }
    return ids;
  };
}
