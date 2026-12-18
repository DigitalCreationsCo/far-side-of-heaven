import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { authorsLine, createHud, createVersionNote } from '../src/hud.js';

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

function harness(actions) {
  const dom = new JSDOM('<!doctype html><html><body><div id="hud"></div></body></html>', { url: 'https://example.org' });
  globalThis.document = dom.window.document;
  globalThis.CSS = { escape: text => text };
  const root = dom.window.document.getElementById('hud');
  const hud = createHud(root, manifests, actions);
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

  it('shows only the occupied world without source or license', () => {
    const { root, hud } = harness();
    const elementCredits = root.querySelector('.hud-credits');

    hud.showCredits(manifests[0]);
    const card = elementCredits.querySelector('.hud-credit');
    expect(card.querySelector('strong').textContent).toBe('Frozen Battle');
    expect(card.querySelector('span').textContent).toBe('Zach Miller (millZach)');
    expect(card.textContent).not.toContain('source');
    expect(card.textContent).not.toContain('MIT');
    expect(card.querySelectorAll('a')).toHaveLength(1);
    expect(card.style.opacity).toBe('');
    expect(elementCredits.querySelector('button')).toBeNull();

    hud.showCredits(manifests[1]);
    expect(elementCredits.querySelectorAll('.hud-credit')).toHaveLength(1);
    expect(elementCredits.querySelector('strong').textContent).toBe('Vespera');
    expect(card.isConnected).toBe(false);

    hud.showCredits(null);
    expect(elementCredits.querySelectorAll('.hud-credit')).toHaveLength(0);
  });

  it('hides the on-screen stack while the panel is open', () => {
    const { root, hud } = harness();
    hud.showCredits(manifests[1]);
    root.querySelector('.hud-button').click();
    expect(root.querySelector('.hud-panel').hidden).toBe(false);
    expect(root.querySelector('.hud-credits').hidden).toBe(true);

    root.querySelector('.hud-button').click();
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
    expect(root.querySelector('.hud-credits').hidden).toBe(false);
  });

  it('toggles with O and closes with Escape', () => {
    const { dom, root } = harness();
    const key = code => dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code }));
    key('KeyO');
    expect(root.querySelector('.hud-panel').hidden).toBe(false);
    key('Escape');
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
    key('KeyO');
    key('KeyO');
    expect(root.querySelector('.hud-panel').hidden).toBe(true);
  });

  it('opens keys from the menu, interface and K, and closes with Escape', () => {
    const suspend = vi.fn();
    const { dom, root } = harness({ suspend });
    const key = code => dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code }));
    const panel = root.querySelector('#keys-panel');
    key('KeyK');
    expect(panel.hidden).toBe(false);
    expect(suspend).toHaveBeenLastCalledWith(true);
    key('Escape');
    expect(panel.hidden).toBe(true);
    expect(suspend).toHaveBeenLastCalledWith(false);
    key('Escape');
    root.querySelector('[data-action="keys"]').click();
    expect(panel.hidden).toBe(false);
    expect(root.querySelector('nav').hasAttribute('inert')).toBe(true);
    key('KeyO');
    expect(panel.hidden).toBe(true);
    expect(root.querySelector('#hud-panel').hidden).toBe(false);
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

it('closes the menu before invoking each shortcut and clears movement', () => {
  const actions = { suspend: vi.fn(), performance: vi.fn(), map: vi.fn() };
  const { dom, root } = harness(actions);
  const press = code => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code }));
  press('Escape');
  expect(actions.suspend).toHaveBeenLastCalledWith(true);
  root.querySelector('[data-action=performance]').click();
  expect(actions.performance).toHaveBeenCalledOnce();
  expect(root.classList.contains('menu-open')).toBe(false);
  expect(actions.suspend).toHaveBeenLastCalledWith(false);
  press('Escape');
  press('KeyM');
  expect(actions.map).toHaveBeenCalledOnce();
  expect(root.querySelector('nav').hasAttribute('inert')).toBe(true);
  press('Escape');
  press('KeyO');
  expect(root.querySelector('dialog').hidden).toBe(false);
  expect(root.classList.contains('menu-open')).toBe(false);
});

