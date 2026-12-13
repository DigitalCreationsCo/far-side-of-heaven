import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { hash2, noise2, smoothstep } from './trail.js';
import { setDistantIndex } from './scene-detail.js';

const clamp = THREE.MathUtils.clamp;
const valueKey = p => p.map(v => Math.round(v * 100000)).join(',');
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => { const d=Math.hypot(...a)||1; return a.map(v=>v/d); };
const mixPoint = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function centre(polygon) {
  const c=[0,0,0];
  for (const p of polygon) { c[0]+=p[0]; c[1]+=p[1]; c[2]+=p[2]; }
  return c.map(v=>v/polygon.length);
}

function stoneField() {
  const size=512, lattice=new Float32Array(256*256);
  for (let i=0;i<lattice.length;i++) lattice[i]=hash2(i&255,(i>>8)+353);
  function field(u,v,nx,ny,key) {
    const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y);
    const xx=(i%nx+nx)%nx, yy=(j%ny+ny)%ny, ex=(xx+1)%nx, ey=(yy+1)%ny;
    const ix=key*13, iy=key*9;
    const a=lattice[(((yy+iy)&255)<<8)|((xx+ix)&255)], b=lattice[(((yy+iy)&255)<<8)|((ex+ix)&255)];
    const c=lattice[(((ey+iy)&255)<<8)|((xx+ix)&255)], d=lattice[(((ey+iy)&255)<<8)|((ex+ix)&255)];
    let fx=x-i,fy=y-j; fx*=fx*(3-2*fx);fy*=fy*(3-2*fy);
    return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy;
  }
  const data=new Uint8ClampedArray(size*size*4);
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const u=i/size,v=j/size,k=(i+j*size)*4;
    const warp=field(u,v,6,7,3)-.5;
    const warpFine=field(u,v,16,14,8)-.5;
    const bed=field(u+warp*.041,v+warp*.065+warpFine*.019,14,55,1);
    const mineral=field(u,v,35,41,4)*.50+field(u,v,87,92,7)*.32+field(u,v,169,184,9)*.18;
    const cell=field(u+.05*warp,v+.11*warpFine,10,17,13);
    const crack=(1-smoothstep(.012,.052,Math.abs(cell-.5)))*smoothstep(.35,.76,field(u,v,9,13,15));
    const sand=hash2(i+21,j+192);
    const pinhole=smoothstep(.76,.92,field(u,v,108,96,19))*(.51+.49*mineral);
    const grains=Math.max(0,mineral-.66)*2.2+Math.max(0,sand-.91)*.7;
    const mat=field(u,v,4,5,21)*.41+field(u,v,13,17,24)*.30+
      field(u,v,37,42,26)*.20+field(u,v,95,109,29)*.09;
    const lamina=(1-smoothstep(.017,.060,Math.abs(bed-.40)))*smoothstep(.27,.65,mat);
    data[k]=255*(.22+.32*bed+.32*mineral+.10*sand+.10*grains-.25*crack-.21*pinhole-.11*lamina);
    data[k+1]=255*(.11+.36*bed+.41*mineral+.12*sand+.18*grains-.24*crack-.16*pinhole-.09*lamina);
    data[k+2]=255*mat;
    data[k+3]=255*(.15+field(u,v,7,4,31)*.45+field(u,v,23,13,34)*.27+.13*mineral);
  }
  // Gradients follow the mineral field in stone coordinates, with their own
  // filtered mip levels. Screen-space height derivatives would put a single
  // coarse highlight on each pair of pixels when looking along a worn flag.
  const slopes=new Uint8ClampedArray(data.length);
  const at=(x,y,channel)=>data[4*(((y+size)%size)*size+(x+size)%size)+channel];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=4*(y*size+x);
    for(let j=0;j<2;j++){
      const channel=j?2:0;
      const sx=2*(at(x+1,y,channel)-at(x-1,y,channel))
        +at(x+1,y+1,channel)-at(x-1,y+1,channel)+at(x+1,y-1,channel)-at(x-1,y-1,channel);
      const sy=2*(at(x,y+1,channel)-at(x,y-1,channel))
        +at(x+1,y+1,channel)-at(x+1,y-1,channel)+at(x-1,y+1,channel)-at(x-1,y-1,channel);
      slopes[p+j*2]=127.5+sx*size/(8*255)*1.55;
      slopes[p+j*2+1]=127.5+sy*size/(8*255)*1.55;
    }
  }
  function texture(bytes,name){
    const tex=new THREE.DataTexture(new Uint8Array(bytes.buffer),size,size,THREE.RGBAFormat);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;tex.anisotropy=6;tex.needsUpdate=true;tex.name=name;
    return tex;
  }
  return {field:texture(data,'Sandstone grains and biological patina'),slope:texture(slopes,'Sandstone and moss slopes')};
}

