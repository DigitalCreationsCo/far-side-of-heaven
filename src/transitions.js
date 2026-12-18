import { EYE_HEIGHT_METERS, FLOOR_HEIGHT_METERS, metersInCell, smoothstep, toWorldFrame } from './atlas.js';
import { distancesToCellSeams, edgesOf, EDGE_FADE_FRACTION, seamIsOpen, usesFullEdge } from './boundaries.js';
import { CONFIG } from './config.js';

export const IMPOSTOR_FADE_SECONDS = CONFIG.portal.impostorFadeSeconds;
export const SKY_SHIFT_SECONDS = CONFIG.portal.skyShiftSeconds;
export const MIN_NEIGHBOR_RANGE_METERS = CONFIG.portal.minNeighborRangeMeters;
export const EYE_FOLLOW_RATE = CONFIG.position.eyeFollowRate;
// One shared vertical step keeps neighbouring orbital plots at the same altitude.
export { FLOOR_HEIGHT_METERS };

const sameCell = (a, b) => a?.i === b.i && a?.j === b.j;
const cellKey = ({ i, j }) => `${i},${j}`;
const unit = value => Math.max(0, Math.min(1, value));
const ease = value => smoothstep(0, 1, unit(value));

/** The outer 20% of the occupied plot, with a minimum 30m approach/retreat distance. */
export function neighborRangeMeters(plot, di, dj, {
  minNeighborRangeMeters = CONFIG.portal.minNeighborRangeMeters,
  edgeFadeFraction = CONFIG.portal.edgeFadeFraction,
} = {}) {
  const edges = edgesOf(plot);
  const ranges = [];
  if (di) ranges.push(Math.max(minNeighborRangeMeters, edges[di < 0 ? 'west' : 'east'] * edgeFadeFraction));
  if (dj) ranges.push(Math.max(minNeighborRangeMeters, edges[dj < 0 ? 'north' : 'south'] * edgeFadeFraction));
  return ranges.length ? Math.min(...ranges) : 0;
}

/**
 * Position only triggers transitions. Their clocks run even while the player stands still.
 * Sky ownership changes exclusively on a cell crossing; geometry is independently revealed
 * at the edge of the approach band, then retained until its timed departure finishes.
 */
