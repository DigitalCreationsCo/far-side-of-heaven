import { TARGET_FPS, FRAME_BUDGET_MS } from './performance.js';
import { APP_NAME } from './app-name.js';

function formatMs(value) {
  return `${Number(value || 0).toFixed(value >= 10 ? 1 : 2)}ms`;
}

function formatNumber(value, digits = 0) {
  return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function formatBytes(bytes) {
  if (bytes == null) return 'n/a';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)}GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

function editableTarget(target) {
  return target?.closest?.('input, textarea, select, [contenteditable="true"]');
}

/**
 * Keyboard-toggleable instrumentation panel. It deliberately reads a prepared snapshot rather
 * than touching renderer internals itself; that keeps the debug display cheap and testable.
 */
export function createPerformanceHud({
  document: documentRef = document,
  getSnapshot,
  toggleKey = 'KeyP',
  initiallyVisible = false,
  updateIntervalMs = 250,
} = {}) {
  const root = documentRef.createElement('aside');
  root.className = 'perf-hud compact-hud';
  root.setAttribute('aria-label', 'Performance metrics. Press P to hide.');
  root.innerHTML = `
    <header class="perf-hud-header compact-hud-header">
      <div><span class="perf-kicker compact-hud-kicker">${APP_NAME}</span><strong data-m="fps">—</strong><span class="perf-unit">fps</span></div>
      <button type="button" aria-label="Hide performance (P)">P</button>
    </header>
    <section class="perf-grid" aria-label="Frame timing">
      <span>avg</span><b data-m="frame-avg">—</b><span>p95</span><b data-m="frame-p95">—</b>
      <span>p99</span><b data-m="frame-p99">—</b><span>cpu</span><b data-m="cpu">—</b>
      <span>late</span><b data-m="late">—</b><span>worst</span><b data-m="worst">—</b>
      <span>comp</span><b data-m="compositor">—</b><span>budget</span><b data-m="budget">${formatMs(FRAME_BUDGET_MS)}</b>
    </section>
    <section class="perf-section compact-hud-section"><h2>Raster</h2><dl>
      <div><dt>calls</dt><dd data-m="calls">—</dd></div>
      <div><dt>triangles</dt><dd data-m="triangles">—</dd></div>
      <div><dt>layers</dt><dd data-m="layers">—</dd></div>
      <div><dt>modes</dt><dd data-m="modes">—</dd></div>
    </dl></section>
    <section class="perf-section compact-hud-section"><h2>Memory</h2><dl>
      <div><dt>targets</dt><dd data-m="targets">—</dd></div>
      <div><dt>textures</dt><dd data-m="textures">—</dd></div>
      <div><dt>geometries</dt><dd data-m="geometries">—</dd></div>
      <div><dt>programs</dt><dd data-m="programs">—</dd></div>
      <div title="Chromium performance.memory usedJSHeapSize for the whole page, including every resident world; GPU memory is reported separately as target bytes."><dt>js heap (page)</dt><dd data-m="heap">—</dd></div>
    </dl></section>
    <section class="perf-section compact-hud-section"><h2>Resolution</h2><dl>
      <div><dt>buffer</dt><dd data-m="resolution">—</dd></div>
      <div><dt>quality</dt><dd data-m="quality">—</dd></div>
    </dl></section>
    <section class="perf-section compact-hud-section perf-worlds"><h2>Worlds</h2><table>
      <thead><tr><th>id</th><th>st</th><th>mode</th><th>ms</th><th>w</th></tr></thead>
      <tbody data-m="world-rows"></tbody>
    </table></section>`;
  root.hidden = !initiallyVisible;
  documentRef.body.append(root);

  const fields = new Map([...root.querySelectorAll('[data-m]')].map(element => [element.dataset.m, element]));
  const rowsBody = fields.get('world-rows');
  let visible = initiallyVisible, lastUpdate = -Infinity;

  function setText(key, value) {
    const element = fields.get(key);
    if (element && element.textContent !== value) element.textContent = value;
  }

  function render(snapshot) {
    const frame = snapshot.frame, renderInfo = snapshot.render, memory = snapshot.memory;
    const fps = snapshot.fps;
    setText('fps', fps.toFixed(1));
    fields.get('fps')?.classList.toggle('perf-bad', fps < TARGET_FPS);
    setText('late', `${frame.overBudget ?? 0}/${frame.samples ?? 0}`);
    setText('worst', formatMs(frame.maxMs));
    setText('frame-avg', formatMs(frame.avgMs));
    setText('frame-p95', formatMs(frame.p95Ms));
    setText('frame-p99', formatMs(frame.p99Ms));
    setText('cpu', `${formatMs(frame.cpuAvgMs)}/${formatMs(frame.cpuP95Ms)}`);
    setText('compositor', `${formatMs(frame.compositorAvgMs)}/${formatMs(frame.compositorP95Ms)}`);
    setText('calls', `${formatNumber(renderInfo.calls)} / ${formatNumber(renderInfo.callsAvg, 1)}`);
    setText('triangles', `${formatNumber(renderInfo.triangles)} / ${formatNumber(renderInfo.trianglesAvg)}`);
    setText('layers', `${snapshot.layers.rendered} (${snapshot.layers.updates} updates)`);
    setText('modes', `${snapshot.layers.live} live · ${snapshot.layers.impostor} imp · ${snapshot.layers.waiting} wait`);
    setText('targets', `${memory.renderTargetCount} · ${formatBytes(memory.renderTargetBytes)}`);
    setText('textures', formatNumber(memory.textures));
    setText('geometries', formatNumber(memory.geometries));
    setText('programs', formatNumber(memory.programs));
    setText('heap', formatBytes(memory.jsHeapBytes));
    setText('resolution', `${formatNumber(snapshot.resolution.width)}×${formatNumber(snapshot.resolution.height)} @${snapshot.resolution.pixelRatio.toFixed(2)}`);
    setText('quality', snapshot.quality?.name ?? 'n/a');

    rowsBody.textContent = '';
    const rows = [];
    for (const layer of snapshot.layers.entries ?? []) {
      const world = snapshot.worlds.find(row => row.id === layer.id);
      rows.push({
        id: `${layer.id} · ${layer.cellKey}`, status: world?.status ?? 'live', mode: layer.mode,
        ms: layer.updated && Number.isFinite(layer.drawMs) ? layer.drawMs.toFixed(1) : 'cache',
        weight: layer.weight, visible: true,
        title: layer.coverageMs ? `coverage ${layer.coverageMs.toFixed(2)}ms` : '',
      });
    }
    for (const world of snapshot.worlds) {
      const isLayered = (snapshot.layers.entries ?? []).some(layer => layer.id === world.id);
      if (isLayered) continue;
      rows.push({
        id: world.id, status: world.status, mode: world.mode,
        ms: world.drawEmaMs ? world.drawEmaMs.toFixed(1) : '—',
        weight: world.weight, visible: world.visible, title: '',
      });
    }
    for (const world of rows) {
      const row = documentRef.createElement('tr');
      row.className = world.visible ? 'perf-world-visible' : '';
      if (world.title) row.title = world.title;
      for (const value of [
        world.id, String(world.status).slice(0, 4), world.mode,
        world.ms, world.weight ? Number(world.weight).toFixed(2) : '—',
      ]) {
        const cell = documentRef.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      rowsBody.append(row);
    }
  }

  function setVisible(next) {
    visible = next;
    root.hidden = !visible;
    root.setAttribute('aria-hidden', String(!visible));
    if (visible) {
      lastUpdate = -Infinity;
      update(globalThis.performance?.now?.() ?? Date.now(), true);
    }
  }

  function onKeydown(event) {
    if (event.code !== toggleKey || event.ctrlKey || event.metaKey || event.altKey || editableTarget(event.target)) return;
    setVisible(!visible);
  }

  function update(now = globalThis.performance?.now?.() ?? Date.now(), force = false) {
    if (!visible || (!force && now - lastUpdate < updateIntervalMs)) return;
    lastUpdate = now;
    try { render(getSnapshot()); }
    catch (error) { console.warn('[perf-hud] failed to render metrics', error); }
  }

  root.querySelector('button').onclick = () => setVisible(false);
  documentRef.addEventListener('keydown', onKeydown);
  setVisible(initiallyVisible);

  return {
    update,
    toggle: () => setVisible(!visible),
    show: () => setVisible(true),
    hide: () => setVisible(false),
    visible: () => visible,
    element: root,
    dispose() {
      documentRef.removeEventListener('keydown', onKeydown);
      root.remove();
    },
  };
}
