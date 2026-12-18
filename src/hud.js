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
      <button data-action="keys" aria-expanded="false" aria-controls="keys-panel">Keys <kbd>K</kbd></button>
      <button data-action="performance">Performance <kbd>P</kbd></button>
      <button data-action="map">Minimap <kbd>M</kbd></button>
      <button data-action="theme" aria-label="Toggle theme"><span></span> <kbd>L</kbd></button>
    </div></div></nav>
    <p class="hud-help">Click to look · WASD move · Q / E turn · Shift run · Tap Space to jump · Hold Space to rise · C descend</p>
    <dialog class="hud-panel" id="hud-panel" hidden aria-label="Credits">
      <header><h2>Credits</h2><button aria-label="Close credits">×</button></header>
      <span class="app-name">${APP_NAME}</span>
      <p hidden>One walkable world stitched from three.js worlds made by different builders. Each world keeps its own code, lighting and rendering pipeline.</p>
      <ul>${manifests.map(manifest => `<li data-world="${escapeHtml(manifest.id)}">${creditMarkup(manifest)}${
        manifest.credits?.length ? `<small>${manifest.credits.map(escapeHtml).join('<br>')}</small>` : ''}<em></em></li>`).join('')}</ul>
      <p><small>three.js is used under the MIT license.</small></p>
    </dialog>
    <dialog class="compact-hud keys-panel" id="keys-panel" hidden aria-label="Keys">
      <header class="compact-hud-header">
        <div><strong>Keys</strong></div>
        <button type="button" aria-label="Close keys (K)">K</button>
      </header>
      <section class="compact-hud-section"><h2>Movement</h2><dl>
        <div><dt>Move</dt><dd>W A S D / ↑ ↓</dd></div>
        <div><dt>Turn</dt><dd>Q E / ← →</dd></div>
        <div><dt>Look</dt><dd>Click and move mouse</dd></div>
        <div><dt>Run</dt><dd>Shift</dd></div>
        <div><dt>Jump</dt><dd>Tap Space</dd></div>
        <div><dt>Ascend</dt><dd>Hold Space</dd></div>
        <div><dt>Hover after flight</dt><dd>Release Space</dd></div>
        <div><dt>Descend</dt><dd>C</dd></div>
      </dl></section>
      <section class="compact-hud-section"><h2>Interface</h2><dl>
        <div><dt>Menu</dt><dd>Esc</dd></div>
        <div><dt>Keys</dt><dd>K</dd></div>
        <div><dt>Minimap</dt><dd>M</dd></div>
        <div><dt>Performance</dt><dd>P</dd></div>
        <div><dt>Credits</dt><dd>O</dd></div>
        <div><dt>Toggle theme</dt><dd>L</dd></div>
      </dl></section>
    </dialog>`;
  const elementCredits = root.querySelector('.hud-credits'), elementButton = root.querySelector('.hud-button');
  const elementPanel = root.querySelector('.hud-panel'), elementHelp = root.querySelector('.hud-help');
  const keysPanel = root.querySelector('#keys-panel');
  const keysButtons = root.querySelectorAll('[aria-controls="keys-panel"]');
  const menu = root.querySelector('nav');
  const themeButton = menu.querySelector('[data-action="theme"]');
  const themeRoot = root.ownerDocument.documentElement;
  function updateTheme() {
    const theme = themeRoot.dataset.theme === 'light' ? 'light' : 'dark';
    themeRoot.dataset.theme = theme;
    themeButton.querySelector('span').textContent = theme === 'dark' ? 'Dark Theme' : 'Light Theme';
    root.ownerDocument.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0c10' : '#f8fafc');
  }
  updateTheme();
  let opened = false;
  function releaseMouse() {
    if (!document.pointerLockElement) return;
    document.exitPointerLock();
  }
  function sync() {
    const blocked = opened || !elementPanel.hidden || !keysPanel.hidden;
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
    if (open && !keysPanel.hidden) toggleKeys(false);
    elementPanel.hidden = !open;
    elementCredits.hidden = open;
    elementButton.setAttribute('aria-expanded', String(open));
    if (open) elementPanel.showModal?.();
    else elementPanel.close?.();
    sync();
  }
  function toggleKeys(open = keysPanel.hidden) {
    if (opened) setMenu(false);
    if (open && !elementPanel.hidden) togglePanel(false);
    keysPanel.hidden = !open;
    elementCredits.hidden = open;
    for (const button of keysButtons) button.setAttribute('aria-expanded', String(open));
    if (open) keysPanel.showModal?.();
    else keysPanel.close?.();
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
    else if (action === 'keys') toggleKeys();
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
  keysPanel.querySelector('button').onclick = () => toggleKeys(false);
  keysPanel.oncancel = event => { event.preventDefault(); toggleKeys(false); };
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
      else if (!keysPanel.hidden) toggleKeys(false);
      else setMenu(!opened);
    } else if (event.code === 'KeyO') run('credits');
    else if (event.code === 'KeyK') run('keys');
    else if (keysPanel.hidden && elementPanel.hidden && event.code === 'KeyM') run('map');
    else if (keysPanel.hidden && elementPanel.hidden && event.code === 'KeyP') run('performance');
    else if (event.code === 'KeyL') toggleTheme();
  });
  setTimeout(() => elementHelp.classList.add('hud-help-faded'), 12000);

  // Coalesce rapid crossings while the outgoing title dissolves.
  let current, pending, fading = false, creditsFadeTimer, titleAnimation;
  const easing = 'cubic-bezier(.25, .46, .45, .94)';
  function showCredits(manifest) {
    pending = manifest;
    if (fading || current === pending) return;
    clearTimeout(creditsFadeTimer);
    const animate = !document.defaultView.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      && elementCredits.animate;

    const mount = () => {
      fading = false;
      current = pending;
      elementCredits.replaceChildren();
      if (!current) return;
      const card = document.createElement('div');
      card.className = 'hud-credit';
      card.innerHTML = onScreenCreditMarkup(current);
      elementCredits.append(card);
      if (animate) titleAnimation = elementCredits.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 500, easing,
      });
      creditsFadeTimer = setTimeout(() => {
        if (!animate || elementCredits.hidden) {
          elementCredits.replaceChildren();
          return;
        }
        fading = true;
        titleAnimation = elementCredits.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 400, easing,
        });
        const finish = () => {
          fading = false;
          elementCredits.replaceChildren();
          if (current !== pending) mount();
        };
        titleAnimation.finished.then(finish, finish);
      }, 5000);
    };

    if (!current || !animate || elementCredits.hidden || !elementCredits.firstElementChild) return mount();
    fading = true;
    titleAnimation?.cancel?.();
    titleAnimation = elementCredits.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 400, easing,
    });
    titleAnimation.finished.then(mount, mount);
  }

  function showStatus(world) {
    const elementStatus = elementPanel.querySelector(`li[data-world="${CSS.escape(world.id)}"] em`);
    if (!elementStatus) return;
    elementStatus.textContent = world.status === 'failed' ? `failed to load: ${world.error?.message ?? 'unknown error'}`
      : world.status === 'loading' ? 'loading…' : '';
  }

  return { showCredits, showStatus, togglePanel, releaseMouse };
}

// --- Version note ---------------------------------------------------------------------------

/**
 * Quiet one-line build notice pinned to the bottom edge. It is created hidden and only
 * `show()` starts the hold-then-fade lifecycle, so callers decide when the scene has opened.
 * Lives on document.body (outside the HUD root, whose innerHTML createHud owns).
 */
export function createVersionNote(version, { holdMs = 3500, fadeMs = 600 } = {}) {
  const elementNote = document.createElement('p');
  elementNote.id = 'version-note';
  elementNote.hidden = true;
  const elementText = document.createElement('span');
  elementText.textContent = `Version ${version}. Bugs and unfinished edges are expected.`;
  elementNote.append(elementText);
  document.body.append(elementNote);

  let timers = [];
  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  };

  return {
    show() {
      clearTimers();
      elementNote.classList.remove('fading');
      elementNote.hidden = false;
      timers = [
        setTimeout(() => {
          elementNote.classList.add('fading');
          timers = [setTimeout(() => { elementNote.hidden = true; }, fadeMs)];
        }, holdMs),
      ];
    },
    dismiss() {
      clearTimers();
      elementNote.hidden = true;
      elementNote.classList.remove('fading');
    },
  };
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

// Convert the cached overhead raster once per theme. A muted tonal map retains
// authored geometry while suppressing the colour and lighting of the live world.
function architecturalMiniature(snapshot, dark) {
  const canvas = document.createElement('canvas');
  canvas.width = snapshot.width;
  canvas.height = snapshot.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(snapshot, 0, 0);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const { width, height } = canvas;
  const luminance = new Float32Array(width * height);
  for (let i = 0; i < luminance.length; i++) {
    const p = i * 4;
    luminance[i] = (.2126 * data[p] + .7152 * data[p + 1] + .0722 * data[p + 2]) * data[p + 3] / 255;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, p = i * 4;
    if (!data[p + 3]) continue;
    const tone = luminance[i] / 255;
    const dx = luminance[y * width + Math.min(width - 1, x + 1)] - luminance[y * width + Math.max(0, x - 1)];
    const dy = luminance[Math.min(height - 1, y + 1) * width + x] - luminance[Math.max(0, y - 1) * width + x];
    const edge = Math.min(1, Math.hypot(dx, dy) / 85);
    const value = dark ? 36 + tone * 22 + edge * 49 : 218 + tone * 32 - edge * 58;
    data[p] = value;
    data[p + 1] = value + (dark ? 8 : 3);
    data[p + 2] = value + (dark ? 13 : 5);
    data[p + 3] *= .86;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export function createMinimap(root, { onTravel = () => {} } = {}) {
  const container = document.createElement('div');
  container.className = 'minimap';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Minimap');
  container.hidden = true;
  const canvas = document.createElement('canvas');
  canvas.className = 'minimap-canvas';
  canvas.setAttribute('aria-hidden', 'true');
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
  const name = document.createElement('div');
  name.className = 'minimap-name';
  name.hidden = true;
  container.append(viewport, name);
  root.append(container);

  const ctx = canvas.getContext('2d');
  let state, hold, view, polygon, stylized, stylizedSource, stylizedTheme;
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
  // Native keyboard and assistive-technology activation. Pointer travel still requires a hold.
  container.onclick = event => {
    const chip = event.target.closest('.minimap-neighbor[data-id]');
    if (event.detail !== 0 || !chip || chip.hidden || container.hidden || chip.classList.contains('is-locked')) return;
    onTravel({ worldId: chip.dataset.id, i: Number(chip.dataset.i), j: Number(chip.dataset.j) });
  };
  container.onkeydown = event => {
    const chip = event.target.closest('.minimap-neighbor[data-id]');
    if (event.code !== 'Space' || !chip) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && !chip.classList.contains('is-locked')) chip.click();
  };
  document.defaultView.addEventListener('blur', cancelHold);

  function render(next) {
    const { plot, heading, position, snapshot, neighbors } = next;
    const { u, v } = position;
    const size = MINIMAP_SIZE;
    const dark = document.documentElement.dataset.theme !== 'light';
    if (snapshot && (snapshot !== stylizedSource || dark !== stylizedTheme)) {
      stylized = architecturalMiniature(snapshot, dark);
      stylizedSource = snapshot;
      stylizedTheme = dark;
    }
    if (next.name !== state?.name) {
      name.textContent = next.name ?? '';
      name.hidden = !next.name;
    }
    if (plot !== state?.plot) {
      view = miniatureView(plot);
      polygon = shapePolygonInPlotMeters(plot)?.map(([x, z]) => {
        const point = view.project(x, z);
        return { x: point.x * size, y: point.y * size };
      });
    }
    if (position.i !== state?.position.i || position.j !== state?.position.j) cancelHold();
    if (position !== state?.position || heading !== state?.heading || snapshot !== state?.snapshot || dark !== state?.dark || neighbors !== state?.neighbors) {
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
      ctx.fillStyle = dark ? '#32444e99' : '#d5e1e5bb';
      if (pathPolygon(ctx, polygon)) {
        ctx.fill();
        ctx.lineWidth = 1.2 / zoom;
        ctx.strokeStyle = dark ? '#93a9b46b' : '#70859180';
        ctx.stroke();
      }
      if (snapshot && stylized) ctx.drawImage(stylized, 0, 0, size, size);
      ctx.restore();
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(10, 10); ctx.lineTo(0, 6); ctx.lineTo(-10, 10); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = dark ? '#e5f8ff' : '#365e77'; ctx.stroke();
      ctx.fillStyle = dark ? '#38bdf8' : '#0ea5e9'; ctx.fill();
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
        marker.style.setProperty('--pin-height', `${Math.max(5, Math.min(15, 10 + (info.height ?? 0) * 0.1))}px`);
        marker.classList.toggle('expanded', expanded);
        marker.classList.toggle('is-locked', !info.visited);
        marker.setAttribute('aria-label', `${info.name}, ${info.visited ? 'visited' : 'newly discovered'}, ${side} exit`);
        marker.setAttribute('aria-disabled', String(!info.visited));
      }
    }
    state = { ...next, dark };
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

/** Composites one captured wireframe at a time over the theme's atmospheric field. */
export function createTravelOverlay(root) {
  const overlay = document.createElement('div');
  overlay.className = 'travel-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  const field = document.createElement('div');
  field.className = 'travel-field';
  const canvas = document.createElement('canvas');
  canvas.className = 'travel-wireframe';
  overlay.append(field, canvas);
  root.append(overlay);

  function render({ fieldAlpha, wireAlpha, build, assembly = 1 }) {
    field.style.opacity = fieldAlpha;
    canvas.style.opacity = wireAlpha;
    // Clear from the ground up, with a soft leading edge so the linework
    // resolves into the live destination rather than revealing a hard wipe.
    const edge = 100 - build * 125;
    const mask = build > 0 ? `linear-gradient(to bottom, black ${edge}%, transparent ${edge + 25}%)` : 'none';
    field.style.maskImage = mask;
    const assembling = 100 - assembly * 125;
    canvas.style.maskImage = assembly < 1
      ? `linear-gradient(to bottom, transparent ${assembling}%, black ${assembling + 25}%)`
      : mask;
  }

  return {
    show() {
      canvas.width = canvas.height = 1;
      render({ fieldAlpha: 0, wireAlpha: 0, build: 0 });
      overlay.hidden = false;
    },
    hide() { overlay.hidden = true; canvas.width = canvas.height = 1; },
    render,
    canvas,
    element: overlay,
  };
}
