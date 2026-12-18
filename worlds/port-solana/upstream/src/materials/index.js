import {setpieces} from './setpieces.js';
import {specularAA} from './specular.js';
import * as T from 'three';
import {surfaces,pigments} from './catalog.js';
import {bake,mipBytes} from './bake.js';
import {roomAtlas} from './rooms.js';
import {decals} from './decals.js';
import {finish} from './finish.js';
import {weathering} from './weathering.js';
import {glassBlock} from './glass.js';
import {dressing} from './dressing.js';
import {cloth} from './canvas.js';
import {hardware} from './hardware.js';
import {runoff} from './runoff.js';
import {type,letters} from './type.js';
import {ground} from './ground.js';
import {future} from './meridian.js';
import {advanced,futureSurfaces} from './future.js';

const passThrough=['vertexColors','side','depthWrite','depthTest','transparent','opacity','alphaTest',
  'alphaHash','polygonOffset','polygonOffsetFactor','polygonOffsetUnits','emissive','emissiveIntensity',
  'envMapIntensity','flatShading','blending','premultipliedAlpha','forceSinglePass','fog','toneMapped',
  'wireframe','aoMapIntensity','map','normalMap','emissiveMap','alphaMap'];
const keyFor=(name,o)=>name+JSON.stringify(Object.keys(o).sort().map(k=>[k,
  o[k]?.isTexture?o[k].uuid:typeof o[k]==='function'?String(o[k]):o[k]]));
const empty={};

export default {
  name:'materials',
  async init(game) {
    const start=performance.now();
    game.loading.progress('materials',0,'Mixing pigments');
    const library=await bake(game);
    game.loading.progress('materials',.9,'Furnishing windows');
    const rooms=roomAtlas(game.rng('materials:interiors'));
    const canvas=cloth(game),fixtures=hardware(game);
    const marks=decals(game,library);
    const aa=specularAA(game),pieces=setpieces(game,aa);
    const signals=future(game,letters(),aa);
    game.renderer.initTexture(signals.letters);
    game.renderer.initTexture(rooms);
    const shared=new Map();
    const names=[...Object.keys(surfaces),...Object.keys(futureSurfaces)];
    for(const [name,s] of Object.entries(futureSurfaces)){
      const base=Object.keys(surfaces).find(k=>surfaces[k].id===s.id);
      library.names.set(name,{...library.names.get(base),scale:s.scale});
    }
    const texture=name=>library.names.get(name);
    function make(name,o=empty) {
      const s=surfaces[name]??futureSurfaces[name]??surfaces.concrete;
      const {map,normalMap,ormMap}=texture(name)??texture('concrete');
      const tint=o.color??o.colour??o.tint??s.color;
      const color=pigments[tint]??tint;
      const params={
        name:'PS '+name,color,map,normalMap,roughnessMap:ormMap,metalnessMap:ormMap,aoMap:ormMap,
        roughness:o.roughness??s.r,metalness:Number(o.metalness??o.metallic??s.m)
      };
      const alpha=o.opacity??s.alpha;
      if(alpha<1||o.transparent){
        params.transparent=true;params.depthWrite=false;params.opacity=alpha??1;
      }
      if(s.cutout){params.alphaTest=s.cutout; params.side=T.DoubleSide;}
      if(s.id===30){params.alphaTest=.45;params.polygonOffset=true;params.polygonOffsetFactor=-1;params.polygonOffsetUnits=-1;}
      if(s.tube||s.screen){
        params.emissive=color;params.emissiveIntensity=o.intensity??(s.tube?16:2.7);
      }
      if(s.car){
        params.clearcoat=o.clearcoat??1;
        params.clearcoatRoughness=o.clearcoatRoughness??.123;
      }
      for(const k of passThrough)if(o[k]!==undefined)params[k]=o[k];
      if(o.transparent===false&&o.depthWrite===undefined)params.depthWrite=true;
      const m=s.car||s.film?new T.MeshPhysicalMaterial(params):new T.MeshStandardMaterial(params);
      const gain=o.normalScale??(s.car?Number(o.flake??1):1);
      if(typeof gain==='number')m.normalScale.setScalar(gain);
      else if(gain?.isVector2)m.normalScale.copy(gain);
      else if(Array.isArray(gain))m.normalScale.fromArray(gain);
      m.userData.surface=name;
      // THREE.Material.copy intentionally omits shader hooks. Re-create the hook
      // chain for a clone, then copy any uniform-backed property changes.
      m.clone=function(){ return make(name,o).copy(this); };
      const result=s.future?advanced(game,m,s,o):finish(game,m,s,o,rooms);
      return name==='concrete'&&o.key==='nature-relic'?pieces.bind(result,'ruin',o):result;
    }
    function get(name,o=empty){
      const key=o===empty||Object.keys(o).length===0?name:keyFor(name,o);
      if(!shared.has(key))shared.set(key,make(name,o));
      return shared.get(key);
    }
    // Include upload completion in the reported load time without blocking
    // the loading screen on a synchronous readback or gl.finish().
    const gl=game.renderer.getContext();
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(fence){
      gl.flush();
      while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)await game.yieldFrame();
      gl.deleteSync(fence);
    }
    const paving=ground(game);
    const stats={families:library.count,bakeMs:performance.now()-start,
      get textureBytes(){return (signals.districts?.stats.bytes??0)+(paving.stats.textureBytes??0)+library.bytes+mipBytes(512,384)+mipBytes(2048,4096)+mipBytes(3072,1024);},
      get cached(){return shared.size;}};
    const releaseRestore=game.render.onRestore?.(async()=>{
      const started=performance.now();
      await library.restore();
      game.renderer.initTexture(signals.letters);
      game.renderer.initTexture(rooms);
      stats.restores=(stats.restores??0)+1;
      stats.restoreMs=performance.now()-started;
    });
    const detach=game.events.on('ready',fixtures.attach);
    const street=!game.params.only||game.params.only.includes('city')?dressing(game,marks.worldBatch()):null;
    game.materials={get,make,texture,type,specularAA:aa,setpieces:pieces,ground:paving,future:signals,weathering,glassBlock,canvas,hardware:fixtures,runoff:street?runoff(game):null,detail:library.detail,dressing:street,list:()=>names.slice(),decals:marks,stats,dispose(){
      for(const m of shared.values())m.dispose();
      releaseRestore?.();detach();aa.detach();pieces.detach();paving.dispose();signals.dispose();shared.clear();library.dispose();rooms.dispose();street?.dispose();marks.dispose();
    }};

    if(game.params.shot?.startsWith('materials_')) {
      const {showroom}=await import('./showroom.js');
      showroom(game);
    }
    game.loading.progress('materials',1,'Surface library ready');
  },
  lateUpdate(dt,game){game.materials.dressing?.refresh();game.materials.future.bedsNear.update();}
};
