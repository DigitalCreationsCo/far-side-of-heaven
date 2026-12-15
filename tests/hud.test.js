import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { authorsLine, createHud } from '../src/hud.js';

const manifests = [
  {
    id: 'frozen-battle',
    name: 'Frozen Battle',
    authors: [{ name: 'Zach Miller (millZach)', url: 'https://github.com/millZach' }],
    source: { repo: 'https://github.com/millZach/frozen-battle', license: 'MIT' },
    credits: ['Every ship is procedural code.'],
  },
  { id: 'vespera', name: 'Vespera', authors: [{ name: 'Zach Miller' }] },
];

function harness() {
  const dom = new JSDOM('<!doctype html><html><body><div id="hud"></div></body></html>');
  globalThis.document = dom.window.document;
  globalThis.CSS = { escape: text => text };
  const root = dom.window.document.getElementById('hud');
  const hud = createHud(root, manifests);
  return { dom, root, hud };
}

describe('credits HUD', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('lists every world in the panel as title, author, source and license', () => {
    const { root } = harness();
    const entries = [...root.querySelectorAll('.hud-panel li')];
    expect(entries).toHaveLength(2);
    expect(entries[0].querySelector('strong').textContent).toBe('Frozen Battle');
    const line = entries[0].querySelector('span').textContent;
    expect(line).toBe('Zach Miller (millZach) · source · MIT');
    expect(line).not.toContain('built by');
    expect(entries[0].querySelector('a[href="https://github.com/millZach"]')).not.toBeNull();
    expect(entries[0].querySelector('a[href="https://github.com/millZach/frozen-battle"]')).not.toBeNull();
    expect(entries[1].querySelector('span').textContent).toBe('Zach Miller');
  });

  it('hides the panel description and keeps the panel closed until opened', () => {
    const { root, hud } = harness();
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
    expect(root.querySelector('.hud-panel > p').hidden).toBe(true);
    hud.togglePanel(true);
    expect(root.querySelector('.hud-panel').hidden).toBe(false);
    expect(root.querySelector('.hud-button').getAttribute('aria-expanded')).toBe('true');
  });

  it('shows the visible worlds without source or license and reveals the see-all-credits link', () => {
    const { root, hud } = harness();
    const elementCredits = root.querySelector('.hud-credits');
    const elementMore = root.querySelector('.hud-credits-more');
    expect(elementMore.hidden).toBe(true);

    hud.showCredits([{ manifest: manifests[0], weight: 1 }]);
    const card = elementCredits.querySelector('.hud-credit');
    expect(card.querySelector('strong').textContent).toBe('Frozen Battle');
    expect(card.querySelector('span').textContent).toBe('Zach Miller (millZach)');
    expect(card.textContent).not.toContain('source');
    expect(card.textContent).not.toContain('MIT');
    expect(card.querySelectorAll('a')).toHaveLength(1);
    expect(card.style.opacity).toBe('1');
    expect(elementMore.hidden).toBe(false);

    hud.showCredits([{ manifest: manifests[0], weight: 0.1 }, { manifest: manifests[1], weight: 0.5 }]);
    expect(elementCredits.querySelectorAll('.hud-credit')).toHaveLength(2);
    expect(elementCredits.querySelector('.hud-credit').style.opacity).toBe('0.35');

    hud.showCredits([]);
    expect(elementCredits.querySelectorAll('.hud-credit')).toHaveLength(0);
    expect(elementMore.hidden).toBe(true);
  });

  it('opens the panel from the see-all-credits link and hides the on-screen stack', () => {
    const { root, hud } = harness();
    hud.showCredits([{ manifest: manifests[1], weight: 1 }]);
    root.querySelector('.hud-credits-more').click();
    expect(root.querySelector('.hud-panel').hidden).toBe(false);
    expect(root.querySelector('.hud-credits').hidden).toBe(true);

    root.querySelector('.hud-button').click();
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
    expect(root.querySelector('.hud-credits').hidden).toBe(false);
  });

  it('toggles with C and closes with Escape', () => {
    const { dom, root } = harness();
    const key = code => dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code }));
    key('KeyC');
    expect(root.querySelector('.hud-panel').hidden).toBe(false);
    key('Escape');
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
    key('KeyC');
    key('KeyC');
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
  });

  it('reports world status on the matching panel entry', () => {
    const { root, hud } = harness();
    hud.showStatus({ id: 'vespera', status: 'failed', error: new Error('boom') });
    expect(root.querySelector('li[data-world="vespera"] em').textContent).toBe('failed to load: boom');
    hud.showStatus({ id: 'vespera', status: 'loading' });
    expect(root.querySelector('li[data-world="vespera"] em').textContent).toBe('loading…');
    hud.showStatus({ id: 'vespera', status: 'ready' });
    expect(root.querySelector('li[data-world="vespera"] em').textContent).toBe('');
    expect(() => hud.showStatus({ id: 'missing', status: 'ready' })).not.toThrow();
  });

  it('escapes hostile names and refuses non-http author urls', () => {
    const { root } = harness();
    expect(root.querySelector('.hud-panel li strong').textContent).toBe('Frozen Battle');
    const hostile = { id: 'x', name: '<script>&', authors: [{ name: 'A "B"', url: 'javascript:alert(1)' }] };
    expect(authorsLine(hostile)).toBe('A "B"');
    const dom = new JSDOM('<!doctype html><html><body><div id="hud"></div></body></html>');
    globalThis.document = dom.window.document;
    globalThis.CSS = { escape: text => text };
    const hostileRoot = dom.window.document.getElementById('hud');
    createHud(hostileRoot, [hostile]);
    const entry = hostileRoot.querySelector('.hud-panel li');
    expect(entry.querySelector('strong').textContent).toBe('<script>&');
    expect(entry.querySelector('a')).toBeNull();
    expect(entry.querySelector('span').textContent).toBe('A "B"');
  });

  it('exits pointer lock when the panel opens and falls back to a generic failure message', () => {
    const { dom, root, hud } = harness();
    const exitPointerLock = vi.fn();
    Object.defineProperty(dom.window.document, 'pointerLockElement', { configurable: true, value: root });
    dom.window.document.exitPointerLock = exitPointerLock;
    hud.togglePanel(true);
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    hud.showStatus({ id: 'vespera', status: 'failed' });
    expect(root.querySelector('li[data-world="vespera"] em').textContent).toBe('failed to load: unknown error');
  });

  it('joins author names for the plain-text credits line', () => {
    expect(authorsLine(manifests[0])).toBe('Zach Miller (millZach)');
  });
});
