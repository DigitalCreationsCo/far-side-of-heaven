// Unified live world-pair grid engine using a single shared WebGLRenderer.
// Used exclusively by the dev workbench (/pairs), never bundled in production.
import * as THREE from '../vendor/three/three.module.js';
import { advance, createCellPlacement } from '../src/atlas.js';
import { edgesOf, metersFromNormalised, normalisedFromMeters, seamIsOpen, usesFullEdge } from '../src/boundaries.js';
import { createCompositor } from '../src/compositor.js';
import { createPerformanceMetrics } from '../src/metrics.js';
import {
  coverageScaleForCell,
  exceedsViewBounds,
  getQualityTier,
  impostorFov,
  rememberImpostorRefresh,
  renderScaleForCell,
  selectRenderLayers,
  shouldRefreshImpostor,
} from '../src/performance.js';
import { impostorView } from '../src/snapshot.js';
import { cellCameraFrame, createPortalTransition, heightInScene, rasterReveal, surfaceElevation } from '../src/transitions.js';
import { createWorldHost } from '../src/worlds.js';

export const SEAM_DIRECTIONS = Object.freeze({
  east: [1, 0],
  west: [-1, 0],
  north: [0, -1],
  south: [0, 1],
  ne: [1, -1],
  nw: [-1, -1],
  se: [1, 1],
  sw: [-1, 1],
});

export const SEAM_LABELS = Object.freeze({
  east: 'E',
  west: 'W',
  north: 'N',
  south: 'S',
  ne: 'NE',
  nw: 'NW',
  se: 'SE',
  sw: 'SW',
});

export function defaultHeadingForSeam(di, dj) {
  if (!di && !dj) return 0;
  return Math.atan2(-di, -dj);
}

export function buildPairSpecs({
  mode = 'one-to-many',
  manifests = [],
  currentIds = [],
  neighborIds = [],
  customPairs = [],
  seamSide = 'east',
  includeSelfPairs = true,
} = {}) {
  const byId = new Map(manifests.map(m => [m.id, m]));
  const validCurrent = currentIds.filter(id => byId.has(id));
  const validNeighbor = neighborIds.filter(id => byId.has(id));
  const [diDefault, djDefault] = SEAM_DIRECTIONS[seamSide] ?? SEAM_DIRECTIONS.east;
  const specs = [];

  const pushSpec = (currentId, neighborId, side = seamSide) => {
    if (!byId.has(currentId) || !byId.has(neighborId)) return;
    if (!includeSelfPairs && currentId === neighborId) return;
    const [di, dj] = SEAM_DIRECTIONS[side] ?? [diDefault, djDefault];
    const resolvedSide = SEAM_DIRECTIONS[side] ? side : 'east';
    specs.push({
      key: `${currentId}->${neighborId}@${resolvedSide}#${specs.length}`,
      index: specs.length,
      currentId,
      neighborId,
      seamSide: resolvedSide,
      di,
      dj,
    });
  };

  if (mode === 'one-to-many') {
    const primary = validCurrent[0] ?? manifests[0]?.id;
    if (primary) for (const neighborId of validNeighbor) pushSpec(primary, neighborId);
  } else if (mode === 'many-to-one') {
    const target = validNeighbor[0] ?? manifests[0]?.id;
    if (target) for (const currentId of validCurrent) pushSpec(currentId, target);
  } else if (mode === 'matrix') {
    for (const currentId of validCurrent) {
      for (const neighborId of validNeighbor) pushSpec(currentId, neighborId);
    }
  } else if (mode === 'custom') {
    for (const pair of customPairs) {
      if (pair?.currentId && pair?.neighborId) pushSpec(pair.currentId, pair.neighborId, pair.seamSide ?? seamSide);
    }
  }
  return specs;
}

/**
 * Orders pending pairs to minimize GPU/memory world reloads under a tight resident cap.
 */
export function schedulePairOrder(pairs, { activeKey = null, loadedIds = [] } = {}) {
  const remaining = [...pairs];
  const ordered = [];
  const resident = new Set(loadedIds);
  let lastCurrent = null;

  while (remaining.length) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let index = 0; index < remaining.length; index++) {
      const pair = remaining[index];
      const hasCurrent = resident.has(pair.currentId) ? 1 : 0;
      const hasNeighbor = resident.has(pair.neighborId) ? 1 : 0;
      let score = hasCurrent * 10 + hasNeighbor * 6;
      if (hasCurrent && hasNeighbor) score += 100;
      if (lastCurrent && pair.currentId === lastCurrent) score += 4;
      if (activeKey && pair.key === activeKey) score += 25;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = index;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    ordered.push(picked);
    resident.clear();
    resident.add(picked.currentId);
    resident.add(picked.neighborId);
    lastCurrent = picked.currentId;
  }
  return ordered;
}

/**
 * Keeps the worlds already loaded for other live grids in spare residency slots. A tile that shares
 * a world with the focused pair reuses its parsed binaries instead of unloading and rebuilding it.
 */
