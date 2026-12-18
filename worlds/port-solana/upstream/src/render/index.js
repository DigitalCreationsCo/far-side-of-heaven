import {createSwarms} from './swarms.js';
import {createHeat,createHolography} from './fields.js';
import {initializeSky} from './sky-restore.js';
import * as T from 'three';
import {createContacts} from './contact.js';
import {createLights} from './lights.js';
import {createComposer} from './post.js';
import {createSun} from './sun.js';
import {materialTools} from './materials.js';

export function createRender(g){
  const {scene,camera,uniforms:u,renderer:r}=g;
  if(r.capabilities.reversedDepthBuffer){
    const render=r.render;
    r.render=function(object,eye){
      // Fullscreen procedural passes use an identity THREE.Camera, which
      // has no updateProjectionMatrix. Its clip coordinates are explicit.
      if(eye?.isCamera&&!eye.updateProjectionMatrix)eye._reversedDepth=true;
      return render.apply(this,arguments)
    }
  }
  r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=g.params.tone==='agx'?T.AgXToneMapping:T.ACESFilmicToneMapping;
  const lights=createLights(g),sun=createSun(g);
  const restore=new Set();
  let generation=0;
  const api={
    swarms:createSwarms(g),heat:createHeat(g),...createHolography(g),
    recovering:false,attention:null,depthMode:r.capabilities.reversedDepthBuffer?'reversed':'standard',
    initSky(fn){return initializeSky(g,fn,restore)},
    onRestore(fn){restore.add(fn);return ()=>restore.delete(fn)},
    ...materialTools(g,lights),lights,sun:sun.sun,
    quality:g.params.quality,scale:T.MathUtils.clamp(Number(g.params.scale)||1,.7,1),envMap:null,
    setEnvironment(tex){api.envMap=scene.environment=tex},
    setExposure(ev){u.uExposure.value=ev},
    setQuality(q){
      if(!['low','medium','high','ultra'].includes(q))return;
      api.quality=g.params.quality=q;sun.quality(q);api.resize();
      g.events.emit('quality:changed',q)
    },
    setScale(value,auto=false){
      api.composer.setManual(!auto);
      api.scale=T.MathUtils.clamp(Number(value)||1,.7,1);api.resize()
    },
    resize(){
      camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
      r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.setSize(innerWidth,innerHeight,false);
      r.getDrawingBufferSize(u.uResolution.value).multiplyScalar(api.scale).floor();
      api.composer.setSize?.(u.uResolution.value.x,u.uResolution.value.y)
    },
    async init(){
      if(r.capabilities.reversedDepthBuffer)scene.traverse(o=>{
        const m=o.material;
        if(m?.vertexShader?.includes('.xyww;')&&!m.vertexShader.includes('USE_REVERSED_DEPTH_BUFFER')){
          m.vertexShader=m.vertexShader.replace('.xyww;','.xyww; gl_Position.z=0.;');
          m.needsUpdate=true
        }
      });
      if(!g.env){
        scene.add(new T.HemisphereLight(0xfff9f3,0x776555,1.4));
        scene.background=new T.Color(0x97cbe0)
      }
      // Keep the lighting program key stable when the first projectors switch on.
      if(g.vehicles)lights.reserve(true,4);
      if(g.gameplay)lights.reserve(false,1);
      sun.quality(api.quality);sun.update();lights.update();
      await api.composer.prewarm();
    },
    composer:null
  };
  const contacts=createContacts(g);
  api.composer=createComposer(g,api,()=>{sun.update();lights.update();contacts()});
  r.domElement.addEventListener('webglcontextlost',e=>{
    e.preventDefault();generation++;api.recovering=true;
    g.events.emit('render:lost')
  });
  r.domElement.addEventListener('webglcontextrestored',async()=>{
    const epoch=generation;
    // Let Three replace its context state and synchronous geometry owners
    // finish restoring discarded CPU arrays before any asynchronous GPU work.
    await g.yieldFrame();
    if(epoch!==generation)return;
    try{
      // Three already recreated its GL state on this event. resetState()
      // here would disable EXT_clip_control while the projection matrices
      // (including shadow cascades) still use reversed depth.
      api.composer.reset();api.resize();
      for(const fn of restore){
        if(epoch!==generation)return;
        try{await fn(g)}catch(e){if(epoch===generation)g.fail('render.restore',e)}
      }
      if(epoch!==generation)return;
      sun.quality(api.quality);sun.update();lights.update();
      g.events.emit('render:restored')
    }catch(e){g.fail('render.restore',e)}
    finally{if(epoch===generation)api.recovering=false}
  });
  return api
}
