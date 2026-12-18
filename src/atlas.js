// Pure world-map logic: which world sits in which cell, where the player is, and how neighbouring
// worlds blend at their borders. No three.js and no DOM, so every rule here is unit-tested.

import {
  bandsOf, distancesInPlot, distancesToCellSeams, edgesOf, metersFromNormalised, normalisedFromMeters, seamIsOpen, usesFullEdge,
} from './boundaries.js';
import { CONFIG } from './config.js';

export const BAND_METERS = CONFIG.portal.bandMeters;          // generic atlas default; the host supplies its padded edge width
export const EYE_HEIGHT_METERS = CONFIG.position.eyeHeightMeters;   // the player's eye height in every world
export const FLOOR_HEIGHT_METERS = 64;
export const BAND_MAX_FRACTION = CONFIG.portal.bandMaxFraction;         // a band never covers more than this share of a world's half size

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

export const bandMetersOf = (halfSize, {
  bandMeters = CONFIG.portal.bandMeters,
  bandMaxFraction = CONFIG.portal.bandMaxFraction,
} = {}) => Math.min(bandMeters, halfSize * bandMaxFraction);

/** Resolve each reversible entry edge against the actual neighbouring world. */
export function plotForNeighbors(plot, neighbors) {
  if (!plot?.entryShapes?.length) return plot;
  const edges = { ...plot.edges };
  for (const side of ['west', 'east', 'north', 'south']) {
    const entry = plot.entryShapes.find(item => item.neighbors[neighbors[side]] === 'both');
    if (entry) edges[side] = entry.edges[side];
  }
  return { ...plot, edges, bands: Object.fromEntries(Object.entries(edges)
    .map(([side, distance]) => [side, distance * plot.edgeFadeFraction])) };
}

