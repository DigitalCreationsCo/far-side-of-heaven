import { BufferAttribute } from 'three';
import { hash2, noise2, pathX, terrainY } from '../world/trail.js';

// Measured on the ground in metres. The narrower lobes join the main patch
// where a neighbouring branch has fallen from the same break in the canopy.
const breaks = [
  [10.55,-.33, 1.12,1.86, .60], [12.37,.48, .73,1.24,-.26],
  [25.10,-.74, 1.03,1.64,-.49], [26.15,.19, .59,.83, .79],
  [40.82, .68, 1.17,1.62, .88], [42.07,.03, .65,.98,-.29],
  [55.67,-.45, 1.03,2.02,-.62], [57.08,.55, .61,.84, .49],
].map(([s,offset,width,length,angle])=>({
  s,x:pathX(s)+offset,width,length,cos:Math.cos(angle),sin:Math.sin(angle),
}));

// Signed distance in metres to the overlapping, sinuous lobes of each opening.
function margin(x,s) {
  let d=100;
  for(const p of breaks){
    const dx=x-p.x,ds=s-p.s;
    if(Math.abs(dx)>4.3 || Math.abs(ds)>4.4)continue;
    const a=ds*p.cos+dx*p.sin;
    const b=dx*p.cos-ds*p.sin-.19*Math.sin(a*2.1+p.s*.3)-.07*Math.sin(a*4.1);
    d=Math.min(d,(Math.hypot(a/p.length,b/p.width)-1)*p.width);
  }
  if(d<3)d+=(noise2(x*1.04+3.4,s*.86)-.5)*.49+
    (noise2(x*2.24,s*2.54+7)-.5)*.16;
  return d;
}

function pruneMesh(mesh,rayX,rayZ,stats) {
  const g=mesh.geometry,old=g.index;
  if(!old || !g.getAttribute('flex'))return;
  const position=g.getAttribute('position'),idx=old.array,world=mesh.matrixWorld.elements;
  const pruned=new Uint8Array(idx.length/3);
  let kept=idx.length,first=0,lowest=Infinity,highest=-1;
  function finish(end) {
    let lx=0,ly=0,lz=0;
    for(let v=lowest;v<=highest;v++){
      lx+=position.getX(v);ly+=position.getY(v);lz+=position.getZ(v);
    }
    const divisor=highest-lowest+1;
    lx/=divisor;ly/=divisor;lz/=divisor;
    const x=world[0]*lx+world[4]*ly+world[8]*lz+world[12];
    const y=world[1]*lx+world[5]*ly+world[9]*lz+world[13];
    const z=world[2]*lx+world[6]*ly+world[10]*lz+world[14];
    let gx=x-y*rayX,gs=-z+y*rayZ;
    if(gs<5 || gs>63 || Math.abs(gx-pathX(gs))>6 || y-terrainY(x,z)<3.45)return;
    const ground=terrainY(gx,-gs);
    gx+=ground*rayX;
    gs-=ground*rayZ;
    const centerMargin=margin(gx,gs);
    if(centerMargin>3.7)return;
    let nearest=centerMargin,span=0;
    for(let v=lowest;v<=highest;v++){
      const vx=position.getX(v),vy=position.getY(v),vz=position.getZ(v);
      const wx=world[0]*vx+world[4]*vy+world[8]*vz+world[12];
      const wy=world[1]*vx+world[5]*vy+world[9]*vz+world[13];
      const wz=world[2]*vx+world[6]*vy+world[10]*vz+world[14];
      const px=wx-(wy-ground)*rayX,ps=-wz+(wy-ground)*rayZ;
      span=Math.max(span,Math.hypot(px-gx,ps-gs));
      // The atlas carries its leaf mass inside the branch's geometric corners.
      // Sampling toward each corner preserves perimeters formed by actual blades.
      nearest=Math.min(nearest,margin(gx+(px-gx)*.77,gs+(ps-gs)*.77));
    }
    const raggedness=(noise2(x*.47+y*.16,z*.57)-.5)*.42+
      (hash2(Math.floor(x*7+y*3),Math.floor(z*7-y*2))-.5)*.18;
    if(nearest>Math.min(.33,span*.19)+raggedness)return;
    pruned.fill(1,first/3,end/3);
    kept-=end-first;
    stats.sprays++;
  }
  // Each continuous spray has exclusive contiguous vertices. Detect its index
  // boundary so all its triangles survive or fall together at every detail level.
  for(let i=0;i<idx.length;i+=3){
    const min=Math.min(idx[i],idx[i+1],idx[i+2]);
    if(i>first && min>highest){
      finish(i);first=i;lowest=Infinity;highest=-1;
    }
    lowest=Math.min(lowest,min);
    highest=Math.max(highest,idx[i],idx[i+1],idx[i+2]);
  }
  if(first<idx.length)finish(idx.length);
  if(kept===idx.length)return;
  // Replace the mesh index itself, which is read by the surface and shadow passes.
  const remaining=new idx.constructor(kept);
  let dest=0;
  for(let i=0;i<idx.length;i+=3){
    if(pruned[i/3])continue;
    remaining[dest++]=idx[i];remaining[dest++]=idx[i+1];remaining[dest++]=idx[i+2];
  }
  g.setIndex(new BufferAttribute(remaining,1));
  stats.triangles+=(idx.length-kept)/3;
}

export function prepareCanopyGaps(scene,sunDirection) {
  const canopy=scene.getObjectByName('Evergreen canopy');
  const stats={sprays:0,triangles:0};
  if(!canopy || !(sunDirection?.y>.01))return stats;
  const rayX=sunDirection.x/sunDirection.y,rayZ=sunDirection.z/sunDirection.y;
  canopy.updateWorldMatrix(true,true);
  canopy.traverse(mesh=>{
    if(mesh.name==='Broadleaf crown sprays' && mesh.isMesh)pruneMesh(mesh,rayX,rayZ,stats);
  });
  return stats;
}
