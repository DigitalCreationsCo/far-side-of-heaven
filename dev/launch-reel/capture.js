// Local-only promotional capture rig. Runs the actual app in a fresh same-origin frame
// for each shot and samples only its live WebGL canvas, with simulation time fixed at 24 fps.
const params = new URLSearchParams(location.search);
const FPS = 24, W = params.get('size') === '720' ? 1280 : 1920, H = W * 9 / 16;
const quality = params.get('quality') || 'high';
document.documentElement.style.setProperty('--capture-width', W+'px');
document.documentElement.style.setProperty('--capture-height', H+'px');
const status = document.querySelector('#status'), stage = document.querySelector('#stage'), thumbs = document.querySelector('#thumbs');
const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d', { alpha: false });
const shots = [
  { id: 'freeblock-to-vespera', frames: 108, world: 'freeblock', worlds: 'freeblock,vespera', u: 0, v: .79, heading: Math.PI, pitch: -.025, walk: true, required: 'vespera', pitchEnd: .08 },
  { id: 'jungle', frames: 108, world: 'canopy-passage', worlds: 'canopy-passage', u: 0, v: .10, heading: -.045, pitch: .035, walk: true, headingEnd: .05, pitchEnd: .10 },
  { id: 'lanternfall-reveal', frames: 132, world: 'freeblock', worlds: 'freeblock,lanternfall', u: 0, v: .82, heading: Math.PI, pitch: -.03, required: 'lanternfall', walk: true, pitchEnd: .63 },
  { id: 'seijaku', frames: 108, world: 'seijaku', worlds: 'seijaku', u: 0, v: .15, heading: 0, pitch: -.015, walk: true, headingEnd: .12, pitchEnd: .035 },
  { id: 'alpine-road', frames: 120, world: 'strada', worlds: 'strada', u: 0, v: 0, heading: 0, pitch: .02, walk: true, headingEnd: -.12, pitchEnd: .04 },
];
let selected = params.has('shot') ? shots.filter(s => s.id === params.get('shot')) : shots;
let chunks = [], download, frameIndex = 0;
const wait = ms => new Promise(r=>setTimeout(r,ms));
function report(message) { status.textContent = message; console.log('[reel]', message); }
function fit() { const f = stage.firstElementChild; if (f) f.style.transform = `scale(${stage.clientWidth/W})`; }
new ResizeObserver(fit).observe(stage);
const smooth = x => x*x*(3-2*x);
const key = (win, code, type) => win.document.dispatchEvent(new win.KeyboardEvent(type,{ code, bubbles:true, cancelable:true }));
async function prepare(shot) {
  const iframe = document.createElement('iframe'); stage.replaceChildren(iframe); fit();
  const url = new URL('/', location.origin);
  for (const [k,v] of Object.entries({ worlds: shot.worlds, start:shot.world, u:shot.u, v:shot.v, heading:shot.heading, pitch:shot.pitch, lift:shot.lift ?? 0, quality, scale: params.get('scale') || 1 })) url.searchParams.set(k,String(v));
  iframe.src = url.href;
  const started = performance.now();
  let app, win;
  while (performance.now()-started < 240000) {
    win = iframe.contentWindow;
    const fatal = win.document?.querySelector('#fatal');
    if (fatal && !fatal.hidden) throw new Error(fatal.textContent);
    app = win.farSideOfHeaven;
    if (app) {
      const current = app.host.worlds.get(shot.world);
      const neighbor = shot.required && app.host.worlds.get(shot.required);
      if(current?.status==='failed' || neighbor?.status==='failed') throw new Error(`World failed: ${current?.error || neighbor?.error}`);
      if(current?.status==='ready' && current.drawn && (!shot.required || (neighbor?.status==='ready' && neighbor.drawn))) break;
      report(`Loading ${shot.id}: ${current?.status ?? 'starting'}${neighbor ? ' / '+neighbor.status : ''} (${Math.round((performance.now()-started)/1000)}s)`);
    }
    await wait(600);
  }
  if (!app || app.host.worlds.get(shot.world)?.status !== 'ready' || (shot.required && app.host.worlds.get(shot.required)?.status !== 'ready')) throw new Error(`Timed out loading ${shot.id}`);
  // Hold the exact initial pose long enough for portal colour/coverage reveals to settle.
  await wait(1600);
  app.renderer.setAnimationLoop(null);
  const start = win.performance.now();
  report(shot.id+' · '+app.renderer.domElement.width+'×'+app.renderer.domElement.height);
  return {iframe, win, app, now:start};
}
function thumbnail(shot, index) {
  const image=new Image(); image.src=canvas.toDataURL('image/jpeg',.84); image.title=shot.id+' '+index; thumbs.append(image);
}
function header(count) {
  const data=new Uint8Array(32), v=new DataView(data.buffer);
  data.set(new TextEncoder().encode('DKIF'),0);v.setUint16(4,0,true);v.setUint16(6,32,true);
  data.set(new TextEncoder().encode('VP80'),8);v.setUint16(12,W,true);v.setUint16(14,H,true);
  v.setUint32(16,FPS,true);v.setUint32(20,1,true);v.setUint32(24,count,true);return data;
}
function makeDownload() {
  const parts=[header(chunks.length)];
  for(const chunk of chunks){const h=new Uint8Array(12),v=new DataView(h.buffer);v.setUint32(0,chunk.data.length,true);v.setBigUint64(4,BigInt(Math.round(chunk.timestamp*FPS/1e6)),true);parts.push(h,chunk.data);}
  download=new Blob(parts,{type:'video/x-ivf'});document.querySelector('#save').disabled=false;
}
document.querySelector('#save').onclick=async()=>{
  const name = selected.length === 1 ? selected[0].id+'.ivf' : 'launch-gameplay-24s.ivf';
  const a=document.createElement('a');a.href=URL.createObjectURL(download);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
async function capture() {
  document.querySelector('#start').disabled=true;
  chunks=[];frameIndex=0;
  const config={codec:'vp8',width:W,height:H,bitrate:24000000,framerate:FPS,latencyMode:'quality',hardwareAcceleration:'no-preference'};
  if(!window.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('VP8 WebCodecs unavailable in this browser.');
  let error;
  const encoder=new VideoEncoder({output(chunk){const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);chunks.push({data,timestamp:chunk.timestamp});},error(e){error=e;}});
  encoder.configure(config);
  for(const shot of selected){
    report('Preparing '+shot.id);
    const {iframe,win,app,now:start}=await prepare(shot);
    if(shot.walk && shot.id !== 'lanternfall-reveal') key(win,'KeyW','keydown'); if(shot.sprint) key(win,'ShiftLeft','keydown');
    for(let i=0;i<shot.frames;i++){
      const progress=i/Math.max(1,shot.frames-1);
      const t=shot.id==='lanternfall-reveal' ? smooth(Math.max(0,Math.min(1,(progress-.22)/.65))) : smooth(progress);
      if(shot.id==='lanternfall-reveal' && i===0) key(win,'KeyW','keydown');
      if(shot.id==='lanternfall-reveal' && i===Math.floor(.22*shot.frames)) key(win,'KeyW','keyup');
      app.player.state.heading=shot.heading+( (shot.headingEnd ?? shot.heading)-shot.heading)*t;
      app.player.state.pitch=shot.pitch+( (shot.pitchEnd ?? shot.pitch)-shot.pitch)*t;
      app.frame(start+(i+1)*1000/FPS);
      ctx.drawImage(app.renderer.domElement,0,0,W,H);
      if (i===0 || i===Math.floor(shot.frames/2) || i===shot.frames-1) thumbnail(shot,i);
      const frame=new VideoFrame(canvas,{timestamp:Math.round(frameIndex*1e6/FPS),duration:Math.round(1e6/FPS)});
      encoder.encode(frame,{keyFrame:i===0 || i%48===0});frame.close();frameIndex++;
      if(error) throw error;
      if(app.renderer.getContext().isContextLost()) throw new Error('WebGL context lost during '+shot.id);
      if(encoder.encodeQueueSize>10) await encoder.flush();
      if(i%8===0){report(`Capturing ${shot.id} · ${i}/${shot.frames} · ${frameIndex}/${selected.reduce((sum,s)=>sum+s.frames,0)} frames`);await wait(0);}
    }
    key(win,'KeyW','keyup');key(win,'ShiftLeft','keyup');
    await encoder.flush();
    makeDownload(); // Checkpoint each completed shot; later worlds cannot strand good footage.
    app.renderer.dispose(); app.renderer.forceContextLoss(); iframe.remove();
    await wait(350);
  }
  await encoder.flush();encoder.close();makeDownload();report(`Capture complete: ${frameIndex} frames, ${(frameIndex/FPS).toFixed(2)} seconds. Save captured footage.`);
}
document.querySelector('#start').onclick=()=>capture().catch(error=>{console.error(error);report('Capture failed: '+error.message);if(chunks.length)makeDownload();});
