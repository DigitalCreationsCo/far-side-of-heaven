import * as THREE from 'three';
import {evaluate} from '../film/flight.js';
import {vec,hash} from './timeline.js';
import {noise3} from './batches.js';

const smooth=THREE.MathUtils.smoothstep;
const V=()=>new THREE.Vector3();
const MAX=16384;
function drift(seed,time){
  const i=Math.floor(time),u=time-i;
  const a=hash(i^seed),b=hash((i+1)^seed);
  return (a+(b-a)*u*u*(3-2*u))/2147483648-1;
}
function particles(){
  const geometry=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const data=new THREE.InstancedInterleavedBuffer(new Float32Array(MAX*8),8).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('centerSize',new THREE.InterleavedBufferAttribute(data,4,0));
  geometry.setAttribute('mist',new THREE.InterleavedBufferAttribute(data,4,4));
  geometry.instanceCount=0;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 centerSize,mist;
      varying vec2 q;
      varying vec4 m;
      void main() {
        vec4 eye=modelViewMatrix*vec4(centerSize.xyz,1.);
        q=position.xy;
        m=mist;
        m.x*=smoothstep(1.,4.7,-eye.z/centerSize.w)*smoothstep(2.,11.,-eye.z);
        eye.xy+=q*centerSize.w;
        gl_Position=projectionMatrix*eye;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 q;
      varying vec4 m;
      ${noise3}
      void main(){
        #include <logdepthbuf_fragment>
        float d=dot(q,q);
        if(d>=1.)discard;
        float f=detail(vec3(q*1.46,m.y)+m.z);
        float alpha=pow(1.-d,2.15)*m.x*(.07+3.3*f*f);
        vec3 tint=mix(vec3(.92,1.06,1.18),vec3(.49,.47,.43),m.w);
        gl_FragColor=vec4(tint*(.91+.36*f+.11*q.y),min(.7,alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Condensed exhaust • rolled tip vortices';
  mesh.frustumCulled=false;mesh.renderOrder=6;
  let n=0;
  function emit(p,r,d,a,b,smoke){
    if(n>=MAX||d<=.0001)return;
    const offset=n++*8;
    p.toArray(data.array,offset);
    data.array[offset+3]=r;data.array[offset+4]=d;data.array[offset+5]=a;
    data.array[offset+6]=b;data.array[offset+7]=smoke;
  }
  function finish(){
    geometry.instanceCount=n;mesh.visible=!!n;
    if(n){
      data.clearUpdateRanges();data.addUpdateRange(0,n*8);data.needsUpdate=true;
    }
    n=0;
  }
  return {mesh,emit,finish};
}

// A detached condensation sheet forms around the leading half of the aircraft.
// Its apex travels with the fuselage; only the expanding shoulder is visible.
function mantle(){
  const g=new THREE.CylinderGeometry(10.7,.21,8.73,96,21,true).rotateX(Math.PI/2).translate(0,0,2.6);
  const state=new THREE.Vector3();
  const mat=new THREE.ShaderMaterial({
    uniforms:{pulse:{value:state}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`#include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec3 pulse;
      varying vec3 ray;
      varying vec3 local;
      void main(){
        vec3 p=position;
        p.xy*=.81+.25*pulse.y;
        p.z+=.27*sin(position.x*.8+position.y*.21+pulse.x*6.);
        p.y*=.74;
        local=p;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        ray=normalize((-eye.xyz)*mat3(modelViewMatrix));
        gl_Position=projectionMatrix*eye;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 pulse;
      varying vec3 ray;
      varying vec3 local;
      ${noise3}
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(local.xy);
        vec3 N=normalize(cross(dFdx(local),dFdy(local)));
        float grazing=1.-abs(dot(N,normalize(ray)));
        float waves=detail(vec3(local.xy*.7,local.z*.44-pulse.x*3.7));
        float mask=smoothstep(1.03,4.87,r)*(1.-smoothstep(3.4,6.52,local.z+waves*1.13));
        float d=mask*(.13+.87*pow(max(grazing,0.),2.))*(.11+.87*waves)*pulse.y;
        gl_FragColor=vec4(vec3(.78,.91,1.11)*(.85+.38*waves),d);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const mesh=new THREE.Mesh(g,mat);
  mesh.name='Transonic shoulder • condensate';
  mesh.renderOrder=5;
  return {mesh,state};
}
export function createWakes(ctx){
  const object=new THREE.Group(),mist=particles(),cone=mantle();
  object.add(mist.mesh,cone.mesh);
  const p=V(),temp=V(),origin=V(),d=V(),q=new THREE.Quaternion();
  const count=ctx.quality==='final'?156:106;
  const euler=new THREE.Euler(0,0,0,'YXZ');
  // Arc samples are shared by the two nozzles, regenerated at each subframe.
  const N=16;
  const stations=Array.from({length:N+1},()=>({pos:V(),quat:new THREE.Quaternion(),w:1}));
  function trail(e,t){
    const raw=e.raw;
    // Work back along the analytical curve. A straight flight can instead be
    // specified by its endpoints; no previous sample or saved world matrix.
    const length=e.size*540;
    const n=144;
    const originAt=raw.pos??raw.from;
    const motion=typeof originAt==='function';
    let v;
    if(motion){
      const dt=Math.min(e.age,.003);
      v=dt?vec(temp,originAt,t-dt).distanceTo(e.pos)/dt:0;
    } else if(raw.to) v=vec(temp,originAt,t).distanceTo(e.to)/e.duration;
    else v=e.vel.length()||180;
    const age=Math.min(.78,length/Math.max(1,v));
    for(let i=n-1;i>=0;--i){
      const x=(i+.5)/n,u=x*x, dt=age*u;
      if(dt>e.age) continue;
      if(motion)vec(p,originAt,t-dt);
      else p.copy(e.pos).addScaledVector(e.dir,dt*v);
      const m=dt*v,seed=e.seed;
      const s=(t-dt)*v/Math.max(.068,e.size);
      const bend=drift(seed,s*.018),shear=drift(seed+11,s*.056);
      const w=drift(seed+53,s*.15),section=drift(seed+141,s*.031);
      const rise=.55*drift(seed+13,s*.014)+.17*drift(seed+191,s*.068);
      const r=e.size*(1.5+8.6*x)*(1.+.18*shear+.11*section);
      p.x+=r*(.51*bend+.18*w);
      p.y+=r*rise+dt*dt*4.9;
      p.z+=r*shear*.17;
      const strength=e.air*e.strength*e.throttle*smooth(m/e.size,5,21)*(1-smooth(u,.37,1));
      mist.emit(p,r*(1.23+.3*section),.115*strength,s*.011,e.seed%193,.76);
      p.x+=r*.33*drift(seed+19,s*.23);
      p.y+=r*(.21*shear+.19*w);
      mist.emit(p,r*(.61+.15*w),.244*strength,s*.03,e.seed%131,.81);
      p.y+=r*.57*drift(seed+259,s*.147);
      mist.emit(p,r*(.36+.19*bend),.169*strength,s*.063,e.seed%65,.47);
    }
  }
  function heroWakes(e,t){
    const {raw,quat,air}=e;
    const actor=raw.object;
    actor.getWorldPosition(origin);
    const airPower=smooth(air,.048,.72);
    const horizontal=d.set(0,0,1).applyQuaternion(quat);
    const pitch=-horizontal.y;
    const accel=smooth(pitch,.06,.77),height=origin.y;
    const bank=Math.abs(euler.setFromQuaternion(quat,'YXZ').z);
    const lifting=smooth(bank,.12,.83);
    const cloud=airPower*smooth(height,300,3200);
    const condensation=airPower*(.15+.51*lifting+.37*accel);
    cone.mesh.visible=condensation>.01;
    cone.mesh.position.copy(origin);cone.mesh.quaternion.copy(quat);
    cone.state.set(t,condensation,0);
    const staged=t>=12&&t<24&&evaluate(t).hero.pos.distanceToSquared(origin)<.04;
    const poseAt=raw.poseAt??(staged ? s=>evaluate(s).hero : null);
    const prev=poseAt?.(t-.001);
    const velocity=Math.max(170,prev?origin.distanceTo(prev.pos)*1000:300);
    const reach=105+130*cloud;
    const dtMax=Math.min(e.age,reach/velocity);
    for(let i=0;i<=N;i++){
      const s=stations[i],delta=dtMax*i/N,pose=poseAt?.(t-delta);
      if(pose){
        s.pos.copy(pose.pos);s.quat.copy(pose.quat);s.w=pose.wings??1;
      }else{
        s.pos.copy(origin).addScaledVector(horizontal,velocity*delta);s.quat.copy(quat);s.w=1;
      }
    }
    for(const side of [-1,1]){
      for(let i=count-1;i>=0;i--){
        const x=(i+.5)/count,f=x*x,a=f*N,j=Math.floor(a),portion=a-j;
        const first=stations[j],next=stations[j+1];
        temp.lerpVectors(first.pos,next.pos,portion);
        q.slerpQuaternions(first.quat,next.quat,portion);
        const w=THREE.MathUtils.lerp(first.w,next.w,portion);
        const z=f*velocity*dtMax;
        const phase=z*.53-t*9.3+side*2.73;
        const vortex=phase*.69;
        const width=.094+.25*x+.025*z;
        const yaw=-side*.725*(1-w), roll=side*(.07+.1*(1-w));
        p.set(side*5.1,0,3.38).applyEuler(euler.set(0,yaw,roll,'YXZ'));
        p.x+=side*(2.93+.15*width*Math.cos(vortex));
        p.y+=.015+width*(.24*Math.sin(vortex)-.21);
        p.z+=.08;
        p.applyQuaternion(q).add(temp);
        const lift=airPower*(.13+.87*lifting+.36*accel+.22*cloud);
        const fall=smooth(z,.02,.8)*(1-smooth(z,22,99));
        mist.emit(p,width*1.86,lift*fall*.29*x/(width+.05)*(.82+.25*Math.sin(phase)),phase*.23,side,0);
        if(z>3.2){
          const r=1.24+x*1.83+z*.023;
          p.set(side*2.05+r*.22*Math.cos(phase*.21),r*.21*Math.sin(phase*.34),9.45).applyQuaternion(q).add(temp);
          const k=smooth(z,3.2,13)*(1.-smooth(f,.56,1.));
          mist.emit(p,r*1.68,cloud*e.throttle*k*.196*(.79+.28*Math.cos(phase*.84)),phase*.14,side+3,0);
        }
      }
    }
  }
  return {object,update(events,t){
    cone.mesh.visible=false;
    let hasHero=false;
    for(const e of events){
      if(e.air<=.004) continue;
      if(e.type==='missile')trail(e,t);
      else if(!hasHero && e.raw.object?.userData.isHero){
        heroWakes(e,t);hasHero=true;
      }
    }
    mist.finish();
  }};
}
