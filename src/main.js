// Colonies host: one renderer, one camera pose, one animation loop for every world.
import * as THREE from '../vendor/three/three.module.js';
import { createAtlas, blendAt, metersInCell } from './atlas.js';
import { createWorldHost, fetchBoundaryMetadata, fetchManifests } from './worlds.js';
import { createCompositor } from './compositor.js';
import { createAssetPrefetchPlan, createStreamingPlan } from './streaming.js';
import { createPlayer, readPlayerState, writePlayerState } from './player.js';
import { createHud } from './hud.js';
import { createPerformanceMetrics } from './metrics.js';
import { createPerformanceHud } from './performance-hud.js';
import { cellCameraFrame, departureAfterMove, followGround, heightInScene, layerOpacity } from './transitions.js';
import {
  createQualityController, layerModeForCell, MAX_RENDER_LAYERS, QUALITY_TIERS,
  qualityTierIndex, rememberImpostorRefresh, coverageScaleForCell, renderScaleForCell, selectRenderLayers,
  shouldRefreshImpostor, TARGET_FPS,
} from './performance.js';

const FOV_DEGREES = 60, PIXEL_RATIO_MAX = 1.5, PIXELS_MAX = 2.4e6, FRAME_SECONDS_MAX = 0.1;
const PLAYER_SAVE_INTERVAL_MS = 100;
const log = (level, ...args) => console[level]('[colonies]', ...args);

