// Pure world-boundary math. Boundaries are declared by world adapters in scene units;
// this module converts them into the metric, asymmetric plot edges used by the atlas.
// No three.js and no DOM, so every rule here is unit-tested.

import { CONFIG } from './config.js';

export const EDGE_FADE_FRACTION = CONFIG.portal.edgeFadeFraction;
export const CIRCLE_CLIP_SEGMENTS = CONFIG.portal.circleClipSegments;
export const BOUNDARY_EPSILON = CONFIG.portal.boundaryEpsilon;

const finite = value => typeof value === 'number' && Number.isFinite(value);
const pair = value => Array.isArray(value) && value.length === 2 && value.every(finite);
const positive = value => finite(value) && value > 0;

/** Validates a world.js boundary export. Returns a list of problems; empty means usable. */
export function validateWorldBoundary(boundary) {
  const problems = [];
  const need = (condition, problem) => { if (!condition) problems.push(problem); };
  if (!boundary || typeof boundary !== 'object' || Array.isArray(boundary)) return ['boundary must be an object'];
  if (boundary.floor !== undefined) need(finite(boundary.floor), 'floor must be a finite level');
  if (boundary.entryShapes !== undefined) {
    need(Array.isArray(boundary.entryShapes) && boundary.entryShapes.every(entry => entry
      && entry.shape && validateWorldBoundary({ shape: entry.shape }).length === 0
      && entry.neighbors && typeof entry.neighbors === 'object' && !Array.isArray(entry.neighbors)
      && Object.entries(entry.neighbors).every(([id, mode]) => id && ['in', 'both'].includes(mode))),
    'entryShapes must specify a valid shape and neighbor modes in or both');
  }
  if (boundary.impostorClip !== undefined) need(typeof boundary.impostorClip === 'boolean', 'impostorClip must be boolean');
  if (boundary.hardClip !== undefined) need(typeof boundary.hardClip === 'boolean', 'hardClip must be boolean');
  if (boundary.edgeFadeFraction !== undefined) need(finite(boundary.edgeFadeFraction) && boundary.edgeFadeFraction >= 0 && boundary.edgeFadeFraction <= 1, 'edgeFadeFraction must be a number between 0 and 1');
  // Portal override values
  if (boundary.portal !== undefined) {
    need(typeof boundary.portal === 'object' && !Array.isArray(boundary.portal), 'portal must be an object');
    if (boundary.portal && typeof boundary.portal === 'object') {
      if (boundary.portal.impostorFadeSeconds !== undefined) need(finite(boundary.portal.impostorFadeSeconds) && boundary.portal.impostorFadeSeconds > 0, 'portal.impostorFadeSeconds must be a positive number');
      if (boundary.portal.skyShiftSeconds !== undefined) need(finite(boundary.portal.skyShiftSeconds) && boundary.portal.skyShiftSeconds > 0, 'portal.skyShiftSeconds must be a positive number');
      if (boundary.portal.minNeighborRangeMeters !== undefined) need(finite(boundary.portal.minNeighborRangeMeters) && boundary.portal.minNeighborRangeMeters >= 0, 'portal.minNeighborRangeMeters must be a non-negative number');
      if (boundary.portal.edgeFadeFraction !== undefined) need(finite(boundary.portal.edgeFadeFraction) && boundary.portal.edgeFadeFraction >= 0 && boundary.portal.edgeFadeFraction <= 1, 'portal.edgeFadeFraction must be a number between 0 and 1');
      if (boundary.portal.revealSeconds !== undefined) need(finite(boundary.portal.revealSeconds) && boundary.portal.revealSeconds > 0, 'portal.revealSeconds must be a positive number');
    }
  }
  if (boundary.materialShape !== undefined) {
    if (boundary.hardClip && boundary.materialShape !== 'unbounded') {
      problems.push('hardClip uses the traversal shape; do not declare a separate materialShape');
    }
    if (boundary.materialShape !== 'unbounded') {
      for (const problem of validateWorldBoundary({ shape: boundary.materialShape })) {
        problems.push('materialShape: ' + problem);
      }
    }
  }
  if (boundary.openings !== undefined) {
    need(Array.isArray(boundary.openings) && boundary.openings.every(opening =>
      ['west', 'east', 'north', 'south'].includes(opening?.side)
      && (opening.span === undefined || (pair(opening.span) && opening.span[0] < opening.span[1]))),
    'openings must specify a side and, if present, an increasing span in plot metres');
  }
  if (boundary.edgeHeights !== undefined) {
    const heights = boundary.edgeHeights;
    need(heights && typeof heights === 'object' && !Array.isArray(heights)
      && Object.entries(heights).every(([side, value]) => ['west', 'east', 'north', 'south'].includes(side)
        && (finite(value) || (value && typeof value === 'object' && !Array.isArray(value)
          && (value.default === undefined || finite(value.default))
          && (value.neighbors === undefined || (value.neighbors && typeof value.neighbors === 'object'
            && !Array.isArray(value.neighbors) && Object.values(value.neighbors).every(finite)))))),
    'edgeHeights must map sides to metre offsets or { default, neighbors } offsets');
  }
  if (boundary.plot !== undefined) {
    need(boundary.plot && typeof boundary.plot === 'object' && !Array.isArray(boundary.plot), 'plot must be an object');
    if (boundary.plot && typeof boundary.plot === 'object') {
      need(pair(boundary.plot.center), 'plot.center must be [x, z] in scene units');
      need(boundary.plot.yaw === undefined || finite(boundary.plot.yaw), 'plot.yaw must be a number of radians');
    }
  }
  const shape = boundary.shape;
  if (!shape || typeof shape !== 'object' || Array.isArray(shape)) {
    problems.push('shape must be an object');
    return problems;
  }
  if (shape.type === 'rect') {
    need(pair(shape.center), 'shape.center must be [x, z] in scene units');
    need(positive(shape.width), 'shape.width must be a positive number of scene units');
    need(positive(shape.depth), 'shape.depth must be a positive number of scene units');
    need(shape.rotation === undefined || finite(shape.rotation), 'shape.rotation must be a number of radians');
  } else if (shape.type === 'circle') {
    need(pair(shape.center), 'shape.center must be [x, z] in scene units');
    need(positive(shape.radius), 'shape.radius must be a positive number of scene units');
  } else {
    problems.push('shape.type must be "rect" or "circle"');
  }
  return problems;
}

