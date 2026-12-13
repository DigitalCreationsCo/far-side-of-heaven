// Pure world-map logic: which world sits in which cell, where the player is, and how neighbouring
// worlds blend at their borders. No three.js and no DOM, so every rule here is unit-tested.

export const BAND_METERS = 24;          // width of the transition band on each side of a border
export const EYE_HEIGHT_METERS = 1.7;   // the player's eye height in every world
const BAND_MAX_FRACTION = 0.45;         // a band never covers more than this share of a world's half size
const LOOK_BIAS = 0.8;                  // how strongly the view direction pulls the transition forward

/** Deterministic 32-bit hash of a cell. Negative coordinates are ordinary cells. */
export function hashCell(i, j, salt = 0) {
  let h = Math.imul(i ^ 0x6e624eb7, 0x1f1f1f1f) ^ Math.imul(j ^ 0x5bd1e995, 0x45d9f3b) ^ Math.imul(salt + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

export const random01 = (i, j, salt = 0) => hashCell(i, j, salt) / 4294967296;

export const smoothstep = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Biome tags of a world as a lower-case list. `biome` may be one tag or several. */
export function tagsOf(world) {
  const biome = world?.biome ?? [];
  return (Array.isArray(biome) ? biome : [biome]).map(tag => String(tag).trim().toLowerCase()).filter(Boolean);
}

/** Share of biome tags two worlds have in common (Jaccard index), 0 to 1. */
export function similarity(worldA, worldB) {
  const tagsA = new Set(tagsOf(worldA)), tagsB = new Set(tagsOf(worldB));
  if (!tagsA.size || !tagsB.size) return 0;
  let shared = 0;
  for (const tag of tagsA) if (tagsB.has(tag)) shared++;
  return shared / (tagsA.size + tagsB.size - shared);
}

export const bandMetersOf = halfSize => Math.min(BAND_METERS, halfSize * BAND_MAX_FRACTION);

/**
 * Assigns a world to every cell of an infinite grid.
 *
 * Cells are coloured like a chessboard. Even cells draw a world at random. Odd cells draw one that
 * differs from all four neighbours and, with `matching: 'similar'`, prefer worlds that share biome
 * tags with those neighbours. Every border lies between an even and an odd cell, so every border is
 * matched, no world borders itself, and the result depends only on (i, j): all players see one map.
 */
export function createAtlas(worlds, { matching = 'similar', seed = 0, start = null } = {}) {
  if (!Array.isArray(worlds) || !worlds.length) throw new Error('[atlas] at least one world is required');
  for (const world of worlds) {
    if (!world?.id) throw new Error('[atlas] every world needs an id');
    if (!(world.halfSize > 0)) throw new Error(`[atlas] world "${world.id}" needs a positive halfSize in metres`);
  }
  if (matching !== 'similar' && matching !== 'random') throw new Error(`[atlas] unknown matching "${matching}"`);
  const worldsSorted = [...worlds].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const worldStart = start ? worldsSorted.find(world => world.id === start) : null;
  if (start && !worldStart) throw new Error(`[atlas] start world "${start}" is not registered`);

  const drawRandom = (i, j) => (worldStart && i === 0 && j === 0)
    ? worldStart
    : worldsSorted[hashCell(i, j, seed) % worldsSorted.length];

  function drawMatched(i, j) {
    const neighbours = [drawRandom(i + 1, j), drawRandom(i - 1, j), drawRandom(i, j + 1), drawRandom(i, j - 1)];
    const candidates = worldsSorted.filter(world => !neighbours.includes(world));
    if (!candidates.length) {
      // Fewer worlds than a cell has neighbours: repeats are unavoidable, so fall back to a random draw.
      return drawRandom(i, j);
    }
    const weights = candidates.map(world => {
      if (matching === 'random') return 1;
      const affinity = neighbours.reduce((sum, neighbour) => sum + similarity(world, neighbour), 0);
      return 0.02 + affinity * affinity;
    });
    let ticket = random01(i, j, seed + 7919) * weights.reduce((sum, weight) => sum + weight, 0);
    for (let k = 0; k < candidates.length; k++) {
      ticket -= weights[k];
      if (ticket < 0) return candidates[k];
    }
    return candidates[candidates.length - 1];
  }

  const worldAt = (i, j) => (((i + j) & 1) === 0 ? drawRandom(i, j) : drawMatched(i, j));
  return { worldAt, worlds: worldsSorted, matching };
}

/**
 * Moves the player by a step in metres. Positions are stored as a cell plus normalised coordinates
 * (u, v) in [-1, 1], so worlds of different sizes still meet edge to edge: crossing u = 1 enters the
 * eastern neighbour at u = -1, and the distance walked past the border carries over in metres.
 */
export function advance(position, stepXMeters, stepZMeters, halfSizeAt) {
  let { i, j, u, v } = position;
  let remainingX = stepXMeters, remainingZ = stepZMeters;
  for (let guard = 0; guard < 64; guard++) {
    const halfSize = halfSizeAt(i, j);
    u += remainingX / halfSize; v += remainingZ / halfSize;
    remainingX = remainingZ = 0;
    if (u > 1) { remainingX = (u - 1) * halfSize; u = -1; i += 1; }
    else if (u < -1) { remainingX = (u + 1) * halfSize; u = 1; i -= 1; }
    if (v > 1) { remainingZ = (v - 1) * halfSize; v = -1; j += 1; }
    else if (v < -1) { remainingZ = (v + 1) * halfSize; v = 1; j -= 1; }
    if (!remainingX && !remainingZ) break;
  }
  return { i, j, u, v };
}

/**
 * Player position in metres inside any cell near the player's own, measured from that cell's centre.
 * Inside the cell the mapping is proportional; beyond its edge the overshoot is measured with the
 * player's current world, so both worlds agree on how far the border is.
 */
export function metersInCell(position, i, j, halfSizeAt) {
  const halfSizeCell = halfSizeAt(i, j), halfSizeOwn = halfSizeAt(position.i, position.j);
  const along = normalised => {
    const inside = Math.max(-1, Math.min(1, normalised));
    return inside * halfSizeCell + (normalised - inside) * halfSizeOwn;
  };
  return { x: along(position.u - 2 * (i - position.i)), z: along(position.v - 2 * (j - position.j)) };
}

/**
 * Cells within `meters` of the player, own cell first, then the nearer borders' neighbours.
 * Used to decide which worlds to load ahead of the player and which to unload.
 */
export function cellsNear(position, meters, halfSizeAt) {
  const halfSize = halfSizeAt(position.i, position.j);
  const reach = (coordinate) => {
    const steps = [0];
    if ((1 - coordinate) * halfSize < meters) steps.push(1);
    if ((1 + coordinate) * halfSize < meters) steps.push(-1);
    return steps;
  };
  const cells = [];
  for (const dj of reach(position.v)) for (const di of reach(position.u)) cells.push([position.i + di, position.j + dj]);
  return cells;
}

function blendAxis(coordinate, index, halfSize) {
  const band = bandMetersOf(halfSize);
  if (coordinate >= 0) {
    const phase = Math.max(-1, -((1 - coordinate) * halfSize) / band);
    return { low: index, high: index + 1, phase };
  }
  const phase = Math.min(1, ((1 + coordinate) * halfSize) / band);
  return { low: index - 1, high: index, phase };
}

/**
 * Which cells are visible from a position and how much of each.
 *
 * On each axis the player is between a low and a high cell. `phase` runs from -1 (band entry on the
 * low side) through 0 (the border) to 1 (band exit on the high side). The four combinations of
 * low/high are the slots the compositor mixes; outside every band only the player's own cell is left.
 */
export function blendAt(position, halfSizeAt) {
  const halfSize = halfSizeAt(position.i, position.j);
  const axisX = blendAxis(position.u, position.i, halfSize), axisZ = blendAxis(position.v, position.j, halfSize);
  const shareX = smoothstep(-1, 1, axisX.phase), shareZ = smoothstep(-1, 1, axisZ.phase);
  const slots = [];
  for (const highZ of [0, 1]) for (const highX of [0, 1]) {
    const visible = (highX ? axisX.phase > -1 : axisX.phase < 1) && (highZ ? axisZ.phase > -1 : axisZ.phase < 1);
    slots.push({
      i: highX ? axisX.high : axisX.low, j: highZ ? axisZ.high : axisZ.low, visible,
      weight: (highX ? shareX : 1 - shareX) * (highZ ? shareZ : 1 - shareZ),
    });
  }
  return { phaseX: axisX.phase, phaseZ: axisZ.phase, slots };
}

/**
 * Share of the high-side world for one pixel. `ray` is the horizontal view-ray component along the
 * axis (-1 to 1): looking across the border shows the next world first, looking back keeps the old one.
 * The compositor's fragment shader implements the same formula; this copy documents and tests it.
 */
export const pixelShare = (phase, ray) => smoothstep(-1, 1, phase + LOOK_BIAS * ray * (1 - phase * phase));
export const LOOK_BIAS_STRENGTH = LOOK_BIAS;

/** Maps a player position in a world's plot (metres, heading) to that world's own coordinates. */
export function toWorldFrame(world, meters, headingRadians, liftMeters = 0, groundAt = null) {
  const unitsPerMeter = world.unitsPerMeter ?? 1, yaw = world.yaw ?? 0, [originX, originZ] = world.origin ?? [0, 0];
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const x = originX + (meters.x * cos + meters.z * sin) * unitsPerMeter;
  const z = originZ + (-meters.x * sin + meters.z * cos) * unitsPerMeter;
  const ground = groundAt ? groundAt(x, z) : 0;
  return {
    x, z, y: (Number.isFinite(ground) ? ground : 0) + (EYE_HEIGHT_METERS + liftMeters) * unitsPerMeter,
    heading: headingRadians + yaw,
  };
}

/** Validates a world.json. Returns a list of problems; an empty list means the manifest is usable. */
export function validateWorldManifest(manifest, id) {
  const problems = [];
  const need = (condition, problem) => { if (!condition) problems.push(problem); };
  if (!manifest || typeof manifest !== 'object') return ['world.json must contain a JSON object'];
  need(/^[a-z0-9][a-z0-9-]*$/.test(id ?? ''), 'the folder name must use lower-case letters, digits and dashes');
  need(typeof manifest.name === 'string' && manifest.name.trim(), 'name is required');
  need(Array.isArray(manifest.authors) && manifest.authors.length && manifest.authors.every(a => a?.name),
    'authors must list at least one { name, url } so the builder is credited on screen');
  need(tagsOf(manifest).length, 'biome needs at least one tag, for example "forest" or ["city", "island"]');
  need(manifest.halfSize > 0, 'halfSize (metres from the plot centre to its edge) must be a positive number');
  need(manifest.unitsPerMeter === undefined || manifest.unitsPerMeter > 0, 'unitsPerMeter must be a positive number');
  need(manifest.origin === undefined || (Array.isArray(manifest.origin) && manifest.origin.length === 2
    && manifest.origin.every(Number.isFinite)), 'origin must be [x, z] in world units');
  need(manifest.yaw === undefined || Number.isFinite(manifest.yaw), 'yaw must be a number of radians');
  need(manifest.source === undefined || typeof manifest.source?.repo === 'string', 'source.repo must be a URL');
  return problems;
}
