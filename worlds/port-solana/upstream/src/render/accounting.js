import {validateBounds} from '../core/bounds.js';
import {receiverTest} from './receivers.js';

// Track actual submitted primitives. This includes material groups, instance
// counts, subranges and shadow redraws, which a scene traversal cannot infer.
export function accountDraws(g){
  const r=g.renderer,draw=r.renderBufferDirect,owners=new WeakMap(),totals={};
  const stats=window.__STATS__,reaches=receiverTest(g.camera);
  stats.draws=totals;
  // Opt-in attribution for hitches. Keep timer calls out of normal benchmarks.
  const trace=g.params.trace==='1'?stats.slowDraws=[]:null;
  let owner='engine';
  g.scene.addEventListener('childadded',({child})=>{
    owners.set(child,owner);
    if(!child.visible&&child.name.startsWith('Preload ')&&child.material)owners.set(child.material,owner)
  });
  function ownerOf(o){
    if(o.userData.psSwarm)return 'engine';
    if(o.isSkinnedMesh)return 'characters';
    let name=owners.get(o)||owners.get(o.material);
    if(name)return name;
    for(let p=o.parent;p;p=p.parent){
      name=owners.get(p);
      if(name){owners.set(o,name);return name}
    }
    return 'engine'
  }
  if(g.params.bounds==='1'||g.params.bounds!=='0'&&(g.params.bench||g.params.perf||['localhost','127.0.0.1','[::1]'].includes(location.hostname)))
    validateBounds(g,()=>owner,ownerOf);
  // Test an extrusion opposite the sun against the actual receiving depth
  // interval. The atlas orthographic bounding volumes overlap substantially.
  // In particular, every unculled fleet batch would otherwise draw four times.
  function affectsSlice(o,name,i){
    const sun=g.render.sun,split=sun.shadow._cascadeData[i];
    const view=g.camera.matrixWorldInverse.elements,dir=sun.position;
    const projected=(view[2]*dir.x+view[6]*dir.y+view[10]*dir.z)/Math.max(.12,dir.y);
    const low=Math.max(-1,split.x),high=split.y;
    if(g.params.casters!=='0'&&(name==='buildings'||name==='city')){
      return reaches(o,dir,split,stats.frames)
    }
    if(o.isSkinnedMesh){
      const e=o.matrixWorld.elements,x=e[12],y=e[13],z=e[14];
      const eye=g.camera.position;
      if((x-eye.x)**2+(z-eye.z)**2>96*96)return false;
      const depth=-(view[2]*x+view[6]*y+view[10]*z+view[14]);
      const end=depth+projected*2.5;
      return Math.max(depth,end)+2>low&&Math.min(depth,end)-2<high
    }
    if(o.isInstancedMesh&&(name==='vehicles'||name==='nature')){
      const e=o.instanceMatrix.array;
      const extent=name==='vehicles'?8:24;
      const reach=projected*extent;
      for(let k=0;k<o.count;k++){
        const p=k*16+12;
        const depth=-(view[2]*e[p]+view[6]*e[p+1]+view[10]*e[p+2]+view[14]);
        if(depth+extent+Math.max(0,reach)>low&&depth-extent+Math.min(0,reach)<high)return true
      }
      return false
    }
    return true
  }
  // Do the existing receiver test once per object, before Three prepares a
  // depth material for every group. Keep the legacy path for A/B checks.
  if(g.params.batchShadows!=='0')r.psShadowBatch={
    scene:g.scene,eye:g.camera,list:[],
    accept:(object,index)=>affectsSlice(object,ownerOf(object),index)
  };
  r.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    const shadow=camera.userData.psCascade;
    const name=ownerOf(object);
    if(shadow!==undefined&&!r.psShadowBatch&&!affectsSlice(object,name,shadow))return;
    const info=r.info.render,calls=info.calls,tri=info.triangles;
    if(material.userData.psHolo&&shadow===undefined)g.render.copyDepth(material);
    const start=stats.tracking?performance.now():0,n=trace?r.info.programs.length:0;
    draw.call(this,camera,scene,geometry,material,object,group);
    const ms=stats.tracking?performance.now()-start:0;
    const peaks=stats.drawPeaks;
    if(peaks&&ms>(peaks[name]||0))peaks[name]=ms;
    if(stats.tracking&&material.name&&/Probe capture|radiance|PMREM/i.test(material.name)){
      stats.probeDraws++;stats.probeMs+=ms
    }
    if(ms>5&&ms>(stats.longDraw?.ms||0))stats.longDraw={
      owner:name,ms:Math.round(ms*100)/100,object:object.name||object.type,material:material.name||material.type,cascade:shadow
    };
    if(trace&&trace.length<80&&stats.frames>=30){
      const programs=r.info.programs.length-n;
      if(ms>8||programs)trace.push({
        frame:stats.frames,owner:name,ms:Math.round(ms*100)/100,programs,
        material:material.name||material.type,object:object.name||object.type,
        parent:object.parent?.name,geometry:geometry.name||geometry.type,cascade:shadow
      })
    }
    const row=totals[name]??={calls:0,triangles:0,shadowCalls:0,shadowTriangles:0};
    if(shadow!==undefined){
      row.shadowCalls+=info.calls-calls;row.shadowTriangles+=info.triangles-tri;
    }else{
      row.calls+=info.calls-calls;row.triangles+=info.triangles-tri
    }
  };
  return {
    owner(name){owner=name},
    reset(){
      for(const k in totals){
        const o=totals[k];o.calls=o.triangles=o.shadowCalls=o.shadowTriangles=0
      }
    }
  }
}