export function selectResidentIds({
  keepIds = [],
  loadedIds = [],
  gridIds = [],
  residentCap = 3,
  lastUsedAt = new Map(),
} = {}) {
  const grid = new Set(gridIds);
  const keep = [...new Set(keepIds)].slice(0, residentCap);
  const reusable = loadedIds
    .filter(id => grid.has(id) && !keep.includes(id))
    .sort((a, b) => (lastUsedAt.get(b) ?? 0) - (lastUsedAt.get(a) ?? 0));
  for (const id of reusable) {
    if (keep.length >= residentCap) break;
    keep.push(id);
  }
  return keep;
}

export function createPairPlotAt(currentManifest, neighborManifest, di, dj, { stripOpenings = false } = {}) {
  const rawCurrent = currentManifest.plot ?? currentManifest.halfSize;
  const rawNeighbor = neighborManifest.plot ?? neighborManifest.halfSize;
  const strip = plot => (stripOpenings && plot && typeof plot === 'object' ? { ...plot, openings: undefined } : plot);
  const currentPlot = strip(rawCurrent);
  const neighborPlot = strip(rawNeighbor);
  return (i, j) => (i === di && j === dj ? neighborPlot : currentPlot);
}

function checkSeamOpen(currentPlot, neighborPlot, di, dj, transverse) {
  if (di && dj) return usesFullEdge(currentPlot, neighborPlot);
  const side = di > 0 ? 'east' : di < 0 ? 'west' : dj > 0 ? 'south' : 'north';
  const opposite = { west: 'east', east: 'west', north: 'south', south: 'north' }[side];
  return usesFullEdge(currentPlot, neighborPlot)
    || (seamIsOpen(currentPlot, side, transverse) && seamIsOpen(neighborPlot, opposite, transverse));
}

export function resolvePairPosition({
  currentManifest,
  neighborManifest,
  di,
  dj,
  positionMode = 'metric-seam',
  seamOffsetMeters = -8,
  transverseNorm = 0,
  normalizedPosition = { i: 0, j: 0, u: 0.9, v: 0 },
  respectOpenings = false,
  placement: existingPlacement = null,
} = {}) {
  const plotAt = createPairPlotAt(currentManifest, neighborManifest, di, dj);
  const currentPlot = plotAt(0, 0);
  const neighborPlot = plotAt(di, dj);
  const currentEdges = edgesOf(currentPlot);
  const neighborEdges = edgesOf(neighborPlot);
  const placement = existingPlacement ?? createCellPlacement(plotAt);

  if (positionMode === 'normalized') {
    const pos = {
      i: normalizedPosition.i === 0 ? 0 : di,
      j: normalizedPosition.j === 0 ? 0 : dj,
      u: normalizedPosition.u ?? 0,
      v: normalizedPosition.v ?? 0,
    };
    const activePlot = plotAt(pos.i, pos.j);
    const meters = metersFromNormalised(pos.u, pos.v, activePlot);
    const seamMeters = {
      x: di > 0 ? currentEdges.east : di < 0 ? -currentEdges.west : meters.x,
      z: dj > 0 ? currentEdges.south : dj < 0 ? -currentEdges.north : meters.z,
    };
    const distanceMeters = pos.i === 0 && pos.j === 0
      ? Math.hypot(
        di ? Math.max(0, (di > 0 ? currentEdges.east - meters.x : currentEdges.west + meters.x)) : 0,
        dj ? Math.max(0, (dj > 0 ? currentEdges.south - meters.z : currentEdges.north + meters.z)) : 0,
      )
      : Math.hypot(
        di ? Math.max(0, (di > 0 ? neighborEdges.west + meters.x : neighborEdges.east - meters.x)) : 0,
        dj ? Math.max(0, (dj > 0 ? neighborEdges.north + meters.z : neighborEdges.south - meters.z)) : 0,
      );
    const open = checkSeamOpen(currentPlot, neighborPlot, di, dj, di ? seamMeters.z : seamMeters.x);
    placement.enter(pos);
    placement.project(pos, 0, 0);
    placement.project(pos, di, dj);
    return { position: pos, plotAt, placement, distanceToSeamMeters: distanceMeters, seamOpen: open };
  }

  const clampedTransverse = Math.max(-1, Math.min(1, transverseNorm || 0));
  const lateralZ = clampedTransverse < 0 ? clampedTransverse * currentEdges.north : clampedTransverse * currentEdges.south;
  const lateralX = clampedTransverse < 0 ? clampedTransverse * currentEdges.west : clampedTransverse * currentEdges.east;
  const axisDistance = (offset, posEdge, negEdge, dir) => {
    if (!dir) return 0;
    const edge = dir > 0 ? posEdge : negEdge;
    const signed = dir * (edge + Math.min(0, offset));
    return Math.max(-negEdge, Math.min(posEdge, signed));
  };

  const x = di ? axisDistance(seamOffsetMeters, currentEdges.east, currentEdges.west, di) : lateralX;
  const z = dj ? axisDistance(seamOffsetMeters, currentEdges.south, currentEdges.north, dj) : lateralZ;
  const transverse = di && !dj ? z : !di && dj ? x : 0;
  const seamOpen = checkSeamOpen(currentPlot, neighborPlot, di, dj, transverse);

  const seamX = di > 0 ? currentEdges.east : di < 0 ? -currentEdges.west : x;
  const seamZ = dj > 0 ? currentEdges.south : dj < 0 ? -currentEdges.north : z;
  const seamPos = { i: 0, j: 0, ...normalisedFromMeters(seamX, seamZ, currentPlot) };
  placement.enter(seamPos);
  placement.project(seamPos, di, dj);

  let position = { i: 0, j: 0, ...normalisedFromMeters(x, z, currentPlot) };
  if (seamOffsetMeters > 0) {
    if (respectOpenings) {
      position = advance(seamPos, di * seamOffsetMeters, dj * seamOffsetMeters, plotAt, placement);
    } else {
      const mapped = placement.project(seamPos, di, dj, { pin: false });
      const nx = di > 0 ? -neighborEdges.west + seamOffsetMeters : di < 0 ? neighborEdges.east - seamOffsetMeters : mapped.x;
      const nz = dj > 0 ? -neighborEdges.north + seamOffsetMeters : dj < 0 ? neighborEdges.south - seamOffsetMeters : mapped.z;
      const clampedX = Math.max(-neighborEdges.west, Math.min(neighborEdges.east, nx));
      const clampedZ = Math.max(-neighborEdges.north, Math.min(neighborEdges.south, nz));
      position = { i: di, j: dj, ...normalisedFromMeters(clampedX, clampedZ, neighborPlot) };
      placement.enter(position);
      placement.project(position, 0, 0);
    }
  } else {
    placement.enter(position);
    placement.project(position, di, dj);
  }

  return {
    position,
    plotAt,
    placement,
    distanceToSeamMeters: Math.abs(seamOffsetMeters),
    seamOpen,
  };
}

