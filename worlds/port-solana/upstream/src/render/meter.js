// Env meters the HDR image every 180 ms. Keep the 24x12 read off the draw
// that produced it. Fence once before submitting the copy and again before
// reading the pack buffer. The camera keeps its previous exposure if busy.
export function createMeter(g){
  const r=g.renderer,gl=r.getContext(),fallback=r.readRenderTargetPixelsAsync;
  const stats={issued:0,resolved:0,dropped:0,peakCopyMs:0,peakFetchMs:0,
    holds:0,cuts:0,paused:false,resumeFrame:0,lastCut:-1,lastFetch:-1};
  let slot=null,pack=null,frame=0,seen=false,district;
  // Check once at the frame boundary (external teleports) and again after
  // camera control and LOD selection (in-frame moves). A packed sample may
  // span the hold. Keeping the promise pending preserves Env's busy flag and
  // last reading, without entering its three-second I/O failure fallback.
  const previous=g.camera.position.clone(),look=g.camera.quaternion.clone();
  function guard(){
    const c=g.camera,p=c.position;
    const place=g.city?.districtAt?.(p.x,p.z);
    if(seen&&(previous.distanceToSquared(p)>144||Math.abs(look.dot(c.quaternion))<.95||
      district!==undefined&&place!==district)){
      stats.resumeFrame=frame+30;stats.cuts++;stats.lastCut=frame
    }
    previous.copy(p);look.copy(c.quaternion);seen=true;district=place;
    if(g.lod?.streamStats?.pending>0||g.render?.uploads?.stats.queued>0)
      stats.resumeFrame=Math.max(stats.resumeFrame,frame+2);
    stats.paused=frame<stats.resumeFrame;
    return stats.paused
  }
  const target=gl.PIXEL_PACK_BUFFER;
  function recycle(){
    if(pack&&!gl.isContextLost())gl.deleteBuffer(pack);
    pack=null
  }
  function drop(reason){
    if(!slot)return;
    if(slot.fence&&!gl.isContextLost())gl.deleteSync(slot.fence);
    recycle();stats.dropped++;slot.reject(Error(reason));slot=null
  }
  g.events.on('render:lost',()=>{drop('Meter context lost');pack=null});
  function allocate(){
    if(pack||gl.isContextLost())return;
    pack=gl.createBuffer();
    gl.bindBuffer(target,pack);
    gl.bufferData(target,24*12*4,gl.STREAM_READ);
    gl.bindBuffer(target,null)
  }
  function poll(){
    frame++;
    if(guard()){stats.holds++;return}
    if(!slot||frame<slot.next)return;
    const s=slot;
    if(++s.attempts>24||gl.isContextLost()){drop('Meter expired');return}
    if(!s.signaled){
      if(!s.fence){drop('Meter fence missing');return}
      const status=gl.clientWaitSync(s.fence,0,0);
      if(status===gl.TIMEOUT_EXPIRED)return;
      gl.deleteSync(s.fence);s.fence=null;
      if(status===gl.WAIT_FAILED){drop('Meter fence failed');return}
      // A signaled fence covers the copy, not later Chromium commands.
      // Give the service two additional frame boundaries before fetching.
      if(s.copy){s.signaled=true;s.next=frame+2;return}
    }
    const last=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
    try{
      if(!s.copy){
        // Initialize immediately before the copy. Chromium shadows READ
        // buffers at each fence. An empty allocation followed by a fence
        // makes the real transfer discard a never-read shadow copy.
        r.setRenderTarget(s.tile);allocate()
      }
      gl.bindBuffer(target,pack);
      const begin=performance.now();
      if(s.copy){
        gl.getBufferSubData(target,0,s.dst);
        stats.peakFetchMs=Math.max(stats.peakFetchMs,performance.now()-begin);
        stats.lastFetch=frame;stats.resolved++;slot=null;s.resolve(s.dst)
      }else{
        gl.readPixels(0,0,24,12,gl.RGBA,gl.UNSIGNED_BYTE,0);
        stats.peakCopyMs=Math.max(stats.peakCopyMs,performance.now()-begin);
        s.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        s.next=frame+2;s.copy=true
      }
    }catch(e){drop(e.message)}
    finally{
      gl.bindBuffer(target,null);
      if(!slot)recycle();
      if(r.getRenderTarget()!==last)r.setRenderTarget(last,face,level)
    }
  }
  if(g.params.meter!=='legacy'&&fallback){
    r.readRenderTargetPixelsAsync=function(tile,x,y,w,h,dst){
      if(!tile||x||y||w!==24||h!==12||tile.width!==w||tile.height!==h||
        !(dst instanceof Uint8Array)||dst.length!==1152||tile.isWebGLCubeRenderTarget)
        return fallback.apply(this,arguments);
      if(slot||gl.isContextLost())return Promise.reject(Error('Meter busy'));
      return new Promise((resolve,reject)=>{
        stats.issued++;
        slot={tile,dst,attempts:0,next:frame+1,copy:false,signaled:false,resolve,reject,
          fence:gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)}
      })
    }
  }
  return {stats,poll,guard}
}
