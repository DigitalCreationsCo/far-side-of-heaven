// These pure kernels are shared with the fallback if workers are unavailable.
export function rng(name,seed) {
  let a=2166136261;
  for(const ch of String(name))a=Math.imul(a^ch.codePointAt(0),16777619);
  a^=seed;
  return ()=>{
    a=(a+0x6d2b79f5)|0;
    let t=Math.imul(a^a>>>15,1|a);
    t^=t+Math.imul(t^t>>>7,61|t);
    return ((t^t>>>14)>>>0)/4294967296;
  }
}
export function flockData(count,radius,speed,rand){
  const w=Math.ceil(Math.sqrt(count)),h=Math.ceil(count/w);
  const p=new Float32Array(w*h*4),v=new Float32Array(p.length);
  for(let i=0;i<w*h;i++){
    const j=i*4,band=Math.min(5,Math.floor(i*6/count)),group=band+rand();
    const theta=(i*6/count-band)*Math.PI*2+rand()*.054;
    const f=radius*(.53+.068*band+.082*(group-band));
    const noise=()=>radius*(rand()-.5)*.09;
    p[j]=Math.cos(theta)*f+noise();p[j+2]=Math.sin(theta)*f*.74+noise();
    p[j+1]=(.36*Math.sin(2*theta+band*.61)+.13*Math.sin(3.7*theta+band))*f+radius*.07*(band-2.5)+noise();
    p[j+3]=theta;v[j]=-Math.sin(theta)*speed;v[j+1]=Math.cos(2.*theta)*speed*.4;
    v[j+2]=Math.cos(theta)*speed;v[j+3]=group/6
  }
  return [p,v]
}
async function prepare(event,random,flock){
  const {archive,seed,agents}=event.data;
  let started=performance.now();
  if(agents){
    const points=flock(20000,48,15,random('flock:101',seed));
    postMessage({points,ms:performance.now()-started},points.map(a=>a.buffer))
  }
  if(archive){
    started=performance.now();
    const bytes=Uint8Array.from(atob(archive),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const parsed=await new Response(stream).json();
    postMessage({...parsed,ms:performance.now()-started})
  }
  close()
}
// Browser GLSL programs cannot travel between contexts. Prepare sources in
// the worker and issue parallel links on the game's own WebGL2 context.
export function startParallel(g,selection){
  const r=g.renderer,gl=r.getContext(),jobs=new Map();
  const timings=g.loading.timings.parallel={submitted:0,reused:0,discarded:0};
  const source=document.getElementById('ps-kernels');
  const archive=g.params.cook!=='1'&&g.params.compile!=='0'&&!g.params.only&&
    r.extensions.has('KHR_parallel_shader_compile')?source?.textContent:null;
  source?.remove();
  const agents=selection.includes('gameplay');
  if(!window.Worker||g.params.workers==='0'||(!archive&&!agents))return;
  let worker,closed=false;
  // The material baker may have submitted its first programs before the
  // worker has decompressed the archive. Never link them a second time.
  const issued=new Map();
  if(archive)r.takeLinkedProgram=(vs,fs,attribute)=>{
    if(!issued.has(vs))issued.set(vs,[]);
    issued.get(vs).push({fs,attribute})
  };
  function link(texts,links){
    function shader(type,text){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,text);gl.compileShader(shader);return shader
    }
    r.takeLinkedProgram=(vertex,fragment,attr)=>{
      const options=jobs.get(vertex);
      if(!options)return;
      const entry=options.find(item=>item.fsSource===fragment&&item.attribute===attr&&!item.used);
      if(entry){entry.used=true;timings.reused++;return entry}
    };
    const start=performance.now();
    timings.alreadyIssued=0;
    for(const [v,f,attribute] of links){
      const vertex=texts[v],fsSource=texts[f];
      if(issued.get(vertex)?.some(e=>e.fs===fsSource&&e.attribute===attribute)){
        timings.alreadyIssued++;continue
      }
      const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fsSource);
      gl.attachShader(program,vs);gl.attachShader(program,fs);
      if(attribute!==null)gl.bindAttribLocation(program,0,attribute);
      gl.linkProgram(program);
      if(!jobs.has(vertex))jobs.set(vertex,[]);
      jobs.get(vertex).push({vs,fs,fsSource,attribute,program,used:false});
      timings.submitted++
    }
    issued.clear();gl.flush?.();
    timings.startMs=start;timings.submitMs=performance.now()-start
  }
  function dispose(){
    if(closed)return;
    closed=true;worker?.terminate();delete r.takeLinkedProgram;
    if(!gl.isContextLost())for(const entries of jobs.values())for(const e of entries){
      if(e.used)continue;
      gl.deleteProgram(e.program);gl.deleteShader(e.vs);gl.deleteShader(e.fs);timings.discarded++
    }
    issued.clear();jobs.clear();g.loading.flock=null
  }
  try{
    const script='onmessage=e=>('+prepare+')(e,'+rng+','+flockData+').catch(()=>postMessage({failed:true}))';
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    try{worker=new Worker(url,{name:'Meridian procedural startup'})}finally{URL.revokeObjectURL(url)}
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data.points){g.loading.flock=data.points;timings.flockMs=data.ms}
      if(data.links){timings.unpackMs=data.ms;link(data.texts,data.links)}
      if(data.failed){timings.fallback=true;dispose()}
    };
    worker.onerror=e=>{e.preventDefault();timings.fallback=true;dispose()};
    worker.postMessage({archive,agents,seed:g.params.seed});
    g.events.on('render:lost',dispose)
  }catch{timings.fallback=true;dispose()}
  return dispose
}
