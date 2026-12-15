// On-screen credits. Every world shows its builders while it is visible, and the credits panel
// lists every registered world, so nobody's work appears uncredited.
import { APP_NAME } from './app-name.js';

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

/** On-screen entry: just the world and who built it, with the panel one link away. */
function onScreenCreditMarkup(manifest) {
  return `<strong>${escapeHtml(manifest.name)}</strong><span>${authorsMarkup(manifest)}</span>`;
}

export function createHud(root, manifests) {
  root.innerHTML = `
    <div class="hud-credits" aria-live="polite">
      <button class="hud-credits-more" type="button" aria-controls="hud-panel" hidden>See all credits</button>
    </div>
    <button class="hud-button" type="button" aria-expanded="false" aria-controls="hud-panel">Credits</button>
    <p class="hud-help">Click to look · WASD to walk · Shift to run · E / Q to rise and sink · C for credits · P for performance</p>
    <section class="hud-panel" id="hud-panel" hidden aria-label="Credits">
      <h2>${APP_NAME}</h2>
      <p hidden>One walkable world stitched from three.js worlds made by different builders. Each world keeps its own code, lighting and rendering pipeline.</p>
      <ul>${manifests.map(manifest => `<li data-world="${escapeHtml(manifest.id)}">${creditMarkup(manifest)}${
        manifest.credits?.length ? `<small>${manifest.credits.map(escapeHtml).join('<br>')}</small>` : ''}<em></em></li>`).join('')}</ul>
      <p><small>three.js is used under the MIT license.</small></p>
    </section>`;
  const elementCredits = root.querySelector('.hud-credits'), elementButton = root.querySelector('.hud-button');
  const elementCreditsMore = root.querySelector('.hud-credits-more');
  const elementPanel = root.querySelector('.hud-panel'), elementHelp = root.querySelector('.hud-help');
  const cards = new Map();

  function togglePanel(open = elementPanel.hidden) {
    elementPanel.hidden = !open;
    elementCredits.hidden = open;
    elementButton.setAttribute('aria-expanded', String(open));
    if (open && document.pointerLockElement) document.exitPointerLock();
  }
  elementButton.addEventListener('click', () => togglePanel());
  elementCreditsMore.addEventListener('click', () => togglePanel(true));
  document.addEventListener('keydown', event => {
    if (event.code === 'KeyC' && !event.metaKey && !event.ctrlKey && !event.altKey) togglePanel();
    if (event.code === 'Escape' && !elementPanel.hidden) togglePanel(false);
  });
  setTimeout(() => elementHelp.classList.add('hud-help-faded'), 12000);

  /** @param visible list of { manifest, weight } for the worlds currently on screen */
  function showCredits(visible) {
    const idsVisible = new Set(visible.map(entry => entry.manifest.id));
    elementCreditsMore.hidden = idsVisible.size === 0;
    for (const [id, card] of cards) if (!idsVisible.has(id)) { card.remove(); cards.delete(id); }
    for (const { manifest, weight } of visible) {
      let card = cards.get(manifest.id);
      if (!card) {
        card = document.createElement('div');
        card.className = 'hud-credit';
        card.innerHTML = onScreenCreditMarkup(manifest);
        cards.set(manifest.id, card);
        elementCredits.append(card);
      }
      card.style.opacity = String(Math.max(0.35, Math.min(1, weight * 2)));
      card.style.order = String(Math.round((1 - weight) * 100));
    }
  }

  function showStatus(world) {
    const elementStatus = elementPanel.querySelector(`li[data-world="${CSS.escape(world.id)}"] em`);
    if (!elementStatus) return;
    elementStatus.textContent = world.status === 'failed' ? `failed to load: ${world.error?.message ?? 'unknown error'}`
      : world.status === 'loading' ? 'loading…' : '';
  }

  return { showCredits, showStatus, togglePanel };
}
