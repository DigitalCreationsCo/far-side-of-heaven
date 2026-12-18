import {createFlightStreaming,impostor} from './stream.js';
import {Vector3} from 'three';
export function createLod(g){
  const air=createFlightStreaming(g);
  const entries=new Map(),p=new Vector3();
  function weights(level,value){
    if(level.object)level.object.visible=value!==0;
    for(const u of level.uniforms)u.value=value;
    level.fade?.(Math.abs(value))
  }
  return {
    swaps:0,streamChanges:0,mega:air.mega,stream:air.stream,impostor,streamStats:air.stats,forecast:air.forecast,
    cellKey:(x,y,z)=>Math.floor(x/200)+','+Math.floor(y/200)+','+Math.floor(z/200),
    tileKey:(x,z)=>Math.floor(x/200)+','+Math.floor(z/200),
    add(object,{levels,hysteresis=.07,fadeDistance=0}){
      const sorted=[...levels].sort((a,b)=>a.distance-b.distance).map(l=>{
        const uniforms=new Set();
        if(l.object){
          if(!l.object.parent)object.add(l.object);
          l.object.traverse(mesh=>{
            if(!mesh.isMesh)return;
            for(const m of [].concat(mesh.material)){
              const u=g.render.fadeFor(m);if(u)uniforms.add(u)
            }
          })
        }
        return {...l,uniforms}
      });
      entries.set(object,{levels:sorted,hysteresis,fadeDistance,active:-1,fading:false});
      return ()=>entries.delete(object)
    },
    remove(object){entries.delete(object)},
    update(dt=1/60){
      const before=air.stats.updates;this.swaps=0;
      air.update(dt);this.streamChanges=air.stats.updates-before;
      for(const [object,item] of entries){
        const {levels,hysteresis,active,fadeDistance}=item;
        const d=object.getWorldPosition(p).distanceTo(g.camera.position);
        let index=0,pair=-1,alpha;
        for(let n=1;n<levels.length;n++){
          const at=levels[n].distance,range=levels[n].fadeDistance??fadeDistance;
          if(range>0&&d>=at-range&&d<at){
            pair=n-1;alpha=(at-d)/range;break
          }
          if(d<at*(n<=active&&!range?1-hysteresis:1))break;
          index=n
        }
        if(pair>=0){
          // Opposite signs make the discard tests complementary. Use distinct
          // prepared materials with lodFade:true for each overlapping level.
          for(let n=0;n<levels.length;n++)weights(levels[n],n===pair?alpha:n===pair+1?alpha-1:0);
          if(!item.fading)this.swaps++;
          item.fading=true;continue
        }
        if(index===active&&!item.fading)continue;
        for(let n=0;n<levels.length;n++)weights(levels[n],n===index?1:0);
        this.swaps++;item.active=index;item.fading=false
      }
    }
  }
}