/** Returns the shape with optional fields defaulted and arrays copied. */
export function normalizeBoundaryShape(shape) {
  if (shape?.type === 'rect') {
    return {
      type: 'rect', center: [...shape.center], width: shape.width, depth: shape.depth,
      rotation: shape.rotation ?? 0,
    };
  }
  if (shape?.type === 'circle') return { type: 'circle', center: [...shape.center], radius: shape.radius };
  throw new Error('[boundaries] shape.type must be "rect" or "circle"');
}

/** Effective plot frame for a world: adapter boundary first, then legacy manifest placement. */
export function boundaryPlotFrame(manifest, boundary) {
  const plot = boundary?.plot ?? {};
  return {
    center: [...(plot.center ?? manifest?.origin ?? [0, 0])],
    yaw: plot.yaw ?? manifest?.yaw ?? 0,
    unitsPerMeter: manifest?.unitsPerMeter ?? 1,
  };
}

// Positive rotation turns the rectangle's local +x axis toward scene +z.
const rotateToLocal = (x, z, rotation) => {
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return [cos * x + sin * z, -sin * x + cos * z];
};
const rotateToScene = (x, z, rotation) => {
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return [cos * x - sin * z, sin * x + cos * z];
};

/** Whether a scene-space x/z point is inside the boundary shape. */
export function shapeContains(shapeInput, x, z, epsilon = CONFIG.portal.boundaryEpsilon) {
  const shape = normalizeBoundaryShape(shapeInput);
  if (shape.type === 'circle') {
    return Math.hypot(x - shape.center[0], z - shape.center[1]) <= shape.radius + epsilon;
  }
  const [localX, localZ] = rotateToLocal(x - shape.center[0], z - shape.center[1], shape.rotation);
  return Math.abs(localX) <= shape.width / 2 + epsilon && Math.abs(localZ) <= shape.depth / 2 + epsilon;
}

