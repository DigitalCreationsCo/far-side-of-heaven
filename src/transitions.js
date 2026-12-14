import { blendAt, EYE_HEIGHT_METERS, smoothstep, toWorldFrame } from './atlas.js';
import { RENDER_WEIGHT_MIN } from './performance.js';

const REVEAL_SECONDS = 0.25;
const DEPARTURE_MS = 300;
const EYE_FOLLOW_RATE = 9;

const sameCell = (a, b) => a?.i === b.i && a?.j === b.j;

/** A return to the still-topmost cell reverses the existing fade instead of swapping depth order. */
export function departureAfterMove(previous, position, departing) {
  if (!previous || sameCell(previous, position)) return departing;
  if (sameCell(departing, position)) return null;
  return { i: previous.i, j: previous.j };
}

/** Limit exit by time as well as distance. Don't let the arrival band reopen the rear portal. */
export function createPortalTransition(plotAt) {
  let previous, from, startedAt, result;
  return (position, now) => {
    const crossed = !sameCell(previous, position);
    const moved = crossed || previous.u !== position.u || previous.v !== position.v;
    if (!moved && !result.departedCell) return result;

    if (crossed) {
      from = departureAfterMove(previous, position, result?.departedCell);
      startedAt = now;
    } else if (from && !result.departedCell) {
      // A deliberate step back toward the old seam may start a fresh arrival fade.
      const approach = (from.i - position.i) * (position.u - previous.u)
        + (from.j - position.j) * (position.v - previous.v);
      if (approach > 0) from = null;
    }

    const exit = from && startedAt !== null ? 1 - smoothstep(0, DEPARTURE_MS, now - startedAt) : 0;
    const blend = blendAt(position, plotAt, undefined, exit > 0 ? from : null, true);
    let departedCell = null;
    for (const slot of blend.slots) {
      if (!from || !sameCell(slot, from)) continue;
      slot.weight *= exit;
      slot.visible = slot.weight > RENDER_WEIGHT_MIN;
      if (slot.visible) departedCell = from;
    }
    // Seal a finished departure even if the receiving plot's arrival band gets wider again.
    if (!departedCell) startedAt = null;
    previous = { ...position };
    result = { blend, departedCell };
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
