import * as THREE from 'three';
import {reserves} from './stubs/reserves.js';
import * as blocking from './stubs/index.js';
import { createFilm as createStage } from './stubs/stage.js';
const url = new URLSearchParams(location.search);
const cfg = {...Object.fromEntries(url), ...window.LANTERN_CONFIG};
const {module:role='', quality='preview', camera='', object=''}=cfg;
const width=Number(cfg.width || 1080), height=Number(cfg.height || 1350);
const roles=['fighters','warden','hollow','planets','atmosphere','sky','vfx','film','sound'];
const forced=(cfg.stubs||'').split(',');
const manifest=cfg.roles;
const used=[],proxies=[];
const enabled=k=>(!role||role==='film'||role===k||role.split(',').includes(k)) && !forced.includes(k) && !forced.includes('all');
async function load(k){
 if(enabled(k)){
   if(window.LANTERN_MODULES?.[k])return window.LANTERN_MODULES[k];
   const path='./'+k+'/index.js';
   if(manifest ? manifest.includes(k) : (await fetch(new URL(path,import.meta.url),{method:'HEAD'})).ok) {
      return await import(/* @vite-ignore */path);
   }
 }
 return blocking;
}
window.ready=(async()=>{
 const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('view'),antialias:cfg.aa!==false,
    alpha:false,logarithmicDepthBuffer:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.autoClear=false;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.setClearColor(0x080f21);
 const scenes={near:new THREE.Scene(),far:new THREE.Scene()};
 const cameras={near:new THREE.PerspectiveCamera(45,width/height,.04,20000000),
                far:new THREE.PerspectiveCamera(45,width/height,50,1e10)};
 const ctx={renderer,seed:73193,quality,width,height};
 const modules={};
 function drawPasses(target=null) {
    renderer.setRenderTarget(target);
    renderer.clear(true,true,true);
    renderer.render(scenes.far,cameras.far);
    renderer.clearDepth();
    renderer.render(scenes.near,cameras.near);
 }
 const params={...ctx,scenes,cameras,modules,drawPasses,role,camera,object,cfg};
 for(const k of roles.slice(0,-2)){
    const source=await load(k);
    const fn='create'+(k==='vfx'?'VFX':k[0].toUpperCase()+k.slice(1));
    if(!source[fn])throw Error('Missing '+fn+' in '+k);
    (source===blocking?proxies:used).push(k);
    modules[k]=await source[fn](ctx);
 }
 scenes.far.add(modules.sky.far, modules.planets.far);
 scenes.near.add(modules.atmosphere.near, modules.vfx.near);
 const filmSource=await load('film');
 const factory=filmSource===blocking?createStage:filmSource.createFilm;
 (filmSource===blocking?proxies:used).push('film');
 if(cfg.strict && proxies.length)throw Error('Refusing incomplete render with proxies: '+proxies);
 const film=await factory(params);
 if(!proxies.length&&cfg.reserves!=='off')reserves(params,film);
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
 window.lantern={...params,film,used,proxies,device:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)};
 window.renderFrame=async function(t,preset){
    if(!Number.isFinite(t))throw Error('A finite time in seconds is required');
    if(gl.isContextLost())throw Error('WebGL lost');
    await film.render(t,preset);
    return true;
 };
 window.cues=film.cues||[];
 window.renderAudio=async function(){
   const source=await load('sound');
   if(cfg.strict&&source===blocking)throw Error('Sound module missing');
   return source.renderAudio(window.cues,{sampleRate:48000,duration:48});
 };
 // Prime the shadow, transmission and environment targets before the first
 // requested take. The hidden draw also fixes the order of first shader use.
 if(cfg.warmup!==false && used.includes('film'))await window.renderFrame(0);
 if(!cfg.manual)await window.renderFrame(Number(cfg.t||0));
 return true;
})();