function rayRect(shape, pointX, pointZ, directionX, directionZ, epsilon = CONFIG.portal.boundaryEpsilon) {
  const [localX, localZ] = rotateToLocal(pointX - shape.center[0], pointZ - shape.center[1], shape.rotation);
  const [localDirectionX, localDirectionZ] = rotateToLocal(directionX, directionZ, shape.rotation);
  const halfWidth = shape.width / 2, halfDepth = shape.depth / 2;
  let nearest = -Infinity, farthest = Infinity;
  for (const [position, direction, halfSize] of [
    [localX, localDirectionX, halfWidth],
    [localZ, localDirectionZ, halfDepth],
  ]) {
    if (Math.abs(direction) <= epsilon) {
      if (Math.abs(position) > halfSize) return Infinity;
      continue;
    }
    const first = (-halfSize - position) / direction;
    const second = (halfSize - position) / direction;
    nearest = Math.max(nearest, Math.min(first, second));
    farthest = Math.min(farthest, Math.max(first, second));
  }
  if (farthest < nearest || farthest < 0) return Infinity;
  // Inside the rectangle the entry parameter is behind the ray origin and the exit is the boundary.
  return nearest >= 0 ? nearest : farthest;
}

function rayCircle(shape, pointX, pointZ, directionX, directionZ, epsilon = CONFIG.portal.boundaryEpsilon) {
  const relativeX = pointX - shape.center[0], relativeZ = pointZ - shape.center[1];
  const a = directionX * directionX + directionZ * directionZ;
  if (a <= epsilon) return Infinity;
  const b = 2 * (relativeX * directionX + relativeZ * directionZ);
  const c = relativeX * relativeX + relativeZ * relativeZ - shape.radius * shape.radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return Infinity;
  return (-b + Math.sqrt(discriminant)) / (2 * a);
}

/** Ray parameter distance from a point to the shape boundary. With plot axes this is meters. */
export function rayDistanceToShape(shapeInput, pointX, pointZ, directionX, directionZ, epsilon = CONFIG.portal.boundaryEpsilon) {
  const shape = normalizeBoundaryShape(shapeInput);
  const distance = shape.type === 'circle'
    ? rayCircle(shape, pointX, pointZ, directionX, directionZ, epsilon)
    : rayRect(shape, pointX, pointZ, directionX, directionZ, epsilon);
  return Number.isFinite(distance) ? Math.max(0, distance) : Infinity;
}

/** Scene-space directions of the four plot axes. Lengths are scene units per meter. */
export function plotAxes(frame) {
  const cos = Math.cos(frame.yaw ?? 0), sin = Math.sin(frame.yaw ?? 0), scale = frame.unitsPerMeter ?? 1;
  return {
    east: [cos * scale, -sin * scale],
    west: [-cos * scale, sin * scale],
    south: [sin * scale, cos * scale],
    north: [-sin * scale, -cos * scale],
  };
}

/** Scene-space x/z position for metric plot coordinates (x east, z south). */
export function scenePointFromPlotMeters(frame, x, z) {
  const cos = Math.cos(frame.yaw ?? 0), sin = Math.sin(frame.yaw ?? 0), scale = frame.unitsPerMeter ?? 1;
  return [
    frame.center[0] + (x * cos + z * sin) * scale,
    frame.center[1] + (-x * sin + z * cos) * scale,
  ];
}

/** Inverse of `scenePointFromPlotMeters`: scene-space x/z to metric plot coordinates [x, z]. */
export function plotMetersFromScene(frame, sceneX, sceneZ) {
  const cos = Math.cos(frame.yaw ?? 0), sin = Math.sin(frame.yaw ?? 0), scale = frame.unitsPerMeter ?? 1;
  const a = (sceneX - frame.center[0]) / scale;
  const b = (sceneZ - frame.center[1]) / scale;
  return [cos * a - sin * b, sin * a + cos * b];
}

