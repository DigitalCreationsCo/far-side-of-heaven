import {createStallTracker} from './stalls.js';

export function createProfiler(g){
  const renderer=g.renderer, el=document.getElementById('metrics');
  let info=renderer.info;
  info.autoReset=false;
  const stats=window.__STATS__={frames:0,fps:0,frameMs:0,cpuMs:0,gpuMs:null,modules:{},calls:0,triangles:0};
  const starts={},costs={},gl=renderer.getContext(),queries=[];
  let ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const tracker=createStallTracker(g,stats,gl);
  let start, query, timer, scope, inScene=false,last=0, sampling=false, samples=[];
  const passes=['frame','shadow','scene','frame','post','shadow','scene','frame'];
  stats.gpuPasses={};
  function open(kind){
    if(scope!==kind||query||timer||!ext||queries.length>=8)return;
    timer={kind,id:gl.createQuery(),frame:stats.frames+1};
    query=timer;gl.beginQuery(ext.TIME_ELAPSED_EXT,query.id)
  }
  function close(kind){
    if(!query||query.kind!==kind)return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(query);query=null
  }
  // GPU time elapsed queries cannot nest. Rotate passes on different frames
  // and attach each asynchronous result to the originating sample.
  function profileShadows(){
    const originalShadow=renderer.shadowMap.render;
    renderer.shadowMap.render=function(){
      if(!inScene)return originalShadow.apply(this,arguments);
      const draw=info.render,calls=draw.calls,tris=draw.triangles;
      open('shadow');
      const t=performance.now();
      try{return originalShadow.apply(this,arguments)}
      finally{
        costs.shadow=(costs.shadow||0)+performance.now()-t;
        stats.shadowCalls=draw.calls-calls;stats.shadowTriangles=draw.triangles-tris;
        close('shadow');open('scene')
      }
    };
  }
  profileShadows();
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    // Old query handles become invalid immediately. Do not poll or delete them.
    queries.length=0;query=timer=scope=ext=null;
    stats.gpuMs=null;stats.gpuPasses={};last=0
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    info=renderer.info;info.autoReset=false;
    ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    profileShadows()
  });
  el.hidden=!g.params.perf;
  g.debug.addToggle('Performance',()=>{el.hidden=!el.hidden;if(!el.hidden)tracker.enable()});
  return {
    begin(k){
      if(k==='scene')inScene=true;
      if(k==='post')open('post');
      starts[k]=performance.now()
    },
    end(k){
      costs[k]=(costs[k]||0)+performance.now()-starts[k];
      if(k==='scene')inScene=false;
      if(k==='scene'||k==='post')close(k)
    },
    startSample(){tracker.enable();sampling=true;samples=[];stats.drawPeaks={}},
    stopSample(){sampling=false;stats.peakDrawMs=stats.drawPeaks;stats.drawPeaks=null;return samples},
    frame(){
      start=performance.now();
      info.reset();tracker.begin();
      for(const k in costs)costs[k]=0;
      if(ext){
        while(queries.length&&gl.getQueryParameter(queries[0].id,gl.QUERY_RESULT_AVAILABLE)){
          const q=queries.shift();
          if(!gl.getParameter(ext.GPU_DISJOINT_EXT)){
            const ms=gl.getQueryParameter(q.id,gl.QUERY_RESULT)*1e-6;
            stats.gpuPasses[q.kind]=ms;
            if(q.kind==='frame')stats.gpuMs=ms;
            if(q.sample){q.sample.gpuPass=q.kind;q.sample.gpuElapsed=ms}
            if(q.stall){q.stall.gpuPass=q.kind;q.stall.gpuElapsed=Number(ms.toFixed(3))}
          }else for(const pending of queries.splice(0))gl.deleteQuery(pending.id);
          gl.deleteQuery(q.id)
        }
        timer=null;
        scope=stats.tracking?passes[stats.frames&7]:stats.frames%3===0?'frame':null;
        open('frame')
      }
    },
    finish(){
      if(query)close(query.kind)
      const end=performance.now(),elapsed=end-(last||start),cpu=end-start;
      last=end;
      const smooth=stats.frames===0?1:.08;
      if(stats.frames)stats.frameMs=stats.frameMs?stats.frameMs*.92+elapsed*.08:elapsed;
      stats.frames++;stats.fps=1000/Math.max(.01,stats.frameMs);
      stats.cpuMs+=(cpu-stats.cpuMs)*smooth;
      stats.calls=stats.drawCalls=info.render.calls;stats.triangles=info.render.triangles;
      stats.programs=info.programs?.length;stats.geometries=info.memory.geometries;stats.textures=info.memory.textures;
      stats.scale=g.render.scale;
      for(const k in costs)stats.modules[k]=(stats.modules[k]||0)*(1-smooth)+costs[k]*smooth;
      const stall=tracker.finish(elapsed,cpu,costs);
      if(sampling)samples.push({...tracker.counters(),frame:stats.frames,
        cascade:g.render.sun.shadow.candidates.at(-1),swaps:g.lod.swaps,streamChanges:g.lod.streamChanges,
        stall,ms:elapsed,cpu,gpu:stats.gpuMs,calls:stats.calls,triangles:stats.triangles,programs:stats.programs,geometries:stats.geometries,textures:stats.textures,...costs});
      if(timer){timer.stall=stall;if(sampling)timer.sample=samples.at(-1)}
      if(!el.hidden&&stats.frames%15===0)el.textContent=[
        stats.fps.toFixed(1)+' fps  '+stats.frameMs.toFixed(2)+' ms  ×'+stats.scale.toFixed(2),
        'CPU '+stats.cpuMs.toFixed(1)+'   GPU '+(stats.gpuMs?.toFixed(2)??'—')+' ms',
        'GPU '+['shadow','scene','post'].map(k=>k+' '+(stats.gpuPasses[k]?.toFixed(2)??'–')).join('  '),
        stats.calls+' draws  '+(stats.triangles/1e6).toFixed(2)+' M tris',
        stats.programs+' shaders  '+stats.textures+' tex  '+stats.geometries+' geo',
        ...Object.entries(stats.modules).map(([k,v])=>k.padEnd(16)+v.toFixed(2)+' ms'),
        ...tracker.lines()
      ].join('\n')
    }
  }
}