/**
 * Assigns a world to every cell of an infinite grid.
 *
 * Cells are coloured like a chessboard. Even cells draw a world at random. Odd cells draw one that
 * differs from all four neighbours and, with `matching: 'similar'`, prefer worlds that share biome
 * tags with those neighbours. Worlds with restricted edges can occupy even-even cells, leaving
 * connected open routes along odd rows and columns when the registry includes an open world.
 * The result depends only on the cell coordinates and atlas options.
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

  const worldsOpen = worldsSorted.filter(world => !world.plot?.openings);
  const worldsOnRoute = worldsOpen.length ? worldsOpen : worldsSorted;
  function drawRandom(i, j) {
    if (worldStart && i === 0 && j === 0) return worldStart;
    const eligible = (i | j) & 1 ? worldsOnRoute : worldsSorted;
    return eligible[hashCell(i, j, seed) % eligible.length];
  }

  function drawMatched(i, j) {
    const neighbours = [drawRandom(i + 1, j), drawRandom(i - 1, j), drawRandom(i, j + 1), drawRandom(i, j - 1)];
    const candidates = worldsOnRoute.filter(world => !neighbours.includes(world));
    if (!candidates.length) return drawRandom(i, j); // Repeat an eligible world rather than closing a route.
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

  // Biome matching is deterministic but expensive. Keep a bounded working set
  // for the repeated movement, streaming and camera lookups in each frame.
  const matched = new Map();
  function baseWorldAt(i, j) {
    if (((i + j) & 1) === 0) return drawRandom(i, j);
    const key = `${i},${j}`;
    if (!matched.has(key)) {
      if (matched.size >= 128) matched.delete(matched.keys().next().value);
      matched.set(key, drawMatched(i, j));
    }
    return matched.get(key);
  }
  const placed = new Map();
  function worldAt(i, j) {
    const world = baseWorldAt(i, j);
    if (!world.plot?.entryShapes?.length) return world;
    const key = `${i},${j}`;
    if (placed.has(key)) return placed.get(key);
    const neighbors = {};
    for (const [side, di, dj] of [['west', -1, 0], ['east', 1, 0], ['north', 0, -1], ['south', 0, 1]]) {
      neighbors[side] = baseWorldAt(i + di, j + dj).id;
    }
    const plot = plotForNeighbors(world.plot, neighbors);
    const result = { ...world, plot };
    if (placed.size >= 128) placed.delete(placed.keys().next().value);
    placed.set(key, result);
    return result;
  }
  return { worldAt, worlds: worldsSorted, matching };
}

// Pair both halves of the seam about the plot origin, keeping the centre and both corners aligned.
function mapAlongEdge(transverse, crossesX, from, to) {
  const side = crossesX ? (transverse < 0 ? 'north' : 'south') : (transverse < 0 ? 'west' : 'east');
  return transverse / from[side] * to[side];
}

/** Moves by a step in metres, preserving physical overshoot across each crossed cardinal edge. */
export function advance(position, stepXMeters, stepZMeters, plotAt, placement) {
  let { i, j } = position;
  let plot = plotAt(i, j), edges = edgesOf(plot);
  let { x, z } = metersFromNormalised(position.u, position.v, plot);
  let dx = stepXMeters, dz = stepZMeters;

  for (let guard = 0; guard < 64; guard++) {
    // An unequal-edge entry can land beyond an adjacent edge. Do not snap back to it.
    const edgeX = dx > 0 ? Math.max(x, edges.east) : Math.min(x, -edges.west);
    const edgeZ = dz > 0 ? Math.max(z, edges.south) : Math.min(z, -edges.north);
    const hitX = Math.abs(dx) > 1e-9 ? Math.max(0, (edgeX - x) / dx) : Infinity;
    const hitZ = Math.abs(dz) > 1e-9 ? Math.max(0, (edgeZ - z) / dz) : Infinity;
    const hit = Math.min(hitX, hitZ);
    if (hit >= 1) {
      x += dx;
      z += dz;
      break;
    }

    // Resolve the first edge along the step; a mismatched span must not redirect the crossing.
    const crossesX = hitX <= hitZ;
    const di = crossesX ? Math.sign(dx) : 0, dj = crossesX ? 0 : Math.sign(dz);
    x = crossesX ? edgeX : x + dx * hit;
    z = crossesX ? z + dz * hit : edgeZ;
    dx *= 1 - hit;
    dz *= 1 - hit;
    const nextPlot = plotAt(i + di, j + dj), nextEdges = edgesOf(nextPlot);
    const transverse = crossesX ? z : x;
    let entry;
    if (usesFullEdge(plot, nextPlot)) {
      if (placement) {
        const point = { i, j, ...normalisedFromMeters(x, z, plot) };
        entry = placement.project(point, i + di, j + dj);
      } else {
        const mapped = mapAlongEdge(transverse, crossesX, edges, nextEdges);
        entry = crossesX ? { z: mapped } : { x: mapped };
      }
    } else {
      const exitSide = crossesX ? (di > 0 ? 'east' : 'west') : (dj > 0 ? 'south' : 'north');
      const entrySide = crossesX ? (di > 0 ? 'west' : 'east') : (dj > 0 ? 'north' : 'south');
      const point = { i, j, ...normalisedFromMeters(x, z, plot) };
      entry = placement?.project(point, i + di, j + dj, { pin: false }) ?? (crossesX ? { z } : { x });
      const entering = crossesX ? entry.z : entry.x;
      const overlaps = crossesX
        ? entering >= -nextEdges.north && entering <= nextEdges.south
        : entering >= -nextEdges.west && entering <= nextEdges.east;
      if (!overlaps || !seamIsOpen(plot, exitSide, transverse) || !seamIsOpen(nextPlot, entrySide, entering)) {
        if (crossesX) dx = 0;
        else dz = 0;
        continue;
      }
      placement?.project(point, i + di, j + dj);
    }
    i += di;
    j += dj;
    plot = nextPlot;
    edges = nextEdges;
    x = entry.x ?? (di > 0 ? -edges.west : edges.east);
    z = entry.z ?? (dj > 0 ? -edges.north : edges.south);
    placement?.enter({ i, j, ...normalisedFromMeters(x, z, plot) });
  }
  return { i, j, ...normalisedFromMeters(x, z, plot) };
}