it('releases a locked pointer on Escape and opens the menu only on the next press', () => {
  const actions = { suspend: vi.fn() };
  const { dom, root } = harness(actions);
  const doc = dom.window.document;
  let locked = root;
  Object.defineProperty(doc, 'pointerLockElement', { get: () => locked });
  doc.hasFocus = () => true;
  doc.exitPointerLock = vi.fn(() => {
    locked = null;
    doc.dispatchEvent(new dom.window.Event('pointerlockchange'));
  });
  const escape = () => doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'Escape' }));
  escape();
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  expect(root.classList.contains('menu-open')).toBe(false);
  expect(actions.suspend).not.toHaveBeenCalled();
  escape();
  expect(root.classList.contains('menu-open')).toBe(true);
  expect(actions.suspend).toHaveBeenLastCalledWith(true);
  escape();
  expect(root.classList.contains('menu-open')).toBe(false);
  // Browsers can consume Escape themselves and emit only pointerlockchange.
  locked = root;
  doc.dispatchEvent(new dom.window.Event('pointerlockchange'));
  locked = null;
  doc.dispatchEvent(new dom.window.Event('pointerlockchange'));
  expect(root.classList.contains('menu-open')).toBe(false);
  escape();
  expect(root.classList.contains('menu-open')).toBe(true);
});

it('switches and saves the theme without closing the menu', () => {
  const { dom, root } = harness();
  const theme = root.querySelector('[data-action=theme]');
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code: 'Escape' }));
  expect(dom.window.document.documentElement.dataset.theme).toBe('dark');
  theme.click();
  expect(dom.window.document.documentElement.dataset.theme).toBe('light');
  expect(dom.window.localStorage.getItem('fsoh-theme')).toBe('light');
  expect(root.classList.contains('menu-open')).toBe(true);
  theme.click();
  expect(dom.window.document.documentElement.dataset.theme).toBe('dark');
  expect(dom.window.localStorage.getItem('fsoh-theme')).toBe('dark');
});

it('dissolves the outgoing title and reveals the latest name', async () => {
  const { hud, root } = harness();
  const credits = root.querySelector('.hud-credits');
  hud.showCredits(manifests[0]);
  const { promise, resolve } = Promise.withResolvers();
  credits.animate = vi.fn(() => ({ finished: promise }));
  hud.showCredits(manifests[1]);
  hud.showCredits({ ...manifests[1], name: 'Next' });
  expect(credits.animate.mock.calls[0][0]).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  expect(credits.textContent).toContain('Frozen Battle');
  resolve();
  await promise;
  expect(credits.children).toHaveLength(1);
  expect(credits.querySelector('strong').textContent).toBe('Next');
  expect(credits.animate.mock.calls[1][0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  expect(credits.animate.mock.calls[1][1]).toMatchObject({ duration: 500 });
});

describe('version note', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const dom = new JSDOM('<!doctype html><html><body></body></html>');
    globalThis.document = dom.window.document;
  });

  it('mounts hidden on the body with the build copy', () => {
    createVersionNote('0.1.0');
    const elementNote = document.getElementById('version-note');
    expect(elementNote.hidden).toBe(true);
    expect(elementNote.parentElement).toBe(document.body);
    expect(elementNote.textContent).toBe('Version 0.1.0. Bugs and unfinished edges are expected.');
  });

  it('holds quietly, fades, then hides on its own clock', () => {
    const note = createVersionNote('0.1.0', { holdMs: 100, fadeMs: 50 });
    const elementNote = document.getElementById('version-note');
    note.show();
    expect(elementNote.hidden).toBe(false);
    expect(elementNote.classList.contains('fading')).toBe(false);
    vi.advanceTimersByTime(100);
    expect(elementNote.classList.contains('fading')).toBe(true);
    expect(elementNote.hidden).toBe(false);
    vi.advanceTimersByTime(50);
    expect(elementNote.hidden).toBe(true);
  });

  it('restarts the lifecycle when shown again and dismiss hides at once', () => {
    const note = createVersionNote('0.1.0', { holdMs: 100, fadeMs: 50 });
    const elementNote = document.getElementById('version-note');
    note.show();
    vi.advanceTimersByTime(80);
    note.show();
    vi.advanceTimersByTime(80);
    expect(elementNote.hidden).toBe(false);
    expect(elementNote.classList.contains('fading')).toBe(false);
    note.dismiss();
    expect(elementNote.hidden).toBe(true);
    expect(elementNote.classList.contains('fading')).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(elementNote.hidden).toBe(true);
  });
});
