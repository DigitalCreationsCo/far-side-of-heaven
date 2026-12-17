import { APP_NAME } from './app-name.js';
import { holdProgress, zoomFor } from './minimap.js';
import { metersFromNormalised, shapePolygonInPlotMeters } from './boundaries.js';
import { miniatureView } from './snapshot.js';

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const safeUrl = url => (/^https?:\/\//i.test(url ?? '') ? url : null);
const link = (label, url) => (safeUrl(url)
  ? `<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
  : escapeHtml(label));

export const authorsLine = manifest => manifest.authors.map(author => author.name).join(', ');

const authorsMarkup = manifest => manifest.authors.map(author => link(author.name, author.url)).join(', ');

/** Panel entry: title with the author, source and license underneath. */
function creditMarkup(manifest) {
  const license = manifest.source?.license ? ` · ${escapeHtml(manifest.source.license)}` : '';
  const source = manifest.source?.repo ? ` · ${link('source', manifest.source.url ?? manifest.source.repo)}` : '';
  return `<strong>${escapeHtml(manifest.name)}</strong><span>${authorsMarkup(manifest)}${source}${license}</span>`;
}

/** On-screen entry: just the world and who built it; the Credits panel carries the rest. */
function onScreenCreditMarkup(manifest) {
  return `<strong>${escapeHtml(manifest.name)}</strong><span>${authorsMarkup(manifest)}</span>`;
}

export function createHud(root, manifests, actions = {}) {
  root.innerHTML = `
    <div class="hud-credits" aria-live="polite"></div>
    <nav id="game-menu" aria-label="Game" inert><div><div class="menu-items">
      <button data-action="resume">Resume <kbd>Esc</kbd></button>
      <button data-action="credits" class="hud-button" aria-expanded="false" aria-controls="hud-panel">Credits <kbd>O</kbd></button>
      <button data-action="performance">Performance <kbd>P</kbd></button>
      <button data-action="map">Minimap <kbd>M</kbd></button>
      <button data-action="theme" aria-label="Toggle theme"><span></span> <kbd>L</kbd></button>
    </div></div></nav>
    <p class="hud-help">Click to look · WASD move · Q / E turn · Shift run · Space / R rise · C descend</p>
    <dialog class="hud-panel" id="hud-panel" hidden aria-label="Credits">
      <header><h2>Credits</h2><button aria-label="Close credits">×</button></header>
      <span class="app-name">${APP_NAME}</span>
      <p hidden>One walkable world stitched from three.js worlds made by different builders. Each world keeps its own code, lighting and rendering pipeline.</p>
      <ul>${manifests.map(manifest => `<li data-world="${escapeHtml(manifest.id)}">${creditMarkup(manifest)}${
        manifest.credits?.length ? `<small>${manifest.credits.map(escapeHtml).join('<br>')}</small>` : ''}<em></em></li>`).join('')}</ul>
      <p><small>three.js is used under the MIT license.</small></p>
    </dialog>`;
  const elementCredits = root.querySelector('.hud-credits'), elementButton = root.querySelector('.hud-button');
  const elementPanel = root.querySelector('.hud-panel'), elementHelp = root.querySelector('.hud-help');
  const menu = root.querySelector('nav');
  const themeButton = menu.querySelector('[data-action="theme"]');
  const themeRoot = root.ownerDocument.documentElement;
  function updateTheme() {
    const theme = themeRoot.dataset.theme === 'light' ? 'light' : 'dark';
    themeRoot.dataset.theme = theme;
    themeButton.querySelector('span').textContent = theme === 'dark' ? 'Dark Theme' : 'Light Theme';
    root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101211' : '#ffffff');
  }
  updateTheme();
  let opened = false;
  function releaseMouse() {
    if (!document.pointerLockElement) return;
    document.exitPointerLock();
  }
  function sync() {
    const blocked = opened || !elementPanel.hidden;
    actions.suspend?.(blocked);
    if (blocked) releaseMouse();
    elementHelp.classList.add('hud-help-faded');
  }
  function setMenu(value) {
    opened = value;
    root.classList.toggle('menu-open', value);
    menu.toggleAttribute('inert', !value);
    sync();
    if (value) menu.querySelector('button').focus({ preventScroll: true });
    else document.getElementById('view')?.focus();
  }
  function togglePanel(open = elementPanel.hidden) {
    if (opened) setMenu(false);
    elementPanel.hidden = !open;
    elementCredits.hidden = open;
    elementButton.setAttribute('aria-expanded', String(open));
    if (open) elementPanel.showModal?.();
    else elementPanel.close?.();
    sync();
  }
  function toggleTheme() {
    themeRoot.dataset.theme = themeRoot.dataset.theme === 'dark' ? 'light' : 'dark';
    try { root.ownerDocument.defaultView.localStorage.setItem('fsoh-theme', themeRoot.dataset.theme); } catch {}
    updateTheme();
  }
  function run(action) {
    if (opened) setMenu(false);
    if (action === 'credits') togglePanel();
    else actions[action]?.();
  }
  document.addEventListener('click', event => {
    if (opened && !menu.contains(event.target)) setMenu(false);
  });
  menu.onclick = event => {
    const button = event.target.closest('button');
    if (button?.dataset.action === 'theme') {
      toggleTheme();
      return;
    }
    if (button) run(button.dataset.action);
  };
  elementPanel.querySelector('button').onclick = () => togglePanel(false);
  elementPanel.oncancel = event => { event.preventDefault(); togglePanel(false); };
  document.addEventListener('keydown', event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (actions.traveling?.() && event.code !== 'Escape') return;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (document.pointerLockElement) releaseMouse();
      else if (actions.traveling?.()) actions.cancel();
      else if (!elementPanel.hidden) togglePanel(false);
      else setMenu(!opened);
    } else if (event.code === 'KeyO') run('credits');
    else if (elementPanel.hidden && event.code === 'KeyM') run('map');
    else if (elementPanel.hidden && event.code === 'KeyP') run('performance');
    else if (event.code === 'KeyL') toggleTheme();
  });
  setTimeout(() => elementHelp.classList.add('hud-help-faded'), 12000);

  // Coalesce rapid crossings while the outgoing name contracts.
  let current, pending, shrinking = false, creditsFadeTimer;
  function showCredits(manifest) {
    pending = manifest;
    if (shrinking || current === pending) return;
    clearTimeout(creditsFadeTimer);
    const animate = !document.defaultView.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      && elementCredits.animate;
    const mount = () => {
      shrinking = false;
      current = pending;
      elementCredits.replaceChildren();
      clearTimeout(creditsFadeTimer);
      elementCredits.classList.remove('hud-credits-faded');
      if (!current) return;
      const card = document.createElement('div');
      card.className = 'hud-credit';
      card.innerHTML = onScreenCreditMarkup(current);
      elementCredits.append(card);
      const entranceDelay = 750, entranceDuration = 800, visibleDuration = 5000;
      if (animate) elementCredits.animate([
        { width: '0px', opacity: 0, offset: 0 },
        { width: '0px', opacity: 1, offset: 0.2 },
        { width: card.offsetWidth + 'px', opacity: 1, offset: 1 },
      ], { delay: entranceDelay, fill: 'backwards', duration: entranceDuration, easing: 'ease-in-out' });
      creditsFadeTimer = setTimeout(() => {
        if (elementCredits.hidden || elementCredits.classList.contains('hud-credits-faded')) {
          elementCredits.replaceChildren();
          elementCredits.classList.add('hud-credits-faded');
          return;
        }
        if (!elementCredits.firstElementChild || !animate) {
          elementCredits.replaceChildren();
          elementCredits.classList.add('hud-credits-faded');
          return;
        }
        const width = elementCredits.getBoundingClientRect().width;
        elementCredits.animate([
          { width: `${width}px`, opacity: 1, offset: 0 },
          { width: '0px', opacity: 1, offset: 0.8 },
          { width: '0px', opacity: 0, offset: 1 },
        ], { duration: 200, easing: 'ease-in-out' }).finished.then(() => {
          elementCredits.replaceChildren();
          elementCredits.classList.add('hud-credits-faded');
        }, () => {});
      }, (animate ? entranceDelay + entranceDuration : 0) + visibleDuration);
    };
    const hasOutgoingContent = !elementCredits.hidden
      && !elementCredits.classList.contains('hud-credits-faded')
      && Boolean(elementCredits.firstElementChild);
    if (!current || !animate || !hasOutgoingContent) return mount();
    shrinking = true;
    const width = elementCredits.getBoundingClientRect().width;
    elementCredits.animate([
      { width: width + 'px', opacity: 1, offset: 0 },
      { width: '0px', opacity: 1, offset: 0.8 },
      { width: '0px', opacity: 0, offset: 1 },
    ], { duration: 200, easing: 'ease-in-out' }).finished.then(mount, mount);
  }

  function showStatus(world) {
    const elementStatus = elementPanel.querySelector(`li[data-world="${CSS.escape(world.id)}"] em`);
    if (!elementStatus) return;
    elementStatus.textContent = world.status === 'failed' ? `failed to load: ${world.error?.message ?? 'unknown error'}`
      : world.status === 'loading' ? 'loading…' : '';
  }

  return { showCredits, showStatus, togglePanel, releaseMouse };
}

// --- Minimap & fast travel ---------------------------------------------------------------

const MINIMAP_SIZE = 464;
const HOLD_MS = 600;
const NEIGHBOR_LABEL_THRESHOLD = 0.8;

const BIOME_COLORS = {
  forest: '#2f6b4f', water: '#2f6f8f', city: '#8f7a5f', island: '#4f8f6f', space: '#26263a',
  house: '#a07a4f', interior: '#7a6a5a', storm: '#57576b',
};

export const biomeColor = tags => {
  const list = Array.isArray(tags) ? tags.map(String) : [String(tags ?? '')];
  const tag = list.find(entry => BIOME_COLORS[entry]);
  return BIOME_COLORS[tag] ?? '#3a4a55';
};

function pathPolygon(ctx, polygon) {
  if (!polygon?.length) return false;
  ctx.beginPath();
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (let index = 1; index < polygon.length; index++) ctx.lineTo(polygon[index].x, polygon[index].y);
  ctx.closePath();
  return true;
}

export function createMinimap(root, { onTravel = () => {} } = {}) {
  const container = document.createElement('div');
  container.className = 'minimap';
  container.hidden = true;
  const canvas = document.createElement('canvas');
  canvas.className = 'minimap-canvas';
  canvas.width = MINIMAP_SIZE; canvas.height = MINIMAP_SIZE;
  const viewport = document.createElement('div');
  viewport.className = 'minimap-viewport';
  const markers = ['west', 'east', 'north', 'south'].map(side => {
    const marker = document.createElement('button');
    marker.dataset.side = side;
    marker.className = 'minimap-neighbor';
    marker.append(document.createElement('span'));
    marker.hidden = true;
    return marker;
  });
  viewport.append(canvas, ...markers);
  container.append(viewport);
  root.append(container);

  const ctx = canvas.getContext('2d');
  let state, hold, view, polygon;
  function cancelHold() {
    hold?.chip.style.removeProperty('--p');
    hold = null;
  }
  container.onpointerdown = event => {
    const chip = event.target.closest('.minimap-neighbor[data-id]');
    if (!chip || chip.hidden || container.hidden || hold || event.button !== 0 || chip.classList.contains('is-locked')) return;
    const { id, i, j } = chip.dataset;
    hold = { target: { worldId: id, i: Number(i), j: Number(j) }, startTime: performance.now(), chip };
    chip.setPointerCapture?.(event.pointerId);
  };
  container.onpointerup = container.onpointercancel = container.onlostpointercapture = cancelHold;
  document.defaultView.addEventListener('blur', cancelHold);

  function render(next) {
    const { plot, heading, position, snapshot, neighbors } = next;
    const { u, v } = position;
    const size = MINIMAP_SIZE;
    if (plot !== state?.plot) {
      view = miniatureView(plot);
      polygon = shapePolygonInPlotMeters(plot)?.map(([x, z]) => {
        const point = view.project(x, z);
        return { x: point.x * size, y: point.y * size };
      });
    }
    if (position.i !== state?.position.i || position.j !== state?.position.j) cancelHold();
    if (position !== state?.position || heading !== state?.heading || snapshot !== state?.snapshot) {
      ctx.clearRect(0, 0, size, size);
      const meters = metersFromNormalised(u, v, plot);
      const point = view.project(meters.x, meters.z);
      const zoom = zoomFor(Math.max(Math.abs(u), Math.abs(v)));
      // Undo the projected heading (including the miniature's pitch) around the player.
      const rotation = Math.atan2(Math.sin(heading), Math.cos(heading) * -Math.sin(view.pose.pitch));
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate(rotation);
      ctx.scale(zoom, zoom);
      ctx.translate(-point.x * size, -point.y * size);
      ctx.fillStyle = biomeColor(next.biomeTags);
      if (pathPolygon(ctx, polygon)) {
        ctx.save();
        ctx.translate(0, 10);
        pathPolygon(ctx, polygon);
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 0.8;
        pathPolygon(ctx, polygon);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (snapshot) ctx.drawImage(snapshot, 0, 0, size, size);
      ctx.restore();
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.beginPath();
      ctx.moveTo(0, -17); ctx.lineTo(12, 13); ctx.lineTo(0, 8); ctx.lineTo(-12, 13); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'white'; ctx.stroke();
      ctx.fillStyle = '#1964f1'; ctx.fill();
      ctx.restore();
      const proximity = { west: -u, east: u, north: -v, south: v };
      const directions = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] };
      const cos = Math.cos(rotation), sin = Math.sin(rotation);
      for (const marker of markers) {
        const side = marker.dataset.side, info = neighbors[side];
        const expanded = proximity[side] >= NEIGHBOR_LABEL_THRESHOLD;
        marker.hidden = !info?.open;
        if (hold?.chip === marker && (marker.hidden || !info.visited || info.id !== hold.target.worldId
          || info.i !== hold.target.i || info.j !== hold.target.j)) cancelHold();
        if (marker.hidden) continue;
        const [dx, dy] = directions[side];
        marker.style.setProperty('--marker-x', `${50 + 42 * (dx * cos - dy * sin)}%`);
        marker.style.setProperty('--marker-y', `${50 + 42 * (dx * sin + dy * cos)}%`);
        if (marker.dataset.id !== info.id || marker.dataset.i !== String(info.i) || marker.dataset.j !== String(info.j)) {
          Object.assign(marker.dataset, { id: info.id, i: info.i, j: info.j });
          marker.firstChild.textContent = info.name;
        }
        marker.classList.toggle('expanded', expanded);
        marker.classList.toggle('is-locked', !info.visited);
        marker.setAttribute('aria-label', expanded ? info.name : side + ' exit');
        marker.setAttribute('aria-disabled', String(!info.visited));
      }
    }
    state = next;
    if (!hold) return;
    const progress = holdProgress(performance.now() - hold.startTime, HOLD_MS);
    hold.chip.style.setProperty('--p', String(progress));
    if (progress >= 1) {
      const { target } = hold;
      cancelHold();
      onTravel(target);
    }
  }

  return {
    toggle(force) {
      const next = force ?? container.hidden;
      container.hidden = !next;
      if (!next) cancelHold();
      return !container.hidden;
    },
    get visible() { return !container.hidden; },
    dismiss: cancelHold,
    hide() { container.hidden = true; cancelHold(); },
    render,
  };
}

/** Fullscreen overlay that draws the golden-spiral snapshot zoom during fast travel. */
export function createTravelOverlay(root) {
  const canvas = document.createElement('canvas');
  canvas.className = 'travel-overlay';
  canvas.hidden = true;
  root.append(canvas);
  const ctx = canvas.getContext('2d');

  function render({ snapshotAlpha, scale, rotation }, image, fallbackColor, width, height) {
    if (snapshotAlpha <= 0) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = snapshotAlpha;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(rotation);
    const side = Math.max(width, height) / scale;
    if (image) ctx.drawImage(image, -side / 2, -side / 2, side, side);
    else {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(-side / 2, -side / 2, side, side);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    show() { canvas.hidden = false; },
    hide() { canvas.hidden = true; ctx.clearRect(0, 0, canvas.width, canvas.height); },
    render,
    element: canvas,
  };
}
