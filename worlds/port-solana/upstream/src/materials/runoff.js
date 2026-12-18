// Sources are registered by the corresponding pieces of architecture at
// their local sill/slab coordinates. Only the near LOD registers a source.
// The receiver is the backing wall, a few mm out from the actual plaster.
import {inHeritage} from './heritage.js';
export function runoff(game){
  const r=game.rng('materials:rainfall');
  const stats={sill:0,ac:0,balcony:0,parapet:0,scupper:0,catalogue:0,ceramic:0};
  let closed=false;
  const sources=[];
  function add(f,x,top,width,type,z=0){
    if(closed||!f.near||width<=0||!inHeritage(game,f.x,f.z))return;
    const nx=f.s,nz=f.c;
    const y=f.y+top;
    const wallX=f.x+z*nx,wallZ=f.z+z*nz;
    const spread=type==='parapet'?Math.max(1,Math.round(width/3.7)):1;
    for(let j=0;j<spread;j++){
      const joint=type==='parapet';
      const ac=type==='ac',pipe=type==='scupper',slab=type==='balcony';
      const lateral=joint?width*((j+.35+r()*.3)/spread-.5):
        ac?(r()>.45?.41:-.38)*width:0;
      const w=joint?.32+.81*r():ac?.33+.23*r():pipe?.64:width*1.09;
      const h=pipe?1.36+r()*2.67:ac?.68+1.69*r():joint?.59+r()*1.36:
        slab?.49+r()*1.17:.64+r()**1.68*1.01;
      const offset=ac||pipe?.005:.003;
      const X=wallX+(x+lateral)*nz+offset*nx,Z=wallZ-(x+lateral)*nx+offset*nz;
      const upkeep=.8+.2*Math.sin((nx*wallX+nz*wallZ)*1.71+Math.floor(y*.31));
      const alpha=(ac||pipe?.49+r()*.28:(.34+.35*r())*upkeep);
      sources.push({kind:ac||pipe||joint&&r()>.87?31:30,x:X,y:y-h*.5,z:Z,w,h,angle:0,alpha,wall:{nx,nz}});
      stats[type]++;
      // Register beneath an actual restored sill, clear of the runoff line.
      // This sample is independent of the sequence used for rain sources.
      if(type==='sill'&&width>.82&&y<15.8&&Math.sin(X*81.21+Z*37.88+y*67.81)>.87){
        const dx=.37*width;
        sources.push({kind:39,x:X+dx*nz+.01*nx,y:y-.354,z:Z-dx*nx+.01*nz,
          w:.253,h:.253,angle:0,alpha:.99,wall:{nx,nz}});
        stats.catalogue++;
        // A short porcelain cast replaces the lost sill frieze. These are
        // the actual lower and upper pane projections in buildings/details.
        const upper=top+.105>9;
        const depth=upper?.2255:.26;
        const centre=Math.min(.64,.27*width);
        sources.push({kind:40,x:X+centre*nz+depth*nx,y:y+.059,z:Z-centre*nx+depth*nz,
          w:.875,h:upper?.111:.116,angle:0,alpha:1,wall:{nx,nz}});
        stats.ceramic++;
      }
    }
  }
  function collect(insert){
    closed=true;
    for(const q of sources)insert(q);
    sources.length=0;
  }
  return {add,collect,stats};
}