/**
 * Vertices of the boundary shape in metric plot coordinates (x east, z south). Rectangles return
 * four corner points in winding order; circles are sampled into a polygon. Used by the minimap to
 * draw and clip the world's true footprint.
 */
export function shapePolygonInPlotMeters(plot, circleSegments = CONFIG.portal.circleClipSegments) {
  const { frame, shape } = plot;
  if (!frame || !shape) return null;
  const points = [];
  if (shape.type === 'circle') {
    const segments = Math.max(8, Math.floor(circleSegments));
    for (let index = 0; index < segments; index++) {
      const angle = index / segments * Math.PI * 2;
      const sceneX = shape.center[0] + Math.cos(angle) * shape.radius;
      const sceneZ = shape.center[1] + Math.sin(angle) * shape.radius;
      points.push(plotMetersFromScene(frame, sceneX, sceneZ));
    }
    return points;
  }
  const halfWidth = shape.width / 2, halfDepth = shape.depth / 2;
  for (const [localX, localZ] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [offsetX, offsetZ] = rotateToScene(localX * halfWidth, localZ * halfDepth, shape.rotation ?? 0);
    points.push(plotMetersFromScene(frame, shape.center[0] + offsetX, shape.center[1] + offsetZ));
  }
  return points;
}

/** Metric distances from a metric plot position to the four shape edges. */
export function edgeDistancesAt(shape, frame, x, z, epsilon = CONFIG.portal.boundaryEpsilon) {
  const axes = plotAxes(frame), [pointX, pointZ] = scenePointFromPlotMeters(frame, x, z);
  const distances = {};
  for (const side of ['west', 'east', 'north', 'south']) {
    const [directionX, directionZ] = axes[side];
    const distance = rayDistanceToShape(shape, pointX, pointZ, directionX, directionZ, epsilon);
    distances[side] = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  }

  // Atlas cells tile as rectangles even when the material footprint is circular, and rectangle
  // shapes may rotate independently of the plot frame. Movement crosses into cardinal cells at the
  // centre-to-edge distances, never into a diagonal circle sector or rotated rectangle corner. Near
  // such a corner the metric position can therefore be outside the material shape while still inside
  // its cell. Exact raycasts then read zero on two sides at once, making neighbouring layers fully
  // opaque. Fall back to the same virtual rectangular topology movement uses; coverage clipping still
  // uses the true shape, so this fallback only governs transition weighting.
  if (!shapeContains(shape, pointX, pointZ, epsilon)) {
    const centerDistances = {};
    const [centerX, centerZ] = scenePointFromPlotMeters(frame, 0, 0);
    for (const side of ['west', 'east', 'north', 'south']) {
      const [directionX, directionZ] = axes[side];
      const distance = rayDistanceToShape(shape, centerX, centerZ, directionX, directionZ, epsilon);
      centerDistances[side] = Number.isFinite(distance) ? Math.max(0, distance) : 0;
    }
    return {
      west: Math.max(0, centerDistances.west + x), east: Math.max(0, centerDistances.east - x),
      north: Math.max(0, centerDistances.north + z), south: Math.max(0, centerDistances.south - z),
    };
  }
  return distances;
}

/** Metric center-to-edge distances that define the grid-compatible plot topology. */
export function centerEdgeDistances(shape, frame, epsilon = CONFIG.portal.boundaryEpsilon) {
  return edgeDistancesAt(shape, frame, 0, 0, epsilon);
}

export function fadeBandsOf(edges, fraction = CONFIG.portal.edgeFadeFraction) {
  return {
    west: edges.west * fraction, east: edges.east * fraction,
    north: edges.north * fraction, south: edges.south * fraction,
  };
}

