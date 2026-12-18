import {createGame,controls,applyCamera} from './core/game.js';
import {accountDraws} from './render/accounting.js';
import {startParallel} from './core/parallel.js';
import {prepareWardrobes} from './core/residents.js';
import {setView} from './core/shots.js';

const modules={
  materials:()=>import('./materials/index.js'),
  env:()=>import('./env/index.js'),
  city:()=>import('./world/city/index.js'),
  buildings:()=>import('./world/buildings/index.js'),
  nature:()=>import('./nature/index.js'),
  vehicles:()=>import('./vehicles/index.js'),
  characters:()=>import('./characters/index.js'),
  gameplay:()=>import('./gameplay/index.js'),
  audio:()=>import('./audio/index.js'),
  ui:()=>import('./ui/index.js')
};
async function boot(){
  window.__READY__=false;
  const phases=window.__BOOT__={started:performance.now(),steps:[]};
  let mark=phases.started;
  const checkpoint=name=>{
    const now=performance.now();
    phases.steps.push({name,ms:+(now-mark).toFixed(2),at:+now.toFixed(2)});
    if(window.__GAME__?.params.bench)console.debug('[boot] '+name+' at '+Math.round(now)+' ms');
    mark=now
  };
  const g=window.__GAME__=createGame();g.loading.timings=phases;checkpoint('engine');
  const {params:p,profiler:prof,loading}=g;
  // Keep a failed or omitted UI module isolated from the renderer.
  if(!p.only||p.only.includes('ui'))import('./ui/loading.js').catch(e=>g.fail('ui.loading',e));
  const draws=accountDraws(g);
  const selected=Object.keys(modules).filter(k=>!p.only||p.only.includes(k));
  const finishWarmup=startParallel(g,selected);
  const finishWardrobes=prepareWardrobes(g,selected);
  loading.step=1/(selected.length+1);
  let warming;
  async function startWorld(){
    draws.owner('engine');
    try{await setView(g)}catch(e){g.fail('camera',e)}
    checkpoint('camera');
    const begin=performance.now();
    warming=g.render.init().then(()=>{
      phases.rendererInitMs=performance.now()-begin;
      return null
    },error=>error)
  }
  for(const [i,name] of selected.entries()){
    // World modules and their camera bookmarks are complete. Audio prints
    // buffers on the CPU and UI builds the DOM while pending GL programs link.
    // Preserve the sequential module contract for partial/custom sandboxes.
    if(name==='audio'&&!p.only&&p.serialBoot!=='1'){
      if(p.bench)g.state='playing';
      await startWorld()
    }
    loading.base=i*loading.step;loading.progress(name,0);await g.yieldFrame();
    try{
      const mod=(await modules[name]()).default;
      draws.owner(name);
      if(name==='env')await g.render.initSky(game=>mod.init(game));
      else await mod.init(g);
      g.modules.push({name,mod});
    }catch(e){g.fail(name,e)}
    if(name==='gameplay')finishWardrobes?.();
    checkpoint(name)
  }
  draws.owner('engine');
  loading.base=selected.length*loading.step;loading.progress('Lighting',.4);
  if(g.state==='loading'||p.bench)g.state=p.bench||!g.ui?'playing':'title';
  if(!warming)await startWorld();
  const failure=await warming;if(failure)throw failure;
  checkpoint('prewarm');loading.progress('Ready',1);
  g.events.emit('ready',g);
  g.debug.addToggle('Free camera',()=>g.debug.freecam=!g.debug.freecam);
  let last=performance.now();
  function tick(stage,dt){
    for(const m of g.modules){
      if(!m.mod[stage]||m.failed)continue;
      draws.owner(m.name);prof.begin(m.name);
      try{m.mod[stage](dt,g)}catch(e){g.fail(m.name+'.'+stage,e);m.failed=true}
      prof.end(m.name)
    }
  }
  // The reel recorder owns each exposure, including preroll. Keep the
  // browser clock intact so asynchronous compilation and fences still run.
  const step=p.reel==='1'&&p.bench&&Number(p.dt)>0?Math.min(.1,Number(p.dt)):0;
  function frame(){
    if(g.render.recovering){
      last=performance.now();if(!step)requestAnimationFrame(frame);return
    }
    draws.reset();prof.frame();
    // Keep the synchronous PBO fetch ahead of all uploads and draws, but
    // inside profiler accounting so any service wait remains visible.
    g.render.meter.poll();
    const now=performance.now(),dt=step||Math.max(.00001,Math.min(.1,(now-last)*.001));last=now;
    g.input.beginFrame(dt);
    controls(g,dt);
    g.uniforms.uTime.value+=dt;
    g.uniforms.uMeridianPulse.value.w=(g.uniforms.uTime.value%8)/8;
    g.uniforms.uMeridianAttention.value.copy(g.render.attention||g.player?.position||g.camera.position);
    g.physics.update();
    tick('update',dt);tick('lateUpdate',dt);
    draws.owner('engine');applyCamera(g);g.before(dt);applyCamera(g);
    g.lod.update(dt);
    prof.begin('render');g.render.composer.render(dt);prof.end('render');
    g.input.endFrame();prof.finish();
    if(window.__STATS__.frames===1){
      document.querySelector('#arrival').hidden=true;checkpoint('first draw');
      phases.interactiveMs=performance.now();
      window.__FIRST_FRAME__=true
    }
    if(window.__STATS__.frames===2)phases.nextFrameMs=performance.now();
    if(window.__STATS__.frames===30){finishWarmup?.();phases.readyMs=performance.now();window.__READY__=true}
    if(!step)requestAnimationFrame(frame)
  }
  if(step)window.__REEL__={step:frame,dt:step};
  else requestAnimationFrame(frame)
}
function fatal(e){document.querySelector('#faults').textContent+='Engine • '+e.message;console.error(e);window.__FATAL__=e.message}
window.addEventListener('error',e=>{if(e.error)fatal(e.error)});
boot().catch(fatal);
