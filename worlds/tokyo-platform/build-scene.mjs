// Rebuild the WebGL-compatible scene factory from the pinned TypeScript sources.
// Run from the repository root with node worlds/tokyo-platform/build-scene.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const source = new URL('./upstream/src/', import.meta.url);
const entry = '\0station-entry';

function replace(source, search, replacement) {
  if (!source.includes(search)) throw new Error('Station source changed: ' + search);
  return source.replace(search, replacement);
}

const bundle = await rolldown({
  input: entry,
  external: ['three', 'three/addons/geometries/RoundedBoxGeometry.js'],
  plugins: [{
    name: 'shared-webgl-adaptation',
    resolveId(id) { if (id === entry) return id; },
    load(id) {
      if (id === entry) return `
        export { buildModel, futureModel } from '${fileURLToPath(new URL('model.ts', source))}';
        export { batchScene, setMaxAtlasSize } from '${fileURLToPath(new URL('batch.ts', source))}';
        export { loadSurfaces } from '${fileURLToPath(new URL('surface.ts', source))}';
        export { obstacles } from '${fileURLToPath(new URL('parts.ts', source))}';
        export { passingTrain } from '${fileURLToPath(new URL('train.ts', source))}';
        export { pondPlants } from '${fileURLToPath(new URL('pond.ts', source))}';
        export { windfall } from '${fileURLToPath(new URL('windfall.ts', source))}';
        export { shoals } from '${fileURLToPath(new URL('fish.ts', source))}';
        export { riverGrass } from '${fileURLToPath(new URL('rivergrass.ts', source))}';
        export { waterMargin } from '${fileURLToPath(new URL('waterline.ts', source))}';
      `;
    },
    transform(code, id) {
      if (!id.startsWith(fileURLToPath(source))) return;
      if (id.endsWith('/stationPrint.ts')) {
        code = replace(code, 'import.meta.env.BASE_URL', 'assetBase');
      }
      if (id.endsWith('/startup.ts')) {
        // All construction yields go through the host's cancellation-aware scheduler.
        return 'export const yieldPage = breathe;';
      }
      if (id.endsWith('/daylight.ts')) {
        // The train only consumes these three constants from the node-rendering module.
        return 'export const trainLength=240, trainSpeed=14.85, nose={value:-180};';
      }
      if (id.endsWith('/train.ts')) {
        code = replace(code, "import { compressCanvases } from './compress'", '');
        code = replace(code, "import { lightMaterials } from './materials'", '');
        code = replace(code, '  await compressCanvases([cars])', '');
        code = replace(code, '  lightMaterials(cars,probes,true)', '');
      }
      if (id.endsWith('/fish.ts') || id.endsWith('/rivergrass.ts')) {
        // Retain the authored geometry and CPU animation paths. Three's
        // WebGL materials do not consume the WebGPU node deformation helper.
        code = code.replace(/^import .* from 'three\/tsl'\n/m, '');
        code = code.replace(/^import .* from '\.\/patina'\n/m, '');
        code = code.replace(/export function (undulateTSL|currentTSL)\(\)\{[\s\S]*?\n}\n/, '');
      }
      if (id.endsWith('/waterline.ts')) {
        code = code.replace(/^import .* from 'three\/tsl'\n/m, '');
        code = code.replace(/^export const (reflectionFloor|waterSSR)=.*\n/gm, '');
        code = code.replace(/export function waterMarginTSL[\s\S]*?\n}\n/, '');
      }
      if (id.endsWith('/batch.ts')) {
        // A single paint batch spans the whole railway. Partition large opaque
        // batches before packing so Three can cull whole sections behind the eye.
        code = replace(code, 'world.add(await combine(batch))', `
          const sections = new Map()
          const split = !batch.material.transparent && batch.meshes.length >= 256
          for (const mesh of batch.meshes) {
            const e = mesh.matrixWorld.elements
            const key = split ? Math.floor(e[14] / 36) : 'all'
            if (!sections.has(key)) sections.set(key, [])
            sections.get(key).push(mesh)
          }
          for (const meshes of sections.values()) {
            world.add(await combine({ ...batch, meshes }))
            if (performance.now() - last > 5) { await yieldPage(); last = performance.now() }
          }`)
      }
      if (id.endsWith('/deck.ts')) {
        // Open a pedestrian passage through the original end fence at each end of the platform.
        code = replace(code, 'for(let i=-4;i<=4;i++) {', 'for(let i=-4;i<=4;i++) { if(i>1 && i<4) continue');
        code = replace(code, 'for(let j=0;j<=3;j++) rod(root,steel,-4,.163+j*.36,z,4,.163+j*.36,z,.036,12)',
          'for(let j=0;j<=3;j++) { rod(root,steel,-4,.163+j*.36,z,1.2,.163+j*.36,z,.036,12); rod(root,steel,3.4,.163+j*.36,z,4,.163+j*.36,z,.036,12) }');
        code = replace(code, 'for(let j=-31;j<=31;j++) rod(', 'for(let j=-31;j<=31;j++) if(j*.125<=1.2 || j*.125>=3.4) rod(');
        code = replace(code, 'for(const x of [-2.5,.5,2.5]) box(root,stop', 'for(const x of [-2.5,.5]) box(root,stop');
      }
      return code;
    },
  }],
});

const { output } = await bundle.generate({
  format: 'iife',
  name: 'stationBuilders',
  globals: { three: 'THREE', 'three/addons/geometries/RoundedBoxGeometry.js': 'roundedBoxModule' },
  sourcemap: false,
});
await bundle.close();
await writeFile(new URL('./station-builders.js', import.meta.url),
  '// Generated by build-scene.mjs from upstream; each construction owns its source caches.\n' +
  'export function createStationBuilders(THREE, roundedBoxModule, assetBase, breathe) {\n' +
  output[0].code + '\nreturn stationBuilders;\n}\n');
