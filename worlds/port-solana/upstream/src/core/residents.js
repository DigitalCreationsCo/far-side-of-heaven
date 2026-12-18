// Worker source is embedded in standalone builds. There is no wait on
// workers during init. A missing or late packet uses the synchronous rig.
export function prepareWardrobes(g,selected){
  const source=document.getElementById('ps-residents');
  if(!source)return;
  source.remove();
  if(!window.Worker||g.params.workers==='0'||g.params.wardrobes==='0'||
     !selected.includes('characters')||!selected.includes('gameplay'))return;
  const jobs=g.loading.wardrobes=new Map(),workers=[];
  const timer=g.loading.timings.wardrobes={received:0,used:0,completed:0,failures:0};
  const started=performance.now();
  let disposed=false,url;
  function done(){
    if(disposed)return;
    disposed=true;
    timer.used=timer.received-jobs.size;
    timer.elapsedMs=performance.now()-started;
    for(const worker of workers)worker.terminate();
    jobs.clear();delete g.loading.wardrobes
  }
  try{
    const count=(navigator.hardwareConcurrency||2)>=6&&g.params.quality!=='low'?2:1;
    url=URL.createObjectURL(new Blob([source.textContent],{type:'text/javascript'}));
    for(let index=0;index<count;index++){
      const worker=new Worker(url,{name:'Meridian residents '+(index+1)});
      workers.push(worker);
      worker.onerror=e=>{e.preventDefault();timer.failures++};
      worker.onmessage=({data})=>{
        if(disposed)return;
        if(data.done){timer.completed++;return}
        if(data.failed||!Number.isFinite(data.seed)){timer.failures++;return}
        jobs.set(data.seed,data);timer.received++;
        timer.lastMs=performance.now()-started
      };
      worker.postMessage({seed:g.params.seed,quality:g.params.quality,index,count})
    }
    timer.workers=workers.length
  }catch{timer.failures++;done()}
  finally{if(url)URL.revokeObjectURL(url)}
  return done
}
