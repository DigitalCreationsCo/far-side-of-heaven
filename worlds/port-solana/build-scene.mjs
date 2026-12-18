// Package the source modules with per-residency caches and the host's renderer.
// Run from the repository root: node worlds/port-solana/build-scene.mjs
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const source = fileURLToPath(new URL('./upstream/src/', import.meta.url));
const entry = fileURLToPath(new URL('./scene-entry.js', import.meta.url));
const replace = (code, search, replacement) => {
  if (!code.includes(search)) throw new Error('Port Solana source changed: ' + search);
  return code.replace(search, replacement);
};

const bundle = await rolldown({
  input: entry,
  external: ['three', 'three/addons/utils/BufferGeometryUtils.js', 'three/addons/postprocessing/Pass.js', 'three/addons/geometries/RoundedBoxGeometry.js'],
  plugins: [{
    name: 'shared-city-adaptation',
    transform(code, id) {
      if (!id.startsWith(source)) return;
      if (id.endsWith('/world/city/flight.js')) {
        // The standalone flight debug overlay does not contribute to the world.
        code = code.replace(/^import .* from 'three\/addons\/lines\/.*'\n/gm, '');
        code = replace(code, '\n overlay(game,city)', '');
        code = code.replace(/function overlay\(game,city\)\{[\s\S]*?\n}\n(?=export function flight)/, '');
      }
      if (id.endsWith('/env/clouds.js')) {
        code = replace(code, 'const resolutions = { low: 1280, medium: 2048,', 'const resolutions = { low: 896, medium: 2048,');
        code = replace(code, "const volumeSize = quality === 'low' ? 64 : 128;", "const volumeSize = quality === 'low' ? 32 : 128;");
        code = replace(code, "STEPS: quality === 'low' ? 48 : 116", "STEPS: quality === 'low' ? 32 : 116");
      }
      if (id.endsWith('/world/city/index.js')) {
        for (const call of ['terrain(game,city,base.add)', 'streets(game,city,base.add)', 'structures(game,city,base.add)', 'furnish(game,city,base.add)', 'base.flush()']) {
          code = replace(code, call, 'await '+call);
        }
      }
      if (id.endsWith('/world/city/terrain.js')) {
        code = replace(code, 'export function terrain(game,city,add){', 'export async function terrain(game,city,add){');
        code = replace(code, 'const cuts=water.canals.filter', 'let lastYield=performance.now(); const cuts=water.canals.filter');
        code = replace(code, '  let a=xs[i-1],b=zs[j-1],c=xs[i],d=zs[j]', `  if(performance.now()-lastYield>12){await game.yieldFrame();lastYield=performance.now()}
  let a=xs[i-1],b=zs[j-1],c=xs[i],d=zs[j]`);
      }
      if (id.endsWith('/world/city/streets.js') || id.endsWith('/world/city/viaduct.js') || id.endsWith('/world/city/install.js')) {
        const name=id.endsWith('/streets.js')?'streets':id.endsWith('/viaduct.js')?'structures':'furnish';
        code = replace(code, 'export function '+name+'(', 'export async function '+name+'(');
        code = replace(code, ' for(const e of edges){', ` let lastYield=performance.now();
 for(const e of edges){
  if(performance.now()-lastYield>12){await game.yieldFrame();lastYield=performance.now()}`);
      }
      if (id.endsWith('/world/city/mesh.js')) {
        code = replace(code, ' function flush(){', ' async function flush(){');
        code = replace(code, '  const receivers=[]', '  const receivers=[]; let lastYield=performance.now()');
        code = replace(code, '  for(const [name,{kind,mesh}] of tiles){', `  for(const [name,{kind,mesh}] of tiles){
   if(performance.now()-lastYield>12){await game.yieldFrame();lastYield=performance.now()}`);
      }
      if (id.endsWith('/vehicles/render.js')) {
        code = replace(code, 'const budget=937000;', "const budget=quality==='low'?260000:937000;");
      }
      if (id.endsWith('/gameplay/air.js')) {
        code = replace(code, 'cap=low?320:848;', 'cap=low?220:848;');
      }
      if (id.endsWith('/materials/bake.js')) {
        // Downsample the procedural bake once at construction. Procedural normals
        // and fine shader noise retain road and facade detail at small raster sizes.
        code = replace(code, "const base=quality==='low'?512:quality==='medium'?768:1024;",
          "const base=quality==='low'?256:quality==='medium'?512:1024;");
      }
      if (id.endsWith('/vehicles/index.js')) {
        // Build the four autonomous ground and rail vehicle families. Sky
        // commuters retain their original instanced aircraft LOD implementation.
        code = replace(code, 'const specs=Object.values(skyFleet);',
          "const specs=['maglev','hover_pod','family_pod','skimmer'].map(type=>skyFleet[type]);");
      }
      if (id.endsWith('/characters/index.js')) {
        // The atlas owns the player and camera; the original citizens, androids,
        // crowd animation and municipal robots retain their own scene updates.
        code = replace(code, '    const c=api.create({role:\'player\',seed:117});', '');
        code = replace(code, '    api.control=createPlayer(game,c,spawn);', '');
      }
      if (id.endsWith('/characters/crowd.js')) {
        // The instanced animated citizens have the original silhouettes and
        // poses. On low tiers keep this representation all the way to the eye.
        code = replace(code, 'if(d2<end**2){', "if(d2<end**2&&game.render.quality!=='low'){");
        code = replace(code, 'const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});',
          'const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide}); material.crowdAnimationAtlas=atlas;');
      }
      if (id.endsWith('/world/city/residents.js')) {
        code = replace(code, 'if(game.characters.create&&city.cafeTables.length)',
          "if(game.render.quality!=='low'&&game.characters.create&&city.cafeTables.length)");
      }
      if (id.endsWith('/gameplay/traffic.js')) {
        code = replace(code, 'if(distance<42*42&&!a.driver', "if(game.render.quality!=='low'&&(game.characters?.peds?.length||0)<16&&distance<42*42&&!a.driver");
      }
      if (id.endsWith('/gameplay/peds.js')) {
        // The unpooled walking port uses the original pedestrian routes,
        // including nearby walkers, without generating a new rig every frame.
        code = replace(code, 'function seatCustomers(anchor,n){', "function seatCustomers(anchor,n){ if(game.render.quality==='low')return;");
        code = replace(code, 'if(a.far&&distance<48**2', "if(game.render.quality!=='low'&&a.far&&distance<34**2");
        code = replace(code, 'people.length<76){', 'people.length<10){');
        code = replace(code, 'const cap=Math.min(Math.round((strip?76:57)*density),', 'const cap=Math.min(10,Math.round((strip?76:57)*density),');
        code = replace(code, 'function fill(anchor,near,min,max,count) {', `function fill(anchor,near,min,max,count) {
    if(game.render.quality==='low'){
      near=false;
      count=Math.min(2,count,56-far.length);
    }`);
        code = replace(code, "*(game.render?.quality==='low'?.5:1);",
          "*(game.render?.quality==='low'?.35:.65);");
      }
      if (id.endsWith('/world/buildings/index.js')) {
        code = replace(code, 'import {uploader,portClock,aperture}', 'import {portClock,aperture}');
        // Keep the native architectural LODs, but build only the detail around
        // the opening district. The host handles GPU uploads and retains CPU data
        // for context recovery and coverage.
        code = replace(code, 'const upload=uploader(api);', 'const upload={dispose(){}};');
        code = replace(code, 'const upload=uploader(api);', 'const upload={dispose(){}};');
        code = replace(code, 'function bakeTile(api,upload,tile){', `function bakeTileOriginal(api,upload,tile){`);
        code = replace(code, 'function rehydrate(api){', `
function bakeTile(api,upload,tile){
  // L2 registers all authored building collision and walkable surfaces.
  generate(api,tile,2);
  if(!tile.mega&&!tile.lots.some(p=>p.zone==='platform'))generate(api,tile,3);
  const d=dist(tile,api.game.camera.position.x,api.game.camera.position.z);
  if(d<210)generate(api,tile,0);
  if(d<470)generate(api,tile,1);
  if(d>800&&tile.levels[3]){
    for(const mesh of tile.levels[2].children)mesh.geometry.dispose();
    tile.levels[2]=undefined;
  }
}
function rehydrate(api){`);
        code = replace(code, 'const [near,mid,far]=tile.levels;', 'const [near,mid,detail,horizon]=tile.levels; const far=detail??horizon;');
        code = replace(code, 'if(performance.now()-last>34)', 'if(performance.now()-last>10)');
        code = replace(code, '    const lastByStreet=new Map();', '    const lastByStreet=new Map(); let surveyAt=performance.now();');
        code = replace(code, '      const p=parcel(game,lot);', `      if(performance.now()-surveyAt>12){await game.yieldFrame();surveyAt=performance.now()}
      const p=parcel(game,lot);`);
        code = replace(code, '    const full=t.range>3000?2380:1260;', "    const full=api.game.render.quality==='low'?(t.range>3000?1480:690):(t.range>3000?2380:1260);");
        code = replace(code, '    game.renderer.domElement.addEventListener(\'webglcontextrestored\',()=>rehydrate(api));', '');
        code = replace(code, '  for(const t of api.tiles){\n    if(t.cancel)continue;', '  let newDetailBudget=1;\n  for(const t of api.tiles){\n    if(t.cancel)continue;');
        code = replace(code, '    const level=d<(t.level===0?186:164)?0:d<(t.level===1?425:392)?1:', `
    const detailScale=api.game.render.quality==='low'?.8:1;
    let level=d<(t.level===0?186:164)*detailScale?0:d<(t.level===1?425:392)*detailScale?1:`);
        code = replace(code, '    if(t.level!==level||t.pending)change(api,t,level,dt,d);', `
    if(level>=0&&!t.levels[level]){
      if(newDetailBudget>0){
        generate(api,t,level);
        newDetailBudget--;
      }else level=t.levels[1]&&level===0?1:t.levels[2]?2:3;
    }
    if(t.level!==level||t.pending)change(api,t,level,dt,d);
    // Cap cached detail as the walker moves between districts.
    if(!t.pending&&d>650&&(t.level>=2||t.level<0)){
      const evict=t.levels[3]&&(t.level===3||t.level<0)&&d>900?[0,1,2]:[0,1];
      for(const lod of evict){
        const group=t.levels[lod];
        if(!group)continue;
        group.removeFromParent();
        for(const mesh of group.children)mesh.geometry.dispose();
        t.levels[lod]=undefined;
      }
    }`);
        // The sparse level array is intentional when detail is generated lazily.
        code = replace(code, 'for(const level of tile.levels){', 'for(const level of tile.levels.filter(Boolean)){');
      }
      return code;
    },
  }],
});
const { output } = await bundle.generate({
  format: 'iife',
  name: 'portScene',
  codeSplitting: false,
  globals: { three: 'THREE', 'three/addons/utils/BufferGeometryUtils.js': 'geometryUtils',
    'three/addons/postprocessing/Pass.js': 'passModule', 'three/addons/geometries/RoundedBoxGeometry.js': 'roundedBoxModule' },
});
await bundle.close();
await writeFile(new URL('./scene-builders.js', import.meta.url),
  '// Generated by build-scene.mjs from upstream and scene-entry.js.\n' +
  'export function createPortScene(THREE, geometryUtils, passModule, roundedBoxModule) {\n' +
  output[0].code + '\nreturn portScene;\n}\n');
