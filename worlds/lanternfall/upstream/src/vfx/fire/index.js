import * as THREE from 'three';
import { vertexShader, fragmentShader } from './convection.js';

// The first three channels warp the flow. The fourth is a tiling field
// of approximately spherical eddies with ridges between adjacent cells.
function eddies(seed) {
  let state = (seed ^ 0x141ba781) || 93;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const n=64, f=8;
  const texels=new Uint8Array(n*n*n*4);
  const centres=new Float32Array(f*f*f*3);
  for(let i=0;i<centres.length;++i) centres[i]=.12+.76*random();
  let j=0;
  for(let z=0;z<n;++z)for(let y=0;y<n;++y)for(let x=0;x<n;++x){
    const X=(x+.5)/8, Y=(y+.5)/8, Z=(z+.5)/8;
    const a=x>>3, b=y>>3, c=z>>3;
    let d=1;
    for(let k=c-1;k<=c+1;++k)for(let h=b-1;h<=b+1;++h)for(let i=a-1;i<=a+1;++i) {
      const p=3*((i&7)+f*((h&7)+f*(k&7)));
      const dx=X-i-centres[p], dy=Y-h-centres[p+1], dz=Z-k-centres[p+2];
      d=Math.min(d,dx*dx+dy*dy+dz*dz);
    }
    texels[j++]=random()*256;
    texels[j++]=random()*256;
    texels[j++]=random()*256;
    texels[j++]=255*(1.-d);
  }
  const tex=new THREE.Data3DTexture(texels,n,n,n);
  tex.name='Air • convective cells';
  tex.minFilter=tex.magFilter=THREE.LinearFilter;
  tex.wrapS=tex.wrapT=tex.wrapR=THREE.RepeatWrapping;
  tex.needsUpdate=true;
  return tex;
}

function buffers(count){
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2,2,2));
  for (const name of ['bubble','plume']) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(4*count),4)
      .setUsage(THREE.DynamicDrawUsage));
  }
  geometry.instanceCount=0;
  return geometry;
}

export function createLayer({quality='preview',seed=73193}={}){
  const object=new THREE.Group();
  object.name='Air • combustion and ash';
  const material=new THREE.ShaderMaterial({
    name:'Air • radiant soot',
    uniforms:{uCells:{value:eddies(seed)}},
    defines:{MC_STEPS:quality==='final'?64:39, FULL_DETAIL:quality==='final'?1:0},
    vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:THREE.BackSide,
    premultipliedAlpha:true
  });
  let capacity=4;
  const mesh=new THREE.Mesh(buffers(capacity),material);
  mesh.name='Thermal • convection volume';
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  object.add(mesh);

  const offset = new THREE.Vector3();
  const smooth=THREE.MathUtils.smoothstep;
  function update(active,t,camera) {
    let n=0;
    for(const e of active)if(e.air>.5&&(e.type==='impact'||e.type==='explosion'))++n;
    if(!n) {
      mesh.geometry.instanceCount=0;
      mesh.visible=false;
      return;
    }
    if(n>capacity) {
      while(capacity<n)capacity*=2;
      mesh.geometry.dispose();
      mesh.geometry=buffers(capacity);
    }
    if(camera)camera.getWorldPosition(object.position);
    else object.position.set(0,0,0);
    const {bubble,plume}=mesh.geometry.attributes;
    let i=0;
    for (const e of active) {
      if(e.air<=.5||(e.type!=='impact'&&e.type!=='explosion')) continue;
      // The thermal rolls over on its own clock. Short impact events compress
      // the cooling interval. Keep a multi-frame ramp even on the smallest hit.
      const s=e.age*Math.max(1,2.42/e.duration);
      const k=smooth(e.age,0,Math.min(.097,.33*e.duration))*(1.-smooth(e.u,.71,1.));
      if(k<=0)continue;
      const r=e.size*(.09+.82*(1.-Math.exp(-8*s))+.16*Math.sqrt(s));
      offset.subVectors(e.pos,object.position).addScaledVector(e.vel,e.age);
      offset.addScaledVector(e.dir,r*.29);
      offset.y+=e.size*(.105*s+.135*s*s);
      bubble.setXYZW(i,offset.x,offset.y,offset.z,r);
      plume.setXYZW(i,s,e.seed/4294967296,k,Math.min(2.6,e.strength));
      ++i;
    }
    mesh.geometry.instanceCount=i;
    mesh.visible=i>0;
    if(i)for(const attr of [bubble,plume]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,i*4);
      attr.needsUpdate=true;
    }
  }
  return {object,update};
}
