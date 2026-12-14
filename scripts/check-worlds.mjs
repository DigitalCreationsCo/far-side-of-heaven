// CI check for contributed worlds: every registered folder exists, has a valid world.json that credits
// its builders, and has a world.js exporting create(). Exits non-zero with a list of problems.
import { readFile, readdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateWorldManifest } from '../src/atlas.js';
import { createBoundaryPlot, validateWorldBoundary } from '../src/boundaries.js';
import vm from 'node:vm';

const pathWorlds = join(dirname(fileURLToPath(import.meta.url)), '..', 'worlds');

// Evaluate only the adapter module's top-level constants in a small sandbox. Heavy upstream imports
// are stripped and create() is compiled but never run; this lets CI validate serializable boundary
// metadata in the same form the browser metadata pass sees it, without executing world construction.
function evaluateWorldModule(source, id) {
  const withoutImports = source.replace(/^import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"];?\s*$/gm, '');
  const transformed = withoutImports
    .replace(/\bexport\s+const\s+(\w+)/g, 'const $1')
    .replace(/\bexport\s+async\s+function\s+(\w+)/g, 'async function $1')
    .replace(/\bexport\s+function\s+(\w+)/g, 'function $1');
  try {
    return vm.runInNewContext(`(() => {\n${transformed}\n;return { boundary: typeof boundary === 'undefined' ? undefined : boundary, preload: typeof preload === 'undefined' ? undefined : preload, create: typeof create === 'undefined' ? undefined : create };\n})()`, Object.create(null), { timeout: 1000 });
  } catch (error) {
    throw new Error(`world.js metadata could not be evaluated: ${error.message}`);
  }
}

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
      const module = evaluateWorldModule(source, id);
      if (typeof module.create !== 'function') problems.push(`worlds/${id}/world.js must export create(ctx)`);
      if (module.preload !== undefined) {
        if (!Array.isArray(module.preload)) problems.push(`worlds/${id}/world.js preload must be an array of relative asset paths`);
        else {
          for (const [index, path] of module.preload.entries()) {
            if (typeof path !== 'string' || !path.trim()) {
              problems.push(`worlds/${id}/world.js preload[${index}] must be a non-empty string`);
              continue;
            }
            if (/^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('/') || path.includes('..')) {
              problems.push(`worlds/${id}/world.js preload[${index}] must stay inside the world folder`);
              continue;
            }
            try { await access(join(pathRoot, id, path)); }
            catch { problems.push(`worlds/${id}/world.js preload[${index}] does not exist: ${path}`); }
          }
        }
      }
      const problemsBoundary = validateWorldBoundary(module.boundary);
      if (problemsBoundary.length) {
        problems.push(`worlds/${id}/world.js must export a serializable boundary object; validation failed: ${problemsBoundary.join('; ')}`);
      } else {
        try { createBoundaryPlot(module.boundary, manifest); }
        catch (error) { problems.push(`worlds/${id}/world.js boundary: ${error.message}`); }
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