/** Builds the complete plot adapter used by movement, streaming and blending. */
export function createBoundaryPlot(boundary, manifest, {
  edgeFadeFraction = boundary?.edgeFadeFraction ?? CONFIG.portal.edgeFadeFraction,
  epsilon = CONFIG.portal.boundaryEpsilon,
} = {}) {
  const problems = validateWorldBoundary(boundary);
  if (problems.length) throw new Error(`[boundaries] ${problems.join('; ')}`);
  const frame = boundaryPlotFrame(manifest, boundary);
  const shape = normalizeBoundaryShape(boundary.shape);
  if (!shapeContains(shape, frame.center[0], frame.center[1], epsilon)) {
    throw new Error('[boundaries] plot.center must lie inside the boundary shape');
  }
  const edges = centerEdgeDistances(shape, frame, epsilon);
  for (const [side, distance] of Object.entries(edges)) {
    if (!positive(distance)) throw new Error(`[boundaries] ${side} edge distance must be positive`);
  }
  const entryShapes = (boundary.entryShapes ?? []).map(entry => {
    const entryShape = normalizeBoundaryShape(entry.shape);
    if (!shapeContains(entryShape, frame.center[0], frame.center[1], epsilon))
      throw new Error('[boundaries] plot.center must lie inside each entry shape');
    const entryEdges = centerEdgeDistances(entryShape, frame, epsilon);
    if (Object.values(entryEdges).some(distance => !positive(distance)))
      throw new Error('[boundaries] entry shape edge distances must be positive');
    if (Object.keys(edges).some(side => entryEdges[side] > edges[side] + epsilon))
      throw new Error('[boundaries] entry shape must lie within the outer boundary along each plot axis');
    return { edges: entryEdges, neighbors: { ...entry.neighbors } };
  });
  return {
    shape, frame, edges, bands: fadeBandsOf(edges, edgeFadeFraction), floor: boundary.floor ?? 0,
    edgeFadeFraction, // Store for use in transitions
    materialShape: boundary.hardClip
      ? shape // hardClip uses traversal shape for both traversal and material
      : boundary.materialShape === 'unbounded'
        ? null
        : normalizeBoundaryShape(boundary.materialShape ?? shape),
    hardClip: boundary.hardClip === true, impostorClip: boundary.impostorClip === true, openings: boundary.openings,
    portal: boundary.portal ? { ...boundary.portal } : undefined,
    edgeHeights: boundary.edgeHeights,
    entryShapes,
    distancesAt: (x, z) => edgeDistancesAt(shape, frame, x, z, epsilon),
  };
}

/** A border without authored openings is open everywhere; an empty list seals all sides. */
export function seamIsOpen(plot, side, transverse) {
  return !plot?.openings || plot.openings.some(opening =>
    opening.side === side && (!opening.span || (transverse >= opening.span[0] && transverse <= opening.span[1])));
}

/** Only unrestricted borders can pair their entire lengths; authored gates stay in metres. */
export function usesFullEdge(plot, neighbor) {
  return !plot?.openings && !neighbor?.openings;
}

/** Shortest ground-plane distance from a metric plot point to the authored footprint. */
export function distanceToPlot(plot, x, z) {
  if (!plot?.shape) {
    const edges = edgesOf(plot);
    return Math.hypot(Math.max(0, x - edges.east, -x - edges.west), Math.max(0, z - edges.south, -z - edges.north));
  }
  const { frame, shape } = plot;
  const [sceneX, sceneZ] = scenePointFromPlotMeters(frame, x, z);
  const dx = sceneX - shape.center[0], dz = sceneZ - shape.center[1];
  const [localX, localZ] = rotateToLocal(dx, dz, shape.rotation ?? 0);
  const distance = shape.type === 'circle' ? Math.max(0, Math.hypot(dx, dz) - shape.radius)
    : Math.hypot(Math.max(0, Math.abs(localX) - shape.width / 2), Math.max(0, Math.abs(localZ) - shape.depth / 2));
  return distance / frame.unitsPerMeter;
}

/** Uniform legacy plot used when only a scalar halfSize is available. */
export function uniformEdges(halfSize) {
  return { west: halfSize, east: halfSize, north: halfSize, south: halfSize };
}

