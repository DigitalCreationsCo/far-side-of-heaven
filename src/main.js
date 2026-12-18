import { createGameplay, footprintTop } from './gameplay.js';
// One renderer, one camera pose, one animation loop for every world.
import * as THREE from '../vendor/three/three.module.js';
import { APP_NAME } from './app-name.js';
import { createAtlas, createCellPlacement, FLOOR_HEIGHT_METERS } from './atlas.js';
import { createWorldHost, fetchBoundaryMetadata, fetchManifests } from './worlds.js';
import { createCompositor } from './compositor.js';
import { createAssetPrefetchPlan, createStreamingPlan } from './streaming.js';
import { createPlayer, readPlayerState, writePlayerState } from './player.js';
import { createHud, createMinimap, createTravelOverlay, createVersionNote } from './hud.js';
import packageJson from '../package.json';
import { metersFromNormalised, seamIsOpen, usesFullEdge } from './boundaries.js';
import { createVisitedStore } from './visited.js';
import { createTravel } from './travel.js';
import { mapPreference } from './minimap.js';
import { createSnapshotCache, impostorView } from './snapshot.js';
import { createPerformanceMetrics } from './metrics.js';
import { createPerformanceHud } from './performance-hud.js';
import { cellCameraFrame, createPortalTransition, surfaceElevation, heightInScene, rasterReveal } from './transitions.js';
import {
  createQualityController, QUALITY_TIERS,
  qualityTierIndex, rememberImpostorRefresh, renderScaleForCell, selectRenderLayers, impostorFov,
  exceedsViewBounds, shouldRefreshImpostor, TARGET_FPS,
} from './performance.js';
import { CONFIG, subscribeConfig } from './config.js';

export const FOV_DEGREES = CONFIG.position.fovDegrees;
export const PIXEL_RATIO_MAX = CONFIG.position.pixelRatioMax;
export const PIXELS_MAX = CONFIG.position.pixelsMax;
export const FRAME_SECONDS_MAX = CONFIG.position.frameSecondsMax;
export const PLAYER_SAVE_INTERVAL_MS = CONFIG.position.playerSaveIntervalMs;
const log = (level, ...args) => console[level](`[${APP_NAME}]`, ...args);

