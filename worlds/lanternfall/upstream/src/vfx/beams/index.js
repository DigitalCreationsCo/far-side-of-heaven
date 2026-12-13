import * as THREE from 'three';
import {beamVertex,beamFragment} from './light.js';
import {meltVertex,meltFragment,spallVertex,spallFragment} from './metal.js';

const {smoothstep}=THREE.MathUtils;
const blue=new THREE.Color(.072,.66,1.);
const scarlet=new THREE.Color(1.,.115,.028);
const up=new THREE.Vector3(0,1,0);
const right=new THREE.Vector3(1,0,0);
const layout=['centreSize','tangentPower','bitangentSeed','thermal'];

function stream(group,name,base,attributes,vertexShader,fragmentShader,uniforms,order,divisor=1,surface=false){
  const material=new THREE.ShaderMaterial({
    name,vertexShader,fragmentShader,uniforms,
    transparent:true,depthWrite:false,
    blending:surface?THREE.NormalBlending:THREE.AdditiveBlending,
    side:surface?THREE.FrontSide:THREE.DoubleSide
  });
  material.forceSinglePass=true;
  const geo=new THREE.InstancedBufferGeometry().copy(base);
  const mesh=new THREE.Mesh(geo,material);
  mesh.name=name;
  mesh.frustumCulled=false;
  mesh.renderOrder=order;
  group.add(mesh);
  let capacity=0,buffer;
  function reserve(amount){
    if(capacity<amount){
      capacity=Math.max(8,capacity);
      while(capacity<amount)capacity*=2;
      if(buffer) geo.dispose();
      buffer=new THREE.InstancedInterleavedBuffer(new Float32Array(capacity*16),16,divisor);
      buffer.setUsage(THREE.DynamicDrawUsage);
      for(let k=0;k<attributes.length;k++){
        geo.setAttribute(attributes[k],new THREE.InterleavedBufferAttribute(buffer,4,k*4));
      }
    }
    return buffer?.array;
  }
  function finish(count){
    geo.instanceCount=count*divisor;
    mesh.visible=count>0;
    if(!count)return;
    buffer.clearUpdateRanges();buffer.addUpdateRange(0,count*16);buffer.needsUpdate=true;
  }
  reserve(8);finish(0);
  return {reserve,finish};
}