/** Accepts a scalar, an edges object, or a boundary plot and returns positive edge distances. */
export function edgesOf(plot) {
  const edges = typeof plot === 'number' ? uniformEdges(plot) : plot?.edges ?? plot;
  for (const side of ['west', 'east', 'north', 'south']) {
    if (!positive(edges?.[side])) throw new Error(`[boundaries] plot ${side} edge distance must be positive`);
  }
  return { west: edges.west, east: edges.east, north: edges.north, south: edges.south };
}

/** Metric plot coordinates for normalized cell coordinates. */
export function metersFromNormalised(u, v, plot) {
  const edges = edgesOf(plot);
  return {
    x: u < 0 ? u * edges.west : u * edges.east,
    z: v < 0 ? v * edges.north : v * edges.south,
  };
}

/** Normalized cell coordinates for metric plot coordinates. */
export function normalisedFromMeters(x, z, plot) {
  const edges = edgesOf(plot);
  return {
    u: x < 0 ? x / edges.west : x / edges.east,
    v: z < 0 ? z / edges.north : z / edges.south,
  };
}

/** Metric distances to cell edges. Boundary plots may override this with exact shape raycasts. */
export function distancesInPlot(plot, x, z) {
  if (typeof plot?.distancesAt === 'function') return plot.distancesAt(x, z);
  return distancesToCellSeams(plot, x, z);
}

/** Distances to the traversal grid, independent of the shape used to mask material. */
export function distancesToCellSeams(plot, x, z) {
  const edges = edgesOf(plot);
  return {
    west: edges.west + x, east: edges.east - x,
    north: edges.north + z, south: edges.south - z,
  };
}

/** Per-side fade bands, falling back to a scalar band for legacy callers. */
export function bandsOf(plot, bandMeters) {
  if (typeof bandMeters === 'number') {
    return { west: bandMeters, east: bandMeters, north: bandMeters, south: bandMeters };
  }
  if (bandMeters && typeof bandMeters === 'object') return { ...bandMeters };
  if (plot?.bands && typeof plot.bands === 'object') return { ...plot.bands };
  const edges = edgesOf(plot);
  return fadeBandsOf(edges);
}

/**
 * Plane specifications for conservative inside clipping. Each entry is
 * { normal: [x, y, z], constant }, using three.js Plane convention: points with
 * normal·point + constant >= 0 are inside. Circle planes form an inscribed polygon.
 */
export function clippingPlaneSpecs(shapeInput, circleSegments = CONFIG.portal.circleClipSegments) {
  const shape = normalizeBoundaryShape(shapeInput);
  const planes = [];
  const add = (normalX, normalZ, pointX, pointZ) => {
    planes.push({ normal: [normalX, 0, normalZ], constant: -(normalX * pointX + normalZ * pointZ) });
  };
  if (shape.type === 'circle') {
    const segments = Math.max(8, Math.floor(circleSegments));
    const radius = shape.radius * Math.cos(Math.PI / segments);
    for (let index = 0; index < segments; index++) {
      const angle = index / segments * Math.PI * 2;
      const outwardX = Math.cos(angle), outwardZ = Math.sin(angle);
      add(-outwardX, -outwardZ, shape.center[0] + outwardX * radius, shape.center[1] + outwardZ * radius);
    }
    return planes;
  }
  const halfWidth = shape.width / 2, halfDepth = shape.depth / 2;
  const [axisXx, axisXz] = rotateToScene(1, 0, shape.rotation);
  const [axisZx, axisZz] = rotateToScene(0, 1, shape.rotation);
  for (const sign of [-1, 1]) {
    // At the positive side the inward normal is -axis; at the negative side it is +axis.
    add(-sign * axisXx, -sign * axisXz,
      shape.center[0] + sign * axisXx * halfWidth, shape.center[1] + sign * axisXz * halfWidth);
    add(-sign * axisZx, -sign * axisZz,
      shape.center[0] + sign * axisZx * halfDepth, shape.center[1] + sign * axisZz * halfDepth);
  }
  return planes;
}
