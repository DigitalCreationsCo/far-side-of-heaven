// CI check for contributed worlds: every registered folder exists, has a valid world.json that credits
// its builders, and has a world.js exporting create(). Exits non-zero with a list of problems.
import { readFile, readdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateWorldManifest } from '../src/atlas.js';

const pathWorlds = join(dirname(fileURLToPath(import.meta.url)), '..', 'worlds');

export async function checkWorlds(pathRoot = pathWorlds) {
  const problems = [];
  const registry = JSON.parse(await readFile(join(pathRoot, 'registry.json'), 'utf8'));
  if (!Array.isArray(registry)) return ['registry.json must be an array of world folder names'];
  if (new Set(registry).size !== registry.length) problems.push('registry.json lists a world twice');
  const folders = (await readdir(pathRoot, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name);
  for (const folder of folders) if (!registry.includes(folder)) problems.push(`worlds/${folder} is not listed in registry.json`);
  for (const id of registry) {
    try {
      const manifest = JSON.parse(await readFile(join(pathRoot, id, 'world.json'), 'utf8'));
      for (const problem of validateWorldManifest(manifest, id)) problems.push(`worlds/${id}/world.json: ${problem}`);
      const source = await readFile(join(pathRoot, id, 'world.js'), 'utf8');
      if (!/export\s+(async\s+function\s+create|const\s+create|function\s+create)\b/.test(source)) {
        problems.push(`worlds/${id}/world.js must export create(ctx)`);
      }
      await access(join(pathRoot, id, 'world.js'));
    } catch (error) {
      problems.push(`worlds/${id}: ${error.message}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = await checkWorlds();
  if (problems.length) { console.error(problems.map(problem => `✗ ${problem}`).join('\n')); process.exit(1); }
  console.info('✓ all registered worlds are valid');
}
