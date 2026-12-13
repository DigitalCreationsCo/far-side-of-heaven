import * as THREE from 'three';
import { noiseField, randomStream } from '../procedural.js';

const smooth=THREE.MathUtils.smoothstep;
const clamp=v=>Math.max(0,Math.min(1,v));

// Additively weighted cells give large bubbles bowed walls where they meet
// smaller neighbours. Three walls meet in a thicker, brighter liquid border.
function packing(count,random) {
  const sites=new Float32Array(count*count*4);
  for(let i=0;i<sites.length;i+=4){
    sites[i]=.07+.86*random();sites[i+1]=.07+.86*random();
    sites[i+2]=.10+.41*random()**1.7;sites[i+3]=random();
  }
  return (u,v,out)=>{
    const x=u*count,y=v*count,ix=Math.floor(x),iy=Math.floor(y);
    let a=8,b=8,c=8;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const sx=ix+i,sy=iy+j,k=4*(((sy%count+count)%count)*count+(sx%count+count)%count);
      const dx=x-sx-sites[k],dy=y-sy-sites[k+1],rad=Math.sqrt(dx*dx+dy*dy);
      const d=rad-sites[k+2];
      if(d<a){
        c=b;b=a;a=d;out.distance=rad;out.seed=sites[k+3];out.dx=dx;out.dy=dy;
      }else if(d<b){c=b;b=d;}else if(d<c)c=d;
    }
    out.edge=b-a;out.corner=c-a;
  };
}

export function createFoamCells() {
  const size=384,data=new Uint8Array(size*size*4),random=randomStream(481493);
  const large=packing(9,random),small=packing(43,random),a={},b={};
  const field=noiseField(47811),other=noiseField(71419);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const u=(col+.5)/size,v=(row+.5)/size,k=4*(row*size+col);
    const wx=field(u,v,4)-.5,wy=other(u,v,5)-.5;
    const x=u+.113*wy+.027*(field(u,v,13)-.5);
    const y=v+.093*wx+.022*(other(u,v,17)-.5);
    large(x,y,a);
    small(u+.041*wy+.011*(other(x,y,23)-.5),v+.048*wx+.013*(field(x,y,19)-.5),b);
    const weather=.49*field(x,y,5)+.27*other(x,y,12)+.16*field(x,y,27)+.08*other(x,y,62);
    const fineBorder=1-smooth(b.edge,.019,.173+.039*weather);
    const junction=1-smooth(b.corner,.045,.286);
    const coarseBorder=1-smooth(a.edge,.018,.183);
    const distortion=.076*(field(x,y,33)-.5)+.037*(other(x,y,58)-.5);
    const radius=.12+.39*a.seed+.16*smooth(weather,.45,.69);
    const hole=(1-smooth(a.distance+distortion,radius-.09,radius+.074))*
      smooth(a.seed+.33*(weather-.5),.29,.73);
    const drain=smooth(weather+.102*(field(x,y,22)-.5),.535,.655);
    const ruptured=(1-smooth(b.distance,.15,.32))*smooth(b.seed,.74,.94)*(.23+.71*drain);
    const open=clamp(1-(1-hole)*(1-drain)*(1-ruptured));
    const thinEdge=4*open*(1-open);
    const lace=clamp(.43*thinEdge+.73*coarseBorder*(.36+.64*smooth(weather,.34,.55))
      +(.15+.32*thinEdge)*fineBorder);
    const film=clamp(fineBorder*(.65+.31*b.seed)+junction*.42);
    const bulk=clamp((1-open)*(.42+.58*smooth(.72*other(x,y,8)+.28*field(x,y,21),.29,.70))+.12*lace);
    data[k]=Math.round(255*lace);data[k+1]=Math.round(255*film);
    data[k+2]=Math.round(255*open);data[k+3]=Math.round(255*bulk);
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  texture.name='Ruptured bubble walls and draining foam';
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=6;texture.needsUpdate=true;
  return texture;
}
