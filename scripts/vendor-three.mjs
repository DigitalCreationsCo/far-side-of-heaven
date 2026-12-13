// Vendors the three.js build plus the add-ons the worlds import, with their transitive imports.
// Usage: node scripts/vendor-three.mjs [version] [addon/path.js ...]
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const pathRepoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const pathVendorThree = join(pathRepoRoot, 'vendor', 'three');
const manifest = JSON.parse(await readFile(join(pathVendorThree, 'manifest.json'), 'utf8').catch(() => '{"version":"0.187.0","addons":[]}'));
const [versionArg, ...addonArgs] = process.argv.slice(2);
const version = versionArg || manifest.version;
const addonsRequested = [...new Set([...manifest.addons, ...addonArgs])].sort();
const urlPackage = `https://cdn.jsdelivr.net/npm/three@${version}`;

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`[vendor-three] ${response.status} ${response.statusText} for ${url}`);
  return response.text();
}

async function save(pathRelative, text) {
  const pathFile = join(pathVendorThree, pathRelative);
  await mkdir(dirname(pathFile), { recursive: true });
  await writeFile(pathFile, text);
  console.debug(`[vendor-three] wrote ${pathRelative} (${text.length} bytes)`);
}

// Small fixes for worlds written against older three.js releases. Each must apply exactly once.
const PATCHES = {
  'three.module.js': [{
    why: 'setTexture2D/3D skip render-target textures; setTextureCube did not, so pages that flag every material texture'
      + ' as needsUpdate (fine before r18x PMREM became a cube target) crashed uploading the PMREM cube.',
    find: '\tfunction setTextureCube( texture, slot ) {\n\n\t\tconst textureProperties = properties.get( texture );\n\n\t\tif ( texture.version > 0',
    replace: '\tfunction setTextureCube( texture, slot ) {\n\n\t\tconst textureProperties = properties.get( texture );\n\n\t\tif ( texture.isRenderTargetTexture !== true && texture.version > 0',
  }],
};
for (const file of ['three.module.js', 'three.core.js']) {
  let source = await fetchText(`${urlPackage}/build/${file}`);
  for (const patch of PATCHES[file] ?? []) {
    if (source.split(patch.find).length !== 2) throw new Error(`[vendor-three] patch for ${file} no longer applies: ${patch.why}`);
    source = source.replace(patch.find, patch.replace);
    console.info(`[vendor-three] patched ${file}: ${patch.why}`);
  }
  await save(file, source);
}
await save('LICENSE', await fetchText(`${urlPackage}/LICENSE`));

const addonsPending = [...addonsRequested], addonsSaved = new Set();
while (addonsPending.length) {
  const addon = addonsPending.pop();
  if (addonsSaved.has(addon)) continue;
  addonsSaved.add(addon);
  const source = await fetchText(`${urlPackage}/examples/jsm/${addon}`);
  await save(posix.join('addons', addon), source);
  for (const [, specifier] of source.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    addonsPending.push(posix.normalize(posix.join(posix.dirname(addon), specifier)));
  }
}
await save('manifest.json', JSON.stringify({ version, addons: addonsRequested }, null, 2) + '\n');
console.info(`[vendor-three] three@${version}: build + ${addonsSaved.size} add-on files`);
