// Pure minimap math. Given the player's atlas position and the current world's boundary plot, this
// computes the logarithmic zoom, the panning anchor, and the screen projections used by the HUD.
// No three.js and no DOM, so every rule here is unit-tested.

import { distancesToCellSeams, edgesOf, metersFromNormalised } from './boundaries.js';
import { smoothstep } from './atlas.js';

export const MINIMAP_ZOOM_MIN = 2; // 2x at the world centre
export const MINIMAP_ZOOM_MAX = 4; // 4x at the seam

/**
 * Which cardinal seam the player is most "toward", and how far along centre-to-seam they are.
 * `normalized` is 0 at the plot centre and 1 at that seam, so asymmetric worlds zoom correctly
 * regardless of which side is nearest.
 */
export function nearestSeam(position, plot) {
  const meters = metersFromNormalised(position.u, position.v, plot);
  const edges = edgesOf(plot);
  const distances = distancesToCellSeams(plot, meters.x, meters.z);
  const sides = [
    { side: 'west', edge: edges.west, distance: distances.west, seamPoint: { x: -edges.west, z: meters.z } },
    { side: 'east', edge: edges.east, distance: distances.east, seamPoint: { x: edges.east, z: meters.z } },
    { side: 'north', edge: edges.north, distance: distances.north, seamPoint: { x: meters.x, z: -edges.north } },
    { side: 'south', edge: edges.south, distance: distances.south, seamPoint: { x: meters.x, z: edges.south } },
  ];
  let best = sides[0], bestNormalized = -Infinity;
  for (const candidate of sides) {
    const normalized = candidate.edge > 0 ? 1 - candidate.distance / candidate.edge : 0;
    if (normalized > bestNormalized) {
      bestNormalized = normalized;
      best = candidate;
    }
  }
  return {
    meters,
    side: best.side,
    distance: best.distance,
    seamPoint: best.seamPoint,
    normalized: Math.max(0, Math.min(1, bestNormalized)),
  };
}

/** Logarithmic zoom from MINIMAP_ZOOM_MIN (centre, 2x) to MINIMAP_ZOOM_MAX (seam, 4x). */
export function zoomFor(normalized) {
  return Math.max(MINIMAP_ZOOM_MIN, Math.min(MINIMAP_ZOOM_MAX, MINIMAP_ZOOM_MIN * (1 + Math.log2(1 + Math.max(0, normalized)))));
}

/** Metric extents of the world's traversal footprint, for fitting it into the map. */
export function fitMeters(plot) {
  const edges = edgesOf(plot);
  const width = edges.west + edges.east;
  const height = edges.north + edges.south;
  return { width, height, max: Math.max(width, height) };
}

/** Pixels per plot metre at the given approach fraction, fitting the whole world at 1x. */
export function pxPerMeterFor(plot, mapSize, normalized) {
  const fit = fitMeters(plot);
  return fit.max > 0 ? zoomFor(normalized) * mapSize / fit.max : 1;
}

/**
 * Zoom anchor in plot metres. Far from the seam the player is centred; approaching it, the anchor
 * slides toward the seam so the border region stays in view while the label sits at the rim.
 */
export function anchorFor(meters, seamPoint, normalized) {
  const bias = smoothstep(0, 1, normalized);
  return { x: meters.x + (seamPoint.x - meters.x) * bias, z: meters.z + (seamPoint.z - meters.z) * bias };
}

/** Projects a plot-metre point onto the minimap canvas (heading-up, north at top when heading is 0). */
export function project(point, anchor, pxPerMeter, mapSize, heading) {
  const cos = Math.cos(heading), sin = Math.sin(heading); // rotation by -heading
  const dx = point.x - anchor.x, dz = point.z - anchor.z;
  const rx = dx * cos - dz * sin;
  const ry = dx * sin + dz * cos;
  return { x: rx * pxPerMeter + mapSize / 2, y: ry * pxPerMeter + mapSize / 2 };
}

/** Projects an array of plot-metre vertices onto the minimap canvas. */
export function projectPolygon(polygon, anchor, pxPerMeter, mapSize, heading) {
  return (polygon ?? []).map(point => project(point, anchor, pxPerMeter, mapSize, heading));
}

/** Screen position of the north marker: a point on the rim, not a letter. */
export function northPoint(heading, mapSize) {
  const rim = mapSize / 2, sin = Math.sin(heading), cos = Math.cos(heading);
  return { x: mapSize / 2 - sin * rim, y: mapSize / 2 - cos * rim };
}

/** Screen position on the rim toward the approaching seam, where the neighbour label is anchored. */
export function labelPoint(anchor, seamPoint, mapSize, heading) {
  const dx = seamPoint.x - anchor.x, dz = seamPoint.z - anchor.z;
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length, uz = dz / length;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const rx = ux * cos - uz * sin;
  const ry = ux * sin + uz * cos;
  const rim = mapSize / 2;
  return { x: mapSize / 2 + rx * rim, y: mapSize / 2 + ry * rim };
}

/** Hold-to-confirm progress, clamped to [0, 1]. */
export function holdProgress(holdMs, duration) {
  return Math.max(0, Math.min(1, holdMs / duration));
}
export function mapPreference(storage) {
  const key = 'colonies:minimap:v1';
  let enabled = false;
  try { enabled = storage?.getItem(key) === '1'; } catch { /* private browsing */ }
  return {
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      try { storage?.setItem(key, enabled ? '1' : '0'); } catch { /* storage disabled */ }
      return enabled;
    },
  };
}
