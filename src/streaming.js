import {
  bandsOf, distancesToCellSeams, edgesOf, EDGE_FADE_FRACTION, metersFromNormalised,
} from './boundaries.js';
import { metersInCell } from './atlas.js';

// Used by older callers that need a small loading margin. Boundary plots are
// authoritative for runtime movement, transitions and streaming.
export const EDGE_METERS = 1.2;
export const TRANSITION_OUTER_FRACTION = EDGE_FADE_FRACTION;
export const PRELOAD_LEAD_METERS = 120;
export const PRELOAD_EDGE_FRACTION = 0.8;
export const ASSET_PREFETCH_LEAD_METERS = 180;
export const ASSET_PREFETCH_EDGE_FRACTION = 0.95;
export const MAX_RESIDENT_WORLDS = 3;
export const MAX_ASSET_PREFETCH_WORLDS = 2;
export const plotOfWorld = manifest => manifest?.plot ?? manifest?.halfSize;
export const plotRadius = manifest => Math.max(...Object.values(edgesOf(plotOfWorld(manifest)))) + EDGE_METERS;

/**
 * Positional scene preload begins well before the visual fade. The lead is capped both in meters
 * and as a fraction of the plot so small worlds do not end up with every neighbour permanently
 * resident. At sprint speed, 120m buys about ten seconds for construction, compile and upload.
 */
export function preloadDepths(manifest) {
  const plot = plotOfWorld(manifest);
  const edges = edgesOf(plot), bands = bandsOf(plot);
  const depths = {};
  for (const side of ['west', 'east', 'north', 'south']) {
    depths[side] = Math.max(bands[side], Math.min(PRELOAD_LEAD_METERS, edges[side] * PRELOAD_EDGE_FRACTION));
  }
  return depths;
}

/** Outer byte-fetch ring. This warms the worker cache before any scene construction is allowed. */
export function assetPrefetchDepths(manifest) {
  const plot = plotOfWorld(manifest);
  const edges = edgesOf(plot), preload = preloadDepths(manifest);
  const depths = {};
  for (const side of ['west', 'east', 'north', 'south']) {
    depths[side] = Math.max(preload[side], Math.min(ASSET_PREFETCH_LEAD_METERS, edges[side] * ASSET_PREFETCH_EDGE_FRACTION));
  }
  return depths;
}

// Compatibility name used by earlier boundary streaming tests and debugging probes.
export const prefetchDepths = preloadDepths;
export const prefetchDepth = manifest => Math.max(...Object.values(preloadDepths(manifest)));

const directions = {
  west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1],
};

function createDirectionalTracker(atlas) {
  const plotAt = (i, j) => plotOfWorld(atlas.worldAt(i, j));
  let previous = null;
  let motionEstablished = false;
  return position => {
    let velocity = { x: 0, z: 0 };
    if (previous) {
      // Compare in the destination frame so changing edge scale doesn't look like sideways motion.
      const before = metersInCell(previous, position.i, position.j, plotAt);
      const after = metersInCell(position, position.i, position.j, plotAt);
      velocity = { x: after.x - before.x, z: after.z - before.z };
    }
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
export function createStreamingPlan(atlas, { maxResidentWorlds = MAX_RESIDENT_WORLDS } = {}) {
  const movement = createDirectionalTracker(atlas);
  return function plan(position, blend, rasterNeighbor, departingOutsideRange) {
    const { i, j } = position;
    const current = atlas.worldAt(i, j);
    const movementSample = movement(position);
    const ids = [];
    const add = id => {
      if (id && !ids.includes(id) && ids.length < maxResidentWorlds) ids.push(id);
    };
    add(current.id);

    const visibleNeighbours = blend.slots
      .filter(slot => slot.visible && slot.weight > 0 && !(slot.i === i && slot.j === j))
      .sort((a, b) => b.weight - a.weight || a.i - b.i || a.j - b.j);
    const priorityNeighbor = rasterNeighbor ?? visibleNeighbours[0];
    if (priorityNeighbor) add(atlas.worldAt(priorityNeighbor.i, priorityNeighbor.j).id);

    for (const candidate of directionalCandidates(atlas, position, preloadDepths(current), movementSample)) {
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
export function createAssetPrefetchPlan(atlas, { maxPrefetchWorlds = MAX_ASSET_PREFETCH_WORLDS } = {}) {
  const movement = createDirectionalTracker(atlas);
  return function prefetchPlan(position) {
    const current = atlas.worldAt(position.i, position.j);
    const movementSample = movement(position);
    const ids = [];
    for (const candidate of directionalCandidates(atlas, position, assetPrefetchDepths(current), movementSample)) {
      if (!ids.includes(candidate.id) && ids.length < maxPrefetchWorlds) ids.push(candidate.id);
    }
    return ids;
  };
}
