// Collect events on this WebGL2 context only. Counting native calls catches
// updates to existing textures/buffers and relinks that info.memory misses.
const mib=1024*1024;
const round=x=>Math.round(x*100)/100;
export function createStallTracker(g,stats,gl){
  const uploads={texture:0,geometry:0,geometryBytes:0,shader:0,program:0};
  let asyncTransfers=0,peakBind=0;
  const times={texture:0,storage:0,geometry:0,shader:0,program:0,state:0,sync:0};
  let installed=false,priorHeap,slowGL=null;
  stats.stalls=[];stats.stallCount=0;stats.tracking=false;
  function hook(method,kind){
    const original=gl[method];
    if(!original)return;
    gl[method]=function(){
      // texImage*(..., null) allocates render storage without uploading pixels.
      if((kind==='texture'&&arguments[arguments.length-1]===null)||
        (method==='bufferData'&&typeof arguments[1]==='number'))return original.apply(this,arguments);
      uploads[kind]++;
      // A numeric pixel destination is an offset into a PIXEL_PACK_BUFFER.
      // Fences and zero-timeout status checks do not synchronously wait.
      if(method==='fenceSync'||method==='readPixels'&&typeof arguments[6]==='number'||
        method==='clientWaitSync'&&arguments[2]===0)asyncTransfers++;
      if(kind==='geometry'){
        const sub=method==='bufferSubData',src=arguments[sub?2:1];
        const start=arguments[3]||0,count=arguments[4],size=src?.BYTES_PER_ELEMENT||1;
        uploads.geometryBytes+=count?size*count:(src?.byteLength||0)-size*start
      }
      const t=performance.now(),value=original.apply(this,arguments);
      const ms=performance.now()-t;
      times[kind]+=ms;
      if(method==='bindFramebuffer'&&ms>peakBind)peakBind=ms;
      if(ms>3&&ms>(slowGL?.ms||0))slowGL={method,ms:round(ms)};
      return value
    }
  }
  function enable(){
    if(installed)return;
    installed=stats.tracking=true;
    hook('compileShader','shader');hook('linkProgram','program');
    // A full command queue may block before the first draw of the next pass.
    for(const name of ['clear','clearBufferfv','bindFramebuffer','getQueryParameter','checkFramebufferStatus'])hook(name,'state');
    for(const name of ['getError','readPixels','finish','fenceSync','clientWaitSync','waitSync','getBufferSubData'])hook(name,'sync');
    for(const name of ['bufferData','bufferSubData'])hook(name,'geometry');
    for(const name of ['texStorage2D','texStorage3D'])hook(name,'storage');
    for(const dim of ['2D','3D'])for(const op of ['texImage','texSubImage','compressedTexImage','compressedTexSubImage'])hook(op+dim,'texture');
  }
  if(g.params.bench||g.params.perf||g.params.trace==='1')enable();
  return {
    enable,
    begin(){
      if(!installed)return;
      peakBind=asyncTransfers=0;uploads.geometryBytes=0;
      for(const k in times)times[k]=uploads[k]=0;
      stats.longDraw=null;slowGL=null;stats.probeDraws=0;stats.probeMs=0;stats.shadowCalls=stats.shadowTriangles=0
    },
    counters(){
      return {links:uploads.program,bindMs:peakBind,storageMs:times.storage,storage:uploads.storage,tex:uploads.texture,buf:uploads.geometry,bytes:uploads.geometryBytes,
        uploadMs:times.geometry+times.texture,syncs:uploads.sync,asyncTransfers,syncMs:times.sync,
        pmrem:stats.probeDraws,pmremMs:stats.probeMs,shadowCalls:stats.shadowCalls,shadowTriangles:stats.shadowTriangles}
    },
    finish(ms,cpu,costs){
      if(!installed)return;
      const heap=performance.memory?.usedJSHeapSize;
      const delta=heap!=null&&priorHeap!=null?(heap-priorHeap)/mib:null;
      priorHeap=heap;
      stats.maxGeometryBytes=Math.max(stats.maxGeometryBytes||0,uploads.geometryBytes);
      if(ms<=25||stats.frames<2)return;
      const updates={};let updateMs=0;
      for(const {name} of g.modules){
        const t=costs[name]||0;updates[name]=round(t);updateMs+=t
      }
      const render=costs.render||0;
      const stall={
        frame:stats.frames,ms:round(ms),cpuMs:round(cpu),gpuMs:stats.gpuMs==null?null:round(stats.gpuMs),
        gapMs:round(ms-cpu),otherMs:round(Math.max(0,cpu-updateMs-render)),
        updates,renderMs:round(render),sceneMs:round(costs.scene||0),postMs:round(costs.post||0),
        programCompiles:uploads.program,shaderCompiles:uploads.shader,compileSubmitMs:round(times.program+times.shader),
        textureAllocations:uploads.storage,storageMs:round(times.storage),
        textureUploads:uploads.texture,textureSubmitMs:round(times.texture),
        geometryUploads:uploads.geometry,geometryBytes:uploads.geometryBytes,geometrySubmitMs:round(times.geometry),
        heapMiB:heap==null?null:round(heap/mib),heapDeltaMiB:delta==null?null:round(delta),
        gcHint:delta==null?'unavailable':delta<-.5?'heap decreased':'no significant drop',
        syncCalls:uploads.sync,asyncTransfers,syncMs:round(times.sync),probeDraws:stats.probeDraws,probeMs:round(stats.probeMs),
        shadowMs:round(costs.shadow||0),shadowCalls:stats.shadowCalls,shadowTriangles:stats.shadowTriangles,
        stateSubmitMs:round(times.state),slowGL,longDraw:stats.longDraw,scale:g.render.scale
      };
      const intervals={...updates,scene:stall.sceneMs,post:stall.postMs,gap:stall.gapMs,other:stall.otherMs};
      stall.stage=Object.keys(intervals).reduce((a,b)=>intervals[a]>intervals[b]?a:b);
      stats.stallCount++;
      if(stats.stalls.length>=64)stats.stalls.shift();
      stats.stalls.push(stall);
      return stall
    },
    lines(){
      const s=stats.stalls.at(-1);
      if(!s)return ['No stalls over 25 ms'];
      return [
        'Stalls >25ms '+stats.stallCount+'  latest #'+s.frame+' '+s.ms+' ms',
        s.stage+'  render '+s.renderMs+'  gap '+s.gapMs+' ms',
        s.programCompiles+' links  '+s.textureUploads+' tex  '+s.geometryUploads+' geo uploads',
        'GC hint '+s.gcHint+'  '+(s.heapDeltaMiB??'–')+' MiB',
        ...Object.keys(s.updates).filter(k=>s.updates[k]>=1).map(k=>k+' '+s.updates[k]+' ms')
      ]
    }
  }
}