/**
 * Steps a focused grid item in physical metres using the host's advance() seam-crossing logic,
 * keeping movement bounded within the 2-cell pair (0,0) <-> (di,dj) and returning updated
 * seam-offset and normalized coordinates.
 */
export function stepPairPosition({
  currentManifest,
  neighborManifest,
  di,
  dj,
  positionMode = 'metric-seam',
  seamOffsetMeters = -8,
  transverseNorm = 0,
  normalizedPosition = { i: 0, j: 0, u: 0.9, v: 0 },
  heading = 0,
  lookAtSeam = true,
  forward = 0,
  strafe = 0,
  dt = 0,
  walkSpeed = 3,
  sprintFactor = 4,
  sprinting = false,
  respectOpenings = false,
} = {}) {
  const resolved = resolvePairPosition({
    currentManifest,
    neighborManifest,
    di,
    dj,
    positionMode,
    seamOffsetMeters,
    transverseNorm,
    normalizedPosition,
    respectOpenings,
  });
  const viewHeading = (lookAtSeam ? defaultHeadingForSeam(di, dj) : 0) + heading;
  const speed = walkSpeed * (sprinting ? sprintFactor : 1);
  const length = Math.max(1, Math.hypot(forward, strafe));
  const sin = Math.sin(viewHeading);
  const cos = Math.cos(viewHeading);
  const stepX = ((-sin * forward + cos * strafe) / length) * speed * dt;
  const stepZ = ((-cos * forward - sin * strafe) / length) * speed * dt;

  const movePlotAt = createPairPlotAt(currentManifest, neighborManifest, di, dj, { stripOpenings: !respectOpenings });
  let nextPos = (stepX || stepZ)
    ? advance(resolved.position, stepX, stepZ, movePlotAt, resolved.placement)
    : resolved.position;

  const inCurrent = nextPos.i === 0 && nextPos.j === 0;
  const inNeighbor = nextPos.i === di && nextPos.j === dj;
  if (!inCurrent && !inNeighbor) {
    // Clamp non-pair cell overshoots back onto the occupied cell's boundary.
    nextPos = {
      i: resolved.position.i,
      j: resolved.position.j,
      u: Math.max(-1, Math.min(1, nextPos.i < resolved.position.i ? -1 : nextPos.i > resolved.position.i ? 1 : nextPos.u)),
      v: Math.max(-1, Math.min(1, nextPos.j < resolved.position.j ? -1 : nextPos.j > resolved.position.j ? 1 : nextPos.v)),
    };
  }

  const activePlot = resolved.plotAt(nextPos.i, nextPos.j);
  const activeEdges = edgesOf(activePlot);
  const meters = metersFromNormalised(nextPos.u, nextPos.v, activePlot);
  const isOrigin = nextPos.i === 0 && nextPos.j === 0;

  let nextOffsetMeters = seamOffsetMeters;
  let nextTransverseNorm = transverseNorm;

  if (di && !dj) {
    nextOffsetMeters = isOrigin
      ? (di > 0 ? meters.x - activeEdges.east : -meters.x - activeEdges.west)
      : (di > 0 ? meters.x + activeEdges.west : activeEdges.east - meters.x);
    nextTransverseNorm = Math.max(-1, Math.min(1, nextPos.v));
  } else if (dj && !di) {
    nextOffsetMeters = isOrigin
      ? (dj > 0 ? meters.z - activeEdges.south : -meters.z - activeEdges.north)
      : (dj > 0 ? meters.z + activeEdges.north : activeEdges.south - meters.z);
    nextTransverseNorm = Math.max(-1, Math.min(1, nextPos.u));
  } else {
    if (isOrigin) {
      const dx = di > 0 ? activeEdges.east - meters.x : activeEdges.west + meters.x;
      const dz = dj > 0 ? activeEdges.south - meters.z : activeEdges.north + meters.z;
      nextOffsetMeters = -Math.max(dx, dz);
    } else {
      const dx = di > 0 ? meters.x + activeEdges.west : activeEdges.east - meters.x;
      const dz = dj > 0 ? meters.z + activeEdges.north : activeEdges.south - meters.z;
      nextOffsetMeters = Math.min(dx, dz);
    }
    nextTransverseNorm = 0;
  }

  return {
    position: nextPos,
    seamOffsetMeters: Number(Math.max(-200, Math.min(200, nextOffsetMeters)).toFixed(3)),
    transverseNorm: Number(nextTransverseNorm.toFixed(4)),
  };
}

