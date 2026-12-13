import { describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkWorlds } from '../scripts/check-worlds.mjs';

const manifest = { name: 'A', authors: [{ name: 'me' }], biome: 'forest', halfSize: 10 };

async function fixture(registry, worlds) {
  const root = await mkdtemp(join(tmpdir(), 'colonies-'));
  await writeFile(join(root, 'registry.json'), JSON.stringify(registry));
  for (const [id, files] of Object.entries(worlds)) {
    await mkdir(join(root, id));
    for (const [name, content] of Object.entries(files)) await writeFile(join(root, id, name), content);
  }
  return root;
}

describe('checkWorlds', () => {
  it('passes the worlds in this repository', async () => expect(await checkWorlds()).toEqual([]));
  it('passes a valid world', async () => {
    const root = await fixture(['a'], { a: { 'world.json': JSON.stringify(manifest), 'world.js': 'export async function create() {}' } });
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
    expect(problems.join('\n')).toMatch(/missing/);
  });
  it('rejects a registry that is not an array', async () => {
    const root = await fixture({}, {});
    expect(await checkWorlds(root)).toEqual(['registry.json must be an array of world folder names']);
  });
});
