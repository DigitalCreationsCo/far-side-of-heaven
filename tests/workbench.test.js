import { afterEach, describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createBoundaryPlot } from '../src/boundaries.js';
import { TUNING_DEFAULTS, createTuningConfig, formatTuningModuleSource } from '../src/config.js';
import {
  buildPairSpecs,
  defaultHeadingForSeam,
  evaluatePairBlend,
  resolvePairPosition,
  schedulePairOrder,
  selectResidentIds,
} from '../dev/pairs-engine.js';
import { createTuningStore, createDevWorkbenchPlugin } from '../dev/tuning-server.js';

const execFileAsync = promisify(execFile);
const tempDirs = [];

afterEach(async () => {
  while (tempDirs.length) {
    await rm(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('pair workbench grid & seam math', () => {
  const manifests = [
    { id: 'small', halfSize: 15, plot: createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 30, depth: 30 }, openings: [{ side: 'south', span: [-2, 2] }] }, {}) },
    { id: 'large', halfSize: 300, plot: createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 600, depth: 600 } }, {}) },
    { id: 'circle', halfSize: 50, plot: createBoundaryPlot({ shape: { type: 'circle', center: [0, 0], radius: 50 } }, {}) },
  ];

  it('builds one-to-many, many-to-one, matrix, and custom pair lists', () => {
    expect(buildPairSpecs({ mode: 'one-to-many', manifests, currentIds: ['small'], neighborIds: ['small', 'large'], includeSelfPairs: false }))
      .toHaveLength(1);
    expect(buildPairSpecs({ mode: 'many-to-one', manifests, currentIds: ['small', 'large', 'circle'], neighborIds: ['circle'] }))
      .toHaveLength(3);
    expect(buildPairSpecs({ mode: 'matrix', manifests, currentIds: ['small', 'large'], neighborIds: ['large', 'circle'] }))
      .toHaveLength(4);
    expect(buildPairSpecs({ mode: 'custom', manifests, customPairs: [{ currentId: 'small', neighborId: 'circle', seamSide: 'north' }] })[0])
      .toMatchObject({ currentId: 'small', neighborId: 'circle', seamSide: 'north', di: 0, dj: -1 });
  });

  it('orders pairs to reuse resident worlds and minimize GPU reloads', () => {
    const pairs = [
      { key: '0', currentId: 'a', neighborId: 'b' },
      { key: '1', currentId: 'c', neighborId: 'd' },
      { key: '2', currentId: 'a', neighborId: 'c' },
      { key: '3', currentId: 'b', neighborId: 'c' },
    ];
    const ordered = schedulePairOrder(pairs, { loadedIds: ['a', 'b'] });
    expect(ordered[0].key).toBe('0');
    expect(ordered[1].key).toBe('2');
    expect(ordered.slice(2).map(p => p.key).sort()).toEqual(['1', '3']);
  });

  it('reuses loaded worlds from other live grids in spare residency slots', () => {
    const lastUsedAt = new Map([['a', 10], ['b', 30], ['c', 20], ['outside', 99]]);
    const resident = selectResidentIds({
      keepIds: ['a', 'd'],
      loadedIds: ['a', 'b', 'c', 'outside', 'd'],
      gridIds: ['a', 'b', 'c', 'd'],
      residentCap: 4,
      lastUsedAt,
    });
    // Requested pair first, then the most recently drawn grid worlds fill the remaining slots.
    expect(resident).toEqual(['a', 'd', 'b', 'c']);
    expect(selectResidentIds({ keepIds: ['a', 'd'], loadedIds: ['b', 'c'], gridIds: ['a', 'b', 'c'], residentCap: 2 }))
      .toEqual(['a', 'd']);
  });

  it('computes seam-facing headings and metric seam offsets across heterogeneous plots', () => {
    expect(defaultHeadingForSeam(0, -1)).toBeCloseTo(0);
    expect(defaultHeadingForSeam(1, 0)).toBeCloseTo(-Math.PI / 2);
    expect(defaultHeadingForSeam(-1, 0)).toBeCloseTo(Math.PI / 2);

    const before = resolvePairPosition({
      currentManifest: manifests[1],
      neighborManifest: manifests[0],
      di: 1,
      dj: 0,
      seamOffsetMeters: -10,
    });
    expect(before.position.i).toBe(0);
    expect(before.distanceToSeamMeters).toBeCloseTo(10);
    expect(before.seamOpen).toBe(false);

    const crossed = resolvePairPosition({
      currentManifest: manifests[0],
      neighborManifest: manifests[1],
      di: 0,
      dj: 1,
      seamOffsetMeters: 5,
      respectOpenings: true,
    });
    expect(crossed.position.j).toBe(1);
    expect(crossed.seamOpen).toBe(true);
    expect(crossed.distanceToSeamMeters).toBeCloseTo(5);

    const autoBlend = evaluatePairBlend({
      position: before.position,
      plotAt: before.plotAt,
      placement: before.placement,
      di: 1,
      dj: 0,
      portalConfig: TUNING_DEFAULTS.portal,
      portalMode: 'auto',
      portalElapsedMs: 250,
    });
    expect(autoBlend.slots.find(s => s.i === 1)?.weight).toBe(1);

    const scrubBlend = evaluatePairBlend({
      position: before.position,
      plotAt: before.plotAt,
      placement: before.placement,
      di: 1,
      dj: 0,
      portalConfig: TUNING_DEFAULTS.portal,
      portalMode: 'scrub',
      manualWeights: { currentWeight: 1, neighborWeight: 0.4, neighborSkyWeight: 0.6, neighborReveal: 0.8 },
    });
    expect(scrubBlend.slots.find(s => s.i === 1)).toMatchObject({ weight: 0.4, skyWeight: 0.6, revealOverride: 0.8 });
  });
});