export function evaluatePairBlend({
  position,
  plotAt,
  placement,
  di,
  dj,
  portalConfig,
  portalMode = 'auto',
  portalElapsedMs = 260,
  skyElapsedMs = 0,
  manualWeights = { currentWeight: 1, neighborWeight: 0.75, neighborSkyWeight: 0, neighborReveal: 1 },
  respectOpenings = false,
} = {}) {
  const occupiedIsOrigin = position.i === 0 && position.j === 0;
  const partnerCell = occupiedIsOrigin ? { i: di, j: dj } : { i: 0, j: 0 };

  if (portalMode === 'scrub') {
    const currentSlot = {
      i: position.i,
      j: position.j,
      weight: manualWeights.currentWeight ?? 1,
      visible: true,
      active: true,
    };
    const neighborSlot = {
      i: partnerCell.i,
      j: partnerCell.j,
      weight: manualWeights.neighborWeight ?? 0.75,
      skyWeight: manualWeights.neighborSkyWeight ?? 0,
      visible: true,
      active: (manualWeights.neighborWeight ?? 0) > 0,
      revealOverride: manualWeights.neighborReveal ?? 1,
    };
    const slots = [currentSlot, neighborSlot];
    for (const slot of slots) placement.project(position, slot.i, slot.j);
    placement.retain(slots);
    return {
      slots,
      departedCell: occupiedIsOrigin ? null : partnerCell,
      departingOutsideRange: null,
    };
  }

  const portal = createPortalTransition(plotAt, placement, { portalConfig, respectOpenings });
  const originStart = {
    i: 0,
    j: 0,
    u: occupiedIsOrigin ? position.u : di,
    v: occupiedIsOrigin ? position.v : dj,
  };
  portal(originStart, 0, { crossedBorder: portalConfig.crossedBorder });
  const state = portal(position, Math.max(0, portalElapsedMs), { crossedBorder: portalConfig.crossedBorder });
  if (!occupiedIsOrigin && skyElapsedMs !== portalElapsedMs) {
    const skyPortal = createPortalTransition(plotAt, placement, { portalConfig, respectOpenings });
    skyPortal(originStart, 0, { crossedBorder: portalConfig.crossedBorder });
    const skyState = skyPortal(position, Math.max(0, skyElapsedMs), { crossedBorder: portalConfig.crossedBorder });
    const skySlot = skyState.blend.slots.find(s => s.i === partnerCell.i && s.j === partnerCell.j);
    const targetSlot = state.blend.slots.find(s => s.i === partnerCell.i && s.j === partnerCell.j);
    if (targetSlot && skySlot) targetSlot.skyWeight = skySlot.skyWeight;
  }
  return {
    slots: state.blend.slots,
    departedCell: state.departedCell,
    departingOutsideRange: state.departingOutsideRange,
  };
}

/**
 * Single-WebGLRenderer live grid runner.
 * - Keeps every visible grid tile rendering live without spawning multiple WebGL contexts.
 * - When visible unique worlds <= residentCap, keeps all visible worlds resident and time-slices
 *   tile updates in rAF (focused tile every tick, background tiles round-robin).
 * - When visible unique worlds > residentCap, keeps the focused pair resident during active
 *   navigation/interaction and cycles background visible tiles in reload-minimizing order.
 */