async function start() {
  // Start both faces before any UI is mounted. A failed face stays on fallback.
  const fonts = Promise.allSettled([400, 500].map(weight => document.fonts.load(weight + ' 14px DieGroteskB')));
  const canvas = document.getElementById('view'), elementHud = document.getElementById('hud');
  const query = new URLSearchParams(location.search);
  const urlWorlds = new URL(`${import.meta.env.BASE_URL}worlds/`, location.origin);
  const number = (name, fallback) => (query.has(name) && Number.isFinite(Number(query.get(name))) ? Number(query.get(name)) : fallback);
  const traces = new Set((query.get('trace') ?? '').split(','));
  const tracePerformance = traces.has('perf');

  const idsOnly = query.get('worlds')?.split(',').filter(Boolean);   // ?worlds=a,b limits the map, for debugging
  const manifestsRegistered = (await fetchManifests(urlWorlds)).filter(manifest => !idsOnly || idsOnly.includes(manifest.id));
  const manifests = await fetchBoundaryMetadata(urlWorlds, manifestsRegistered);
  if (!manifests.length) throw new Error('No valid worlds with boundaries are registered in worlds/registry.json');
  const atlas = createAtlas(manifests, {
    matching: query.get('matching') === 'random' ? 'random' : 'similar',
    seed: Number(query.get('seed')) || 0,
    start: manifests.some(manifest => manifest.id === query.get('start')) ? query.get('start') : null,
  });
  if (query.get('start') && !manifests.some(manifest => manifest.id === query.get('start'))) {
    log('warn', `?start=${query.get('start')} is not a registered world; starting at the default cell`);
  }
  // Adapter-declared boundary plots are authoritative. Movement, streaming and
  // visual transitions all measure distances against those rectangle/circle edges.
  const plotAt = (i, j) => atlas.worldAt(i, j).plot ?? atlas.worldAt(i, j).halfSize;
  const placement = createCellPlacement(plotAt, { worldIdAt: (i, j) => atlas.worldAt(i, j).id });
  const plan = createStreamingPlan(atlas, { placement });
  const assetPrefetchPlan = createAssetPrefetchPlan(atlas, { placement });
  const portalTransition = createPortalTransition(plotAt, placement, { respectOpenings: true });
  const playerStorage = (() => { try { return window.localStorage; } catch { return null; } })();
  // Keep the original storage namespace so the rename does not reset saved positions.
  const playerStateKey = `colonies:player:v1:${manifests.map(manifest => manifest.id).sort().join(',')}`
    + `:${atlas.matching}:${query.get('seed') ?? ''}:${query.get('start') ?? ''}`;
  const visitedKey = `colonies:visited:v1:${manifests.map(manifest => manifest.id).sort().join(',')}`
    + `:${atlas.matching}:${query.get('seed') ?? ''}:${query.get('start') ?? ''}`;
  const visited = createVisitedStore(playerStorage, visitedKey);
  const hasExplicitStart = ['start', 'i', 'j', 'u', 'v', 'heading', 'pitch', 'lift'].some(name => query.has(name));
  const savedPlayer = hasExplicitStart ? null : readPlayerState(playerStorage, playerStateKey);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // The host performs many renderer.render() calls per composited frame. Automatic reset would
  // leave renderer.info describing only the final pass, so metrics manually bracket whole frames.
  renderer.info.autoReset = false;
  await fonts;
  const hud = createHud(elementHud, manifests, {
    suspend: value => { player.suspend(value); if (value) minimap.dismiss(); },
    map: toggleMinimap, performance: () => performanceHud.toggle(),
    traveling: () => travel.active,
    cancel: () => { travel.cancel(); finishTravel(); },
  });
  const minimap = createMinimap(elementHud, { onTravel: beginTravel });
  const travelOverlay = createTravelOverlay(elementHud);
  const versionNote = createVersionNote(packageJson.version);
  const compositor = createCompositor(renderer);
  let host;
  const qualityQuery = query.get('quality');
  const qualityLocked = QUALITY_TIERS.some(tier => tier.name === qualityQuery);
  const mobile = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
  const qualityController = createQualityController({
    mobile,
    initialTier: qualityLocked ? qualityTierIndex(qualityQuery) : undefined,
    locked: qualityLocked,
    targetFps: TARGET_FPS,
    onChange: quality => {
      const msaaChanged = host.setMsaaSamples(quality.msaaSamples);
      log('info', `adaptive quality: ${quality.name} (pixel scale ${quality.pixelScale}`
        + `${msaaChanged ? `, MSAA ${quality.msaaSamples}x` : ''})`);
      resize();
    },
  });
  host = createWorldHost({ renderer, canvas, urlWorlds, manifests,
    onStatus: world => hud.showStatus(world), quality: () => qualityController.quality() });
  host.setMsaaSamples(qualityController.quality().msaaSamples);
  const performanceMetrics = createPerformanceMetrics();
  const performanceHud = createPerformanceHud({
    toggleKey: null,
    initiallyVisible: query.has('debug') || query.get('metrics') === '1',
    getSnapshot: () => performanceMetrics.snapshot({ host, renderer, quality: qualityController.quality() }),
  });

  const player = createPlayer(canvas, plotAt, {
    localHeight: savedPlayer?.localHeight,
    gameplay: createGameplay(atlas, host, placement, plotAt),
    position: {
      i: number('i', savedPlayer?.position.i ?? CONFIG.position.i), j: number('j', savedPlayer?.position.j ?? CONFIG.position.j),
      u: number('u', savedPlayer?.position.u ?? CONFIG.position.u), v: number('v', savedPlayer?.position.v ?? CONFIG.position.v),
    },
    heading: number('heading', savedPlayer?.heading ?? CONFIG.position.heading), pitch: number('pitch', savedPlayer?.pitch ?? CONFIG.position.pitch),
    lift: number('lift', savedPlayer?.lift ?? CONFIG.position.lift),
    reducedMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    debugSpeed: import.meta.env.DEV && query.has('debug'),
  }, placement);

  const travel = createTravel({
    host,
    player,
    reducedMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
  const snapshots = createSnapshotCache(host.captureMiniature);
  let travelingTo = null;
  const mapSetting = mapPreference(playerStorage);
  minimap.toggle(mapSetting.enabled);

  function toggleMinimap() {
    if (travel.active) return;
    if (minimap.toggle(mapSetting.toggle())) hud.releaseMouse();
  }

  function finishTravel() {
    travelingTo = null;
    travelOverlay.hide();
    player.suspend(false);
    minimap.toggle(mapSetting.enabled);
  }

  function beginTravel(target) {
    if (!target?.worldId || travel.active) return;
    const { position, heading } = player.state;
    const { neighbors } = buildMinimapState(position, heading);
    if (!visited.has(target.worldId) || !Object.values(neighbors).some(neighbor =>
      neighbor.open && neighbor.id === target.worldId && neighbor.i === target.i && neighbor.j === target.j)) return;
    travel.begin(target.worldId, { i: target.i, j: target.j, u: 0, v: 0 });
    travelingTo = { worldId: target.worldId, i: target.i, j: target.j };
    player.suspend(true);
    hud.releaseMouse();
    minimap.hide();
    travelOverlay.show();
  }

  let mapState;
  function buildMinimapState(position, heading) {
    if (mapState?.position === position) {
      const snapshot = snapshots.get(mapState.id);
      if (mapState.heading === heading && mapState.snapshot === snapshot) return mapState;
      return mapState = { ...mapState, heading, snapshot };
    }
    const manifest = atlas.worldAt(position.i, position.j);
    const plot = manifest.plot ?? manifest.halfSize;
    const meters = metersFromNormalised(position.u, position.v, plot);
    const neighbors = {};
    const floor = (plot.floor ?? 0) * FLOOR_HEIGHT_METERS + placement.height(position, position.i, position.j);
    const opposite = { west: 'east', east: 'west', north: 'south', south: 'north' };
    for (const [side, [di, dj]] of [['west', [-1, 0]], ['east', [1, 0]], ['north', [0, -1]], ['south', [0, 1]]]) {
      const neighborManifest = atlas.worldAt(position.i + di, position.j + dj);
      const neighborPlot = neighborManifest.plot ?? neighborManifest.halfSize;
      const transverse = side === 'west' || side === 'east' ? meters.z : meters.x;
      const open = usesFullEdge(plot, neighborPlot)
        || (seamIsOpen(plot, side, transverse) && seamIsOpen(neighborPlot, opposite[side], transverse));
      neighbors[side] = {
        id: neighborManifest.id, name: neighborManifest.name, visited: visited.has(neighborManifest.id),
        open, i: position.i + di, j: position.j + dj,
        height: (neighborPlot.floor ?? 0) * FLOOR_HEIGHT_METERS
          + placement.height(position, position.i + di, position.j + dj) - floor,
      };
    }
    return mapState = { id: manifest.id, name: manifest.name, position, plot, heading, snapshot: snapshots.get(manifest.id), neighbors };
  }

  let resizeVersion = 0, bufferWidth = 0, bufferHeight = 0;
  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const pixelRatioMax = CONFIG.position.pixelRatioMax ?? PIXEL_RATIO_MAX;
    const pixelsMax = CONFIG.position.pixelsMax ?? PIXELS_MAX;
    const pixelRatio = Math.min(devicePixelRatio, pixelRatioMax, Math.sqrt(pixelsMax / (width * height)))
      * number('scale', 1) * qualityController.quality().pixelScale;
    // Set pixel ratio and viewport together. Two separate setters reallocate the
    // drawing buffer twice during tier changes and clear it on redundant resize events.
    if (width !== bufferWidth || height !== bufferHeight || pixelRatio !== renderer.getPixelRatio()) {
      renderer.setDrawingBufferSize(width, height, pixelRatio);
      bufferWidth = width;
      bufferHeight = height;
    }
    host.resize();
    resizeVersion++;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  subscribeConfig(() => {
    host.reconfigureCoverage?.();
    compositor.configure?.(CONFIG.compositor);
    resize();
  });

  let previous = performance.now(), time = 0, cellKey = '', lastSavedAt = 0, frameCounter = 0;
  let portal, renderSlots, visibleIds;
  const layerStates = new Map();  // per-cell impostor/live mode, refresh pose and coverage validity
  const frameInfo = { visible: [], fps: 0 };
  const layerKey = (slot, id) => `${slot.i},${slot.j}:${id}`;

  let splash = document.getElementById('splash');
  splash.style.setProperty('--progress', '.18');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let previewInstance;

  function buildWireframe(world, pose) {
    const progress = pose ? .22 + .72 * world.warmProgress : 1;
    splash.style.setProperty('--progress', progress);
    splash.style.setProperty('--build', progress * 100 + '%');
    if (reducedMotion.matches) return;
    if (previewInstance !== world.instance) {
      previewInstance = world.instance;
      try {
        if (!host.captureWireframe(world, splash.querySelector('canvas'), pose)) return;
        splash.classList.add('building');
      } catch (error) {
        log('warn', 'Skipping splash wireframe', error);
        return;
      }
    }
  }

  function revealScene(world) {
    if (world?.status === 'ready') {
      if (!splash.classList.contains('building')) previewInstance = undefined;
      buildWireframe(world);
    }
    splash.style.setProperty('--progress', '1');
    const overlay = splash;
    splash = null;
    previewInstance = undefined;
    overlay.classList.add('leaving');
    const fade = overlay.getAnimations().find(animation => animation.animationName === 'clear-fog');
    if (fade) fade.finished.then(() => overlay.remove(), () => overlay.remove());
    else overlay.remove();
    // The scene is open: the build notice takes over the bottom edge on its own
    // clock instead of fading out with the splash.
    versionNote.show();
  }

  let lastMapAt = -Infinity;

  function frame(now) {
    frameCounter++;
    const frameCpuStarted = performance.now();
    const frameMs = Math.max(0, now - previous);
    performanceMetrics.beginFrame(renderer);
    const dt = Math.min(CONFIG.position.frameSecondsMax ?? FRAME_SECONDS_MAX, Math.max(0, (now - previous) / 1000));
    previous = now; time += dt;
    frameInfo.fps += ((dt > 0 ? 1 / dt : 0) - frameInfo.fps) * (CONFIG.position.fpsEmaAlpha ?? 0.05);
    const previousPosition = player.state.position;
    const { position, heading, pitch } = player.update(dt);
    if (traces.has('movement') && (position.i !== previousPosition.i || position.j !== previousPosition.j)) {
      log('debug', 'atlas crossing', {
        from: { world: atlas.worldAt(previousPosition.i, previousPosition.j).id, ...previousPosition },
        to: { world: atlas.worldAt(position.i, position.j).id, ...position },
      });
    }


    const nextPortal = portalTransition(position, now, {
      crossedBorder: position.i !== previousPosition.i || position.j !== previousPosition.j,
    });
    const { blend, departedCell, departingOutsideRange } = nextPortal;
    if (nextPortal !== portal) {
      if (tracePerformance && portal?.departedCell && !departedCell) {
        log('debug', `departure finished for cell ${portal.departedCell.i},${portal.departedCell.j}`);
      }
      portal = nextPortal;
      // Rasterize only the current cell and one contributor; speculative residency can use a third.
      renderSlots = selectRenderLayers(blend.slots, position, { maxLayers: 2 });
      const rasterNeighbor = renderSlots.find(slot => slot.i !== position.i || slot.j !== position.j);
      const ids = plan(position, blend, rasterNeighbor, departingOutsideRange);
      const idsKept = [...new Set(ids)];
      const prefetchIdsKept = [...new Set([...idsKept, ...assetPrefetchPlan(position)])];
      const key = `${idsKept.join(',')}|${prefetchIdsKept.join(',')}`;
      if (key !== cellKey) {
        cellKey = key;
        host.release(idsKept, prefetchIdsKept);
        host.request(idsKept);
        host.prefetch(prefetchIdsKept);
      }
      const visible = renderSlots
        .map(slot => ({ manifest: atlas.worldAt(slot.i, slot.j), weight: slot.weight }));
      visibleIds = [...new Set(visible.map(slot => slot.manifest.id))];
      if (visible.length !== 1 || frameInfo.visible.length !== 1
        || visible[0].manifest !== frameInfo.visible[0].manifest || frameInfo.visible[0].weight !== 1) {
        frameInfo.visible = visible.filter(slot => slot.weight > (CONFIG.position.visibleWeightThreshold ?? 0.02));
      }
    }
    host.tick(dt, visibleIds);

    const quality = qualityController.quality();
    const fovDegrees = number('fovDegrees', FOV_DEGREES);
    const renderKeys = new Set(renderSlots.map(slot => layerKey(slot, atlas.worldAt(slot.i, slot.j).id)));
    const drawable = renderSlots;
    const captureAllLayers = drawable.length > 1 && drawable.some(slot =>
      (slot.i !== position.i || slot.j !== position.j)
      && host.worlds.get(atlas.worldAt(slot.i, slot.j).id)?.status === 'ready');
    const drawsPerWorld = new Map();
    const manifestCurrent = atlas.worldAt(position.i, position.j);
    if (!splash && (!travel.active || travel.currentPhase === 'build')) hud.showCredits(manifestCurrent);
    visited.add(manifestCurrent.id, position.i, position.j);
    const worldCurrent = host.worlds.get(manifestCurrent.id);
    const currentFrame = cellCameraFrame(manifestCurrent, worldCurrent,
      placement.project(position, position.i, position.j), heading,
      { placementHeight: placement.height(position, position.i, position.j) });
    let floor = surfaceElevation(currentFrame, worldCurrent?.status === 'ready' ? worldCurrent.instance : null, position);
    const physics = worldCurrent?.instance?.physics;
    if (physics?.supportAt && Number.isFinite(player.state.elevation)) {
      const { pose, datum, unitsPerMeter: scale } = currentFrame;
      const feet = datum + player.state.elevation * scale;
      floor = (physics.supportAt(pose.x, pose.z, feet, .01) - datum) / scale;
    }
    if (physics?.floorAt && Number.isFinite(player.state.elevation)) {
      const { pose, datum, unitsPerMeter: scale } = currentFrame;
      const from = datum + (player.state.elevation + 0.02) * scale;
      const hit = physics.floorAt(pose.x, pose.z, from, 10000 * scale);
      if (Number.isFinite(hit)) floor = Math.max(floor ?? -Infinity, (hit - datum) / scale);
    }
    if ((physics?.supportAt || physics?.floorAt) && player.state.grounded && floor < player.state.elevation - .02) {
      const { pose, datum, unitsPerMeter: scale } = currentFrame;
      const feet = datum + player.state.elevation * scale;
      const lip = footprintTop(physics, pose, scale, feet, .01);
      if (Math.abs(lip - feet) < .02 * scale) floor = player.state.elevation;
    }
    const waterY = worldCurrent?.status === 'ready'
      ? worldCurrent.instance.waterSurfaceAt?.(currentFrame.pose.x, currentFrame.pose.z, position.i, position.j)
      : null;
    const waterSurface = Number.isFinite(waterY) ? (waterY - currentFrame.datum) / currentFrame.unitsPerMeter : null;
    player.updateElevation(dt, floor, currentFrame.floorMeters, waterSurface);
    const elevation = player.state.elevation ?? (currentFrame.floorMeters + player.state.lift);
    if (floor !== undefined) player.state.localHeight = physics?.supportAt
      ? currentFrame.datum + elevation * currentFrame.unitsPerMeter : undefined;
    const eyeElevation = elevation + player.state.eyeBob + player.state.swimEyeOffset;
    if (floor !== undefined && now - lastSavedAt >= (CONFIG.position.playerSaveIntervalMs ?? PLAYER_SAVE_INTERVAL_MS)) {
      writePlayerState(playerStorage, playerStateKey, player.state);
      lastSavedAt = now;
    }


    const drawCell = cell => {
      const manifest = atlas.worldAt(cell.i, cell.j), world = host.worlds.get(manifest.id);
      const isCurrent = cell.i === position.i && cell.j === position.j;
      const meters = placement.project(position, cell.i, cell.j, { pin: isCurrent });
      const keyLayer = layerKey(cell, manifest.id);
      const runtime = layerStates.get(keyLayer) ?? {};
      const sameWorldAsCurrent = !isCurrent && manifest.id === manifestCurrent.id;
      const desiredMode = isCurrent ? 'live' : 'impostor';
      const modeChanged = runtime.mode !== desiredMode;
      runtime.mode = desiredMode;
      layerStates.set(keyLayer, runtime);
      const ready = world?.status === 'ready';
      const displayMode = ready ? desiredMode : 'waiting';

      const cameraFrame = isCurrent ? currentFrame : cellCameraFrame(manifest, world, meters, heading,
        { placementHeight: placement.height(position, cell.i, cell.j) });
      // Allow the current world to override impostor eye height for specific neighbors
      // The override returns a height in the neighbour's scene units; it also receives
      // the current camera's scene height for worlds sharing an authored water level.
      const impostorEyeHeight = !isCurrent && worldCurrent?.instance?.impostorEyeHeight
        ? worldCurrent.instance.impostorEyeHeight(manifest.id, cell.i, cell.j, manifest.groundDatum,
          heightInScene(currentFrame, eyeElevation, 0))
        : null;
      const y = impostorEyeHeight !== null ? impostorEyeHeight : heightInScene(cameraFrame, eyeElevation, 0);
      const pose = { ...cameraFrame.pose, y, pitch, fov: isCurrent ? fovDegrees : impostorFov(fovDegrees) };

      if (splash && isCurrent && world?.warmProgress !== undefined) buildWireframe(world, pose);
      const ordinal = drawsPerWorld.get(world) ?? 0;
      drawsPerWorld.set(world, ordinal + 1);
      const renderScale = renderScaleForCell({ isCurrent, sameWorldAsCurrent, quality,
        fullSizeImpostor: world?.instance?.fullSizeImpostor });
      const coverageScale = renderScale;
      const impostorPose = { x: meters.x, y, z: meters.z, heading, pitch };
      let texture = null, updated = false, drawMs;

      if (ready) {
        const rasterChanged = !world.outputs[ordinal] || !world.drawn || modeChanged
          || runtime.ordinal !== ordinal || runtime.renderScale !== renderScale || runtime.resizeVersion !== resizeVersion;
        const maskMissing = captureAllLayers && (!runtime.coveragePose || !host.coverageMask(world, ordinal));
        const held = world.instance.staticImpostor && runtime.view?.pose;
        const unchanged = held && held.x === pose.x && held.y === pose.y && held.z === pose.z
          && held.heading === pose.heading && held.pitch === pose.pitch && held.fov === pose.fov;
        const shouldDraw = isCurrent || rasterChanged || maskMissing
          || (runtime.view && exceedsViewBounds(runtime, impostorPose))
          || (!unchanged && shouldRefreshImpostor(runtime, impostorPose, now, quality, Math.max(cell.weight, cell.skyWeight ?? 0)));
        // Do not pair a new animated colour raster with an old mask, even when the
        // player stands still. This caused holes in moving hulls at world boundaries.
        const captureCoverage = shouldDraw && captureAllLayers;
        if (shouldDraw) {
          const drawStarted = performance.now();
          texture = host.draw(world, pose, {
            time, dt, weight: cell.weight, qualityTier: quality.name, captureCoverage, isNeighbor: !isCurrent,
            renderScale, coverageScale, coverageRadiusMeters: quality.coverageRadiusMeters ?? 0,
            i: cell.i, j: cell.j,
            playerShadow: isCurrent && !player.state.swimming && Number.isFinite(floor) ? {
              x: cameraFrame.pose.x, z: cameraFrame.pose.z, floor: cameraFrame.datum + floor * cameraFrame.unitsPerMeter,
              clearance: Math.max(0, elevation - floor), unitsPerMeter: cameraFrame.unitsPerMeter,
            } : null,
          }, ordinal);
          drawMs = performance.now() - drawStarted;
          updated = Boolean(texture);
          runtime.ordinal = ordinal;
          runtime.renderScale = renderScale;
          runtime.resizeVersion = resizeVersion;
          if (captureCoverage) {
            runtime.coveragePose = texture && host.coverageMask(world, ordinal) ? pose : null;
            runtime.coverageScale = coverageScale;
          } else if (!captureAllLayers) runtime.coveragePose = null;
          if (updated && !isCurrent) {
            rememberImpostorRefresh(runtime, impostorPose, now);
            runtime.view = impostorView(pose);
          }
          if (tracePerformance) {
            log('debug', `${desiredMode} update ${manifest.id} cell ${cell.i},${cell.j}`
              + ` scale=${renderScale} draw=${drawMs.toFixed(2)}ms`);
          }
        } else {
          texture = world.outputs[ordinal]?.texture ?? null;
        }
      }

      const coverage = texture && captureAllLayers && runtime.coveragePose ? host.coverageMask(world, ordinal) : null;
      const revealProgress = rasterReveal(runtime, { presentable: Boolean(texture && (isCurrent || coverage)), dt: frameMs / 1000 });
      if (splash && isCurrent && texture && revealProgress > 0) revealScene(world);
      if (travelingTo && isCurrent && texture && !reducedMotion.matches) {
        const phase = travel.currentPhase;
        if ((phase === 'dissolve' || phase === 'build') && travelingTo.capturedPhase !== phase) {
          travelingTo.capturedPhase = phase;
          // The live camera and its coverage passes still describe this cell.
          // Reuse the startup wireframe pass once per end of the trip.
          travelOverlay.canvas.width = travelOverlay.canvas.height = 1;
          try { host.captureWireframe(world, travelOverlay.canvas); }
          catch (error) { log('warn', 'Skipping travel wireframe', error); }
        }
      }
      if (tracePerformance && updated && runtime.revealAge === 0) {
        log('debug', `first presentable ${displayMode} ${manifest.id} cell ${cell.i},${cell.j}`
          + ` floor=${cameraFrame.datum} eye=${y.toFixed(3)} coverage=${Boolean(coverage)}`);
      }
      performanceMetrics.recordLayer({
        id: manifest.id, cellKey: `${cell.i},${cell.j}`, mode: displayMode, weight: cell.weight,
        skyWeight: cell.skyWeight ?? 0,
        updated, drawMs, renderScale, coverageScale, coverageMs: world?.lastCoverageMsByOrdinal?.[ordinal] ?? 0,
      });
      return {
        fov: fovDegrees, sourceFov: runtime.view?.pose.fov ?? pose.fov,
        aspect: canvas.width / canvas.height,
        // Even a freshly rendered neighbour has a wider source frustum. Always
        // project through that frustum, with an identity transformation on fresh frames.
        reprojection: !isCurrent && coverage && runtime.view && runtime.coveragePose
          ? runtime.view.toSource(pose) : null,
        texture, coverage, reveal: 1, manifest, ordinal,
        i: cell.i, j: cell.j, weight: cell.weight, opacity: Math.min(cell.weight, revealProgress), mode: displayMode,
        allowExterior: world?.instance?.coverageClip === false && !manifest.plot?.hardClip,
        skyWeight: cell.skyWeight, revealProgress, unitsPerMeter: cameraFrame.unitsPerMeter,
      };
    };

    const slots = drawable.map(drawCell);
    if (splash && worldCurrent?.status === 'failed') revealScene(worldCurrent);
    for (const keyLayer of layerStates.keys()) {
      if (!renderKeys.has(keyLayer)) layerStates.delete(keyLayer);
    }
    host.releaseRenderer();
    const compositorStarted = performance.now();
    const currentCell = { i: position.i, j: position.j };
    compositor.draw(slots, currentCell);
    if (player.state.diveDepth > .4) {
      const { pose, unitsPerMeter } = currentFrame;
      compositor.drawUnderwater(player.state.diveDepth - .4, time, pitch, {
        worldId: manifestCurrent.id, heading: pose.heading,
        x: pose.x / unitsPerMeter, z: pose.z / unitsPerMeter,
        fov: fovDegrees, aspect: canvas.width / canvas.height, quality: quality.name,
        optics: worldCurrent?.instance?.underwaterOptics?.(),
      });
    }
    performanceMetrics.recordCompositor(performance.now() - compositorStarted);

    // Frames spent waiting for the first world are not evidence that the device can recover to a
    // costlier tier: almost no raster work is being done. Withhold them from adaptation entirely.
    if (slots.some(slot => slot.texture)) qualityController.observe(frameMs, now);
    performanceMetrics.recordFrame({ frameMs, cpuMs: performance.now() - frameCpuStarted, renderer });
    performanceHud.update(now);

    if (travel.active) {
      const atDestination = position.i === travelingTo.i && position.j === travelingTo.j;
      const worldReady = atDestination && slots.some(slot => slot.i === position.i && slot.j === position.j
        && slot.texture && slot.revealProgress > 0);
      if (atDestination && worldCurrent?.status === 'failed') {
        travel.cancel();
        finishTravel();
      } else {
        const descriptor = travel.update(frameMs / 1000, worldReady);
        if (!travel.active) finishTravel();
        else travelOverlay.render(descriptor);
      }
    }

    if (minimap.visible && !travel.active && now - lastMapAt >= 1000 / 30) {
      lastMapAt = now;
      snapshots.update(worldCurrent, now, frameMs);
      minimap.render(buildMinimapState(position, heading));
    }
  }
  renderer.setAnimationLoop(frame);
  addEventListener('pagehide', () => writePlayerState(playerStorage, playerStateKey, player.state));

  // For previews, tests and debugging from the console.
  window.farSideOfHeaven = {
    atlas, host, player, renderer, frameInfo, frame, config: CONFIG,
    metrics: performanceMetrics, performanceHud, qualityController,
    minimap, travel, visited,
  };
  document.documentElement.dataset.ready = 'true';
}

start().catch(error => {
  document.getElementById('splash')?.remove();
  log('error', 'failed to start:', error);
  const elementError = document.getElementById('fatal');
  elementError.hidden = false;
  elementError.textContent = `${APP_NAME} could not start: ${error.message}`;
});