async function start() {
  const canvas = document.getElementById('view'), elementHud = document.getElementById('hud');
  const query = new URLSearchParams(location.search);
  const urlWorlds = new URL('../worlds/', import.meta.url);
  const number = (name, fallback) => (query.has(name) && Number.isFinite(Number(query.get(name))) ? Number(query.get(name)) : fallback);
  const tracePerformance = (query.get('trace') ?? '').split(',').includes('perf');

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
  const plan = createStreamingPlan(atlas);
  const assetPrefetchPlan = createAssetPrefetchPlan(atlas);
  const playerStorage = (() => { try { return window.localStorage; } catch { return null; } })();
  const playerStateKey = `colonies:player:v1:${manifests.map(manifest => manifest.id).sort().join(',')}`
    + `:${atlas.matching}:${query.get('seed') ?? ''}:${query.get('start') ?? ''}`;
  const hasExplicitStart = ['start', 'i', 'j', 'u', 'v', 'heading', 'pitch', 'lift'].some(name => query.has(name));
  const savedPlayer = hasExplicitStart ? null : readPlayerState(playerStorage, playerStateKey);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // Colonies performs many renderer.render() calls per composited frame. Automatic reset would
  // leave renderer.info describing only the final pass, so metrics manually bracket whole frames.
  renderer.info.autoReset = false;
  const hud = createHud(elementHud, manifests);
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
    initiallyVisible: query.has('debug') || query.get('metrics') === '1',
    getSnapshot: () => performanceMetrics.snapshot({ host, renderer, quality: qualityController.quality() }),
  });

  const player = createPlayer(canvas, plotAt, {
    position: {
      i: number('i', savedPlayer?.position.i ?? 0), j: number('j', savedPlayer?.position.j ?? 0),
      u: number('u', savedPlayer?.position.u ?? 0), v: number('v', savedPlayer?.position.v ?? 0),
    },
    heading: number('heading', savedPlayer?.heading ?? 0), pitch: number('pitch', savedPlayer?.pitch ?? 0),
    lift: number('lift', savedPlayer?.lift ?? 0),
  });

  let resizeVersion = 0;
  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const pixelRatio = Math.min(devicePixelRatio, PIXEL_RATIO_MAX, Math.sqrt(PIXELS_MAX / (width * height)))
      * number('scale', 1) * qualityController.quality().pixelScale;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    host.resize();
    resizeVersion++;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let previous = performance.now(), time = 0, cellKey = '', lastSavedAt = 0, frameCounter = 0;
  let lastPosition, enteredFrom, renderSlots, visibleIds;
  let groundMeters;
  const layerStates = new Map();  // per-cell impostor/live mode, refresh pose and coverage validity
  const frameInfo = { visible: [], fps: 0 };
  const layerKey = (slot, id) => `${slot.i},${slot.j}:${id}`;

  function frame(now) {
    frameCounter++;
    const frameCpuStarted = performance.now();
    const frameMs = Math.max(0, now - previous);
    performanceMetrics.beginFrame(renderer);
    const dt = Math.min(FRAME_SECONDS_MAX, Math.max(0, (now - previous) / 1000));
    previous = now; time += dt;
    frameInfo.fps += ((dt > 0 ? 1 / dt : 0) - frameInfo.fps) * 0.05;
    const { position, heading, pitch, lift } = player.update(dt);

    if (now - lastSavedAt >= PLAYER_SAVE_INTERVAL_MS) {
      writePlayerState(playerStorage, playerStateKey, player.state);
      lastSavedAt = now;
    }

    // Looking around and animation don't change the residency plan or credits.
    if (!lastPosition || position.i !== lastPosition.i || position.j !== lastPosition.j
      || position.u !== lastPosition.u || position.v !== lastPosition.v) {
      enteredFrom = departureAfterMove(lastPosition, position, enteredFrom);
      lastPosition = { ...position };
      // Boundary plots carry their own per-edge 20% fade bands. Before a crossing the current
      // world remains opaque while the destination arrives; after it the departed world recedes.
      const blend = blendAt(position, plotAt, undefined, enteredFrom, true);
      const visibleSlots = blend.slots.filter(slot => slot.visible);
      if (enteredFrom && !visibleSlots.some(slot => slot.i === enteredFrom.i && slot.j === enteredFrom.j)) {
        enteredFrom = null;
      }
      // Rasterize only the current cell and one contributor; speculative residency can use a third.
      renderSlots = selectRenderLayers(visibleSlots, position, { maxLayers: MAX_RENDER_LAYERS, departedCell: enteredFrom });
      const rasterNeighbor = renderSlots.find(slot => slot.i !== position.i || slot.j !== position.j);
      const ids = plan(position, blend, rasterNeighbor);
      const idsKept = [...new Set(ids)];
      const prefetchIdsKept = [...new Set([...idsKept, ...assetPrefetchPlan(position)])];
      const key = `${idsKept.join(',')}|${prefetchIdsKept.join(',')}`;
      if (key !== cellKey) {
        cellKey = key;
        host.release(idsKept, prefetchIdsKept);
        host.request(idsKept);
        host.prefetch(prefetchIdsKept);
      }
      const visible = visibleSlots
        .map(slot => ({ manifest: atlas.worldAt(slot.i, slot.j), weight: slot.weight }));
      visibleIds = [...new Set(visible.map(slot => slot.manifest.id))];
      if (visible.length !== 1 || frameInfo.visible.length !== 1
        || visible[0].manifest !== frameInfo.visible[0].manifest || frameInfo.visible[0].weight !== 1) {
        frameInfo.visible = visible.filter(slot => slot.weight > 0.02);
        hud.showCredits(frameInfo.visible);
      }
    }
    host.tick(dt, visibleIds);

    const quality = qualityController.quality();
    const renderKeys = new Set(renderSlots.map(slot => layerKey(slot, atlas.worldAt(slot.i, slot.j).id)));
    const captureAllLayers = renderSlots.length > 1;
    const drawsPerWorld = new Map();
    const manifestCurrent = atlas.worldAt(position.i, position.j);
    const worldCurrent = host.worlds.get(manifestCurrent.id);
    const currentFrame = cellCameraFrame(manifestCurrent, worldCurrent,
      metersInCell(position, position.i, position.j, plotAt), heading);
    if (worldCurrent?.status === 'ready') groundMeters = followGround(groundMeters, currentFrame, worldCurrent.instance, dt);
    const eyeGround = groundMeters ?? 0;

    const drawCell = cell => {
      const manifest = atlas.worldAt(cell.i, cell.j), world = host.worlds.get(manifest.id);
      const meters = metersInCell(position, cell.i, cell.j, plotAt);
      const keyLayer = layerKey(cell, manifest.id);
      const runtime = layerStates.get(keyLayer) ?? {};
      const isCurrent = cell.i === position.i && cell.j === position.j;
      const sameWorldAsCurrent = !isCurrent && manifest.id === manifestCurrent.id;
      const desiredMode = layerModeForCell({
        isCurrent,
        sameWorldAsCurrent,
        previousMode: runtime.mode,
        weight: cell.weight,
        quality,
      });
      const modeChanged = runtime.mode !== desiredMode;
      runtime.mode = desiredMode;
      layerStates.set(keyLayer, runtime);
      const ready = world?.status === 'ready';
      const displayMode = ready ? desiredMode : 'waiting';

      const cameraFrame = isCurrent ? currentFrame : cellCameraFrame(manifest, world, meters, heading);
      const y = heightInScene(cameraFrame, eyeGround, lift);
      const pose = { ...cameraFrame.pose, y, pitch, fov: FOV_DEGREES };

      const ordinal = drawsPerWorld.get(world) ?? 0;
      drawsPerWorld.set(world, ordinal + 1);
      const renderScale = renderScaleForCell({
        isCurrent, sameWorldAsCurrent, mode: desiredMode, weight: cell.weight, quality,
      });
      const coverageScale = coverageScaleForCell({
        isCurrent, mode: desiredMode, weight: cell.weight, quality,
      });
      const impostorPose = { x: meters.x, y: eyeGround + lift, z: meters.z, heading, pitch };
      let texture = null, updated = false, drawMs;

      if (ready) {
        const rasterChanged = !world.outputs[ordinal] || !world.drawn || modeChanged
          || runtime.ordinal !== ordinal || runtime.renderScale !== renderScale || runtime.resizeVersion !== resizeVersion;
        const coverageInterval = Math.max(1, quality.coverageInterval ?? 1);
        const coveragePhase = Math.abs(cell.i * 31 + cell.j * 17 + ordinal) % coverageInterval;
        const maskMissing = captureAllLayers && (!runtime.coveragePose || !host.coverageMask(world, ordinal));
        let shouldDraw;
        if (desiredMode === 'live') {
          const liveInterval = Math.max(1, (isCurrent ? quality.currentLiveInterval : quality.neighborLiveInterval) ?? 1);
          const livePhase = Math.abs(cell.i * 13 + cell.j * 7 + ordinal) % liveInterval;
          shouldDraw = rasterChanged || maskMissing || frameCounter % liveInterval === livePhase;
        } else {
          shouldDraw = rasterChanged || maskMissing
            || shouldRefreshImpostor(runtime, impostorPose, now, quality, cell.weight);
        }
        // Cadence can stagger animation-only updates, but never reuse a mask from another view.
        const captureCoverage = shouldDraw && captureAllLayers && (rasterChanged || maskMissing
          || runtime.coverageScale !== coverageScale || frameCounter % coverageInterval === coveragePhase
          || desiredMode === 'impostor' || Object.keys(pose).some(key => pose[key] !== runtime.coveragePose[key]));
        if (shouldDraw) {
          const drawStarted = performance.now();
          texture = host.draw(world, pose, {
            time, dt, weight: cell.weight, qualityTier: quality.name, captureCoverage,
            renderScale, coverageScale, coverageRadiusMeters: quality.coverageRadiusMeters,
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
          if (updated && desiredMode === 'impostor') rememberImpostorRefresh(runtime, impostorPose, now);
          if (tracePerformance) {
            log('debug', `${desiredMode} update ${manifest.id} cell ${cell.i},${cell.j}`
              + ` scale=${renderScale} draw=${drawMs.toFixed(2)}ms`);
          }
        } else {
          texture = world.outputs[ordinal]?.texture ?? null;
        }
      }

      const coverage = texture && captureAllLayers && runtime.coveragePose ? host.coverageMask(world, ordinal) : null;
      const opacity = layerOpacity(runtime, {
        presentable: Boolean(texture && (isCurrent || coverage)), isCurrent, weight: cell.weight, dt,
      });
      if (tracePerformance && updated && runtime.revealAge === 0) {
        log('debug', `first presentable ${displayMode} ${manifest.id} cell ${cell.i},${cell.j}`
          + ` floor=${cameraFrame.datum} eye=${y.toFixed(3)} coverage=${Boolean(coverage)}`);
      }
      performanceMetrics.recordLayer({
        id: manifest.id, cellKey: `${cell.i},${cell.j}`, mode: displayMode, weight: cell.weight,
        updated, drawMs, renderScale, coverageScale, coverageMs: world?.lastCoverageMsByOrdinal?.[ordinal] ?? 0,
      });
      return {
        texture, coverage, reveal: 1, manifest, ordinal,
        i: cell.i, j: cell.j, weight: cell.weight, opacity, mode: displayMode,
      };
    };

    const slots = renderSlots.map(drawCell);
    for (const keyLayer of layerStates.keys()) {
      if (!renderKeys.has(keyLayer)) layerStates.delete(keyLayer);
    }
    host.releaseRenderer();
    const compositorStarted = performance.now();
    const currentCell = { i: position.i, j: position.j };
    const departedVisible = enteredFrom && slots.some(slot => slot.i === enteredFrom.i && slot.j === enteredFrom.j && slot.weight > 0);
    compositor.draw(slots, currentCell, departedVisible ? enteredFrom : currentCell);
    performanceMetrics.recordCompositor(performance.now() - compositorStarted);

    // Frames spent waiting for the first world are not evidence that the device can recover to a
    // costlier tier: almost no raster work is being done. Withhold them from adaptation entirely.
    if (slots.some(slot => slot.texture)) qualityController.observe(frameMs, now);
    performanceMetrics.recordFrame({ frameMs, cpuMs: performance.now() - frameCpuStarted, renderer });
    performanceHud.update(now);
  }
  renderer.setAnimationLoop(frame);
  addEventListener('pagehide', () => writePlayerState(playerStorage, playerStateKey, player.state));

  // For previews, tests and debugging from the console.
  window.colonies = {
    atlas, host, player, renderer, frameInfo, frame,
    metrics: performanceMetrics, performanceHud, qualityController,
  };
  document.documentElement.dataset.ready = 'true';
}

start().catch(error => {
  log('error', 'failed to start:', error);
  const elementError = document.getElementById('fatal');
  elementError.hidden = false;
  elementError.textContent = `Colonies could not start: ${error.message}`;
});
