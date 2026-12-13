import * as THREE from 'three';
import {vertexShader,fragmentShader} from './spectrum.js';

const WARDEN = new THREE.Color(.119,.606,1.0);
const HOLLOW = new THREE.Color(1.0,.209,.042);
const {smoothstep, clamp} = THREE.MathUtils;

// One interleaved stream for all incandescent streaks, launch vapour and ions.
// The CPU clips in camera space before converting metres to float. That keeps
// the close pass stable even at the fleet's orbital altitude.
function strips(capacity){
  const geo=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const records=new THREE.InstancedInterleavedBuffer(new Float32Array(12*capacity),12);
  records.setUsage(THREE.DynamicDrawUsage);
  for(const [i,name] of ['baseWidth','tipPower','tintMode'].entries()){
    geo.setAttribute(name,new THREE.InterleavedBufferAttribute(records,4,4*i));
  }
  geo.instanceCount=0;
  return geo;
}

export function createLayer({renderer, quality='preview'}={}){
  const object=new THREE.Group();
  object.name='Hot trails and launch plasma';
  const viewport=new THREE.Vector2(1620,2025);
  const material=new THREE.ShaderMaterial({
    name:'Ionised vapour and luminous cores',
    uniforms:{viewport:{value:viewport}}, vertexShader,fragmentShader,
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending
  });
  material.forceSinglePass=true;
  let capacity=512;
  const mesh=new THREE.Mesh(strips(capacity),material);
  mesh.name='Streaks • tracer, interception, rail';
  mesh.frustumCulled=false;
  mesh.renderOrder=11;
  object.add(mesh);

  const p=new THREE.Vector3(), axis=new THREE.Vector3(), from=new THREE.Vector3(), to=new THREE.Vector3();
  const u=new THREE.Vector3(), v=new THREE.Vector3(), cone=new THREE.Vector3();
  const xAxis=new THREE.Vector3(1,0,0), yAxis=new THREE.Vector3(0,1,0);
  const look=new THREE.Matrix4();
  let count,buf,near;
  function append(a,b,radius,power,tint,mode){
    if(power<.00001 || (a.z>=near && b.z>=near))return;
    if(a.z>near)a.lerp(b,(near-a.z)/(b.z-a.z));
    if(b.z>near)b.lerp(a,(near-b.z)/(a.z-b.z));
    const i=12*count++;
    a.toArray(buf,i);
    buf[i+3]=radius;
    b.toArray(buf,i+4);
    buf[i+7]=power;
    tint.toArray(buf,i+8);
    buf[i+11]=mode;
  }

  const nMist=quality==='final'?44:28;
  const nSpark=quality==='final'?63:38;
  let stream;
  function rand(){
    stream^=stream<<13; stream^=stream>>>17; stream^=stream<<5;
    return (stream>>>0)/4294967296;
  }
  function puff(e,tint){
    const span=Math.min(.29,e.duration*.94), age=e.age/span;
    if(age>=1)return;
    const rise=Math.min(.075,span*.35);
    const power=e.strength*smoothstep(e.age,0,rise)*(1-smoothstep(age,.26,1));
    if(power<=0)return;
    // Scatter relative to the ejection axis. Camera rotation must not change
    // the seed or orientation of the streamers.
    cone.subVectors(e.to,e.pos).normalize();
    u.crossVectors(cone,Math.abs(cone.y)<.96?yAxis:xAxis).normalize();
    v.crossVectors(cone,u);
    u.transformDirection(look); v.transformDirection(look);
    const r=e.size, spread=age*(1.28-.28*age);
    const base=power*(1-.48*spread);
    from.copy(p).addScaledVector(axis,r*.2);
    to.copy(p).addScaledVector(axis,r*(1.4+7.1*spread));
    append(from,to,r*(1+1.6*spread),base*3.35,tint,2);
    stream=e.seed^0xf73e531b;
    for(let j=0;j<nMist+nSpark;j++){
      const spark=j>=nMist;
      const angle=6.28318530718*rand();
      const off=rand()**.76;
      const z=(.1+.9*rand())*(spark?2.1:1.);
      const depth=r*(.7+16.5*spread)*z;
      const radial=off*(.55*r+depth*(.26+rand()*.46));
      cone.copy(axis).multiplyScalar(depth)
        .addScaledVector(u,radial*Math.cos(angle)).addScaledVector(v,radial*Math.sin(angle));
      const head=.74+rand()*.4;
      from.copy(p).addScaledVector(cone,head-(spark?.16:.63));
      to.copy(p).addScaledVector(cone,head);
      const brightness=.43+rand()*.75;
      if(spark){
        append(from,to,r*(.013+.054*rand()),power*brightness*(1-age*.74)*2.92,tint,3);
      }else {
        const mass=(.48+rand()*.91)*(.68+2.92*spread);
        append(from,to,r*mass,base*brightness*(1.-.42*off)*9/nMist,tint,2);
      }
    }
  }
  function update(active,t,camera){
    let needed=active.length;
    for(const e of active) if(e.type==='rail'&&e.age<.29)needed+=nMist+nSpark+1;
    if(needed>capacity){
      while(capacity<needed)capacity*=2;
      mesh.geometry.dispose();
      mesh.geometry=strips(capacity);
    }
    const geo=mesh.geometry, records=geo.attributes.baseWidth.data;
    geo.instanceCount=0;
    mesh.visible=false;
    if(!active.length)return;
    renderer?.getDrawingBufferSize?.(viewport);
    camera?.updateWorldMatrix(true,false);
    if(camera)look.copy(camera.matrixWorldInverse); else look.identity();
    near=-Math.max(.012,(camera?.near??.01)*1.03);
    count=0;
    buf=records.array;
    for(const e of active){
      const rail=e.type==='rail', pd=e.type==='pd';
      p.copy(e.pos).applyMatrix4(look);
      axis.subVectors(e.to,e.pos);
      const length=axis.length();
      if(length<1e-6)continue;
      axis.transformDirection(look);
      const tint=e.color??(e.team==='hollow'?HOLLOW:WARDEN);
      if (rail) {
        p.copy(e.pos).addScaledVector(e.vel,e.age).applyMatrix4(look);
        puff(e,tint);
        p.copy(e.pos).applyMatrix4(look);
      }
      const head=length*clamp(e.u,0,1);
      const ramp=Math.min(e.duration*.28,.057);
      const gate=smoothstep(e.age,0,ramp)*smoothstep(e.duration-e.age,0,ramp);
      if(gate<=0)continue;
      // A short, luminous residual tail. Film integrates the shutter sweep
      // independently. Avoid drawing a second copy of the complete sweep.
      const speed=length/e.duration;
      const life=rail?.011:pd?.0037:.0057;
      const trail=Math.min(length*.14,Math.max(e.size*(rail?19:11),speed*life));
      from.copy(p).addScaledVector(axis,Math.max(0,head-trail));
      to.copy(p).addScaledVector(axis,head);
      const hue=.85+.29*((e.seed>>>9)&255)/255;
      append(from,to,e.size,gate*e.strength*hue*(rail?13.2:pd?4.3:6.7),tint,rail?1:0);
    }
    geo.instanceCount=count;
    mesh.visible=count!==0;
    if(count){
      records.clearUpdateRanges();
      records.addUpdateRange(0,12*count);
      records.needsUpdate=true;
    }
  }
  return {object,update};
}