/** Local, per-cell translations retained while a cell can contribute to the view. */
export function createCellPlacement(plotAt, { worldIdAt } = {}) {
  const key = (i, j) => `${i},${j}`;
  const origins = new Map();
  let current;

  function edgeHeight(plot, side, neighborId, leaving = false) {
    const value = plot?.edgeHeights?.[side];
    if (leaving && plot?.entryShapes?.some(entry => entry.neighbors[neighborId] === 'in'))
      return typeof value === 'number' ? value : value?.default;
    return typeof value === 'number' ? value : value?.neighbors?.[neighborId] ?? value?.default;
  }

  function originAt(position, i, j) {
    const cell = key(i, j);
    const pinned = origins.get(cell);
    if (pinned) return pinned;
    const source = plotAt(position.i, position.j), destination = plotAt(i, j);
    const camera = metersFromNormalised(position.u, position.v, source);
    const local = metersInCell(position, i, j, plotAt);
    const di = i - position.i, dj = j - position.j;
    if (Math.abs(di) + Math.abs(dj) === 1) {
      const side = di ? (di > 0 ? 'west' : 'east') : (dj > 0 ? 'north' : 'south');
      const entry = destination?.entryShapes?.find(item => item.neighbors[worldIdAt?.(position.i, position.j)] === 'in');
      if (entry) {
        const axis = di ? 'x' : 'z';
        local[axis] += (di || dj) * (edgesOf(destination)[side] - entry.edges[side]);
      }
    }
    if (Math.abs(di) + Math.abs(dj) === 1 && usesFullEdge(source, destination)) {
      const axis = di ? 'z' : 'x';
      local[axis] = mapAlongEdge(camera[axis], Boolean(di), edgesOf(source), edgesOf(destination));
    }
    let y = current.origin.y ?? 0;
    if (Math.abs(di) + Math.abs(dj) === 1) {
      const fromSide = di ? (di > 0 ? 'east' : 'west') : (dj > 0 ? 'south' : 'north');
      const toSide = di ? (di > 0 ? 'west' : 'east') : (dj > 0 ? 'north' : 'south');
      const fromHeight = edgeHeight(source, fromSide, worldIdAt?.(i, j), true);
      const toHeight = edgeHeight(destination, toSide, worldIdAt?.(position.i, position.j));
      if (fromHeight !== undefined || toHeight !== undefined) {
        y += (source?.floor ?? 0) * FLOOR_HEIGHT_METERS
          - (destination?.floor ?? 0) * FLOOR_HEIGHT_METERS
          + (fromHeight ?? 0) - (toHeight ?? 0);
      }
    }
    return { x: current.origin.x + camera.x - local.x, z: current.origin.z + camera.z - local.z, y };
  }

  function enter(position) {
    const cell = key(position.i, position.j);
    if (current?.key === cell) return;
    const origin = origins.get(cell);
    if (!origin) origins.clear(); // A spawn or debug teleport has no adjoining placement.
    current = { key: cell, origin: origin ?? { x: 0, y: 0, z: 0 } };
    origins.set(cell, current.origin);
  }

  function project(position, i, j, { pin = true } = {}) {
    if (current?.key !== key(position.i, position.j)) enter(position);
    const origin = originAt(position, i, j);
    if (pin) origins.set(key(i, j), origin);
    const camera = metersFromNormalised(position.u, position.v, plotAt(position.i, position.j));
    return { x: current.origin.x - origin.x + camera.x, z: current.origin.z - origin.z + camera.z };
  }

  function retain(slots) {
    const active = new Set(slots.map(({ i, j }) => key(i, j)));
    for (const cell of origins.keys()) if (!active.has(cell)) origins.delete(cell);
    // Rebase together; long walks cannot accumulate large camera coordinates.
    const { x, z } = current.origin;
    if (x || z) {
      for (const [cell, origin] of origins) origins.set(cell, { ...origin, x: origin.x - x, z: origin.z - z });
      current.origin = origins.get(current.key);
    }
  }

  function delta(before, after) {
    const from = origins.get(key(before.i, before.j)), to = origins.get(key(after.i, after.j));
    if (!from || !to) return movementDelta(before, after, plotAt);
    const a = metersFromNormalised(before.u, before.v, plotAt(before.i, before.j));
    const b = metersFromNormalised(after.u, after.v, plotAt(after.i, after.j));
    return { x: to.x - from.x + b.x - a.x, z: to.z - from.z + b.z - a.z };
  }

  function height(position, i, j) {
    if (current?.key !== key(position.i, position.j)) enter(position);
    return originAt(position, i, j).y ?? 0;
  }

  return { enter, project, retain, delta, height };
}

