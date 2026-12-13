import * as THREE from 'three';
import { shellGeometry, boundary, emission } from './sheath.js';

function samples(seed) {
  let x=seed|0 || 839263;
  return () => {
    x^=x<<13; x^=x>>>17; x^=x<<5;
    return (x>>>0)/4294967296;
  };
}
function density(seed) {
  const random=samples(seed);
  const data=new Uint8Array(64**3);
  for(let i=0;i<data.length;i++)data[i]=Math.floor(random()*256);
  const volume=new THREE.Data3DTexture(data,64,64,64);
  volume.name='Entry • convected density';
  volume.format=THREE.RedFormat;
  volume.wrapR=volume.wrapS=volume.wrapT=THREE.RepeatWrapping;
  volume.minFilter=volume.magFilter=THREE.LinearFilter;
  volume.needsUpdate=true;
  return volume;
}

// Stream filaments are attached to heat-loaded shoulders and to the lip of
// the blunt nose. Their direction is convected downstream along the end of
// the boundary layer. No particle lives beyond this closed-form traversal.
function ablation(seed,final) {
  const random=samples(seed^0x1cab5);
  const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2,1,8));
  const count=final?296:174;
  const roots=[],tangents=[],marks=[];
  for(let j=0;j<count;j++){
    const s=j%2 ? 1:-1;
    const a=random(),b=random(),f=random(),h=random();
    if(a<.36){
      const upper=b<.44;
      const x=s*(.32+f*1.07);
      roots.push(x,upper ? 1.08+.54*f:-1.01-.16*f,-8.31+f*1.7,0.);
      tangents.push(x*.107,upper?.19:-.095,.89,.5);
    }else{
      const y=.1+.76*f+(b-.64)*.76;
      roots.push(s*(4.32+f*1.03),y,-1.29+6.4*f,s*(-.94+f*4.76));
      tangents.push(s*(.14+random()*.115),.09+(b-.58)*.22,1.,1.);
    }
    marks.push(random(),.29+.39*random(),random()*6.28,h*h);
  }
  for(const [name,array] of [['root',roots],['drift',tangents],['seedData',marks]]){
    g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(array),4));
  }
  g.instanceCount=count;
  return g;
}

const strand=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec4 state;
  attribute vec4 root,drift,seedData;
  varying vec2 coord;
  varying vec3 radiance;
  void main(){
    float cycle=fract(seedData.x+state.x/seedData.y+.6*state.z);
    float phase=seedData.z, f=seedData.w;
    float dist=cycle*(12.+phase*2.58);
    float x=.5+.5*position.y;
    float dz=dist-x*(.51+f*3.48);
    vec3 p=root.xyz;
    p.x+=root.w*state.w;
    vec3 v=drift.xyz;
    // Material leaving the leeward shoulder lifts over the canopy.
    p+=v*dz;
    vec2 curl=vec2(sin(.46*dz+phase),cos(.55*dz+phase));
    p.xy+=curl*(.001+.022*dz);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vec3 flow=(modelViewMatrix*vec4(v,0.)).xyz;
    vec2 projected=flow.xy*eye.z-eye.xy*flow.z;
    vec2 side=projected.yx*vec2(-1.,1.)/max(length(projected),.00001);
    float r=(.006+.027*f*f)*(1.+.83*cycle);
    float width=max(-eye.z*.00145/projectionMatrix[1][1],r);
    eye.xy+=side*width*position.x;
    float age=smoothstep(.0,.13,cycle)*(1.-smoothstep(.28,1.,cycle));
    float flux=(r/width)*state.y*age*(.79-.59*f)*drift.w*smoothstep(.0,.65,dz);
    radiance=mix(vec3(1.,.65,.24),vec3(1.,.063,.017),smoothstep(.13,.69,cycle))*flux;
    coord=position.xy;
    gl_Position=projectionMatrix*eye;
    #include <logdepthbuf_vertex>
  }
`;
const light=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec2 coord;
  varying vec3 radiance;
  void main(){
    #include <logdepthbuf_fragment>
    float crossSection=exp2(-4.6*coord.x*coord.x)-.041;
    float tip=(1.-coord.y*coord.y)*(.75-.51*coord.y);
    gl_FragColor=vec4(radiance*max(crossSection*tip,0.),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLayer({quality='preview',seed=73193}={}) {
  const final=quality==='final';
  const bow=shellGeometry(final), strings=ablation(seed,final);
  const texture=density(seed);
  const object=new THREE.Group();
  object.name='Warden • reentry';
  function allocate() {
    const group=new THREE.Group();
    const state=new THREE.Vector4();
    const uniforms={uEddies:{value:texture},state:{value:state}};
    for(const [geometry,name,vertexShader,fragmentShader] of [
      [bow,'Plasma • detached shock',boundary,emission],
      [strings,'Plasma • ablation',strand,light],
    ]) {
      const material=new THREE.ShaderMaterial({
        uniforms,name,vertexShader,fragmentShader,
        blending:THREE.AdditiveBlending,side:THREE.DoubleSide,transparent:true,depthWrite:false,
      });
      material.forceSinglePass=true;
      const mesh=new THREE.Mesh(geometry,material);
      mesh.frustumCulled=false;
      mesh.name=name;
      mesh.renderOrder=9;
      group.add(mesh);
    }
    group.userData.state=state;
    object.add(group);
    return group;
  }
  allocate();
  const smooth=THREE.MathUtils.smoothstep;
  function update(events,t,camera){
    object.visible=events.length>0;
    for(let j=0;j<events.length;j++) {
      const event=events[j];
      const {age,u,quat,pos,size,strength}=event;
      const group=object.children[j] || allocate();
      const power=strength*smooth(u,0,.09)*(1.-smooth(u,.86,1.));
      // Entry starts at 12.1s, sweep begins at 13.4s in the flight path.
      const p=event.raw?.wings;
      const wings=(typeof p==='function' ? p(t) : p)??smooth(age,1.30,3.85);
      group.visible=power>0;
      group.position.copy(pos);
      group.quaternion.copy(quat);
      group.scale.setScalar(size/19);
      group.userData.state.set(age,power,event.seed*64/4294967296,wings);
    }
    if(!events.length)object.children[0].visible=false;
    while(object.children.length>Math.max(1,events.length)) {
      const group=object.children.at(-1);
      object.remove(group);
      for(const mesh of group.children)mesh.material.dispose();
    }
  }
  return {object,update};
}
