import { EYE_HEIGHT_METERS, metersInCell, smoothstep, toWorldFrame } from './atlas.js';
import { distancesToCellSeams, distanceToPlot, edgesOf, usesFullEdge } from './boundaries.js';

const REVEAL_SECONDS = 0.25;
const MAX_NEIGHBOR_RANGE_METERS = 30;
const NEIGHBOR_DIAMETER_FRACTION = 0.8;
const SKY_HALF_BAND_METERS = 10;
const EYE_FOLLOW_RATE = 9;

const sameCell = (a, b) => a?.i === b.i && a?.j === b.j;

function diameterMeters(plot) {
  const { shape, frame } = plot;
  if (shape) {
    return (shape.type === 'circle' ? shape.radius * 2 : Math.hypot(shape.width, shape.depth)) / frame.unitsPerMeter;
  }
  const { east, west, north, south } = edgesOf(plot);
  return Math.hypot(east + west, north + south);
}

function neighborWeight(plot, { x, z }, distanceToCorner) {
  const range = Math.min(MAX_NEIGHBOR_RANGE_METERS, NEIGHBOR_DIAMETER_FRACTION * diameterMeters(plot));
  return smoothstep(0, range, range - Math.max(distanceToCorner, distanceToPlot(plot, x, z)));
}

/** Distance to the shared walkable part of a cardinal seam, including narrow gates. */
function distanceToOpenSeam(plot, neighbor, di, dj, x, z, seams, meters) {
  const side = di ? (di < 0 ? 'west' : 'east') : (dj < 0 ? 'north' : 'south');
  const opposite = di ? (di < 0 ? 'east' : 'west') : (dj < 0 ? 'south' : 'north');
  const perpendicular = Math.abs(seams[side]);
  if (perpendicular >= SKY_HALF_BAND_METERS) return Infinity;
  if (usesFullEdge(plot, neighbor)) return perpendicular;
  const own = edgesOf(plot), other = edgesOf(neighbor);
  const low = di ? 'north' : 'west', high = di ? 'south' : 'east';
  const transverse = di ? z : x;
  const shift = transverse - (di ? meters.z : meters.x);
  const spans = (plot, side, edges) => plot.openings
    ? plot.openings.filter(opening => opening.side === side).map(opening => opening.span)
    : [[-edges[low], edges[high]]];
  let nearest = Infinity;
  for (const [a, b] of spans(plot, side, own)) for (const [c, d] of spans(neighbor, opposite, other)) {
    const min = Math.max(a, c + shift, -own[low], -other[low] + shift);
    const max = Math.min(b, d + shift, own[high], other[high] + shift);
    if (min <= max) nearest = Math.min(nearest, Math.max(0, min - transverse, transverse - max));
  }
  return Math.hypot(perpendicular, nearest);
}

/** Discovery and departure are the same distance fade, independent of the occupied plot. */
export function createPortalTransition(plotAt, placement) {
  let previous, from = null, result;
  return position => {
    const crossed = !sameCell(previous, position);
    if (!crossed && previous.u === position.u && previous.v === position.v) return result;
    if (crossed && previous) from = { i: previous.i, j: previous.j };
    placement?.enter(position);

    const { i, j } = position;
    const { x, z } = metersInCell(position, i, j, plotAt);
    const plot = plotAt(i, j);
    const seams = distancesToCellSeams(plot, x, z);
    const slots = [{ i, j, weight: 1, visible: true }];
    let skySlot, skyDistance = SKY_HALF_BAND_METERS, skyFrom = false;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const cell = { i: i + di, j: j + dj, visible: true };
      // Unequal plots can project a diagonal footprint far from the corner that connects it.
      const distanceToCorner = di && dj ? Math.hypot(seams[di < 0 ? 'west' : 'east'], seams[dj < 0 ? 'north' : 'south']) : 0;
      const neighbor = plotAt(cell.i, cell.j);
      const meters = placement?.project(position, cell.i, cell.j, { pin: false })
        ?? metersInCell(position, cell.i, cell.j, plotAt);
      cell.weight = neighborWeight(neighbor, meters, distanceToCorner);
      if (cell.weight > 0) slots.push(cell);
      if (di && dj) continue;
      const distance = distanceToOpenSeam(plot, neighbor, di, dj, x, z, seams, meters);
      const isFrom = from && sameCell(from, cell);
      if (distance < SKY_HALF_BAND_METERS && (isFrom || (!skyFrom && distance < skyDistance))) {
        skySlot = cell;
        skyDistance = distance;
        skyFrom = isFrom;
      }
    }
    if (skySlot) {
      skySlot.skyWeight = smoothstep(-SKY_HALF_BAND_METERS, SKY_HALF_BAND_METERS, -skyDistance);
      if (!skySlot.weight) slots.push(skySlot);
    }
    if (placement) {
      for (const cell of slots) placement.project(position, cell.i, cell.j);
      placement.retain(slots);
    }
    const departing = from && slots.some(slot => sameCell(slot, from));
    previous = { ...position };
    result = {
      blend: { slots },
      departedCell: departing ? from : null,
      departingOutsideRange: departing ? null : from,
    };
    return result;
  };
}

/** Resident is not visible: start the clock only after this cell has a presentable raster. */
export function rasterReveal(runtime, { presentable, dt }) {
  if (!presentable) {
    runtime.revealAge = undefined;
    return 0;
  }
  runtime.revealAge = runtime.revealAge === undefined ? 0 : Math.min(REVEAL_SECONDS, runtime.revealAge + dt);
  return smoothstep(0, REVEAL_SECONDS, runtime.revealAge);
}

/** Each scene maps its fixed floor datum to atlas elevation zero. No other scene samples terrain. */
export function cellCameraFrame(manifest, world, meters, heading) {
  const plot = manifest.plot?.frame, anchor = world?.adoption?.anchor;
  const unitsPerMeter = plot?.unitsPerMeter ?? manifest.unitsPerMeter ?? 1;
  const origin = plot?.center ?? (anchor ? [anchor.x, anchor.z] : manifest.origin);
  const yaw = plot?.yaw ?? anchor?.heading ?? manifest.yaw;
  const groundDatum = world?.instance?.groundDatum;
  const datum = Number.isFinite(groundDatum) ? groundDatum : anchor ? anchor.y - EYE_HEIGHT_METERS * unitsPerMeter : 0;
  const pose = toWorldFrame({ origin, yaw, unitsPerMeter }, meters, heading);
  return { pose, datum, unitsPerMeter };
}

export function followGround(previous, { pose, datum, unitsPerMeter }, instance, dt) {
  const height = instance?.groundAt?.(pose.x, pose.z);
  const target = Number.isFinite(height) ? (height - datum) / unitsPerMeter : 0;
  return previous === undefined ? target : previous + (target - previous) * (1 - Math.exp(-dt * EYE_FOLLOW_RATE));
}

export function heightInScene({ datum, unitsPerMeter }, ground, lift) {
  return datum + (ground + EYE_HEIGHT_METERS + lift) * unitsPerMeter;
}