/**
 * Player position in metres inside any cell near the player's own, measured from that cell's centre.
 * Placement is translation only: every camera travels the same metres along both axes.
 * The lateral remap for unequal edges applies to movement at the crossing, not to scene placement.
 */
export function metersInCell(position, i, j, plotAt) {
  const plotOwn = plotAt(position.i, position.j);
  const own = metersFromNormalised(position.u, position.v, plotOwn);

  // Adjacent centres are separated by the first cell's outer edge plus the
  // second cell's matching inner edge. Sum those gaps so asymmetric plots meet cleanly.
  const offsetX = (from, to, row) => {
    let offset = 0;
    while (from < to) {
      offset += edgesOf(plotAt(from, row)).east + edgesOf(plotAt(from + 1, row)).west;
      from++;
    }
    while (from > to) {
      offset -= edgesOf(plotAt(from, row)).west + edgesOf(plotAt(from - 1, row)).east;
      from--;
    }
    return offset;
  };
  const offsetZ = (from, to, column) => {
    let offset = 0;
    while (from < to) {
      offset += edgesOf(plotAt(column, from)).south + edgesOf(plotAt(column, from + 1)).north;
      from++;
    }
    while (from > to) {
      offset -= edgesOf(plotAt(column, from)).north + edgesOf(plotAt(column, from - 1)).south;
      from--;
    }
    return offset;
  };

  return {
    x: own.x - offsetX(position.i, i, j),
    z: own.z - offsetZ(position.j, j, i),
  };
}

/** Transport the previous sample through an open seam when measuring movement, not parallax. */
export function movementDelta(before, after, plotAt) {
  const from = metersInCell(before, after.i, after.j, plotAt);
  const to = metersInCell(after, after.i, after.j, plotAt);
  const di = after.i - before.i, dj = after.j - before.j;
  if (Math.abs(di) + Math.abs(dj) === 1) {
    const source = plotAt(before.i, before.j), destination = plotAt(after.i, after.j);
    if (usesFullEdge(source, destination)) {
      const axis = di ? 'z' : 'x';
      from[axis] = mapAlongEdge(from[axis], Boolean(di), edgesOf(source), edgesOf(destination));
    }
  }
  return { x: to.x - from.x, z: to.z - from.z };
}

/**
 * Cells within `meters` of the player, own cell first, then the nearer borders' neighbours.
 * Used to decide which worlds to load ahead of the player and which to unload.
 */
export function cellsNear(position, meters, plotAt) {
  const plot = plotAt(position.i, position.j);
  const own = metersFromNormalised(position.u, position.v, plot);
  const distances = distancesInPlot(plot, own.x, own.z);
  const reach = (positiveDistance, negativeDistance) => {
    const steps = [0];
    if (positiveDistance < meters) steps.push(1);
    if (negativeDistance < meters) steps.push(-1);
    return steps;
  };
  const cells = [];
  for (const dj of reach(distances.south, distances.north)) {
    for (const di of reach(distances.east, distances.west)) cells.push([position.i + di, position.j + dj]);
  }
  return cells;
}

