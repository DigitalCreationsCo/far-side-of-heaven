import { EYE_HEIGHT_METERS, smoothstep, toWorldFrame } from './atlas.js';
import { RENDER_WEIGHT_MIN } from './performance.js';

const REVEAL_SECONDS = 0.25;
const EYE_FOLLOW_RATE = 9;

const sameCell = (a, b) => a?.i === b.i && a?.j === b.j;

/** A return to the still-topmost cell reverses the existing fade instead of swapping depth order. */
export function departureAfterMove(previous, position, departing) {
  if (!previous || sameCell(previous, position)) return departing;
  if (sameCell(departing, position)) return null;
  return { i: previous.i, j: previous.j };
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