export function createPortalTransition(plotAt, placement, options = {}) {
  const portalConfig = options.portalConfig ?? CONFIG.portal;
  const respectOpenings = options.respectOpenings ?? true;
  let previous, from = null, sky, result, lastConfigKey = '';
  // Linear progress is kept separately from eased weight so a reversal never jumps.
  const fades = new Map();
  return (position, now = performance.now(), { crossedBorder = portalConfig.crossedBorder ?? true } = {}) => {
    const currentPlot = plotAt(position.i, position.j);
    const plotPortal = currentPlot.portal ?? {};
    const impostorFadeSeconds = plotPortal.impostorFadeSeconds ?? options.impostorFadeSeconds ?? portalConfig.impostorFadeSeconds ?? IMPOSTOR_FADE_SECONDS;
    const skyShiftSeconds = plotPortal.skyShiftSeconds ?? options.skyShiftSeconds ?? portalConfig.skyShiftSeconds ?? SKY_SHIFT_SECONDS;
    const minNeighborRangeMeters = plotPortal.minNeighborRangeMeters ?? options.minNeighborRangeMeters ?? portalConfig.minNeighborRangeMeters ?? MIN_NEIGHBOR_RANGE_METERS;
    const edgeFadeFraction = plotPortal.edgeFadeFraction ?? options.edgeFadeFraction ?? portalConfig.edgeFadeFraction ?? EDGE_FADE_FRACTION;
    const configKey = `${impostorFadeSeconds}|${skyShiftSeconds}|${minNeighborRangeMeters}|${edgeFadeFraction}|${crossedBorder}`;

    const crossed = !sameCell(previous, position);
    const moved = crossed || previous.u !== position.u || previous.v !== position.v || configKey !== lastConfigKey;
    if (!moved && !sky && ![...fades.values()].some(fade => fade.progress !== Number(fade.inside))) return result;
    lastConfigKey = configKey;

    const skyProgress = () => sky ? sky.start * (1 - ease((now - sky.at) / (skyShiftSeconds * 1000))) : 0;
    if (crossed && previous) {
      const adjacent = crossedBorder && Math.max(Math.abs(previous.i - position.i), Math.abs(previous.j - position.j)) === 1;
      from = adjacent ? { i: previous.i, j: previous.j } : null;
      if (from) {
        // On reversing the same seam, preserve the sky mixture that was already on screen.
        const start = sky && sameCell(sky.cell, position) ? 1 - skyProgress() : 1;
        sky = { cell: from, at: now, start };
        fades.set(cellKey(from), { progress: 1, inside: true, at: now });
      } else {
        sky = null;
        fades.clear();
      }
    }
    placement?.enter(position);

    const { i, j } = position;
    const { x, z } = metersInCell(position, i, j, plotAt);
    const seams = distancesToCellSeams(currentPlot, x, z);
    const slots = [{ i, j, weight: 1, visible: true }];
    fades.delete(cellKey(position));
    const liveKeys = new Set();

    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const cell = { i: i + di, j: j + dj, visible: true };
      const key = cellKey(cell);
      const edgeDistance = Math.hypot(di ? Math.max(0, seams[di < 0 ? 'west' : 'east']) : 0,
        dj ? Math.max(0, seams[dj < 0 ? 'north' : 'south']) : 0);
      // Trigger at the occupied world's traversable edge, not the destination's
      // footprint. Unequal and curved plots can leave a real gap at their shared seam;
      // the coverage mask determines what the neighbour actually contributes there.
      const distance = edgeDistance;
      const range = neighborRangeMeters(currentPlot, di, dj, {
        minNeighborRangeMeters: currentPlot.portal?.minNeighborRangeMeters ?? minNeighborRangeMeters,
        edgeFadeFraction: currentPlot.portal?.edgeFadeFraction ?? currentPlot.edgeFadeFraction ?? edgeFadeFraction,
      });
      // Check if the seam is open at this transverse position (gate openings)
      const neighborPlot = plotAt(i + di, j + dj);
      const seamOpen = !respectOpenings ? true
        : (di && dj) ? usesFullEdge(currentPlot, neighborPlot)
        : (() => {
          const side = di > 0 ? 'east' : di < 0 ? 'west' : dj > 0 ? 'south' : 'north';
          const transverse = di && !dj ? z : !di && dj ? x : 0;
          const opposite = { east: 'west', west: 'east', north: 'south', south: 'north' }[side];
          return seamIsOpen(currentPlot, side, transverse) && seamIsOpen(neighborPlot, opposite, transverse);
        })();
      const inside = distance <= range && seamOpen;
      let fade = fades.get(key);
      if (!fade && inside) fade = { progress: 0, inside: true, at: now };
      if (fade) {
        // Advance the previous target up to this sample, then change direction at the threshold.
        fade.progress = unit(fade.progress + (fade.inside ? 1 : -1) * Math.max(0, now - fade.at) / (impostorFadeSeconds * 1000));
        fade.at = now;
        fade.inside = inside;
        if (inside || fade.progress > 0) {
          fades.set(key, fade);
          liveKeys.add(key);
          Object.assign(cell, { weight: ease(fade.progress), active: inside, distance });
        }
      }
      if (sky && sameCell(sky.cell, cell)) {
        const share = skyProgress();
        if (share > 0) cell.skyWeight = share;
        else sky = null;
      }
      if (liveKeys.has(key) || cell.skyWeight > 0) {
        cell.weight ??= 0;
        slots.push(cell);
      }
    }
    for (const key of fades.keys()) if (!liveKeys.has(key)) fades.delete(key);
    if (sky && !slots.some(slot => sameCell(slot, sky.cell))) sky = null;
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
export function rasterReveal(runtime, { presentable, dt, fadeSeconds = CONFIG.portal.impostorFadeSeconds }) {
  if (!presentable) {
    runtime.revealAge = undefined;
    return 0;
  }
  runtime.revealAge = runtime.revealAge === undefined ? 0 : Math.min(fadeSeconds, runtime.revealAge + dt);
  return smoothstep(0, fadeSeconds, runtime.revealAge);
}

/** Map the authored reference surface to its atlas floor. Only the occupied cell samples terrain. */
export function cellCameraFrame(manifest, world, meters, heading, {
  eyeHeightMeters = CONFIG.position.eyeHeightMeters,
  placementHeight = 0,
} = {}) {
  const plot = manifest.plot?.frame, anchor = world?.adoption?.anchor;
  const unitsPerMeter = plot?.unitsPerMeter ?? manifest.unitsPerMeter ?? 1;
  const origin = plot?.center ?? (anchor ? [anchor.x, anchor.z] : manifest.origin);
  const yaw = plot?.yaw ?? anchor?.heading ?? manifest.yaw;
  const groundDatum = world?.instance?.groundDatum;
  const localFloor = Number.isFinite(groundDatum) ? groundDatum : anchor ? anchor.y - eyeHeightMeters * unitsPerMeter : 0;
  const floorMeters = (manifest.plot?.floor ?? 0) * FLOOR_HEIGHT_METERS + placementHeight;
  const datum = localFloor - floorMeters * unitsPerMeter;
  const pose = toWorldFrame({ origin, yaw, unitsPerMeter }, meters, heading, 0, null, { eyeHeightMeters });
  return { pose, datum, unitsPerMeter, floorMeters };
}

export function followGround(previous, { pose, datum, unitsPerMeter, floorMeters = 0 }, instance, dt, {
  eyeFollowRate = CONFIG.position.eyeFollowRate,
} = {}) {
  const height = instance?.groundAt?.(pose.x, pose.z);
  const target = Number.isFinite(height) ? (height - datum) / unitsPerMeter : floorMeters;
  return previous === undefined ? target : previous + (target - previous) * (1 - Math.exp(-dt * eyeFollowRate));
}

export function heightInScene({ datum, unitsPerMeter }, ground, lift, {
  eyeHeightMeters = CONFIG.position.eyeHeightMeters,
} = {}) {
  return datum + (ground + eyeHeightMeters + lift) * unitsPerMeter;
}

/** Actual floor in shared atlas metres. An unloaded world is not evidence of empty space. */
export function surfaceElevation(frame, instance, cell) {
  if (!instance) return undefined;
  if (typeof instance.groundAt !== 'function') return null;
  const height = cell
    ? instance.groundAt(frame.pose.x, frame.pose.z, cell.i, cell.j)
    : instance.groundAt(frame.pose.x, frame.pose.z);
  return Number.isFinite(height) ? (height - frame.datum) / frame.unitsPerMeter : null;
}