function sandstoneMaterial() {
  const {field,slope}=stoneField();
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.89,metalness:0});
  material.name='Weathered grey sandstone';
  material.defaultAttributeValues={stoneData:[.48,.38,.28,.64]};
  material.onBeforeCompile=shader=>{
    shader.uniforms.quarryField={value:field};
    shader.uniforms.quarrySlope={value:slope};
    shader.vertexShader='attribute vec4 stoneData; varying vec4 vStoneData; varying vec3 vStoneP; varying vec3 vStoneN;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vStoneP=(modelMatrix*vec4(transformed,1.)).xyz;
      vStoneN=normalize(mat3(modelMatrix)*normal);
      vStoneData=stoneData;
    `);
    shader.fragmentShader=`
      uniform sampler2D quarryField,quarrySlope;
      varying vec4 vStoneData;
      varying vec3 vStoneP;
      varying vec3 vStoneN;
      vec4 quarrySample(vec3 p,vec3 weight,float scale){
        return texture2D(quarryField,p.zy*scale+vec2(.31,.64))*weight.x
          +texture2D(quarryField,p.xz*scale+vec2(.77,.23))*weight.y
          +texture2D(quarryField,p.xy*scale+vec2(.14,.85))*weight.z;
      }
      vec3 stoneSlope(vec3 p,vec3 w,float scale,float cushion){
        vec4 s=texture2D(quarrySlope,p.zy*scale+vec2(.31,.64))-.5;
        vec4 t=texture2D(quarrySlope,p.xz*scale+vec2(.77,.23))-.5;
        vec4 r=texture2D(quarrySlope,p.xy*scale+vec2(.14,.85))-.5;
        vec2 a=s.rg+cushion*s.ba,b=t.rg+cushion*t.ba,c=r.rg+cushion*r.ba;
        return (w.x*vec3(0.,a.y,a.x)+w.y*vec3(b.x,0.,b.y)+w.z*vec3(c,0.))*scale*164.516;
      }
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 stoneN=normalize(vStoneN);
      vec3 axisWeight=pow(abs(stoneN),vec3(4.));
      axisWeight/=max(.00001,axisWeight.x+axisWeight.y+axisWeight.z);
      vec3 sedimentCoord=vStoneP;
      sedimentCoord.y+=vStoneP.x*.064+vStoneP.z*.038+.035*sin(vStoneP.x*1.74+vStoneP.z*.67);
      vec4 beds=quarrySample(sedimentCoord,axisWeight,.79);
      vec4 gravel=quarrySample(sedimentCoord.yzx+vec3(7.83,3.46,11.31),axisWeight.yzx,2.27);
      vec4 shelter=quarrySample(vStoneP,axisWeight,.193);
      vec3 runCoord=vec3(vStoneP.x*.84,vStoneP.y*.095,vStoneP.z*.92);
      runCoord.xz+=vec2(.13,-.11)*(shelter.r-.5)+vec2(.037,.024)*sin(vStoneP.y*.87);
      vec4 waterPath=quarrySample(runCoord,axisWeight,.61);
      float narrowRuns=quarrySample(runCoord+vec3(3.1,1.7,-2.4),axisWeight,1.56).a;
      float up=max(0.,stoneN.y);
      float side=1.-smoothstep(.3,.85,up);
      float foot=(1.-smoothstep(.01,.27,vStoneData.w+(beds.b-.5)*.20))*side;
      float rain=waterPath.a*.68+narrowRuns*.32;
      float seep=smoothstep(.48,.64,rain+.08*(vStoneData.w-.45))*side
        *(.33+.67*smoothstep(.34,.59,shelter.a+.10*vStoneData.z));
      float soakedCourse=(1.-smoothstep(.24,.50,vStoneData.x))*.47;
      float wet=clamp(vStoneData.z*.42+.66*seep+.22*foot+soakedCourse
        +.10*smoothstep(.48,.66,shelter.b),0.,1.);
      float colony=(shelter.b*.52+beds.b*.34+gravel.b*.14-.5)*1.48+.50;
      float upperEdge=smoothstep(.65,.96,vStoneData.w)*side;
      float habitat=colony+.085*up+.058*upperEdge+.20*(vStoneData.y-.40)+.05*wet;
      float moss=smoothstep(.588,.664,habitat)*(.55+.45*up);
      float lichenField=shelter.a*.31+beds.b*.49+gravel.b*.20;
      float lichen=smoothstep(.566,.624,lichenField)*(1.-moss*.72);
      float stoneLum=.31+.57*beds.g+.43*gravel.g+.28*shelter.r;
      float quarryTone=smoothstep(.16,.85,vStoneData.x*.78+shelter.a*.22);
      vec3 stone=mix(vec3(.112,.119,.100),vec3(.286,.258,.205),quarryTone)*stoneLum;
      float looseGrains=smoothstep(.54,.69,gravel.g)*smoothstep(.40,.65,beds.g);
      stone+=vec3(.033,.029,.019)*looseGrains;
      stone*=mix(vec3(1.),vec3(.43,.49,.50),wet);
      stone*=1.-seep*(.12+.22*smoothstep(.44,.61,narrowRuns));
      stone*=1.-foot*(.26+.17*smoothstep(.30,.72,beds.b));
      stone=mix(stone,vec3(.265,.278,.233)*(.63+.55*gravel.g),lichen*.35);
      vec3 living=mix(vec3(.039,.052,.022),vec3(.119,.142,.052),gravel.g*.59+beds.g*.41);
      living*=.68+.57*shelter.r;
      diffuseColor.rgb*=mix(stone,living,moss*.93);
      vec3 reliefSlope=stoneSlope(sedimentCoord,axisWeight,.79,moss*.57)*.013
        +stoneSlope(sedimentCoord.yzx+vec3(7.83,3.46,11.31),axisWeight.yzx,2.27,moss*.34).zxy*.0033;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.95-wet*.51-max(0.,gravel.g-.66)*.19+moss*.15,.35,.97);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nvec3 grainSlope=mat3(viewMatrix)*reliefSlope;normal=normalize(normal-grainSlope+normal*dot(normal,grainSlope));');
  };
  material.customProgramCacheKey=()=> 'rainforest-sandstone-v3';
  return material;
}