export function createWorkbenchRunner({
  manifests,
  urlWorlds,
  config,
  onTileUpdate = () => {},
  onTelemetry = () => {},
} = {}) {
  const glCanvas = document.createElement('canvas');
  glCanvas.width = 384;
  glCanvas.height = 216;
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.info.autoReset = false;

  const manifestsById = new Map(manifests.map(m => [m.id, m]));
  let qualityName = 'critical';
  let tileWidth = 384;
  let tileHeight = 216;
  let residentCap = 3;
  let fpsCap = 30;
  let resizeVersion = 0;

  const activeQuality = () => getQualityTier(qualityName, config.performance);
  const host = createWorldHost({
    renderer,
    canvas: glCanvas,
    urlWorlds,
    manifests,
    config,
    quality: activeQuality,
  });
  const compositor = createCompositor(renderer, config.compositor);
  const metrics = createPerformanceMetrics({ sampleCount: 60 });

  const tileContexts = new WeakMap();
  const impostorCache = new Map(); // pairKey:ordinal -> runtime state for cached impostor reuse
  const lastUsedAt = new Map();    // worldId -> last tile draw, for picking reusable residents
  let disposed = false;
  let paused = false;
  let pairs = [];
  let visibleKeys = new Set();
  let selectedKey = null;
  let getPairOptions = () => ({});
  let getTileCanvas = () => null;
  let rafId = null;
  let lastTickAt = 0;
  let lastTelemetryAt = 0;
  let lastInteractionAt = 0;
  let worldTimeSeconds = 1.0;
  let bgCursor = 0;
  let overflowOrder = [];
  let overflowIndex = 0;
  let loadTask = null;
  let overflowPending = false;
  let forceAllCycle = false;

  function applyResolution(width, height, tierName) {
    const nextW = Math.max(64, Math.min(1280, Math.round(width)));
    const nextH = Math.max(48, Math.min(720, Math.round(height)));
    const changed = nextW !== tileWidth || nextH !== tileHeight || tierName !== qualityName;
    tileWidth = nextW;
    tileHeight = nextH;
    qualityName = tierName;
    const quality = activeQuality();
    host.setMsaaSamples(quality.msaaSamples);
    renderer.setPixelRatio(Math.max(0.25, Math.min(1, quality.pixelScale ?? 1)));
    renderer.setSize(tileWidth, tileHeight, false);
    if (changed) {
      host.resize();
      resizeVersion++;
      impostorCache.clear();
    }
  }

  applyResolution(384, 216, 'critical');

  function readyIds() {
    const ids = [];
    for (const w of host.worlds.values()) {
      if (w.status === 'ready') ids.push(w.id);
    }
    return ids;
  }

  function residentIds() {
    const ids = [];
    for (const w of host.worlds.values()) {
      if (w.status === 'ready' || w.status === 'loading') ids.push(w.id);
    }
    return ids;
  }

  function pairWorldsReadyOrTerminal(pair) {
    const a = host.worlds.get(pair.currentId);
    const b = host.worlds.get(pair.neighborId);
    const terminal = w => w && (w.status === 'ready' || w.status === 'failed');
    return terminal(a) && terminal(b);
  }

  function requestResidency(keepIds) {
    const gridIds = liveGridWorldIds();
    const currentRes = residentIds();
    const keep = selectResidentIds({
      keepIds,
      loadedIds: currentRes,
      gridIds,
      residentCap,
      lastUsedAt,
    });
    // Binaries prefetched for any live grid stay warm while tiles cycle, even when the world is
    // not resident yet, so switching grids reuses them instead of restarting the downloads.
    const prefetchKeep = [...new Set([...keep, ...gridIds])];
    const needsChange = keep.some(id => host.worlds.get(id)?.status === 'idle')
      || currentRes.some(id => !keep.includes(id))
      || prefetchKeep.some(id => {
        const world = host.worlds.get(id);
        return world?.status === 'idle' && !world.assetPrefetch && (world.manifest.preload ?? []).length;
      });
    if (!needsChange) return;
    host.release(keep, prefetchKeep);
    host.request(keep);
    host.prefetch(prefetchKeep);
  }

  function liveGridWorldIds() {
    const live = visibleKeys.size ? pairs.filter(p => visibleKeys.has(p.key)) : pairs;
    return [...new Set((live.length ? live : pairs).flatMap(p => [p.currentId, p.neighborId]))];
  }

  function renderPairFrame(pair, pairOptions, {
    captureCoverage = true,
    impostorMode = 'impostor',
    useImpostorCache = true,
    timeSeconds = worldTimeSeconds,
    dt = 1 / 30,
    now = performance.now(),
  } = {}) {
    const currentManifest = manifestsById.get(pair.currentId);
    const neighborManifest = manifestsById.get(pair.neighborId);
    if (!currentManifest || !neighborManifest) return null;

    host.reconfigureCoverage?.();
    compositor.configure(config.compositor);

    const { position, plotAt, placement, distanceToSeamMeters, seamOpen } = resolvePairPosition({
      currentManifest,
      neighborManifest,
      di: pair.di,
      dj: pair.dj,
      positionMode: pairOptions.positionMode,
      seamOffsetMeters: pairOptions.seamOffsetMeters,
      transverseNorm: pairOptions.transverseNorm,
      normalizedPosition: config.position,
      respectOpenings: pairOptions.respectOpenings,
    });

    const heading = pairOptions.lookAtSeam
      ? defaultHeadingForSeam(pair.di, pair.dj) + (config.position.heading ?? 0)
      : (config.position.heading ?? 0);
    const pitch = config.position.pitch ?? 0;
    const lift = config.position.lift ?? 0;
    const fovDegrees = config.position.fovDegrees ?? 60;

    const blend = evaluatePairBlend({
      position,
      plotAt,
      placement,
      di: pair.di,
      dj: pair.dj,
      portalConfig: config.portal,
      portalMode: pairOptions.portalMode,
      portalElapsedMs: pairOptions.portalElapsedMs,
      skyElapsedMs: pairOptions.skyElapsedMs,
      manualWeights: pairOptions.manualWeights,
    });

    const currentCell = { i: position.i, j: position.j };
    const renderSlots = selectRenderLayers(blend.slots, currentCell, {
      maxLayers: config.performance.maxRenderLayers,
      heading,
      alignmentThreshold: config.performance.layerAlignmentThreshold,
    });

    const quality = activeQuality();
    const visibleIds = [...new Set(renderSlots.map(slot => (slot.i === pair.di && slot.j === pair.dj ? neighborManifest.id : currentManifest.id)))];
    host.tick(dt, visibleIds);

    const currentManifestActive = currentCell.i === pair.di && currentCell.j === pair.dj ? neighborManifest : currentManifest;
    const worldCurrent = host.worlds.get(currentManifestActive.id);
    const currentMeters = placement.project(position, currentCell.i, currentCell.j);
    const currentFrame = cellCameraFrame(currentManifestActive, worldCurrent, currentMeters, heading);
    const eyeGround = surfaceElevation(currentFrame, worldCurrent?.instance) ?? currentFrame.floorMeters;

    metrics.beginFrame(renderer);
    const cpuStart = performance.now();
    const drawsPerWorld = new Map();
    const captureAllLayers = captureCoverage && renderSlots.length > 1;
    let totalDrawMs = 0;
    let totalCoverageMs = 0;

    const slots = renderSlots.map(slot => {
      const isNeighborCell = slot.i === pair.di && slot.j === pair.dj;
      const manifest = isNeighborCell ? neighborManifest : currentManifest;
      const world = host.worlds.get(manifest.id);
      const isCurrent = slot.i === currentCell.i && slot.j === currentCell.j;
      const sameWorldAsCurrent = !isCurrent && manifest.id === currentManifestActive.id;
      const meters = placement.project(position, slot.i, slot.j);
      const cameraFrame = isCurrent ? currentFrame : cellCameraFrame(manifest, world, meters, heading);
      const y = heightInScene(cameraFrame, eyeGround, lift);
      const asImpostor = !isCurrent && impostorMode === 'impostor';
      const driftMeters = asImpostor ? (pairOptions.reprojectionDriftMeters ?? 0) : 0;
      const pose = {
        ...cameraFrame.pose,
        y,
        pitch,
        fov: asImpostor ? impostorFov(fovDegrees, config.performance.impostorOverscan) : fovDegrees,
      };
      const drawPose = driftMeters
        ? {
          ...pose,
          x: pose.x - Math.sin(pose.heading) * driftMeters * cameraFrame.unitsPerMeter,
          z: pose.z - Math.cos(pose.heading) * driftMeters * cameraFrame.unitsPerMeter,
        }
        : pose;

      const ordinal = drawsPerWorld.get(world) ?? 0;
      drawsPerWorld.set(world, ordinal + 1);
      const renderScale = renderScaleForCell({
        isCurrent: !asImpostor,
        sameWorldAsCurrent,
        quality,
        impostorOverscan: config.performance.impostorOverscan,
        sameWorldUseCurrentScale: config.performance.sameWorldUseCurrentScale,
      });
      const coverageScale = coverageScaleForCell({
        isCurrent: !asImpostor,
        sameWorldAsCurrent,
        quality,
        impostorOverscan: config.performance.impostorOverscan,
        sameWorldUseCurrentScale: config.performance.sameWorldUseCurrentScale,
      });

      const cacheKey = `${pair.key}:${slot.i},${slot.j}:${manifest.id}`;
      const runtime = impostorCache.get(cacheKey) ?? {};
      impostorCache.set(cacheKey, runtime);
      const impostorPose = { x: meters.x, y: eyeGround + lift, z: meters.z, heading, pitch };

      let texture = null;
      let drawMs = 0;
      let updated = false;
      if (world?.status === 'ready') {
        const rasterChanged = !world.outputs[ordinal] || !world.drawn || runtime.asImpostor !== asImpostor || runtime.isNeighbor !== !isCurrent
          || runtime.ordinal !== ordinal || runtime.renderScale !== renderScale || runtime.resizeVersion !== resizeVersion;
        const maskMissing = captureAllLayers && (!runtime.coveragePose || !host.coverageMask(world, ordinal));
        const shouldDraw = isCurrent || !useImpostorCache || driftMeters > 0 || rasterChanged || maskMissing
          || (runtime.view && exceedsViewBounds(runtime, impostorPose))
          || shouldRefreshImpostor(runtime, impostorPose, now, quality, Math.max(slot.weight, slot.skyWeight ?? 0));
        if (shouldDraw) {
          const started = performance.now();
          texture = host.draw(world, drawPose, {
            time: timeSeconds,
            dt,
            weight: slot.weight,
            qualityTier: quality.name,
            captureCoverage: captureAllLayers, isNeighbor: !isCurrent,
            renderScale,
            coverageScale,
            coverageRadiusMeters: quality.coverageRadiusMeters ?? 0,
          }, ordinal);
          drawMs = performance.now() - started;
          totalDrawMs += drawMs;
          updated = Boolean(texture);
          runtime.asImpostor = asImpostor;
          runtime.isNeighbor = !isCurrent;
          runtime.ordinal = ordinal;
          runtime.renderScale = renderScale;
          runtime.resizeVersion = resizeVersion;
          if (captureAllLayers) {
            runtime.coveragePose = texture && host.coverageMask(world, ordinal) ? drawPose : null;
          } else {
            runtime.coveragePose = null;
          }
          if (updated && !isCurrent) {
            rememberImpostorRefresh(runtime, impostorPose, now);
            runtime.view = impostorView(drawPose);
          }
        } else {
          texture = world.outputs[ordinal]?.texture ?? null;
        }
      }

      const coverageMs = world?.lastCoverageMsByOrdinal?.[ordinal] ?? 0;
      totalCoverageMs += coverageMs;
      const coverage = texture && captureAllLayers && runtime.coveragePose ? host.coverageMask(world, ordinal) : null;
      const revealProgress = slot.revealOverride ?? (texture ? (rasterReveal(runtime, { presentable: true, dt: 1 }) || 1) : 0);

      let reprojection = null;
      if (driftMeters) {
        reprojection = impostorView(drawPose).toSource(pose);
      } else if (!isCurrent && coverage && runtime.view && runtime.coveragePose) {
        reprojection = runtime.view.toSource(pose);
      }

      metrics.recordLayer({
        id: manifest.id,
        cellKey: `${slot.i},${slot.j}`,
        mode: world?.status === 'ready' ? (isCurrent ? 'live' : asImpostor ? 'impostor' : 'live-pair') : 'waiting',
        weight: slot.weight,
        skyWeight: slot.skyWeight ?? 0,
        updated,
        drawMs,
        coverageMs,
        renderScale,
        coverageScale,
      });

      return {
        fov: fovDegrees,
        sourceFov: runtime.view?.pose?.fov ?? pose.fov,
        aspect: glCanvas.width / Math.max(1, glCanvas.height),
        reprojection,
        texture,
        coverage,
        reveal: slot.revealOverride ?? (texture ? 1 : 0),
        manifest,
        ordinal,
        i: slot.i,
        j: slot.j,
        weight: slot.weight,
        opacity: Math.min(slot.weight, revealProgress),
        allowExterior: world?.instance?.coverageClip === false && !manifest.plot?.hardClip,
        skyWeight: slot.skyWeight,
        revealProgress,
        unitsPerMeter: cameraFrame.unitsPerMeter,
      };
    });

    host.releaseRenderer();
    const compStart = performance.now();
    compositor.draw(slots, currentCell, null);
    metrics.recordCompositor(performance.now() - compStart);
    metrics.recordFrame({ frameMs: Math.max(1, performance.now() - cpuStart), cpuMs: performance.now() - cpuStart, renderer });

    const neighborSlot = blend.slots.find(s => s.i === pair.di && s.j === pair.dj);
    const currentWorldObj = host.worlds.get(currentManifest.id);
    const neighborWorldObj = host.worlds.get(neighborManifest.id);
    const failedWorld = [currentWorldObj, neighborWorldObj].find(w => w?.status === 'failed');

    return {
      canvas: glCanvas,
      distanceToSeamMeters,
      seamOpen,
      weight: neighborSlot?.weight ?? 0,
      skyWeight: neighborSlot?.skyWeight ?? 0,
      drawMs: totalDrawMs,
      coverageMs: totalCoverageMs,
      status: failedWorld ? 'failed' : (currentWorldObj?.status === 'ready' && neighborWorldObj?.status === 'ready' ? 'live' : 'loading'),
      error: failedWorld?.error?.message ?? null,
    };
  }

  function copyOutputToTile(tileCanvas) {
    if (!tileCanvas) return;
    if (tileCanvas.width !== tileWidth || tileCanvas.height !== tileHeight) {
      tileCanvas.width = tileWidth;
      tileCanvas.height = tileHeight;
    }
    let ctx = tileContexts.get(tileCanvas);
    if (!ctx) {
      ctx = tileCanvas.getContext('2d', { alpha: false, desynchronized: true }) ?? tileCanvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        tileContexts.set(tileCanvas, ctx);
      }
    }
    if (ctx) {
      ctx.drawImage(glCanvas, 0, 0, tileWidth, tileHeight);
    }
  }

  function drawAndPublish(pair, opts, dt, now) {
    lastUsedAt.set(pair.currentId, now);
    lastUsedAt.set(pair.neighborId, now);
    const result = renderPairFrame(pair, opts, {
      captureCoverage: opts.captureCoverage,
      impostorMode: opts.impostorMode,
      useImpostorCache: opts.useImpostorCache,
      timeSeconds: worldTimeSeconds,
      dt,
      now,
    });
    if (!result) return;
    if (result.status === 'live') copyOutputToTile(getTileCanvas(pair.key));
    onTileUpdate(pair.key, {
      status: result.status,
      error: result.error,
      weight: result.weight,
      skyWeight: result.skyWeight,
      distanceToSeamMeters: result.distanceToSeamMeters,
      seamOpen: result.seamOpen,
      drawMs: result.drawMs,
      coverageMs: result.coverageMs,
    });
  }

  function tick(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (paused || document.hidden || !pairs.length) return;

    const minFrameMs = 1000 / Math.max(1, fpsCap);
    const elapsed = now - lastTickAt;
    if (elapsed < minFrameMs) return;
    lastTickAt = now;
    const dt = Math.min(0.1, elapsed / 1000 || 1 / 30);

    const opts = getPairOptions();
    if (opts.animateClock) worldTimeSeconds += dt;

    const activeList = visibleKeys.size
      ? pairs.filter(p => visibleKeys.has(p.key))
      : pairs;
    const targetList = activeList.length ? activeList : pairs;
    const focusedPair = targetList.find(p => p.key === selectedKey) ?? pairs.find(p => p.key === selectedKey) ?? targetList[0];

    const uniqueVisibleIds = [...new Set(targetList.flatMap(p => [p.currentId, p.neighborId]))];
    const fitsInPool = uniqueVisibleIds.length <= residentCap && !forceAllCycle;

    if (fitsInPool) {
      requestResidency(uniqueVisibleIds);
      if (focusedPair && pairWorldsReadyOrTerminal(focusedPair)) {
        drawAndPublish(focusedPair, opts, dt, now);
      } else if (focusedPair) {
        onTileUpdate(focusedPair.key, { status: 'loading' });
      }
      const others = targetList.filter(p => p.key !== focusedPair?.key);
      if (others.length) {
        const nextBg = others[bgCursor % others.length];
        bgCursor++;
        if (pairWorldsReadyOrTerminal(nextBg)) {
          drawAndPublish(nextBg, opts, dt, now);
        } else {
          onTileUpdate(nextBg.key, { status: 'loading' });
        }
      }
    } else {
      // Pool overflow: keep focused pair live while interactively navigating; cycle background
      // tiles in reload-minimizing order when idle or when Refresh All was triggered.
      const interacting = now - lastInteractionAt < 600;
      const shouldCycleBackground = forceAllCycle || (!interacting && (overflowPending || opts.autoCycleOverflow));

      if (shouldCycleBackground && overflowOrder.length) {
        const pair = overflowOrder[overflowIndex];
        if (pair) {
          requestResidency([pair.currentId, pair.neighborId]);
          if (pairWorldsReadyOrTerminal(pair)) {
            drawAndPublish(pair, opts, dt, now);
            overflowIndex++;
            if (overflowIndex >= overflowOrder.length) {
              overflowIndex = 0;
              overflowPending = false;
              forceAllCycle = false;
            }
          } else {
            onTileUpdate(pair.key, { status: 'loading', progress: `${overflowIndex + 1}/${overflowOrder.length}` });
          }
        }
      } else if (focusedPair) {
        requestResidency([focusedPair.currentId, focusedPair.neighborId]);
        if (pairWorldsReadyOrTerminal(focusedPair)) {
          drawAndPublish(focusedPair, opts, dt, now);
        } else {
          onTileUpdate(focusedPair.key, { status: 'loading' });
        }
      }
    }

    if (now - lastTelemetryAt >= 250) {
      lastTelemetryAt = now;
      onTelemetry({
        residentIds: residentIds(),
        readyIds: readyIds(),
        snapshot: metrics.snapshot({ host, renderer, quality: activeQuality() }),
        cycling: overflowPending || forceAllCycle ? `${overflowIndex}/${overflowOrder.length}` : (fitsInPool ? 'all live' : 'focused live'),
      });
    }
  }

  function rebuildOverflowOrder() {
    const activeList = visibleKeys.size ? pairs.filter(p => visibleKeys.has(p.key)) : pairs;
    overflowOrder = schedulePairOrder(activeList.length ? activeList : pairs, {
      activeKey: selectedKey,
      loadedIds: residentIds(),
    });
    overflowIndex = 0;
  }

  function start() {
    if (rafId == null && !disposed) {
      lastTickAt = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setPairs(nextPairs) {
    pairs = [...nextPairs];
    impostorCache.clear();
    rebuildOverflowOrder();
    overflowPending = true;
  }

  function setVisibleKeys(nextSet) {
    visibleKeys = new Set(nextSet);
    rebuildOverflowOrder();
  }

  function setSelectedKey(key) {
    selectedKey = key;
  }

  function notifyUserInteraction() {
    lastInteractionAt = performance.now();
  }

  function markDirty() {
    impostorCache.clear();
    overflowPending = true;
    overflowIndex = 0;
  }

  function refreshAll() {
    impostorCache.clear();
    rebuildOverflowOrder();
    forceAllCycle = true;
    overflowPending = true;
    paused = false;
  }

  function releaseAll() {
    paused = true;
    forceAllCycle = false;
    overflowPending = false;
    impostorCache.clear();
    host.release([], []);
    onTelemetry({
      residentIds: [],
      readyIds: [],
      snapshot: metrics.snapshot({ host, renderer, quality: activeQuality() }),
      cycling: 'unloaded',
    });
  }

  function dispose() {
    disposed = true;
    stop();
    if (loadTask) loadTask = null;
    host.dispose();
    compositor.dispose();
    renderer.dispose();
  }

  return {
    glCanvas,
    host,
    compositor,
    start,
    stop,
    setPaused(value) { paused = Boolean(value); },
    isPaused: () => paused,
    setPairs,
    setVisibleKeys,
    setSelectedKey,
    setPairOptionsGetter(fn) { getPairOptions = fn; },
    setTileCanvasGetter(fn) { getTileCanvas = fn; },
    setResidentCap(cap) { residentCap = Math.max(1, Math.min(9, Math.floor(cap || 3))); },
    setFpsCap(fps) { fpsCap = Math.max(1, Math.min(60, Math.floor(fps || 30))); },
    setWorldTime(t) { worldTimeSeconds = Number.isFinite(t) ? t : 0; },
    applyResolution,
    notifyUserInteraction,
    markDirty,
    refreshAll,
    renderPairFrame,
    copyOutputToTile,
    releaseAll,
    dispose,
  };
}
