import {
  CONFIG,
  TUNING_DEFAULTS,
  applyTuningConfig,
  createTuningConfig,
  deepClone,
  diffTuningConfigs,
  validateTuningConfig,
} from '../src/config.js';
import { syncQualityTiers } from '../src/performance.js';
import { fetchBoundaryMetadata, fetchManifests } from '../src/worlds.js';
import {
  SEAM_LABELS,
  buildPairSpecs,
  createWorkbenchRunner,
  stepPairPosition,
} from './pairs-engine.js';
import { TIER_FIELD_SPECS, TUNING_FIELDS, TUNING_SECTIONS } from './tuning-schema.js';

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const getAt = (obj, path) => path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
const setAt = (obj, path, value) => {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
  cur[parts.at(-1)] = value;
};

const rgbToHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
const hexToRgb = hex => {
  const clean = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!clean) return [0.65, 0.69, 0.74];
  return [0, 2, 4].map(i => Number((parseInt(clean.slice(i, i + 2), 16) / 255).toFixed(3)));
};

const formatBytes = bytes => {
  if (!Number.isFinite(bytes)) return 'n/a';
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}MB`;
  return `${Math.max(0, Math.round(bytes / 1024))}KB`;
};

const valuesEqual = (a, b) => {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, idx) => Object.is(v, b[idx]));
  }
  return Object.is(a, b);
};

async function apiJson(url, options) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.problems = data.problems;
    throw err;
  }
  return data;
}

const NAV_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyE', 'KeyQ', 'Space', 'ShiftLeft', 'ShiftRight',
]);

async function startWorkbench() {
  const query = new URLSearchParams(location.search);
  const urlWorlds = new URL(`${import.meta.env.BASE_URL}worlds/`, location.origin);
  const registered = await fetchManifests(urlWorlds);
  const manifests = await fetchBoundaryMetadata(urlWorlds, registered);
  if (!manifests.length) throw new Error('No valid worlds registered in worlds/registry.json');

  const idsAll = manifests.map(m => m.id);
  const manifestsById = new Map(manifests.map(m => [m.id, m]));
  const defaultCurrent = manifests.some(m => m.id === query.get('current')) ? query.get('current') : idsAll[0];
  const queryNeighbors = query.get('neighbors')?.split(',').filter(id => idsAll.includes(id));

  const state = {
    config: createTuningConfig(CONFIG),
    saved: createTuningConfig(TUNING_DEFAULTS),
    committed: null,
    git: { available: false, tracked: false, inHead: false, dirty: false, headCommit: null, diff: '' },
    diskUndoDepth: 0,
    diskRedoDepth: 0,
    uiUndo: [],
    uiRedo: [],
    grid: {
      mode: ['one-to-many', 'many-to-one', 'matrix', 'custom'].includes(query.get('mode')) ? query.get('mode') : 'one-to-many',
      currentIds: [defaultCurrent],
      neighborIds: queryNeighbors?.length ? queryNeighbors : idsAll.slice(0, 4),
      customPairs: [{ currentId: idsAll[0], neighborId: idsAll[1] ?? idsAll[0], seamSide: 'east' }],
      includeSelfPairs: false,
      columns: 'auto',
      tileWidth: 384,
      tileHeight: 216,
      residentCap: 3,
      fpsCap: 30,
      qualityTier: ['critical', 'low', 'balanced', 'high'].includes(query.get('tier')) ? query.get('tier') : 'critical',
      captureCoverage: true,
      worldTimeSeconds: 1.0,
      animateClock: true,
      useImpostorCache: true,
      autoCycleOverflow: true,
      activeTierEdit: 'critical',
    },
    pairOptions: {
      positionMode: 'metric-seam',
      seamSide: query.get('seam') || 'east',
      seamOffsetMeters: Number.isFinite(Number(query.get('offset'))) ? Number(query.get('offset')) : -8,
      transverseNorm: 0,
      lookAtSeam: true,
      respectOpenings: false,
      impostorMode: 'impostor',
      reprojectionDriftMeters: 0,
      portalMode: 'auto',
      portalElapsedMs: 260,
      skyElapsedMs: 0,
      manualWeights: { currentWeight: 1, neighborWeight: 0.75, neighborSkyWeight: 0, neighborReveal: 1 },
    },
    selectedKey: null,
    tileStatus: new Map(),
  };

  try {
    const serverState = await apiJson('/__dev/tuning/state');
    ingestServerState(serverState, { syncWorkingConfig: true });
  } catch {
    // Static fallback if dev server endpoints aren't active.
  }

  applyTuningConfig(state.config, CONFIG);
  syncQualityTiers(CONFIG.performance);

  const elementGrid = document.getElementById('pair-grid');
  const elementSections = document.getElementById('sidebar-sections');
  const elementStatusUnsaved = document.getElementById('status-unsaved');
  const elementStatusGit = document.getElementById('status-git');
  const elementMessage = document.getElementById('persist-message');
  const elementDiffDialog = document.getElementById('diff-dialog');
  const elementDiffContent = document.getElementById('diff-content');
  const pauseBtn = document.getElementById('btn-pause');

  const tileCanvases = new Map();
  const tileOverlays = new Map();
  const tileFooters = new Map();
  const tileCards = new Map();
  const visibleKeys = new Set();

  const runner = createWorkbenchRunner({
    manifests,
    urlWorlds,
    config: CONFIG,
    onTileUpdate: (key, info) => {
      const prev = state.tileStatus.get(key) ?? {};
      const next = { ...prev, ...info };
      state.tileStatus.set(key, next);
      updateTileDom(key, next);
    },
    onTelemetry: telemetry => updateTelemetryDom(telemetry),
  });
  runner.applyResolution(state.grid.tileWidth, state.grid.tileHeight, state.grid.qualityTier);
  runner.setResidentCap(state.grid.residentCap);
  runner.setFpsCap(state.grid.fpsCap);
  runner.setWorldTime(state.grid.worldTimeSeconds);
  runner.setPairOptionsGetter(() => ({
    ...state.pairOptions,
    captureCoverage: state.grid.captureCoverage,
    animateClock: state.grid.animateClock,
    useImpostorCache: state.grid.useImpostorCache,
    autoCycleOverflow: state.grid.autoCycleOverflow,
  }));
  runner.setTileCanvasGetter(key => tileCanvases.get(key));

  const visibilityObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const key = entry.target.dataset.key;
        if (!key) continue;
        if (entry.isIntersecting) {
          if (!visibleKeys.has(key)) { visibleKeys.add(key); changed = true; }
        } else if (visibleKeys.delete(key)) {
          changed = true;
        }
      }
      if (changed) runner.setVisibleKeys(visibleKeys);
    }, { root: document.querySelector('.wb-grid-wrap'), threshold: 0.05 })
    : null;

  function setStatusMessage(text, isError = false) {
    elementMessage.textContent = text;
    elementMessage.classList.toggle('is-error', isError);
  }

  function ingestServerState(serverState, { syncWorkingConfig = false } = {}) {
    if (!serverState) return;
    if (serverState.saved) state.saved = createTuningConfig(serverState.saved);
    state.committed = serverState.committed ? createTuningConfig(serverState.committed) : null;
    state.git = serverState.git ?? state.git;
    state.diskUndoDepth = serverState.undoDepth ?? 0;
    state.diskRedoDepth = serverState.redoDepth ?? 0;
    if (syncWorkingConfig && serverState.saved) {
      state.config = createTuningConfig(serverState.saved);
      applyTuningConfig(state.config, CONFIG);
      syncQualityTiers(CONFIG.performance);
    }
  }

  function currentPairs() {
    return buildPairSpecs({
      mode: state.grid.mode,
      manifests,
      currentIds: state.grid.currentIds,
      neighborIds: state.grid.neighborIds,
      customPairs: state.grid.customPairs,
      seamSide: state.pairOptions.seamSide,
      includeSelfPairs: state.grid.includeSelfPairs,
    });
  }

  function updateTelemetryDom(telemetry) {
    const snap = telemetry?.snapshot;
    const residentIds = telemetry?.residentIds ?? [];
    const setT = (key, text) => {
      const el = document.querySelector(`[data-t="${key}"]`);
      if (el && el.textContent !== text) el.textContent = text;
    };
    setT('resident', `${residentIds.length}/${state.grid.residentCap}`);
    if (snap) {
      setT('targets', `${snap.memory.renderTargetCount} · ${formatBytes(snap.memory.renderTargetBytes)}`);
      setT('raster', `${snap.render.calls} / ${snap.render.triangles.toLocaleString()}`);
      setT('heap', formatBytes(snap.memory.jsHeapBytes));
    }
    setT('sweep', telemetry?.cycling ?? (runner.isPaused() ? 'paused' : 'live'));
  }

  function updateTileDom(key, info) {
    const overlay = tileOverlays.get(key);
    const footer = tileFooters.get(key);
    if (overlay) {
      overlay.dataset.state = info.status ?? 'idle';
      overlay.textContent = info.status === 'loading'
        ? `Loading ${info.progress ?? ''}…`
        : info.status === 'failed'
          ? `Failed: ${info.error ?? 'error'}`
          : 'Waiting for render slot…';
    }
    if (footer) {
      const w = Number.isFinite(info.weight) ? info.weight.toFixed(2) : '—';
      const sky = Number.isFinite(info.skyWeight) && info.skyWeight > 0 ? ` sky=${info.skyWeight.toFixed(2)}` : '';
      const d = Number.isFinite(info.distanceToSeamMeters) ? `${info.distanceToSeamMeters.toFixed(1)}m` : '—';
      const ms = Number.isFinite(info.drawMs) ? `${info.drawMs.toFixed(1)}ms` : '—';
      const seamTag = info.seamOpen === false ? 'closed' : 'open';
      const nextText = `w=${w}${sky} · ${d} · ${seamTag}`;
      if (footer.firstChild.textContent !== nextText) footer.firstChild.textContent = nextText;
      if (footer.lastChild.textContent !== ms) footer.lastChild.textContent = ms;
    }
  }

  function selectPair(key, { focusTile = false } = {}) {
    state.selectedKey = key;
    runner.setSelectedKey(key);
    for (const [k, card] of tileCards) card.classList.toggle('is-selected', k === key);
    if (focusTile) {
      tileCards.get(key)?.focus({ preventScroll: true });
    }
  }

  function renderPairGrid() {
    visibilityObserver?.disconnect();
    visibleKeys.clear();
    const pairs = currentPairs();
    const cols = state.grid.columns === 'auto' ? 'auto-fill' : String(state.grid.columns);
    elementGrid.style.setProperty('--grid-cols', cols);
    const tileMin = Math.max(320, Math.round(state.grid.tileWidth * 0.9));
    elementGrid.style.setProperty('--tile-min', `${tileMin}px`);
    elementGrid.style.setProperty('--tile-aspect', `${state.grid.tileWidth} / ${state.grid.tileHeight}`);

    elementGrid.replaceChildren();
    tileCanvases.clear();
    tileOverlays.clear();
    tileFooters.clear();
    tileCards.clear();

    if (!pairs.length) {
      runner.setPairs([]);
      const empty = document.createElement('p');
      empty.className = 'wb-muted';
      empty.textContent = 'Select at least one Current and one Neighbor world in the sidebar to populate the grid.';
      elementGrid.append(empty);
      return;
    }

    if (!state.selectedKey || !pairs.some(p => p.key === state.selectedKey)) {
      state.selectedKey = pairs[0].key;
    }

    for (const pair of pairs) {
      const card = document.createElement('article');
      card.className = `wb-tile${pair.key === state.selectedKey ? ' is-selected' : ''}`;
      card.dataset.key = pair.key;
      card.tabIndex = 0;

      const head = document.createElement('div');
      head.className = 'wb-tile-head';
      head.innerHTML = `<span class="wb-tile-title">${escapeHtml(pair.currentId)} → ${escapeHtml(pair.neighborId)}</span>`
        + `<span class="wb-tile-badges"><span class="wb-tile-focus">FOCUSED · WASD + Drag</span>`
        + `<span class="wb-tile-seam">${SEAM_LABELS[pair.seamSide] ?? pair.seamSide}</span></span>`;

      const stage = document.createElement('div');
      stage.className = 'wb-tile-stage';
      const canvas = document.createElement('canvas');
      canvas.className = 'wb-tile-canvas';
      canvas.width = state.grid.tileWidth;
      canvas.height = state.grid.tileHeight;
      const overlay = document.createElement('div');
      overlay.className = 'wb-tile-overlay';
      overlay.dataset.state = state.tileStatus.get(pair.key)?.status ?? 'idle';

      const foot = document.createElement('div');
      foot.className = 'wb-tile-foot';
      foot.append(document.createElement('span'), document.createElement('span'));

      stage.append(canvas, overlay);
      card.append(head, stage, foot);

      // Click/drag directly on any grid item to focus it and look around.
      let dragActive = false;
      let lastX = 0;
      let lastY = 0;
      canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        selectPair(pair.key, { focusTile: true });
        runner.notifyUserInteraction();
        dragActive = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener('pointermove', e => {
        if (!dragActive) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (!dx && !dy) return;
        runner.notifyUserInteraction();
        pushUiUndo(true);
        const sens = (state.config.position.mouseSensitivity ?? 0.0022) * 2;
        state.config.position.heading -= dx * sens;
        const limit = state.config.position.pitchLimit ?? 1.45;
        state.config.position.pitch = Math.max(-limit, Math.min(limit, state.config.position.pitch - dy * sens));
        applyLiveConfigChange({ markBgDirty: false });
      });
      const endDrag = () => { dragActive = false; };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);

      card.addEventListener('click', () => {
        selectPair(pair.key, { focusTile: true });
        runner.notifyUserInteraction();
      });

      elementGrid.append(card);
      tileCanvases.set(pair.key, canvas);
      tileOverlays.set(pair.key, overlay);
      tileFooters.set(pair.key, foot);
      tileCards.set(pair.key, card);
      if (!visibilityObserver) visibleKeys.add(pair.key);
      visibilityObserver?.observe(card);
      updateTileDom(pair.key, state.tileStatus.get(pair.key) ?? { status: 'idle' });
    }

    runner.setSelectedKey(state.selectedKey);
    runner.setPairs(pairs);
    if (!visibilityObserver) runner.setVisibleKeys(visibleKeys);
    runner.start();
  }

  // --- Focused Tile Keyboard Navigation (WASD / Arrows / E / Q / Space / Shift) ---
  const keysHeld = new Set();
  let navRaf = null;
  let lastNavAt = 0;

  function isEditableTarget(target) {
    return Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
  }

  function hasGridNavFocus() {
    const active = document.activeElement;
    if (!active) return false;
    if (isEditableTarget(active)) return false;
    return elementGrid.contains(active) || active === document.body;
  }

  function stepFocusedNavigation(now) {
    if (!keysHeld.size || !hasGridNavFocus()) {
      navRaf = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNavAt) / 1000));
    lastNavAt = now;

    const pressed = (...codes) => Number(codes.some(code => keysHeld.has(code)));
    const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown');
    const strafe = pressed('KeyD') - pressed('KeyA');
    const yawDelta = (pressed('ArrowLeft') - pressed('ArrowRight')) * dt * (state.config.position.arrowTurnSpeed ?? 1.5);
    const liftDelta = (pressed('KeyE', 'Space') - pressed('KeyQ'))
      * (state.config.position.liftSpeed ?? 3)
      * (pressed('ShiftLeft', 'ShiftRight') ? (state.config.position.sprintFactor ?? 4) : 1)
      * dt;

    const pair = currentPairs().find(p => p.key === state.selectedKey);
    if (pair && (forward || strafe || yawDelta || liftDelta)) {
      runner.notifyUserInteraction();
      pushUiUndo(true);
      if (yawDelta) state.config.position.heading += yawDelta;
      if (liftDelta) {
        const minLift = state.config.position.liftMin ?? -0.9;
        state.config.position.lift = Math.max(minLift, state.config.position.lift + liftDelta);
      }
      if (forward || strafe) {
        const currentManifest = manifestsById.get(pair.currentId);
        const neighborManifest = manifestsById.get(pair.neighborId);
        if (currentManifest && neighborManifest) {
          const moved = stepPairPosition({
            currentManifest,
            neighborManifest,
            di: pair.di,
            dj: pair.dj,
            positionMode: state.pairOptions.positionMode,
            seamOffsetMeters: state.pairOptions.seamOffsetMeters,
            transverseNorm: state.pairOptions.transverseNorm,
            normalizedPosition: state.config.position,
            heading: state.config.position.heading,
            lookAtSeam: state.pairOptions.lookAtSeam,
            forward,
            strafe,
            dt,
            walkSpeed: state.config.position.walkSpeed ?? 3,
            sprintFactor: state.config.position.sprintFactor ?? 4,
            sprinting: pressed('ShiftLeft', 'ShiftRight') > 0,
            respectOpenings: state.pairOptions.respectOpenings,
          });
          state.pairOptions.seamOffsetMeters = moved.seamOffsetMeters;
          state.pairOptions.transverseNorm = moved.transverseNorm;
          state.config.position.i = moved.position.i;
          state.config.position.j = moved.position.j;
          state.config.position.u = Number(moved.position.u.toFixed(4));
          state.config.position.v = Number(moved.position.v.toFixed(4));
          syncSimUi();
        }
      }
      applyLiveConfigChange({ markBgDirty: false });
    }
    navRaf = requestAnimationFrame(stepFocusedNavigation);
  }

  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') && document.activeElement.type !== 'range') return;
      event.preventDefault();
      if (event.shiftKey) redoUi();
      else undoUi();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || !NAV_KEYS.has(event.code)) return;
    if (!hasGridNavFocus()) return;
    event.preventDefault();
    keysHeld.add(event.code);
    if (navRaf == null) {
      lastNavAt = performance.now();
      navRaf = requestAnimationFrame(stepFocusedNavigation);
    }
  });
  document.addEventListener('keyup', event => keysHeld.delete(event.code));
  window.addEventListener('blur', () => keysHeld.clear());

  function applyLiveConfigChange({ markBgDirty = true } = {}) {
    applyTuningConfig(state.config, CONFIG);
    syncQualityTiers(CONFIG.performance);
    runner.host.reconfigureCoverage?.();
    runner.compositor.configure(CONFIG.compositor);
    if (markBgDirty) runner.markDirty();
    updatePersistenceUi();
    syncSidebarInputs();
  }

  let lastUndoPushAt = 0;
  function pushUiUndo(coalesce = false) {
    const now = performance.now();
    const serialized = JSON.stringify(state.config);
    if (coalesce && now - lastUndoPushAt < 350 && state.uiUndo.length) return;
    if (state.uiUndo.at(-1) === serialized) return;
    lastUndoPushAt = now;
    state.uiUndo.push(serialized);
    if (state.uiUndo.length > 80) state.uiUndo.shift();
    state.uiRedo.length = 0;
    updatePersistenceUi();
  }

  function undoUi() {
    if (!state.uiUndo.length) return;
    state.uiRedo.push(JSON.stringify(state.config));
    state.config = createTuningConfig(JSON.parse(state.uiUndo.pop()));
    applyLiveConfigChange();
    setStatusMessage('Undid UI change.');
  }

  function redoUi() {
    if (!state.uiRedo.length) return;
    state.uiUndo.push(JSON.stringify(state.config));
    state.config = createTuningConfig(JSON.parse(state.uiRedo.pop()));
    applyLiveConfigChange();
    setStatusMessage('Redid UI change.');
  }

  function updatePersistenceUi() {
    const unsavedDiffs = diffTuningConfigs(state.saved, state.config);
    elementStatusUnsaved.textContent = unsavedDiffs.length ? `Modified (${unsavedDiffs.length})` : 'Clean vs Saved';
    elementStatusUnsaved.className = `wb-pill ${unsavedDiffs.length ? 'is-warn' : 'is-ok'}`;

    if (!state.git.available) {
      elementStatusGit.textContent = 'Git unavailable';
      elementStatusGit.className = 'wb-pill';
    } else if (!state.git.inHead) {
      elementStatusGit.textContent = `Untracked in HEAD${state.git.headCommit ? ` (${state.git.headCommit})` : ''}`;
      elementStatusGit.className = 'wb-pill is-warn';
    } else {
      const committedDiffs = diffTuningConfigs(state.committed, state.saved);
      elementStatusGit.textContent = `HEAD ${state.git.headCommit} · ${committedDiffs.length ? `${committedDiffs.length} saved diff` : 'Clean'}`;
      elementStatusGit.className = `wb-pill ${committedDiffs.length ? 'is-head' : 'is-ok'}`;
    }

    document.getElementById('btn-undo').disabled = !state.uiUndo.length;
    document.getElementById('btn-redo').disabled = !state.uiRedo.length;
    document.getElementById('btn-undo-save').disabled = !state.diskUndoDepth;
    document.getElementById('btn-redo-save').disabled = !state.diskRedoDepth;
    document.getElementById('btn-reset-committed').disabled = !state.git.inHead;

    for (const row of elementSections.querySelectorAll('[data-path]')) {
      const path = row.dataset.path;
      const curVal = getAt(state.config, path);
      const savedVal = getAt(state.saved, path);
      const headVal = state.committed ? getAt(state.committed, path) : undefined;
      row.querySelector('.wb-dot-saved')?.toggleAttribute('hidden', valuesEqual(curVal, savedVal));
      row.querySelector('.wb-dot-head')?.toggleAttribute('hidden', !state.committed || valuesEqual(curVal, headVal));
    }
  }

  function syncSidebarInputs() {
    for (const row of elementSections.querySelectorAll('[data-path]')) {
      const path = row.dataset.path;
      const val = getAt(state.config, path);
      const range = row.querySelector('input[type="range"]');
      const num = row.querySelector('input[type="number"]');
      const check = row.querySelector('input[type="checkbox"]');
      const sel = row.querySelector('select');
      const color = row.querySelector('input[type="color"]');
      if (range && document.activeElement !== range) range.value = String(val);
      if (num && document.activeElement !== num) num.value = String(val);
      if (check) check.checked = Boolean(val);
      if (sel && document.activeElement !== sel) sel.value = String(val);
      if (color && Array.isArray(val)) {
        if (document.activeElement !== color) color.value = rgbToHex(val);
        const rgbInputs = row.querySelectorAll('input[data-channel]');
        rgbInputs.forEach(input => {
          if (document.activeElement !== input) input.value = String(val[Number(input.dataset.channel)]);
        });
      }
    }
  }

  let syncSimUi = () => {};

  function buildSidebar() {
    elementSections.replaceChildren();

    // --- Section 0: Grid & Pair Selection ---
    const gridSection = makeSection('grid-setup', 'Grid & Pair Selection', true);
    const gridBody = gridSection.querySelector('.wb-section-body');
    gridBody.innerHTML = `
      <div class="wb-quick-row">
        <button type="button" class="wb-btn wb-btn-sm" data-preset="light" title="Two pairs, both directions, using the two lightest worlds.">Light Pair</button>
        <button type="button" class="wb-btn wb-btn-sm" data-preset="all-neighbors" title="One current world against every neighbor world.">1 × All 9</button>
        <button type="button" class="wb-btn wb-btn-sm" data-preset="matrix-3" title="Three worlds crossed with themselves: nine tiles.">3×3 Matrix</button>
        <button type="button" class="wb-btn wb-btn-sm" data-preset="matrix-all" title="Every world against every world: 81 tiles. Heavy.">All 81 Pairs</button>
        <button type="button" class="wb-btn wb-btn-sm" data-preset="seijaku" title="Seijaku against every other world, approached from its south gate.">Seijaku Gates</button>
      </div>
      <div class="wb-inline-2">
        <label title="Which pairings become tiles: one current against every neighbor, every current against one neighbor, a full matrix, or a hand-picked list.">Layout Mode
          <select id="ctrl-grid-mode" class="wb-select">
            <option value="one-to-many">1 Current × Neighbors</option>
            <option value="many-to-one">Currents × 1 Neighbor</option>
            <option value="matrix">Matrix (Curr × Neigh)</option>
            <option value="custom">Custom Pairs</option>
          </select>
        </label>
        <label title="Forces one quality tier on every tile instead of letting the adaptive controller choose per frame.">Quality Tier
          <select id="ctrl-quality-tier" class="wb-select">
            <option value="critical">critical</option>
            <option value="low">low</option>
            <option value="balanced">balanced</option>
            <option value="high">high</option>
          </select>
        </label>
      </div>
      <div class="wb-inline-2">
        <label title="How many tiles fit across the grid before it wraps to a new row.">Columns
          <select id="ctrl-grid-cols" class="wb-select">
            <option value="auto">Auto</option>
            <option value="1">1</option><option value="2">2</option>
            <option value="3">3</option><option value="4">4</option>
            <option value="5">5</option><option value="6">6</option>
            <option value="9">9</option>
          </select>
        </label>
        <label title="Pixel size each pair is rendered at; smaller tiles fit more pairs on screen and cost less GPU.">Render Resolution
          <select id="ctrl-tile-size" class="wb-select">
            <option value="240x135">240×135</option>
            <option value="320x180">320×180</option>
            <option value="384x216">384×216</option>
            <option value="480x270">480×270</option>
            <option value="640x360">640×360</option>
          </select>
        </label>
      </div>
      <div class="wb-inline-3">
        <label title="How many worlds may stay loaded in GPU memory while you sweep pairs.">Resident Cap
          <input id="ctrl-resident-cap" class="wb-input" type="number" min="1" max="9" step="1">
        </label>
        <label title="Upper limit on how often the tiles re-render, in frames per second.">FPS Cap
          <input id="ctrl-fps-cap" class="wb-input" type="number" min="1" max="60" step="1">
        </label>
        <label title="World time in seconds fed to every loaded world; drives animated skies and cycles.">Clock (s)
          <input id="ctrl-world-time" class="wb-input" type="number" min="0" max="600" step="0.25">
        </label>
      </div>
      <div class="wb-quick-row">
        <label class="wb-chip" title="Also build tiles where the current and neighbor world are the same."><input id="ctrl-include-self" type="checkbox"> Include A→A</label>
        <label class="wb-chip" title="Capture coverage masks next to the color image, so seam masking can be inspected."><input id="ctrl-capture-cov" type="checkbox"> Coverage Masks</label>
        <label class="wb-chip" title="Advance world time on its own while you watch."><input id="ctrl-animate-clock" type="checkbox"> Animate Clock</label>
        <label class="wb-chip" title="Reuse cached impostor snapshots instead of re-rendering neighbors every frame."><input id="ctrl-impostor-cache" type="checkbox"> Impostor Cache</label>
        <label class="wb-chip" title="Cycle pairs that do not fit on screen into the visible tiles."><input id="ctrl-auto-cycle" type="checkbox"> Auto-Cycle Overflow</label>
      </div>
      <div class="wb-subhead"><span>Current World(s)</span><span class="wb-quick-row"><button type="button" class="wb-btn wb-btn-sm" data-sel="curr-all" title="Select every world as a current world.">All</button><button type="button" class="wb-btn wb-btn-sm" data-sel="curr-first" title="Keep only the first world as the current world.">First</button></span></div>
      <div id="chips-current" class="wb-world-chips" title="Worlds rendered in their own live camera; the left side of each pair."></div>
      <div class="wb-subhead"><span>Neighbor World(s)</span><span class="wb-quick-row"><button type="button" class="wb-btn wb-btn-sm" data-sel="neigh-all" title="Select every world as a neighbor.">All</button><button type="button" class="wb-btn wb-btn-sm" data-sel="neigh-none" title="Clear the neighbor list, leaving no pairs.">None</button></span></div>
      <div id="chips-neighbor" class="wb-world-chips" title="Worlds shown beyond the seam; the right side of each pair."></div>
      <div id="custom-pairs-wrap" hidden>
        <div class="wb-subhead"><span>Custom Pairs</span><button type="button" class="wb-btn wb-btn-sm" id="btn-add-custom" title="Add a hand-picked current world, neighbor world and seam side.">+ Pair</button></div>
        <div id="custom-pairs-list" class="wb-section-body"></div>
      </div>
    `;
    elementSections.append(gridSection);
    wireGridControls(gridBody);

    // --- Section 1: Seam & Portal Simulation ---
    const simSection = makeSection('seam-sim', 'Seam & Portal Simulation', true);
    const simBody = simSection.querySelector('.wb-section-body');
    simBody.innerHTML = `
      <div class="wb-inline-2">
        <label title="How the test position is expressed: a distance from the seam in meters, or raw cell coordinates.">Position Mode
          <select id="sim-pos-mode" class="wb-select">
            <option value="metric-seam">Metric Seam Offset (m)</option>
            <option value="normalized">Normalized (i, j, u, v)</option>
          </select>
        </label>
        <label title="Which side of the current world the neighbor is placed on.">Seam Side
          <select id="sim-seam-side" class="wb-select">
            <option value="east">East (+1, 0)</option>
            <option value="west">West (-1, 0)</option>
            <option value="north">North (0, -1)</option>
            <option value="south">South (0, +1)</option>
            <option value="ne">NE (+1, -1)</option>
            <option value="nw">NW (-1, -1)</option>
            <option value="se">SE (+1, +1)</option>
            <option value="sw">SW (-1, +1)</option>
          </select>
        </label>
      </div>
      <div id="sim-metric-controls">
        <div class="wb-subhead"><span>Seam Offset (m) · negative=before, positive=crossed</span><span id="sim-offset-val"></span></div>
        <input id="sim-offset" type="range" min="-80" max="80" step="0.5" style="width:100%" title="Distance from the seam in meters: negative is still short of it, positive is past it.">
        <div class="wb-subhead"><span>Transverse Along Edge (-1..+1)</span><span id="sim-transverse-val"></span></div>
        <input id="sim-transverse" type="range" min="-1" max="1" step="0.02" style="width:100%" title="Where along the seam you stand, from one end of the edge (-1) to the other (+1).">
      </div>
      <div class="wb-inline-2">
        <label title="Whether the neighbor is a cheap static snapshot or a fully live render, or both live.">Impostor Mode
          <select id="sim-impostor-mode" class="wb-select">
            <option value="impostor">Current Live + Impostor</option>
            <option value="live-both">Both Full Live</option>
          </select>
        </label>
        <label title="How the blend is driven: the real transition clock, or manual weight sliders.">Portal Eval
          <select id="sim-portal-mode" class="wb-select">
            <option value="auto">Auto (Transition Clock)</option>
            <option value="scrub">Manual Weight Scrub</option>
          </select>
        </label>
      </div>
      <div class="wb-inline-2">
        <label title="Fake camera error fed into reprojection, in meters; larger shows seams the shader must fill.">Reprojection Drift (m)
          <input id="sim-reproj-drift" class="wb-input" type="number" min="0" max="5" step="0.05">
        </label>
        <div style="display:grid;gap:4px;align-content:end">
          <label class="wb-chip" title="Point the camera straight at the seam being tested."><input id="sim-look-seam" type="checkbox"> Auto-Face Seam</label>
          <label class="wb-chip" title="Use the world's authored openings when deciding where the neighbor may be seen through."><input id="sim-respect-openings" type="checkbox"> Respect Openings</label>
        </div>
      </div>
      <div id="sim-portal-auto" class="wb-inline-2">
        <label title="How far into the neighbor transition the impostor fade is, in milliseconds.">Portal Elapsed (ms)
          <input id="sim-portal-ms" class="wb-input" type="number" min="0" max="5000" step="10">
        </label>
        <label title="How far into the sky color shift the transition is, in milliseconds.">Sky Elapsed (ms)
          <input id="sim-sky-ms" class="wb-input" type="number" min="0" max="5000" step="25">
        </label>
      </div>
      <div id="sim-portal-scrub" class="wb-inline-2" hidden>
        <label title="Manual opacity of the current world, 0 hidden to 1 fully shown.">Current Weight <input id="scrub-curr-w" class="wb-input" type="number" min="0" max="1" step="0.05"></label>
        <label title="Manual opacity of the neighbor world, 0 hidden to 1 fully shown.">Neighbor Weight <input id="scrub-neigh-w" class="wb-input" type="number" min="0" max="1" step="0.05"></label>
        <label title="Manual share of the neighbor's sky, 0 none to 1 full.">Neighbor Sky <input id="scrub-neigh-sky" class="wb-input" type="number" min="0" max="1" step="0.05"></label>
        <label title="Manual reveal progress of the neighbor, 0 in the mist to 1 fully revealed.">Neighbor Reveal <input id="scrub-neigh-rev" class="wb-input" type="number" min="0" max="1" step="0.05"></label>
      </div>
    `;
    elementSections.append(simSection);
    wireSimControls(simBody);

    // --- Sections 2..7: Exported Engine Variables ---
    for (const section of TUNING_SECTIONS) {
      const details = makeSection(section.id, section.label, section.id === 'compositor' || section.id === 'portal');
      const body = details.querySelector('.wb-section-body');
      const desc = document.createElement('p');
      desc.className = 'wb-muted';
      desc.style.margin = '0 0 4px';
      desc.textContent = section.description;
      body.append(desc);

      const fields = TUNING_FIELDS.filter(f => f.section === section.id);
      for (const field of fields) body.append(buildFieldRow(field));

      if (section.id === 'performance') {
        const tierHead = document.createElement('div');
        tierHead.className = 'wb-subhead';
        tierHead.innerHTML = '<span>Tier Overrides</span>';
        const tierSelect = document.createElement('select');
        tierSelect.className = 'wb-select';
        tierSelect.style.width = 'auto';
        for (const t of ['high', 'balanced', 'low', 'critical']) {
          const opt = document.createElement('option');
          opt.value = t;
          opt.textContent = t;
          opt.selected = t === state.grid.activeTierEdit;
          tierSelect.append(opt);
        }
        tierHead.append(tierSelect);
        body.append(tierHead);
        const tierHost = document.createElement('div');
        const renderTierFields = () => {
          tierHost.replaceChildren();
          for (const spec of TIER_FIELD_SPECS) {
            tierHost.append(buildFieldRow({
              ...spec,
              path: `performance.tiers.${state.grid.activeTierEdit}.${spec.key}`,
              section: 'performance',
            }));
          }
          updatePersistenceUi();
        };
        tierSelect.onchange = () => {
          state.grid.activeTierEdit = tierSelect.value;
          renderTierFields();
        };
        body.append(tierHost);
        renderTierFields();
      }

      elementSections.append(details);
    }
    updatePersistenceUi();
  }

  function makeSection(id, title, open = false) {
    const details = document.createElement('details');
    details.className = 'wb-section';
    details.dataset.section = id;
    details.open = open;
    const summary = document.createElement('summary');
    summary.textContent = title;
    const body = document.createElement('div');
    body.className = 'wb-section-body';
    details.append(summary, body);
    return details;
  }

  function buildFieldRow(field) {
    const row = document.createElement('div');
    row.className = 'wb-control-row';
    row.dataset.path = field.path;
    row.dataset.search = `${field.label} ${field.path} ${field.note ?? ''}`.toLowerCase();
    if (field.hint) row.title = field.hint;

    const label = document.createElement('label');
    label.className = 'wb-control-label';
    label.title = field.hint ? `${field.hint}\n${field.path}` : field.path;
    label.innerHTML = `<span class="wb-dot wb-dot-saved" title="Differs from saved src/tuning.js" hidden></span>`
      + `<span class="wb-dot wb-dot-head" title="Differs from git HEAD" hidden></span>`
      + `<span>${escapeHtml(field.label)}</span>`
      + (field.note ? `<span class="wb-tag">${escapeHtml(field.note)}</span>` : '');

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'wb-btn wb-btn-sm';
    resetBtn.textContent = '↺';
    resetBtn.title = `Reset ${field.path} to saved value`;
    resetBtn.onclick = () => {
      pushUiUndo(false);
      setAt(state.config, field.path, deepClone(getAt(state.saved, field.path)));
      applyLiveConfigChange();
    };
    row.append(label, resetBtn);

    const val = getAt(state.config, field.path);
    if (field.type === 'boolean') {
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = Boolean(val);
      check.onchange = () => {
        pushUiUndo(false);
        setAt(state.config, field.path, check.checked);
        applyLiveConfigChange();
      };
      label.prepend(check);
    } else if (field.type === 'select') {
      const sel = document.createElement('select');
      sel.className = 'wb-select';
      for (const optDef of field.options) {
        const opt = document.createElement('option');
        opt.value = String(optDef.value);
        opt.textContent = optDef.label;
        opt.selected = Number(optDef.value) === Number(val);
        sel.append(opt);
      }
      sel.onchange = () => {
        pushUiUndo(false);
        setAt(state.config, field.path, Number(sel.value));
        applyLiveConfigChange();
      };
      const wrap = document.createElement('div');
      wrap.style.gridColumn = '1 / -1';
      wrap.append(sel);
      row.append(wrap);
    } else if (field.type === 'color3') {
      const wrap = document.createElement('div');
      wrap.className = 'wb-color-wrap';
      const color = document.createElement('input');
      color.type = 'color';
      color.value = rgbToHex(val);
      color.oninput = () => {
        pushUiUndo(true);
        setAt(state.config, field.path, hexToRgb(color.value));
        applyLiveConfigChange();
      };
      wrap.append(color);
      for (let ch = 0; ch < 3; ch++) {
        const num = document.createElement('input');
        num.type = 'number';
        num.className = 'wb-input';
        num.dataset.channel = String(ch);
        num.min = '0';
        num.max = '1';
        num.step = '0.01';
        num.value = String(val[ch]);
        num.onchange = () => {
          const parsed = Number(num.value);
          if (!Number.isFinite(parsed)) return;
          pushUiUndo(false);
          const next = [...getAt(state.config, field.path)];
          next[ch] = Math.max(0, Math.min(1, parsed));
          setAt(state.config, field.path, next);
          applyLiveConfigChange();
        };
        wrap.append(num);
      }
      row.append(wrap);
    } else {
      const inputs = document.createElement('div');
      inputs.className = 'wb-control-inputs';
      const range = document.createElement('input');
      range.type = 'range';
      range.min = String(field.min);
      range.max = String(field.max);
      range.step = String(field.step);
      range.value = String(val);

      const num = document.createElement('input');
      num.type = 'number';
      num.className = 'wb-input';
      num.min = String(field.min);
      num.max = String(field.max);
      num.step = String(field.step);
      num.value = String(val);

      const commit = (raw, coalesce) => {
        let parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        if (field.type === 'integer') parsed = Math.round(parsed);
        pushUiUndo(coalesce);
        setAt(state.config, field.path, parsed);
        applyLiveConfigChange();
      };
      range.oninput = () => { num.value = range.value; commit(range.value, true); };
      num.onchange = () => { range.value = num.value; commit(num.value, false); };
      inputs.append(range, num);
      row.append(inputs);
    }
    return row;
  }

  function wireGridControls(container) {
    const modeSel = container.querySelector('#ctrl-grid-mode');
    const colsSel = container.querySelector('#ctrl-grid-cols');
    const sizeSel = container.querySelector('#ctrl-tile-size');
    const tierSel = container.querySelector('#ctrl-quality-tier');
    const resInput = container.querySelector('#ctrl-resident-cap');
    const fpsInput = container.querySelector('#ctrl-fps-cap');
    const timeInput = container.querySelector('#ctrl-world-time');
    const selfCheck = container.querySelector('#ctrl-include-self');
    const covCheck = container.querySelector('#ctrl-capture-cov');
    const animCheck = container.querySelector('#ctrl-animate-clock');
    const cacheCheck = container.querySelector('#ctrl-impostor-cache');
    const autoCycleCheck = container.querySelector('#ctrl-auto-cycle');
    const currChips = container.querySelector('#chips-current');
    const neighChips = container.querySelector('#chips-neighbor');
    const customWrap = container.querySelector('#custom-pairs-wrap');
    const customList = container.querySelector('#custom-pairs-list');

    const syncGridUi = () => {
      modeSel.value = state.grid.mode;
      colsSel.value = String(state.grid.columns);
      sizeSel.value = `${state.grid.tileWidth}x${state.grid.tileHeight}`;
      tierSel.value = state.grid.qualityTier;
      resInput.value = String(state.grid.residentCap);
      fpsInput.value = String(state.grid.fpsCap);
      timeInput.value = String(state.grid.worldTimeSeconds);
      selfCheck.checked = state.grid.includeSelfPairs;
      covCheck.checked = state.grid.captureCoverage;
      animCheck.checked = state.grid.animateClock;
      cacheCheck.checked = state.grid.useImpostorCache;
      autoCycleCheck.checked = state.grid.autoCycleOverflow;
      customWrap.hidden = state.grid.mode !== 'custom';
      renderChips();
      renderCustomPairs();
    };

    const renderChips = () => {
      currChips.replaceChildren();
      neighChips.replaceChildren();
      for (const m of manifests) {
        const mkChip = (list, singleMode) => {
          const label = document.createElement('label');
          label.className = 'wb-chip';
          const input = document.createElement('input');
          input.type = singleMode ? 'radio' : 'checkbox';
          if (singleMode) input.name = list === state.grid.currentIds ? 'single-curr' : 'single-neigh';
          input.checked = list.includes(m.id);
          input.onchange = () => {
            if (singleMode) {
              list.splice(0, list.length, m.id);
            } else if (input.checked) {
              if (!list.includes(m.id)) list.push(m.id);
            } else {
              const idx = list.indexOf(m.id);
              if (idx >= 0) list.splice(idx, 1);
            }
            renderPairGrid();
          };
          label.append(input, m.id);
          return label;
        };
        currChips.append(mkChip(state.grid.currentIds, state.grid.mode === 'one-to-many'));
        neighChips.append(mkChip(state.grid.neighborIds, state.grid.mode === 'many-to-one'));
      }
    };

    const renderCustomPairs = () => {
      customList.replaceChildren();
      state.grid.customPairs.forEach((pair, idx) => {
        const row = document.createElement('div');
        row.className = 'wb-inline-3';
        const mkSelect = (val, opts, onChange) => {
          const sel = document.createElement('select');
          sel.className = 'wb-select';
          for (const o of opts) {
            const opt = document.createElement('option');
            opt.value = o;
            opt.textContent = o;
            opt.selected = o === val;
            sel.append(opt);
          }
          sel.onchange = () => onChange(sel.value);
          return sel;
        };
        row.append(
          Object.assign(mkSelect(pair.currentId, idsAll, v => { pair.currentId = v; renderPairGrid(); }),
            { title: 'World rendered live in its own camera for this pair.' }),
          Object.assign(mkSelect(pair.neighborId, idsAll, v => { pair.neighborId = v; renderPairGrid(); }),
            { title: 'World placed beyond the seam for this pair.' }),
          Object.assign(mkSelect(pair.seamSide, Object.keys(SEAM_LABELS), v => { pair.seamSide = v; renderPairGrid(); }),
            { title: 'Which side of the current world the neighbor is attached to.' }),
        );
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'wb-btn wb-btn-sm';
        del.textContent = 'Remove';
        del.title = 'Delete this custom pair.';
        del.onclick = () => { state.grid.customPairs.splice(idx, 1); renderCustomPairs(); renderPairGrid(); };
        customList.append(row, del);
      });
    };

    container.querySelector('#btn-add-custom').onclick = () => {
      state.grid.customPairs.push({ currentId: idsAll[0], neighborId: idsAll[1] ?? idsAll[0], seamSide: state.pairOptions.seamSide });
      renderCustomPairs();
      renderPairGrid();
    };

    container.querySelectorAll('[data-preset]').forEach(btn => {
      btn.onclick = () => {
        const p = btn.dataset.preset;
        if (p === 'light') {
          state.grid.mode = 'custom';
          state.grid.customPairs = [
            { currentId: 'canopy-passage', neighborId: 'freeblock', seamSide: 'east' },
            { currentId: 'freeblock', neighborId: 'canopy-passage', seamSide: 'west' },
          ].filter(x => idsAll.includes(x.currentId) && idsAll.includes(x.neighborId));
        } else if (p === 'all-neighbors') {
          state.grid.mode = 'one-to-many';
          state.grid.currentIds = [state.grid.currentIds[0] ?? idsAll[0]];
          state.grid.neighborIds = [...idsAll];
        } else if (p === 'matrix-3') {
          state.grid.mode = 'matrix';
          const three = ['canopy-passage', 'freeblock', 'the-narrows'].filter(id => idsAll.includes(id));
          state.grid.currentIds = three.length ? three : idsAll.slice(0, 3);
          state.grid.neighborIds = [...state.grid.currentIds];
        } else if (p === 'matrix-all') {
          state.grid.mode = 'matrix';
          state.grid.currentIds = [...idsAll];
          state.grid.neighborIds = [...idsAll];
        } else if (p === 'seijaku') {
          state.grid.mode = 'one-to-many';
          state.grid.currentIds = [idsAll.includes('seijaku') ? 'seijaku' : idsAll[0]];
          state.grid.neighborIds = idsAll.filter(id => id !== 'seijaku');
          state.pairOptions.seamSide = 'south';
        }
        syncGridUi();
        renderPairGrid();
      };
    });

    container.querySelectorAll('[data-sel]').forEach(btn => {
      btn.onclick = () => {
        const s = btn.dataset.sel;
        if (s === 'curr-all') state.grid.currentIds = [...idsAll];
        if (s === 'curr-first') state.grid.currentIds = [idsAll[0]];
        if (s === 'neigh-all') state.grid.neighborIds = [...idsAll];
        if (s === 'neigh-none') state.grid.neighborIds = [];
        renderChips();
        renderPairGrid();
      };
    });

    modeSel.onchange = () => { state.grid.mode = modeSel.value; syncGridUi(); renderPairGrid(); };
    colsSel.onchange = () => { state.grid.columns = colsSel.value === 'auto' ? 'auto' : Number(colsSel.value); renderPairGrid(); };
    sizeSel.onchange = () => {
      const [w, h] = sizeSel.value.split('x').map(Number);
      state.grid.tileWidth = w;
      state.grid.tileHeight = h;
      runner.applyResolution(w, h, state.grid.qualityTier);
      renderPairGrid();
    };
    tierSel.onchange = () => {
      state.grid.qualityTier = tierSel.value;
      runner.applyResolution(state.grid.tileWidth, state.grid.tileHeight, state.grid.qualityTier);
      applyLiveConfigChange();
    };
    resInput.onchange = () => {
      state.grid.residentCap = Math.max(1, Math.min(9, Math.round(Number(resInput.value) || 3)));
      resInput.value = String(state.grid.residentCap);
      runner.setResidentCap(state.grid.residentCap);
      runner.markDirty();
    };
    fpsInput.onchange = () => {
      state.grid.fpsCap = Math.max(1, Math.min(60, Math.round(Number(fpsInput.value) || 30)));
      fpsInput.value = String(state.grid.fpsCap);
      runner.setFpsCap(state.grid.fpsCap);
    };
    timeInput.onchange = () => {
      state.grid.worldTimeSeconds = Number(timeInput.value) || 0;
      runner.setWorldTime(state.grid.worldTimeSeconds);
      applyLiveConfigChange();
    };
    selfCheck.onchange = () => { state.grid.includeSelfPairs = selfCheck.checked; renderPairGrid(); };
    covCheck.onchange = () => { state.grid.captureCoverage = covCheck.checked; applyLiveConfigChange(); };
    animCheck.onchange = () => { state.grid.animateClock = animCheck.checked; };
    cacheCheck.onchange = () => { state.grid.useImpostorCache = cacheCheck.checked; applyLiveConfigChange(); };
    autoCycleCheck.onchange = () => { state.grid.autoCycleOverflow = autoCycleCheck.checked; };

    syncGridUi();
  }

  function wireSimControls(container) {
    const posMode = container.querySelector('#sim-pos-mode');
    const seamSide = container.querySelector('#sim-seam-side');
    const metricControls = container.querySelector('#sim-metric-controls');
    const offsetSlider = container.querySelector('#sim-offset');
    const offsetVal = container.querySelector('#sim-offset-val');
    const transSlider = container.querySelector('#sim-transverse');
    const transVal = container.querySelector('#sim-transverse-val');
    const impMode = container.querySelector('#sim-impostor-mode');
    const portalMode = container.querySelector('#sim-portal-mode');
    const reprojDrift = container.querySelector('#sim-reproj-drift');
    const lookSeam = container.querySelector('#sim-look-seam');
    const respectOpenings = container.querySelector('#sim-respect-openings');
    const portalAuto = container.querySelector('#sim-portal-auto');
    const portalScrub = container.querySelector('#sim-portal-scrub');
    const portalMs = container.querySelector('#sim-portal-ms');
    const skyMs = container.querySelector('#sim-sky-ms');
    const scrubCurrW = container.querySelector('#scrub-curr-w');
    const scrubNeighW = container.querySelector('#scrub-neigh-w');
    const scrubNeighSky = container.querySelector('#scrub-neigh-sky');
    const scrubNeighRev = container.querySelector('#scrub-neigh-rev');

    syncSimUi = () => {
      posMode.value = state.pairOptions.positionMode;
      seamSide.value = state.pairOptions.seamSide;
      metricControls.hidden = state.pairOptions.positionMode !== 'metric-seam';
      if (document.activeElement !== offsetSlider) offsetSlider.value = String(state.pairOptions.seamOffsetMeters);
      offsetVal.textContent = `${state.pairOptions.seamOffsetMeters} m`;
      if (document.activeElement !== transSlider) transSlider.value = String(state.pairOptions.transverseNorm);
      transVal.textContent = String(state.pairOptions.transverseNorm);
      impMode.value = state.pairOptions.impostorMode;
      portalMode.value = state.pairOptions.portalMode;
      if (document.activeElement !== reprojDrift) reprojDrift.value = String(state.pairOptions.reprojectionDriftMeters);
      lookSeam.checked = state.pairOptions.lookAtSeam;
      respectOpenings.checked = state.pairOptions.respectOpenings;
      portalAuto.hidden = state.pairOptions.portalMode !== 'auto';
      portalScrub.hidden = state.pairOptions.portalMode !== 'scrub';
      if (document.activeElement !== portalMs) portalMs.value = String(state.pairOptions.portalElapsedMs);
      if (document.activeElement !== skyMs) skyMs.value = String(state.pairOptions.skyElapsedMs);
      if (document.activeElement !== scrubCurrW) scrubCurrW.value = String(state.pairOptions.manualWeights.currentWeight);
      if (document.activeElement !== scrubNeighW) scrubNeighW.value = String(state.pairOptions.manualWeights.neighborWeight);
      if (document.activeElement !== scrubNeighSky) scrubNeighSky.value = String(state.pairOptions.manualWeights.neighborSkyWeight);
      if (document.activeElement !== scrubNeighRev) scrubNeighRev.value = String(state.pairOptions.manualWeights.neighborReveal);
    };

    posMode.onchange = () => { state.pairOptions.positionMode = posMode.value; syncSimUi(); applyLiveConfigChange(); };
    seamSide.onchange = () => { state.pairOptions.seamSide = seamSide.value; renderPairGrid(); applyLiveConfigChange(); };
    offsetSlider.oninput = () => { state.pairOptions.seamOffsetMeters = Number(offsetSlider.value); syncSimUi(); applyLiveConfigChange(); };
    transSlider.oninput = () => { state.pairOptions.transverseNorm = Number(transSlider.value); syncSimUi(); applyLiveConfigChange(); };
    impMode.onchange = () => { state.pairOptions.impostorMode = impMode.value; applyLiveConfigChange(); };
    portalMode.onchange = () => { state.pairOptions.portalMode = portalMode.value; syncSimUi(); applyLiveConfigChange(); };
    reprojDrift.onchange = () => { state.pairOptions.reprojectionDriftMeters = Math.max(0, Number(reprojDrift.value) || 0); applyLiveConfigChange(); };
    lookSeam.onchange = () => { state.pairOptions.lookAtSeam = lookSeam.checked; applyLiveConfigChange(); };
    respectOpenings.onchange = () => { state.pairOptions.respectOpenings = respectOpenings.checked; applyLiveConfigChange(); };
    portalMs.onchange = () => { state.pairOptions.portalElapsedMs = Math.max(0, Number(portalMs.value) || 0); applyLiveConfigChange(); };
    skyMs.onchange = () => { state.pairOptions.skyElapsedMs = Math.max(0, Number(skyMs.value) || 0); applyLiveConfigChange(); };
    scrubCurrW.onchange = () => { state.pairOptions.manualWeights.currentWeight = Number(scrubCurrW.value) || 0; applyLiveConfigChange(); };
    scrubNeighW.onchange = () => { state.pairOptions.manualWeights.neighborWeight = Number(scrubNeighW.value) || 0; applyLiveConfigChange(); };
    scrubNeighSky.onchange = () => { state.pairOptions.manualWeights.neighborSkyWeight = Number(scrubNeighSky.value) || 0; applyLiveConfigChange(); };
    scrubNeighRev.onchange = () => { state.pairOptions.manualWeights.neighborReveal = Number(scrubNeighRev.value) || 0; applyLiveConfigChange(); };

    syncSimUi();
  }

  // Topbar quick seam-step buttons (return focus to active grid card so WASD keeps working!)
  document.querySelectorAll('[data-step]').forEach(btn => {
    btn.onclick = () => {
      state.pairOptions.positionMode = 'metric-seam';
      state.pairOptions.seamOffsetMeters = Number(btn.dataset.step);
      syncSimUi();
      applyLiveConfigChange();
      if (state.selectedKey) tileCards.get(state.selectedKey)?.focus({ preventScroll: true });
    };
  });

  document.getElementById('btn-refresh-all').onclick = () => {
    runner.setPaused(false);
    pauseBtn.textContent = 'Pause';
    runner.refreshAll();
    setStatusMessage('Refreshing all visible pairs…');
  };

  pauseBtn.onclick = () => {
    const nextPaused = !runner.isPaused();
    runner.setPaused(nextPaused);
    pauseBtn.textContent = nextPaused ? 'Resume' : 'Pause';
    setStatusMessage(nextPaused ? 'Paused live rendering.' : 'Resumed live rendering.');
  };

  document.getElementById('btn-release').onclick = () => {
    runner.releaseAll();
    pauseBtn.textContent = 'Resume';
    for (const [k] of tileCards) {
      const info = { status: 'idle' };
      state.tileStatus.set(k, info);
      updateTileDom(k, info);
    }
    setStatusMessage('Unloaded all resident worlds and GPU render targets.');
  };

  // Persistence & Git actions
  document.getElementById('btn-undo').onclick = undoUi;
  document.getElementById('btn-redo').onclick = redoUi;

  document.getElementById('btn-save').onclick = async () => {
    try {
      const next = await apiJson('/__dev/tuning/save', {
        method: 'POST',
        body: JSON.stringify({ config: state.config }),
      });
      ingestServerState(next, { syncWorkingConfig: false });
      updatePersistenceUi();
      setStatusMessage('Saved changes into src/tuning.js.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('btn-undo-save').onclick = async () => {
    try {
      pushUiUndo(false);
      const next = await apiJson('/__dev/tuning/undo-save', { method: 'POST', body: '{}' });
      ingestServerState(next, { syncWorkingConfig: true });
      applyLiveConfigChange();
      setStatusMessage('Restored previous saved src/tuning.js revision.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('btn-redo-save').onclick = async () => {
    try {
      pushUiUndo(false);
      const next = await apiJson('/__dev/tuning/redo-save', { method: 'POST', body: '{}' });
      ingestServerState(next, { syncWorkingConfig: true });
      applyLiveConfigChange();
      setStatusMessage('Re-applied undone saved src/tuning.js revision.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('btn-reset-saved').onclick = async () => {
    try {
      pushUiUndo(false);
      const next = await apiJson('/__dev/tuning/state').catch(() => null);
      if (next) ingestServerState(next, { syncWorkingConfig: true });
      else state.config = createTuningConfig(state.saved);
      applyLiveConfigChange();
      setStatusMessage('Reset working values to saved src/tuning.js.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('btn-reset-committed').onclick = async () => {
    try {
      pushUiUndo(false);
      const next = await apiJson('/__dev/tuning/reset-committed', { method: 'POST', body: '{}' });
      ingestServerState(next, { syncWorkingConfig: true });
      applyLiveConfigChange();
      setStatusMessage('Reset src/tuning.js on disk back to git HEAD.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  function openDiffDialog() {
    const unsaved = diffTuningConfigs(state.saved, state.config);
    const committed = state.committed ? diffTuningConfigs(state.committed, state.config) : null;
    const formatList = list => (list?.length
      ? list.map(d => `${d.path}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('\n')
      : '(no differences)');
    elementDiffContent.innerHTML = `
      <div><strong>Unsaved UI vs Saved src/tuning.js (${unsaved.length})</strong><pre>${escapeHtml(formatList(unsaved))}</pre></div>
      <div><strong>Working UI vs Git HEAD (${committed ? committed.length : 'untracked'})</strong><pre>${escapeHtml(committed ? formatList(committed) : 'src/tuning.js is not in git HEAD yet.')}</pre></div>
      <div><strong>git diff -- src/tuning.js</strong><pre>${escapeHtml(state.git.diff || '(clean on disk vs HEAD)')}</pre></div>
    `;
    elementDiffDialog.showModal?.();
  }

  document.getElementById('btn-diff').onclick = openDiffDialog;
  document.getElementById('btn-diff-close').onclick = () => elementDiffDialog.close?.();

  document.getElementById('btn-git-commit').onclick = async () => {
    const message = document.getElementById('commit-message').value;
    try {
      const next = await apiJson('/__dev/tuning/commit', {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      ingestServerState(next, { syncWorkingConfig: false });
      updatePersistenceUi();
      openDiffDialog();
      setStatusMessage(`Committed src/tuning.js (${next.git.headCommit ?? 'done'}).`);
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('btn-export-json').onclick = async () => {
    const json = JSON.stringify(state.config, null, 2);
    try {
      await navigator.clipboard?.writeText(json);
      setStatusMessage('Copied current tuning JSON to clipboard.');
    } catch {
      const box = document.getElementById('import-json-box');
      box.hidden = false;
      document.getElementById('import-json-actions').hidden = false;
      box.value = json;
    }
  };

  document.getElementById('btn-import-json').onclick = () => {
    const box = document.getElementById('import-json-box');
    const actions = document.getElementById('import-json-actions');
    box.hidden = false;
    actions.hidden = false;
    box.value = JSON.stringify(state.config, null, 2);
  };
  document.getElementById('btn-cancel-json').onclick = () => {
    document.getElementById('import-json-box').hidden = true;
    document.getElementById('import-json-actions').hidden = true;
  };
  document.getElementById('btn-apply-json').onclick = () => {
    try {
      const parsed = createTuningConfig(JSON.parse(document.getElementById('import-json-box').value));
      const problems = validateTuningConfig(parsed);
      if (problems.length) throw new Error(problems.join('; '));
      pushUiUndo(false);
      state.config = parsed;
      document.getElementById('import-json-box').hidden = true;
      document.getElementById('import-json-actions').hidden = true;
      applyLiveConfigChange();
      setStatusMessage('Applied imported JSON tuning config.');
    } catch (error) {
      setStatusMessage(error.message, true);
    }
  };

  document.getElementById('var-search').addEventListener('input', event => {
    const q = event.target.value.trim().toLowerCase();
    for (const row of elementSections.querySelectorAll('[data-path]')) {
      row.hidden = q ? !row.dataset.search.includes(q) : false;
    }
    if (q) {
      for (const sec of elementSections.querySelectorAll('.wb-section')) {
        if (sec.querySelector('[data-path]:not([hidden])')) sec.open = true;
      }
    }
  });

  buildSidebar();
  renderPairGrid();
  updatePersistenceUi();

  window.farSideOfHeavenWorkbench = {
    state,
    config: CONFIG,
    runner,
    manifests,
    refreshAll: () => runner.refreshAll(),
    releaseAll: () => runner.releaseAll(),
  };
}

startWorkbench().catch(error => {
  console.error('[workbench]', error);
  document.body.innerHTML = `<pre style="padding:20px;color:#ff7e66">Workbench failed to start: ${escapeHtml(error.stack || error.message)}</pre>`;
});