function boxFaces(h) {
  const [x,y,z]=h;
  const corners=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
  return [
    [[0,1,5,4],[0,-1,0]],[[3,7,6,2],[0,1,0]],
    [[1,2,6,5],[1,0,0]],[[0,4,7,3],[-1,0,0]],
    [[4,5,6,7],[0,0,1]],[[0,3,2,1],[0,0,-1]],
  ].map(([ids,n])=>({p:ids.map(i=>corners[i]),n,main:true}));
}

// Clip against individual bedding fractures. Adjacent faces share the same new
// edge, so a chipped corner exposes a solid fracture face from every viewpoint.
function clip(faces,direction,limit) {
  const result=[],cap=new Map();
  for (const face of faces) {
    const out=[];
    for (let i=0;i<face.p.length;i++) {
      const a=face.p[i],b=face.p[(i+1)%face.p.length],da=dot(direction,a)-limit,db=dot(direction,b)-limit;
      if (da<=0) out.push(a);
      if ((da<0 && db>0)||(da>0 && db<0)) {
        const p=mixPoint(a,b,da/(da-db));
        out.push(p);cap.set(valueKey(p),p);
      }
    }
    if(out.length>2)result.push({...face,p:out});
  }
  if(cap.size>2){
    const p=Array.from(cap.values()), c=centre(p), n=unit(direction);
    const u=unit(cross(Math.abs(n[0])<.75?[1,0,0]:[0,1,0],n)),v=cross(n,u);
    const angle=a=>{const e=sub(a,c);return Math.atan2(dot(e,v),dot(e,u));};
    p.sort((a,b)=>angle(a)-angle(b));
    result.push({p,n,main:false});
  }
  return result;
}