export function createLayer({renderer,quality}={}){
  const object=new THREE.Group();
  object.name='Surface loss and scattered light';
  const viewport=new THREE.Vector2(1620,2025);
  const beams=stream(object,'Gas chord',new THREE.PlaneGeometry(2,2),
    ['startRadius','endPower','dyeSeed','radial'],beamVertex,beamFragment,{viewport:{value:viewport}},9);
  const subdivisions=quality==='final'?64:37;
  const marks=stream(object,'Fused cladding',new THREE.PlaneGeometry(2,2,subdivisions,subdivisions),
    layout,meltVertex,meltFragment,{},3,1,true);
  const chips=stream(object,'Ejected metal',new THREE.OctahedronGeometry(1),
    layout,spallVertex,spallFragment,{},10,80);
  const view=new THREE.Matrix4();
  const A=new THREE.Vector3(), B=new THREE.Vector3(), axis=new THREE.Vector3();
  const x=new THREE.Vector3(),y=new THREE.Vector3(),v=new THREE.Vector3();
  let count=0,markCount=0,clipZ,segments,surfaces,fragments;

  function segment(e,lo,hi,peak,half,attenuation){
    if(hi<=lo||attenuation<=0)return;
    const gate=Math.min(e.duration*.28,.085);
    const power=smoothstep(e.age,0,gate)*smoothstep(e.duration-e.age,0,gate)*e.strength;
    if(power<=0)return;
    A.copy(e.pos).addScaledVector(axis,lo).applyMatrix4(view);
    B.copy(e.pos).addScaledVector(axis,hi).applyMatrix4(view);
    if(A.z>=clipZ&&B.z>=clipZ)return;
    if(A.z>clipZ){
      const amount=(clipZ-A.z)/(B.z-A.z);
      A.lerp(B,amount);lo+=(hi-lo)*amount;
    }
    if(B.z>clipZ){
      const amount=(clipZ-B.z)/(A.z-B.z);
      B.lerp(A,amount);hi+=(lo-hi)*amount;
    }
    const k=count++*16;
    A.toArray(segments,k);segments[k+3]=e.size;
    B.toArray(segments,k+4);segments[k+7]=power*6.25;
    (e.color??(e.team==='hollow'?scarlet:blue)).toArray(segments,k+8);
    segments[k+11]=e.seed*(41/4294967296);
    segments[k+12]=half?(lo-peak)/half:0;
    segments[k+13]=half?(hi-peak)/half:0;
    segments[k+14]=attenuation;segments[k+15]=e.age;
  }

  function scatter(e){
    axis.subVectors(e.to,e.pos);
    const range=axis.length();
    if(range<1e-6)return;
    axis.divideScalar(range);
    if(e.air>0)segment(e,0,range,0,0,.41*e.air);
    for(const sphere of e.gas){
      const r=sphere.radius;
      if(!(r>0))continue;
      v.subVectors(sphere.pos,e.pos);
      const peak=v.dot(axis);
      // Compute the closest point directly. Subtracting squared distances
      // loses precision on long paths that miss a narrow vent by centimetres.
      v.addScaledVector(axis,-peak);
      const d=r*r-v.lengthSq();
      if(d<=0)continue;
      const half=Math.sqrt(d);
      segment(e,Math.max(0,peak-half),Math.min(peak+half,range),peak,half,half/r);
    }
  }

  function scorch(e){
    A.copy(e.pos).addScaledVector(e.vel,e.age).applyMatrix4(view);
    if(A.z>e.size*2)return;
    const scar=e.type==='damage';
    const gate=Math.min(.089,e.duration*.24);
    const appear=smoothstep(e.age,0,gate);
    const life=appear*(1.-smoothstep(.84,1.,e.u));
    if(life<=0)return;
    x.crossVectors(Math.abs(e.dir.y)>.93?right:up,e.dir).normalize();
    y.crossVectors(e.dir,x);
    x.transformDirection(view);y.transformDirection(view);
    const heat=Math.min(1.12,Math.pow(e.strength,.33))*(1.-smoothstep(scar?.06:.18,1.,e.u));
    const k=markCount++*16;
    A.toArray(surfaces,k);surfaces[k+3]=e.size;
    x.toArray(surfaces,k+4);surfaces[k+7]=life;
    y.toArray(surfaces,k+8);surfaces[k+11]=e.seed*(47/4294967296);
    surfaces[k+12]=e.age;surfaces[k+13]=heat;
    surfaces[k+14]=scar?1:0;
    surfaces[k+15]=.12+.88*Math.sqrt(smoothstep(e.age,0,Math.min(e.duration*.36,scar?.14:.32)));
  }
  function update(active,t,camera){
    let n=0,m=0;
    for(const e of active){
      if(e.type==='laser')n+=e.gas.length+(e.air>0?1:0);
      else m++;
    }
    count=markCount=0;
    if(m+n){
      if(camera){
        camera.updateWorldMatrix(true,false);view.copy(camera.matrixWorldInverse);
      }else view.identity();
      clipZ=-Math.max(.01,camera?.near??.03)*1.012;
      renderer?.getDrawingBufferSize?.(viewport);
      segments=beams.reserve(n);
      surfaces=marks.reserve(m);fragments=chips.reserve(m);
      for(const e of active) if(e.type==='laser')scatter(e);else scorch(e);
      if(markCount)fragments.set(surfaces.subarray(0,markCount*16));
    }
    beams.finish(count);marks.finish(markCount);chips.finish(markCount);
  }
  return {object,update};
}