describe('dev tuning persistence and git management', () => {
  async function git(cwd, ...args) {
    return execFileAsync('git', args, { cwd });
  }

  it('saves to src/tuning.js, undoes/redoes saves, commits path-scoped, and resets to HEAD without touching unrelated files', async () => {
    const repo = await mkdtemp(join(tmpdir(), 'tuning-git-'));
    tempDirs.push(repo);
    await mkdir(join(repo, 'src'), { recursive: true });
    await writeFile(join(repo, 'src/tuning.js'), formatTuningModuleSource(TUNING_DEFAULTS), 'utf8');
    await writeFile(join(repo, 'unrelated.txt'), 'original\n', 'utf8');

    await git(repo, 'init');
    await git(repo, 'config', 'user.email', 'test@example.com');
    await git(repo, 'config', 'user.name', 'Tester');
    await git(repo, 'add', '.');
    await git(repo, 'commit', '-m', 'Initial commit');

    // Dirty an unrelated file in working tree to verify path-scoped operations never touch it.
    await writeFile(join(repo, 'unrelated.txt'), 'keep my uncommitted work\n', 'utf8');

    const store = createTuningStore({ rootDir: repo });
    const initial = await store.getState();
    expect(initial.git.inHead).toBe(true);
    expect(initial.git.dirty).toBe(false);

    // Save v1
    const v1 = createTuningConfig({ compositor: { hazeColor: [0.1, 0.2, 0.3] } });
    const afterSave1 = await store.save(v1);
    expect(afterSave1.saved.compositor.hazeColor).toEqual([0.1, 0.2, 0.3]);
    expect(afterSave1.git.dirty).toBe(true);
    expect(afterSave1.undoDepth).toBe(1);

    // Save v2
    const v2 = createTuningConfig({ compositor: { hazeColor: [0.9, 0.8, 0.7] } });
    const afterSave2 = await store.save(v2);
    expect(afterSave2.undoDepth).toBe(2);

    // Undo save back to v1, then redo back to v2
    const afterUndo = await store.undoSave();
    expect(afterUndo.saved.compositor.hazeColor).toEqual([0.1, 0.2, 0.3]);
    expect(afterUndo.redoDepth).toBe(1);
    const afterRedo = await store.redoSave();
    expect(afterRedo.saved.compositor.hazeColor).toEqual([0.9, 0.8, 0.7]);

    // Reset back to git HEAD (and verify reset itself is undoable!)
    const afterReset = await store.resetCommitted();
    expect(afterReset.saved.compositor.hazeColor).toEqual(TUNING_DEFAULTS.compositor.hazeColor);
    expect(afterReset.git.dirty).toBe(false);

    const afterUndoReset = await store.undoSave();
    expect(afterUndoReset.saved.compositor.hazeColor).toEqual([0.9, 0.8, 0.7]);

    // Commit ONLY src/tuning.js while unrelated.txt stays dirty in working tree
    const afterCommit = await store.commitTuning('Tune haze color');
    expect(afterCommit.git.dirty).toBe(false);
    expect(afterCommit.committed.compositor.hazeColor).toEqual([0.9, 0.8, 0.7]);

    const { stdout: statusOut } = await git(repo, 'status', '--porcelain');
    expect(statusOut.trim()).toBe('M unrelated.txt');
  }, 15000);

  it('blocks dev/ workbench imports during production vite builds', () => {
    const plugin = createDevWorkbenchPlugin({ rootDir: '/repo' });
    plugin.configResolved({ command: 'build' });
    expect(() => plugin.resolveId('/dev/pairs-app.js', '/repo/src/main.js')).toThrow(/cannot be bundled/);
    expect(() => plugin.resolveId('../dev/pairs-engine.js', '/repo/src/main.js')).toThrow(/cannot be bundled/);
    expect(plugin.resolveId('./atlas.js', '/repo/src/main.js')).toBeNull();
    plugin.configResolved({ command: 'serve' });
    expect(plugin.resolveId('/dev/pairs-app.js', '/repo/src/main.js')).toBeNull();
  });

  it('serves /pairs rewrite and /__dev/tuning/* endpoints in dev middleware', async () => {
    const repo = await mkdtemp(join(tmpdir(), 'tuning-http-'));
    tempDirs.push(repo);
    await mkdir(join(repo, 'src'), { recursive: true });
    await writeFile(join(repo, 'src/tuning.js'), formatTuningModuleSource(TUNING_DEFAULTS), 'utf8');

    const middlewares = [];
    const plugin = createDevWorkbenchPlugin({ rootDir: repo });
    plugin.configureServer({ middlewares: { use: fn => middlewares.push(fn) } });
    const handler = middlewares[0];

    const invoke = async (method, url, body = null) => {
      const req = new EventEmitter();
      req.method = method;
      req.url = url;
      let statusCode = 200;
      let text = '';
      let nextCalled = false;
      const res = {
        setHeader() {},
        set statusCode(code) { statusCode = code; },
        get statusCode() { return statusCode; },
        end(chunk = '') { text += String(chunk); },
      };
      const done = handler(req, res, () => { nextCalled = true; });
      if (body !== null) {
        req.emit('data', Buffer.from(body));
        req.emit('end');
      }
      await done;
      return { req, statusCode, text, nextCalled };
    };

    const rewrite = await invoke('GET', '/pairs?autorun=1');
    expect(rewrite.nextCalled).toBe(true);
    expect(rewrite.req.url).toBe('/dev/pairs.html?autorun=1');

    const stateRes = await invoke('GET', '/__dev/tuning/state');
    expect(stateRes.statusCode).toBe(200);
    expect(JSON.parse(stateRes.text).saved.compositor.coverageLogRange).toBe(48);

    const badSave = await invoke('POST', '/__dev/tuning/save', JSON.stringify({ config: { bad: true } }));
    expect(badSave.statusCode).toBe(400);

    const nextCfg = createTuningConfig({ portal: { impostorFadeSeconds: 0.42 } });
    const goodSave = await invoke('POST', '/__dev/tuning/save', JSON.stringify({ config: nextCfg }));
    expect(goodSave.statusCode).toBe(200);
    expect(JSON.parse(goodSave.text).saved.portal.impostorFadeSeconds).toBe(0.42);

    const undoRes = await invoke('POST', '/__dev/tuning/undo-save', '{}');
    expect(undoRes.statusCode).toBe(200);
    expect(JSON.parse(undoRes.text).saved.portal.impostorFadeSeconds).toBe(0.25);
  });
});
