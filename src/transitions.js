import { blendAt, EYE_HEIGHT_METERS, metersInCell, smoothstep, toWorldFrame } from './atlas.js';
import { distanceToPlot, edgesOf, EDGE_FADE_FRACTION } from './boundaries.js';
import { RENDER_WEIGHT_MIN } from './performance.js';

const REVEAL_SECONDS = 0.25;
const MAX_NEIGHBOR_FADE_METERS = 12;
const MAX_DEPARTURE_FADE_METERS = 24;
const EYE_FOLLOW_RATE = 9;

const sameCell = (a, b) => a?.i === b.i && a?.j === b.j;

/** A return to the departing cell cancels the handoff and keeps its depth tie priority. */
export function departureAfterMove(previous, position, departing) {
  if (!previous || sameCell(previous, position)) return departing;
  if (sameCell(departing, position)) return null;
  return { i: previous.i, j: previous.j };
}

function smallerHalfSpan(plot) {
  const { east, west, north, south } = edgesOf(plot);
  return Math.min(east + west, north + south) / 2;
}

function neighborFade(position, cell, plotAt, width) {
  const plot = plotAt(cell.i, cell.j);
  const { x, z } = metersInCell(position, cell.i, cell.j, plotAt);
  width ??= Math.min(MAX_NEIGHBOR_FADE_METERS, EDGE_FADE_FRACTION * smallerHalfSpan(plot));
  return 1 - smoothstep(0, width, distanceToPlot(plot, x, z));
}

/** Fade out from the old footprint in metres, with a range scaled to both plots. */
export function createPortalTransition(plotAt) {
  let previous, from, result;
  return position => {
    const crossed = !sameCell(previous, position);
    const moved = crossed || previous.u !== position.u || previous.v !== position.v;
    if (!moved) return result;
    if (crossed) from = departureAfterMove(previous, position, result?.departedCell);

    const blend = blendAt(position, plotAt, undefined, null, true);
    for (const slot of blend.slots) {
      if (!slot.visible || sameCell(slot, position)) continue;
      slot.weight = Math.min(slot.weight, neighborFade(position, slot, plotAt));
      slot.visible = slot.weight > RENDER_WEIGHT_MIN;
    }
    let departedCell = null;
    let departingOutsideRange = null;
    if (from) {
      const spanFrom = smallerHalfSpan(plotAt(from.i, from.j));
      const spanCurrent = smallerHalfSpan(plotAt(position.i, position.j));
      // The geometric mean keeps a large destination from dominating a small source.
      const width = Math.min(MAX_DEPARTURE_FADE_METERS, EDGE_FADE_FRACTION * Math.sqrt(spanFrom * spanCurrent));
      const weight = neighborFade(position, from, plotAt, width);
      const visible = weight > RENDER_WEIGHT_MIN;
      const slot = blend.slots.find(slot => sameCell(slot, from));
      if (slot) Object.assign(slot, { weight, visible });
      else if (visible) blend.slots.push({ ...from, weight, visible });
      if (visible) departedCell = from;
      else departingOutsideRange = from;
    }
    previous = { ...position };
    result = { blend, departedCell, departingOutsideRange };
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
  const spatial = isCurrent ? 1 : Math.max(0, (weight - RENDER_WEIGHT_MIN) / (1 - RENDER_WEIGHT_MIN));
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