function fracturedShape(half,wear,style,rng,brokenEnd=0) {
  let faces=boxFaces(half);
  if(brokenEnd){
    // A through-fracture leaves the lower bedding face bearing on its course
    // while the upper, exposed end is lost. It can cut most of a long header.
    const direction=Math.sign(brokenEnd);
    const n=[direction*(.29+.11*rng()),.78+.30*rng(),(rng()-.32)*.36];
    const end=(.12+.27*rng())*half[0],offset=Math.abs(n[0])*end+n[1]*half[1]*.42;
    faces=clip(faces,n,offset);
    const cheek=[direction*.36,.22,.63];
    faces=clip(faces,cheek,.36*half[0]*.73+.22*half[1]+.63*half[2]*.67);
  }
  const span=2*Math.min(...half),rubble=style==='rubble',lip=style==='moulding';
  const bevel=span*(lip?.022+.057*wear:.033+.094*wear)*(rubble?1.40:1);
  for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)for(const sa of [-1,1])for(const sb of [-1,1]){
    const c=3-a-b,n=[0,0,0];n[a]=sa*(.78+.44*rng());n[b]=sb*(.78+.44*rng());
    const cut=bevel*(.49+1.06*rng());
    n[c]=(rng()-.5)*cut*.71/half[c];
    faces=clip(faces,n,Math.abs(n[a])*half[a]+Math.abs(n[b])*half[b]-cut);
  }
  for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
    const n=[sx*(.64+.73*rng()),sy*(.64+.73*rng()),sz*(.64+.73*rng())];
    const broken=rng()<(rubble?.38:.085+.12*wear);
    const corner=bevel*(1.15+.92*rng())+span*wear*Math.pow(rng(),rubble?1.42:3.5)*(rubble?.37:.20)
      +(broken?span*wear*(.12+.23*rng()):0);
    faces=clip(faces,n,Math.abs(n[0])*half[0]+Math.abs(n[1])*half[1]+Math.abs(n[2])*half[2]-corner);
  }
  return {faces,bevel};
}