function blendAxis(coordinate, index, distances, bands, enteredFrom, oneSided, lowSide, highSide) {
  const edgeAmount = (distance, band) => 1 - smoothstep(0, band, distance);
  if (oneSided && enteredFrom !== undefined && enteredFrom !== index) {
    // The departing world stays fully present at the crossing, then fades
    // across the entered world's outer edge.
    if (enteredFrom === index - 1) {
      const departure = edgeAmount(distances[lowSide], bands[lowSide]);
      if (departure > 0) {
        return {
          low: index - 1, high: index, phase: -1 + 2 * (1 - departure),
          lowOpacity: departure, highOpacity: 1,
        };
      }
    }
    if (enteredFrom === index + 1) {
      const departure = edgeAmount(distances[highSide], bands[highSide]);
      if (departure > 0) {
        return {
          low: index, high: index + 1, phase: 1 - 2 * (1 - departure),
          lowOpacity: 1, highOpacity: departure,
        };
      }
    }
  }

  if (oneSided) {
    // Before a crossing, reveal the adjacent world over the current world's
    // outer edge while retaining the current world at full strength.
    if (coordinate >= 0) {
      const arrival = edgeAmount(distances[highSide], bands[highSide]);
      return { low: index, high: index + 1, phase: -1 + 2 * arrival, lowOpacity: 1, highOpacity: arrival };
    }
    const arrival = edgeAmount(distances[lowSide], bands[lowSide]);
    return { low: index - 1, high: index, phase: 1 - 2 * arrival, lowOpacity: arrival, highOpacity: 1 };
  }

  // Legacy symmetric blending. Snap metre-to-normalised roundoff at the inner
  // edge; otherwise a tiny phase error submits an entire second world.
  const side = coordinate >= 0 ? highSide : lowSide;
  const distance = distances[side], band = bands[side];
  const phase = distance >= band - Number.EPSILON * Math.max(1, distance) * 4 ? 1 : distance / band;
  const share = smoothstep(-1, 1, coordinate >= 0 ? -phase : phase);
  return coordinate >= 0
    ? { low: index, high: index + 1, phase: -phase, lowOpacity: 1 - share, highOpacity: share }
    : { low: index - 1, high: index, phase, lowOpacity: 1 - share, highOpacity: share };
}

/**
 * Which cells are visible from a position and how much of each.
 *
 * By default, each axis blends symmetrically about its border. With `oneSided`, the destination
 * arrives over the current world's outer edge, then the departed world fades through the entered
 * world's outer edge. The four low/high combinations are the compositor's slots.
 */
export function blendAt(position, plotAt, bandMeters, enteredFrom, oneSided = CONFIG.portal.oneSided, bandOptions = {}) {
  const plot = plotAt(position.i, position.j);
  const own = metersFromNormalised(position.u, position.v, plot);
  const distances = oneSided ? distancesToCellSeams(plot, own.x, own.z) : distancesInPlot(plot, own.x, own.z);
  const legacyBand = typeof plot === 'number' ? bandMetersOf(plot, bandOptions) : undefined;
  const bands = bandsOf(plot, bandMeters ?? legacyBand);
  const axisX = blendAxis(position.u, position.i, distances, bands, enteredFrom?.i, oneSided, 'west', 'east');
  const axisZ = blendAxis(position.v, position.j, distances, bands, enteredFrom?.j, oneSided, 'north', 'south');
  const slots = [];
  for (const highZ of [0, 1]) for (const highX of [0, 1]) {
    const weight = (highX ? axisX.highOpacity : axisX.lowOpacity) * (highZ ? axisZ.highOpacity : axisZ.lowOpacity);
    slots.push({
      i: highX ? axisX.high : axisX.low, j: highZ ? axisZ.high : axisZ.low, visible: weight > 0,
      weight,
    });
  }
  return { phaseX: axisX.phase, phaseZ: axisZ.phase, slots };
}

/** Maps a player position in a world's plot (metres, heading) to that world's own coordinates. */
export function toWorldFrame(world, meters, headingRadians, liftMeters = 0, groundAt = null, {
  eyeHeightMeters = CONFIG.position.eyeHeightMeters,
} = {}) {
  const unitsPerMeter = world.unitsPerMeter ?? 1, yaw = world.yaw ?? 0, [originX, originZ] = world.origin ?? [0, 0];
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const x = originX + (meters.x * cos + meters.z * sin) * unitsPerMeter;
  const z = originZ + (-meters.x * sin + meters.z * cos) * unitsPerMeter;
  const ground = groundAt ? groundAt(x, z) : 0;
  return {
    x, z, y: (Number.isFinite(ground) ? ground : 0) + (eyeHeightMeters + liftMeters) * unitsPerMeter,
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
