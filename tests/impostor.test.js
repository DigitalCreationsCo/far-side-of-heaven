import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { createSnapshotCache, miniatureView, impostorView } from '../src/snapshot.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { mapPreference } from '../src/minimap.js';
import { createMinimap } from '../src/hud.js';
import { exceedsViewBounds } from '../src/performance.js';

const plot = { edges: { west: 10, east: 30, north: 20, south: 20 } };
describe('camera impostors', () => {
  it('projects the asymmetric footprint and accounts for pitch', () => {
    const view = miniatureView(plot);
    expect(view.project(10, 0)).toEqual({ x: 0.5, y: 0.5 });
    expect(view.project(30, 20).y).toBeCloseTo(0.5 + 20 * Math.sin(Math.PI / 2) / view.span);
    expect(view.project(-10, 0).x).toBeCloseTo(1 - view.project(30, 0).x);
  });
  it('reprojects small translations in camera coordinates and invalidates large turns', () => {
    const pose = { x: 0, y: 2, z: 0, heading: Math.PI / 2, pitch: 0 };
    const next = { ...pose, x: -0.2 };
    expect(impostorView(pose).toSource(next).elements[14]).toBeCloseTo(-0.2);
    expect(exceedsViewBounds(pose, next)).toBe(false);
    expect(exceedsViewBounds(pose, { ...next, pitch: 0.2 })).toBe(true);
  });
  it('issues one capture across 600 eligible frames and avoids concurrent readbacks', async () => {
    const capture = vi.fn(world => world.id);
    const cache = createSnapshotCache(capture);
    const world = { id: 'a', status: 'ready', drawn: true };
    const pending = cache.update(world, 0, 16);
    cache.update(world, 16, 16);
    await pending;
    for (let i = 2; i < 600; i++) cache.update(world, 16 * i, 16);
    expect(capture).toHaveBeenCalledOnce();
    expect(cache.get('a')).toBe('a');
    const slow = { ...world, id: 'b' };
    cache.update(slow, 10000, 45);
    expect(capture).toHaveBeenCalledOnce();
    await cache.update(slow, 10601, 45);
    expect(cache.get('b')).toBe('b');
  });
  it('expands only open sides in their outer fifth and retracts at the centre', () => {
    const dom = new JSDOM('<body></body>');
    globalThis.document = dom.window.document;
    dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} });
    const map = createMinimap(document.body);
    expect(map.visible).toBe(false);
    map.toggle();
    const neighbors = Object.fromEntries(['west','north','east','south'].map(side =>
      [side, { id: side, name: side, i: 1, j: 0, open: side !== 'south' }]));
    const realPlot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 20 } }, {});
    const draw = (u,v) => map.render({ position: { i: 0,j: 0,u,v }, plot: realPlot, heading: 0, neighbors });
    draw(0.8,-0.9);
    expect(document.querySelectorAll('.expanded')).toHaveLength(2);
    expect(document.querySelector('[data-side=south]').hidden).toBe(true);
    draw(0,0);
    expect(document.querySelectorAll('.expanded')).toHaveLength(0);
  });

  it('rotates the miniature and exit directions while keeping the player arrow upright', () => {
    const dom = new JSDOM('<body></body>');
    globalThis.document = dom.window.document;
    const rotate = vi.fn();
    dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({ rotate }, { get: (target, key) => target[key] ?? (() => {}) });
    const map = createMinimap(document.body);
    const neighbors = Object.fromEntries(['west','north','east','south'].map(side =>
      [side, { id: side, name: side, i: 0, j: 0, open: true }]));
    const realPlot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 20 } }, {});
    const position = { i: 0, j: 0, u: 0, v: 0 };
    map.render({ position, plot: realPlot, heading: Math.PI / 2, neighbors });
    expect(rotate).toHaveBeenCalledExactlyOnceWith(Math.PI / 2);
    const marker = side => document.querySelector(`[data-side=${side}]`);
    expect(parseFloat(marker('west').style.getPropertyValue('--marker-y'))).toBeCloseTo(8);
    expect(parseFloat(marker('north').style.getPropertyValue('--marker-x'))).toBeCloseTo(92);
    map.render({ position, plot: realPlot, heading: -Math.PI / 2, neighbors });
    expect(rotate).toHaveBeenLastCalledWith(-Math.PI / 2);
    expect(parseFloat(marker('east').style.getPropertyValue('--marker-y'))).toBeCloseTo(8);
  });

  it('allows hold-to-travel only on open, previously visited neighbor markers', () => {
    const dom = new JSDOM('<body></body>');
    globalThis.document = dom.window.document;
    dom.window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {} });
    const onTravel = vi.fn();
    const map = createMinimap(document.body, { onTravel });
    map.toggle(true);
    const container = document.querySelector('.minimap');
    const plot = createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 20 } }, {});
    const neighbors = {
      west: { id: 'visited', name: 'Visited neighbor', i: -1, j: 0, open: true, visited: true },
      east: { id: 'new', name: 'New neighbor', i: 1, j: 0, open: true, visited: false },
      north: { id: 'closed', name: 'Closed neighbor', i: 0, j: -1, open: false, visited: true },
    };
    const draw = () => map.render({ position: { i: 0, j: 0, u: 0, v: 0 }, plot, heading: 0, neighbors });
    const press = target => container.onpointerdown({ target, button: 0, pointerId: 1 });
    const marker = side => container.querySelector(`[data-side=${side}]`);
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      draw();
      expect(container.querySelectorAll('button')).toHaveLength(4);
      expect(container.querySelector('ul')).toBeNull();
      press(marker('east'));
      press(marker('north'));
      press(container.querySelector('canvas'));
      now.mockReturnValue(700);
      draw();
      expect(onTravel).not.toHaveBeenCalled();

      press(marker('west'));
      now.mockReturnValue(1299);
      draw();
      expect(onTravel).not.toHaveBeenCalled();
      now.mockReturnValue(1300);
      draw();
      expect(onTravel).toHaveBeenCalledExactlyOnceWith({ worldId: 'visited', i: -1, j: 0 });

      press(marker('west'));
      neighbors.west.open = false;
      now.mockReturnValue(2000);
      draw();
      expect(onTravel).toHaveBeenCalledOnce();
    } finally {
      now.mockRestore();
    }
  });
});

it('keeps the map off initially, persists both choices and tolerates blocked storage', () => {
  const storage = new JSDOM('', { url: 'https://example.org' }).window.localStorage;
  const preference = mapPreference(storage);
  expect(preference.enabled).toBe(false);
  preference.toggle();
  expect(mapPreference(storage).enabled).toBe(true);
  mapPreference(storage).toggle();
  expect(mapPreference(storage).enabled).toBe(false);
  expect(mapPreference(null).toggle()).toBe(true);
});