function append(data,position,dimensions,opts,seed) {
  const rng=randomStream(seed),style=opts.style||'wall';
  const wear=clamp(opts.wear??(style==='rubble'?.87:.58),0,1),moss=clamp(opts.moss??.45,0,1),damp=clamp(opts.damp??.35,0,1);
  const half=dimensions.map(v=>Math.max(.006,v*.5)),{faces,bevel}=fracturedShape(half,wear,style,rng,opts.brokenEnd);
  const tint=.08+.84*rng(),phase=rng()*130.2, control=new Map();
  const frequency=2.65/Math.max(.28,Math.min(...dimensions));
  const wobble=Math.min(.064,Math.min(...half)*.112)*wear;
  const spall=rng()<(style==='rubble'?.86:.20+.26*wear);
  const along=half[0]>half[2]?0:2,edge=2-along,edgeSign=rng()<.57?1:-1;
  const cutAt=(rng()-.5)*1.4,cutWidth=.22+.28*rng(),capSide=rng()<.64?1:-1;
  const cutDepth=Math.min(.19,Math.min(...dimensions)*(.16+.16*wear));
  const quat=new THREE.Quaternion().setFromEuler(new THREE.Euler(opts.pitch||0,opts.yaw||0,opts.roll||0,'YXZ'));
  const vertex=new THREE.Vector3(),normal=new THREE.Vector3();
  // Long ridges have secondary erosion. Both contacting polygons subdivide
  // them by the same metric, including where a rim disappears into another cut.
  for(const f of faces){
    const rim=[];
    for(let j=0;j<f.p.length;j++){
      const a=f.p[j],c=f.p[(j+1)%f.p.length],length=Math.hypot(...sub(c,a));
      const steps=clamp(Math.ceil(length/(spall?.48:.80)),1,7);
      for(let k=0;k<steps;k++){
        const p=k?mixPoint(a,c,k/steps):a,key=valueKey(p);
        rim.push({p,key});
        if(!control.has(key))control.set(key,[0,0,0]);
        const sum=control.get(key),factor=f.main?1.04:1;
        sum[0]+=f.n[0]*factor;sum[1]+=f.n[1]*factor;sum[2]+=f.n[2]*factor;
      }
    }
    f.rim=rim;
  }
  function put(p,n) {
    const [ax,ay,az]=p,fx=ax*frequency,fy=ay*frequency,fz=az*frequency;
    vertex.set(ax+wobble*(noise2(fy+phase,fz+9+phase)-.5),ay+wobble*(noise2(fx+phase,fz-17)-.5),
      az+wobble*(noise2(fx+6,fy+phase)-.5));
    const heightFraction=clamp(.5+ay/(2*half[1]),0,1);
    const undercut=(1-smoothstep(.035,.31,heightFraction))*(.38+.62*noise2(ax*3.3+phase,az*3.1))*wear;
    const lipDepth=Math.min(.054,Math.min(...dimensions)*.095)*undercut;
    vertex.x-=ax/half[0]*lipDepth;vertex.z-=az/half[2]*lipDepth;
    // A missing length of arris leaves an irregular notch, often collecting moss
    // on the horizontal shelf it exposes. The same deformation joins cap and sides.
    if(spall){
      const t=Math.abs(p[along]/half[along]-cutAt)/cutWidth;
      const breakWeight=(1-smoothstep(.10,1.,t))*
        smoothstep(.10,.88,p[edge]/half[edge]*edgeSign)*smoothstep(.02,.89,ay/half[1]*capSide);
      const bitten=cutDepth*breakWeight*(.76+.24*noise2(fx+phase,fz+7.4));
      vertex.y-=capSide*bitten*.63;
      if(edge===0)vertex.x-=edgeSign*bitten;else vertex.z-=edgeSign*bitten;
    }
    vertex.applyQuaternion(quat);normal.set(n[0],n[1],n[2]).normalize().applyQuaternion(quat);
    const id=data.positions.length/3;
    data.positions.push(vertex.x+position[0],vertex.y+position[1],vertex.z+position[2]);
    data.normals.push(normal.x,normal.y,normal.z);
    data.surface.push(tint,moss,damp,heightFraction);return id;
  }
  for(const face of faces){
    const firstVertex=data.positions.length/3,firstIndex=data.index.length;
    const c=centre(face.p),center=put(c,face.n),outer=[],inner=[],middle=[];
    const erodedFace=face.main && spall && (Math.abs(face.n[edge])>.5 || face.n[1]*capSide>.5);
    for(const {p,key} of face.rim){
      const avg=unit(control.get(key)),edgeNormal=face.n.map((n,k)=>n*.40+avg[k]*.60);
      outer.push(put(p,edgeNormal));
      if(face.main){
        const t=Math.min(.33,(.008+bevel*.62)/Math.max(.001,Math.hypot(...sub(c,p))));
        inner.push(put(mixPoint(p,c,t),face.n));
        if(erodedFace)middle.push(put(mixPoint(p,c,.46),face.n));
      }
    }
    for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length;
      // The distant fan follows every chipped corner and bedding fracture.
      // Its centre and rim keep their baked shelter and original normals.
      data.far.push(center,outer[i],outer[j]);
      if(face.main){
        data.index.push(outer[i],outer[j],inner[j],outer[i],inner[j],inner[i]);
        if(erodedFace)data.index.push(inner[i],inner[j],middle[j],inner[i],middle[j],middle[i],center,middle[i],middle[j]);
        else data.index.push(center,inner[i],inner[j]);
      }else data.index.push(center,outer[i],outer[j]);
    }
    // Keep fracture facets and their rim normal separate. Within a face the
    // surviving triangular pieces follow the actual height of the worn stone.
    normal.set(...face.n).applyQuaternion(quat);
    const nx=normal.x,ny=normal.y,nz=normal.z;
    const localNormals=new Float64Array(data.positions.length-firstVertex*3);
    for(let k=firstIndex;k<data.index.length;k+=3){
      const ia=data.index[k],ib=data.index[k+1],ic=data.index[k+2];
      const a=ia*3,b=ib*3,c=ic*3,p=data.positions;
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
      const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
      let hx=uy*vz-uz*vy,hy=uz*vx-ux*vz,hz=ux*vy-uy*vx;
      if(hx*nx+hy*ny+hz*nz<0){
        data.index[k+1]=ic;data.index[k+2]=ib;hx=-hx;hy=-hy;hz=-hz;
      }
      for(const id of [ia,ib,ic]){
        const i=(id-firstVertex)*3;
        localNormals[i]+=hx;localNormals[i+1]+=hy;localNormals[i+2]+=hz;
      }
    }
    for(let i=0;i<localNormals.length;i+=3){
      const lx=localNormals[i],ly=localNormals[i+1],lz=localNormals[i+2],mass=Math.hypot(lx,ly,lz);
      if(mass<1e-9)continue;
      const k=firstVertex*3+i,n=data.normals,weight=face.main?.83:.66;
      normal.set(n[k]+weight*(lx/mass-nx),n[k+1]+weight*(ly/mass-ny),n[k+2]+weight*(lz/mass-nz)).normalize();
      n[k]=normal.x;n[k+1]=normal.y;n[k+2]=normal.z;
    }
    if(spall){
      for(let k=firstIndex;k<data.index.length;k+=3){
        const a=data.index[k]*3,b=data.index[k+1]*3,c=data.index[k+2]*3,p=data.positions,n=data.normals;
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
        const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
        const hx=uy*vz-uz*vy,hy=uz*vx-ux*vz,hz=ux*vy-uy*vx;
        for(const at of [a,b,c]){
          if(hx*n[at]+hy*n[at+1]+hz*n[at+2]<0){
            n[at]=nx;n[at+1]=ny;n[at+2]=nz;
          }
        }
      }
    }
  }
}

