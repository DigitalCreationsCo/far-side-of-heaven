import * as THREE from 'three';
import { evaluate } from '../../film/flight.js';
import { makeSeaTile, randomSource } from './spindrift.js';
import { waveUniforms } from './waves.js';
import { createTideUniforms } from '../coast/tidal.js';
import { vertex, fragment, sprayVertex, sprayFragment } from './shaders.js';
export { waveHeight } from './waves.js';

// A continuous polar grid has no LOD seams. Its distribution is exponential
// in screen distance, with a dense cap beneath the camera for dives.
function grid(rings, sectors) {
  const geometry=new THREE.BufferGeometry();
  const vertices=new Float32Array((rings+1)*sectors*3);
  const indices=new Uint32Array(rings*sectors*6);
  for(let i=0;i<=rings;i++) {
    for(let j=0;j<sectors;j++) {
      const angle=j*Math.PI*2/sectors;
      const k=i*sectors+j;
      vertices[3*k]=Math.cos(angle);
      vertices[3*k+1]=i/rings;
      vertices[3*k+2]=Math.sin(angle);
      if (i===rings) continue;
      const l=i*sectors+(j+1)%sectors;
      const a=6*k;
      indices[a]=k; indices[a+1]=l; indices[a+2]=k+sectors;
      indices[a+3]=k+sectors; indices[a+4]=l; indices[a+5]=l+sectors;
    }
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  return geometry;
}

function aerosol(uniforms, quality, seed) {
  const material=new THREE.ShaderMaterial({
    uniforms, vertexShader:sprayVertex,fragmentShader:sprayFragment,
    depthWrite:false, transparent:true,
  });
  const rand=randomSource(seed+18974);
  const count=quality==='final'?56000:22000;
  const position=new Float32Array(count*3), scatter=new Float32Array(count*3);
  for(let i=0;i<count;i++) {
    position[3*i]=rand()*158;
    position[3*i+1]=rand();
    position[3*i+2]=rand()*158;
    scatter[3*i]=rand();
    scatter[3*i+1]=rand();
    scatter[3*i+2]=rand();
  }
  const geo=new THREE.BufferGeometry()
    .setAttribute('position',new THREE.BufferAttribute(position,3))
    .setAttribute('scatterSeed',new THREE.BufferAttribute(scatter,3));
  const pts=new THREE.Points(geo,material);
  pts.name='Wind-sheared spume';
  pts.frustumCulled=false;
  pts.renderOrder=-600;
  const size=new THREE.Vector4();
  pts.onBeforeRender=(renderer)=>{
    renderer.getCurrentViewport(size);
    uniforms.uSize.value=.5*size.w;
  };
  return pts;
}

export function createSea(ctx={}) {
  const {quality='preview',seed=73193,stacks=[]}=ctx;
  const final=quality==='final';
  const rings=final?440:292;
  const sectors=final?704:448;
  const object=new THREE.Group();
  object.name='Pelagic shelf';
  const uniforms={
    ...ctx.disturbance,
    ...waveUniforms(), ...createTideUniforms(ctx),
    uSize:{value:1012.5},
    uSurface:{value:makeSeaTile(seed)},
    uEyeDelta:{value:new THREE.Vector3()},
    uRayDelta:{value:new THREE.Matrix3().multiplyScalar(0)},
    uRelief:{value:ctx.relief?.map??null},
    uGrid:{value:new THREE.Vector4(1,1,1/rings,2*Math.PI/sectors)},
    uOrigin:{value:new THREE.Vector3()},
    uBase:{value:0},
    time:{value:0},storm:{value:0},flash:{value:0},
    sun:{value:new THREE.Vector3(.68,.46,-.57).normalize()},
    uSky:{value:new THREE.Color(.6,.81,1.)},
    uStacks:{value:new Float32Array(stacks.flatMap(({x,z,r,h})=>[x,z,r,h]))},
    water:{value:ctx.water??null},
  };
  const material=new THREE.ShaderMaterial({
    uniforms, defines:{ ...(ctx.disturbance?{WAKE:1}:{}), ...(ctx.relief?{SURVEY:1}:{}), STACK_COUNT:stacks.length, ...(ctx.water?{CLOUD_CAST:1}:{}) },
    vertexShader:vertex,fragmentShader:fragment,
    transparent:true, depthTest:true, depthWrite:true, side:THREE.FrontSide,
  });
  const mesh=new THREE.Mesh(grid(rings,sectors),material);
  mesh.name='Shoaling sea and breakers';
  mesh.renderOrder=-900;
  mesh.frustumCulled=false;
  const spray=aerosol(uniforms,quality,seed);
  object.add(mesh,spray);
  // Fine glints and bubbles can cross several pixels even between two
  // shutter taps. Measure the swept footprint along the actual track. The
  // variables are zero for independent cameras, so turntables stay sharp.
  const oldBasis=new THREE.Matrix4(), newBasis=new THREE.Matrix4();
  const eyeShift=uniforms.uEyeDelta.value, rayShift=uniforms.uRayDelta.value;
  function shutterFootprint(s) {
    eyeShift.set(0,0,0);
    rayShift.identity().multiplyScalar(0);
    if(!final || s.altitude>185 || s.t<16 || s.t>20.5)return;
    const c=evaluate(s.t).camera;
    if(s.cameraPos.distanceToSquared(c.pos)>.0004)return;
    const step=THREE.MathUtils.smoothstep;
    const fast=step(s.t,16.86,17.42)*(1-step(s.t,18.62,19.17));
    const ascent=step(s.t,19.33,19.65)*(1-step(s.t,20.46,20.86));
    const dt=1/((120+112*fast+275*ascent)*9);
    const b=evaluate(s.t+dt).camera;
    const f=Math.tan(b.fov*Math.PI/360)/Math.tan(c.fov*Math.PI/360);
    oldBasis.lookAt(c.pos,c.target,c.up).transpose();
    newBasis.lookAt(b.pos,b.target,b.up).scale(new THREE.Vector3(f,f,1));
    rayShift.setFromMatrix4(newBasis.multiply(oldBasis));
    for(const i of [0,4,8])rayShift.elements[i]-=1;
    eyeShift.subVectors(b.pos,c.pos);
  }
  return {object,update(s) {
    const h=Math.max(.01,s.altitude);
    object.visible=h<18000;
    if(!object.visible) return;
    shutterFootprint(s);
    spray.visible=h<82;
    const limit=Math.sqrt(h*(12400000+h))*1.008;
    const start=1.7*Math.max(1,h);
    uniforms.uGrid.value.set(start,Math.log(1+limit/start),1/rings,2*Math.PI/sectors);
    uniforms.uOrigin.value.set(s.cameraPos.x,h,s.cameraPos.z);
    uniforms.uBase.value=s.cameraPos.y-h;
    uniforms.time.value=s.t-16;
    uniforms.storm.value=s.storm??0;
    uniforms.flash.value=s.flash??0;
    uniforms.sun.value.copy(s.sunDir);
    if(s.horizon)uniforms.uSky.value.copy(s.horizon);
  }};
}


