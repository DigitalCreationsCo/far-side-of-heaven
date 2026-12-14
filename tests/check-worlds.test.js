import { describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkWorlds } from '../scripts/check-worlds.mjs';

const manifest = { name: 'A', authors: [{ name: 'me' }], biome: 'forest', halfSize: 10 };

async function fixture(registry, worlds) {
  const root = await mkdtemp(join(tmpdir(), 'world-check-'));
  await writeFile(join(root, 'registry.json'), JSON.stringify(registry));
  for (const [id, files] of Object.entries(worlds)) {
    await mkdir(join(root, id));
    for (const [name, content] of Object.entries(files)) {
      const path = join(root, id, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content);
    }
  }
  return root;
}

describe('checkWorlds', () => {
  it('passes the worlds in this repository', async () => expect(await checkWorlds()).toEqual([]));
  it('passes a valid world', async () => {
    const root = await fixture(['a'], { a: { 'world.json': JSON.stringify(manifest),
      'world.js': 'export const boundary = { shape: { type: "circle", center: [0, 0], radius: 10 } }; export async function create() {}' } });
    expect(await checkWorlds(root)).toEqual([]);
  });
  it('reports registry, manifest and module problems', async () => {
    const root = await fixture(['a', 'a', 'missing'], {
      a: { 'world.json': JSON.stringify({ ...manifest, authors: [] }), 'world.js': 'export const other = 1;' },
      stray: {},
    });
    const problems = await checkWorlds(root);
    expect(problems.join('\n')).toMatch(/twice/);
    expect(problems.join('\n')).toMatch(/stray is not listed/);
    expect(problems.join('\n')).toMatch(/authors/);
    expect(problems.join('\n')).toMatch(/must export create/);
    expect(problems.join('\n')).toMatch(/must export a serializable boundary object/);
    expect(problems.join('\n')).toMatch(/missing/);
  });
  it('validates preload declarations without executing construction', async () => {
    const root = await fixture(['valid', 'bad'], {
      valid: { 'world.json': JSON.stringify(manifest), 'upstream/a.glb': 'bytes',
        'world.js': 'export const boundary = { shape: { type: "circle", center: [0, 0], radius: 10 } }; export const preload = ["upstream/a.glb"]; export async function create() { throw new Error("must not run"); }' },
      bad: { 'world.json': JSON.stringify(manifest),
        'world.js': 'export const boundary = { shape: { type: "circle", center: [0, 0], radius: 10 } }; export const preload = ["../outside.glb", 7, "upstream/missing.glb"]; export async function create() {}' },
    });
    const problems = (await checkWorlds(root)).join('\n');
    expect(problems).not.toMatch(/worlds\/valid/);
    expect(problems).toMatch(/preload\[0\].*inside the world folder/);
    expect(problems).toMatch(/preload\[1\].*non-empty string/);
    expect(problems).toMatch(/preload\[2\].*does not exist: upstream\/missing.glb/);
  });
  it('validates boundary semantics, not just the presence of an export', async () => {
    const root = await fixture(['bad-shape', 'outside'], {
      'bad-shape': { 'world.json': JSON.stringify(manifest),
        'world.js': 'export const boundary = { shape: { type: "polygon" } };\nexport async function create() {}' },
      outside: { 'world.json': JSON.stringify(manifest),
        'world.js': 'export const boundary = { plot: { center: [99, 0] }, shape: { type: "circle", center: [0, 0], radius: 10 } };\nexport const create = () => ({});' },
    });
    const problems = (await checkWorlds(root)).join('\n');
    expect(problems).toMatch(/bad-shape.*shape.type/);
    expect(problems).toMatch(/outside.*plot.center/);
  });
  it('rejects a registry that is not an array', async () => {
    const root = await fixture({}, {});
    expect(await checkWorlds(root)).toEqual(['registry.json must be an array of world folder names']);
  });
});