export function createMasonry(scene) {
  const material=sandstoneMaterial(),group=new THREE.Group(),batches=new Map();
  group.name='Ancient sandstone masonry';group.userData.ruinMasonry=true;
  function block(x,centerY,z,width,height,depth,opts={}) {
    const key=Math.floor(x/14)+','+Math.floor(z/12);
    if(!batches.has(key))batches.set(key,{positions:[],normals:[],surface:[],index:[],far:[]});
    const seed=opts.seed??Math.floor(hash2(Math.round(x*149+centerY*37),Math.round(z*197-centerY*157))*4294967296);
    append(batches.get(key),[x,centerY,z],[width,height,depth],opts,seed);
  }
  function finish() {
    for(const [sector,data] of batches){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(data.normals,3));
      geometry.setAttribute('stoneData',new THREE.Float32BufferAttribute(data.surface,4));
      geometry.setIndex(data.index);geometry.computeBoundingSphere();setDistantIndex(geometry,data.far);
      const m=new THREE.Mesh(geometry,material);
      m.name='Eroded ashlar '+sector;m.userData.ruinMasonry=true;m.castShadow=m.receiveShadow=true;
      group.add(m);
    }
    batches.clear();
    if(!group.parent)scene.add(group);
    return group;
  }
  return {block,finish,material};
}
