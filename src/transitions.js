import { EYE_HEIGHT_METERS, metersInCell, smoothstep, toWorldFrame } from './atlas.js';
import { distancesToCellSeams, distanceToPlot, edgesOf } from './boundaries.js';

const REVEAL_SECONDS = 0.25;
const MAX_NEIGHBOR_RANGE_METERS = 30;
const NEIGHBOR_DIAMETER_FRACTION = 0.8;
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

function neighborWeight(position, cell, plotAt, distanceToCorner) {
  const plot = plotAt(cell.i, cell.j);
  const range = Math.min(MAX_NEIGHBOR_RANGE_METERS, NEIGHBOR_DIAMETER_FRACTION * diameterMeters(plot));
  const { x, z } = metersInCell(position, cell.i, cell.j, plotAt);
  return smoothstep(0, range, range - Math.max(distanceToCorner, distanceToPlot(plot, x, z)));
}

/** Discovery and departure are the same distance fade, independent of the occupied plot. */
export function createPortalTransition(plotAt) {
  let previous, from = null, result;
  return position => {
    const crossed = !sameCell(previous, position);
    if (!crossed && previous.u === position.u && previous.v === position.v) return result;
    if (crossed && previous) from = { i: previous.i, j: previous.j };

    const { i, j } = position;
    const { x, z } = metersInCell(position, i, j, plotAt);
    const seams = distancesToCellSeams(plotAt(i, j), x, z);
    const slots = [{ i, j, weight: 1, visible: true }];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const cell = { i: i + di, j: j + dj };
      // Unequal plots can project a diagonal footprint far from the corner that connects it.
      const distanceToCorner = di && dj ? Math.hypot(seams[di < 0 ? 'west' : 'east'], seams[dj < 0 ? 'north' : 'south']) : 0;
      const weight = neighborWeight(position, cell, plotAt, distanceToCorner);
      if (weight > 0) slots.push({ ...cell, weight, visible: true });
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
export function layerOpacity(runtime, { presentable, isCurrent, weight, dt }) {
  if (!presentable) {
    runtime.revealAge = undefined;
    return 0;
  }
  runtime.revealAge = runtime.revealAge === undefined ? 0 : Math.min(REVEAL_SECONDS, runtime.revealAge + dt);
  const spatial = isCurrent ? 1 : weight;
  return spatial * smoothstep(0, REVEAL_SECONDS, runtime.revealAge);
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
