import * as THREE from 'three';
import {palette} from '../surface.js';

// Yard records. Each group is a different radial repair on the bow,
// a shoulder repair, and a replaced set of drive blankets. They cross
// the original painted stripes. Sizes are measured in plate pitches.
const repairs = [
  [[ 1,-104,1.4,1.3,13,0],[-1,-25,3.2,1.7,11,1],[ 1,80,4.6,1.8,14,2]],
  [[-1, -83,1.8,1.6,16,2],[ 1,-37,3.1,1.8,13,1],[-1,52,6.9,2.2,13,0]],
  [[ 1,-117,1.1,1.5,12,1],[-1,-12,2.4,1.8,14,2],[ 1,69,5.1,2.2,16,1]],
  [[-1, -94,2.4,1.5,16,0],[ 1,-56,2.5,1.6, 9,2],[-1,97,6.7,2.4,11,1]],
  [[ 1, -78,1.5,1.7,14,1],[-1,-43,2.7,1.7,14,0],[ 1,49,7.8,2.1,16,2]],
  [[-1,-110,1.3,1.2,12,1],[ 1,-18,2.9,2.1,14,0],[-1,77,4.1,2.1,16,2]]
];
const primer=[0x8d482e,0x364159,0x836037];
const patch=[0xaa6840,0x697686,0xb08e51];
const fresh=[0xd2c4ac,0xc2cdd0,0xc3bba7];
const noise=(x,y,z)=>{
  const n=Math.sin(x*79.83+y*13.11+z*92.94)*6547.78;
  return n-Math.floor(n);
};

export function repairSite(i,s,z,row){
  for(const [side,centre,r,w,h,style] of repairs[i]){
    if(side!==s)continue;
    const y=(z-centre)/h,x=(row-r)/w+.35*y;
    if(x*x+y*y>2.47)continue;
    const seed=noise(i,z,row);
    const d=x*x+y*y+.32*(seed-.5);
    // A staggered edge of salvaged ceramic covers the new pressure seal.
    const inner=d<.87;
    const finish=inner?(d<.21?primer:seed<.28?fresh:patch)[style]:undefined;
    return {x,y,w,h,style,inner,finish,seed};
  }
}

export function refit(k){
  const coords=[],shades=[];
  function painted(top,finish,repair){
    const {x,y,w,h,seed,inner,style}=repair;
    const base=typeof finish==='number'?new THREE.Color(finish):palette[finish].tint;
    const n=7, verts=[];
    for(let j=0;j<=n;j++)for(let l=0;l<=n;l++){
      const u=l/n,v=j/n, p=top[0].clone().lerp(top[1],u).lerp(top[3].clone().lerp(top[2],u),v);
      const du=x+(u-.5)/w,dv=y+(v-.5)*6.4/h;
      const inside=Math.min(u,v,1-u,1-v);
      // Heat-affected edges, directional char and copper oxide left at
      // the torn coating boundary. The load-bearing stock stays visible.
      const char=Math.exp(-5.2*(du*du+.51*(dv-.48)**2));
      const trace=noise(p.x,p.y,p.z);
      const streak=noise(Math.floor(p.x*2.86),Math.floor(p.y*2.12),style);
      const metalLoss=inner?.35*char+.2*(1-seed):Math.max(char,1.26-.58*(du*du+dv*dv));
      const edge=inner?.57*Math.exp(-inside*14):.14*Math.exp(-inside*9);
      const loss=Math.min(.91,edge+metalLoss*(.49+trace*.45+streak*.44));
      const rgb=base.clone().multiplyScalar((1-loss)*(.78+.36*trace));
      rgb.r+=.026*char;rgb.b+=.012*char;
      verts.push({p,rgb});
    }
    function push(idx){
      const {p,rgb}=verts[idx];
      coords.push(...p);shades.push(rgb.r,rgb.g,rgb.b);
    }
    for(let j=0;j<n;j++)for(let l=0;l<n;l++){
      const a=j*(n+1)+l,b=a+n+1;
      for(const idx of [a,b,b+1,b+1,a+1,a])push(idx);
    }
  }
  function flush(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    g.computeVertexNormals();
    k.mesh(g,0xffffff,[0,0,0],null,1);
  }
  return {painted,flush};
}

export function splice(k,f,r){
  const {w,l,chip}=f;
  const cover=[0x985d3d,0x556777,0x967346][r.style];
  // New fastener rows and a twin-strap splice following the stripped edge.
  const mount=r.seed<.45?.18:.82;
  chip(mount,.5,.176,l*.899,.055,'iron');
  chip(mount,.5,.124,l*.85,.104,'ti',.024);
  for(const x of [.142,.858])for(let j=0;j<6;j++){
    const offset=Math.abs(x-mount)<.06?.102:0;
    chip(offset?mount:x,.091+.163*j,.118,.119,.096,j===5?'silver':'steel',offset);
  }
  if(r.seed>.49){
    chip(.5,.37,w*.84,.429,.087,'slate');
    chip(.5,.37,w*.788,.252,.153,r.seed>.69?'ochre':cover,.029);
  }
  for(let j=0;j<4;j++){
    const streak=k.rand();
    chip(.3+.084*j,.72+.072*streak,.029,l*(.1+.26*streak),.026,j===1?'iron':'ti',.003);
  }
}

