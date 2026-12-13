import * as THREE from 'three';
import {channel,peaks,randomGenerator,stripGeometry} from './leaders.js';

// Perspective-correct camera-facing strips, in screen pixels. gl_Position.w
// retains the view depth of each endpoint for logarithmic depth testing.
const project=/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 viewport;
varying vec2 local;
varying float span;
void ribbon(vec3 a,vec3 b,float support) {
  vec4 A=projectionMatrix*vec4(a,1.);
  vec4 B=projectionMatrix*vec4(b,1.);
  vec2 line=(B.xy/max(.001,B.w)-A.xy/max(.001,A.w))*.5*viewport;
  span=max(.0001,length(line));
  vec2 dir=line/span;
  vec4 clip=mix(A,B,position.x);
  float tail=(2.*position.x-1.)*support;
  local=vec2(position.x*span+tail,position.y*support);
  clip.xy+=(dir*tail+vec2(-dir.y,dir.x)*local.y)*(2./viewport)*clip.w;
  gl_Position=clip;
}
`;

const lightningVS=/* glsl */`
${project}
attribute vec3 fromPoint,toPoint;
attribute vec4 channelData;
uniform float flash,phase;
uniform mat4 strobeView;
uniform bool holdView;
varying vec4 energy;
void main() {
  mat4 M=holdView?strobeView*modelMatrix:modelViewMatrix;
  vec3 a=(M*vec4(fromPoint,1.)).xyz;
  vec3 b=(M*vec4(toPoint,1.)).xyz;
  float focal=.5*viewport.y*projectionMatrix[1][1]/max(1.,-.5*(a.z+b.z));
  float width=channelData.x*focal;
  float sigma=sqrt(width*width+.178);
  float propagation=smoothstep(channelData.z-.012,channelData.z+.006,phase+.108);
  float quench=1.-step(.5,channelData.w)*smoothstep(.014,.131,phase)*.88;
  float watts=channelData.y*flash*propagation*quench;
  energy=vec4(watts*width/sigma,sigma,1.24+2.25*width,2.7+10.9*width);
  ribbon(a,b,energy.w*2.95);
  if(watts<.0003 || max(a.z,b.z)>-1.) gl_Position=vec4(2.,2.,1.,1.);
  #include <logdepthbuf_vertex>
}`;

const lightningFS=/* glsl */`
#include <logdepthbuf_pars_fragment>
varying vec2 local;
varying float span;
varying vec4 energy;
// Integrate a Gaussian over a finite segment. At joints the two half
// contributions sum, avoiding brilliant dots at every subdivided vertex.
float channelProfile(float radius) {
  float edge=1.913*radius;
  float f=smoothstep(-edge,edge,local.x)-smoothstep(-edge,edge,local.x-span);
  float x=local.y/radius;
  return f*exp(-.5*x*x);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 core=vec3(16.,18.,24.)*channelProfile(energy.y);
  vec3 aureole=vec3(.47,.57,1.25)*channelProfile(energy.z);
  vec3 haze=vec3(.037,.053,.144)*channelProfile(energy.w);
  gl_FragColor=vec4((core+aureole+haze)*energy.x,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const rainVS=/* glsl */`
${project}
attribute vec3 offset;
attribute vec4 variety;
uniform vec3 transport,velocity;
uniform float wet,flash,altitude;
varying vec3 tint;
varying vec2 profile;
void main() {
  // Cycle across the far edges of a local cubic volume, with the drop
  // falling speed distributed around the bulk wind field. Motion is the
  // analytic integral of the changing flow during the pull-out.
  vec3 drift=transport*(.86+.23*variety.w);
  vec3 p=mod(offset+drift+42.,84.)-42.;
  vec3 a=mat3(viewMatrix)*p;
  float range=length(p);
  float influence=wet*smoothstep(1.7,6.3,range)*(1.-smoothstep(29.,41.,range));
  influence*=smoothstep(0.,1.6,p.y+altitude);
  vec3 wind=velocity+vec3(26.*(variety.y-.5),9.*variety.z,6.*variety.w);
  float shutter=.0011+.0031*variety.x;
  vec3 smear=mat3(viewMatrix)*wind*shutter;
  float physical=.0025+.007*pow(variety.z,3.);
  float pixels=.5*viewport.y*projectionMatrix[1][1]/max(.2,-a.z);
  float width=physical*pixels;
  // Widen the occasional defocused, very close rivulet. Conserve energy
  // across its footprint so it never obscures the fighter.
  float sigma=sqrt(.175+width*width);
  float spec=.37+pow(variety.z,3.)*1.94;
  tint=vec3(.41,.59,.78)*spec + flash*vec3(.27,.45,.89)*spec;
  profile=vec2(sigma,influence*(width/sigma)*(.16+.38*variety.y));
  ribbon(a-.5*smear,a+.5*smear,3.*sigma);
  if(influence<=.001 || a.z>-.85) gl_Position=vec4(2.,2.,1.,1.);
  #include <logdepthbuf_vertex>
}`;

const rainFS=/* glsl */`
#include <logdepthbuf_pars_fragment>
varying vec2 local;
varying float span;
varying vec2 profile;
varying vec3 tint;
void main() {
  #include <logdepthbuf_fragment>
  float age=local.x/span;
  float envelope=smoothstep(0.,.28,age)*(1.-smoothstep(.64,1.,age));
  float v=local.y/profile.x;
  float alpha=profile.y*envelope*exp(-.5*v*v);
  gl_FragColor=vec4(tint*(.74+.42*age),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function droplets(ctx) {
  const random=randomGenerator((ctx.seed??73193)^0x6AE7A643);
  const n=ctx.quality==='final'?8200:5300;
  const geo=stripGeometry();
  const coords=new Float32Array(n*3), params=new Float32Array(n*4);
  for(let i=0;i<coords.length;i++) coords[i]=random()*84;
  for(let i=0;i<params.length;i++) params[i]=random();
  geo.setAttribute('offset',new THREE.InstancedBufferAttribute(coords,3));
  geo.setAttribute('variety',new THREE.InstancedBufferAttribute(params,4));
  geo.instanceCount=n;
  return geo;
}

export function createDischarge(ctx={}) {
  const object=new THREE.Group();
  object.name='Electrical discharge and slant rain';
  const size=new THREE.Vector4();
  const uniforms={
    viewport:{value:new THREE.Vector2(1620,2025)},flash:{value:0},phase:{value:0},
    strobeView:{value:new THREE.Matrix4()},holdView:{value:false},
    velocity:{value:new THREE.Vector3()},transport:{value:new THREE.Vector3()},
    altitude:{value:0},wet:{value:0}
  };
  function mesh(geometry,name,vertexShader,fragmentShader,order,blending) {
    const material=new THREE.ShaderMaterial({
      name,uniforms,vertexShader,fragmentShader,
      transparent:true,blending,side:THREE.DoubleSide,depthWrite:false,depthTest:true
    });
    material.forceSinglePass=true;
    const part=new THREE.Mesh(geometry,material);
    part.name=name;
    part.visible=false;
    part.frustumCulled=false;
    part.renderOrder=order;
    part.onBeforeRender=renderer=>{
      renderer.getCurrentViewport(size);
      uniforms.viewport.value.set(size.z,size.w);
    };
    object.add(part);
    return part;
  }
  let seed=ctx.seed??73193;
  const channels=peaks.map((_,id)=>channel(seed,id));
  const arc=mesh(channels[0],'Intracloud leader and streamers',lightningVS,lightningFS,-500,THREE.AdditiveBlending);
  const rain=mesh(droplets(ctx),'Wind-borne rain',rainVS,rainFS,-490,THREE.NormalBlending);
  const smooth=(lo,hi,x)=>THREE.MathUtils.smoothstep(x,lo,hi);
  function update(s) {
    const {t,altitude,storm=0,flash=0,lightningSeed=ctx.seed??73193,bolt}=s;
    const wet=storm*(1-smooth(8300,11200,altitude))*(1-smooth(16.16,16.68,t));
    uniforms.flash.value=flash;
    uniforms.wet.value=wet;
    uniforms.altitude.value=altitude;
    arc.visible=flash>0 && !!bolt;
    rain.visible=wet>.001;
    object.visible=arc.visible||rain.visible;
    if(arc.visible){
      const id=t<14.84?0:t<15.505?1:2;
      if(seed!==lightningSeed) {
        seed=lightningSeed;
        for(let i=0;i<channels.length;i++){
          channels[i].dispose();
          channels[i]=channel(seed,i);
        }
      }
      uniforms.phase.value=t-peaks[id];
      arc.geometry=channels[id];
      arc.position.copy(bolt);
      // The return stroke lasts a fraction of the open shutter. Its image
      // belongs to one instant, unlike the longer-lived cloud illumination.
      const camera=s.flashCamera;
      uniforms.holdView.value=!!camera;
      if(camera){
        uniforms.strobeView.value.identity().lookAt(camera.pos,camera.target,camera.up).setPosition(camera.pos).invert();
      }else{
        const dt=t-Math.round(t*60)/60, d=t-peaks[id];
        // Local velocities of the descent spline, including camera slews.
        const speed=id===0?3780+11800*d:id===1?4520-6460*d:3550+1440*d;
        const slew=id===0?506:id===1?-3200*d:-564;
        arc.position.y-=speed*dt;
        arc.position.x+=slew*dt;
        arc.position.z-=299*dt;
      }
    }
    if(rain.visible) {
      const m=THREE.MathUtils.clamp((t-16)/.36,0,1);
      const eased=m*m*(3-2*m);
      const primitive=.36*m*m*m*(1-.5*m)+Math.max(0,t-16.36);
      const dt=t-14;
      uniforms.transport.value.set(46*dt,246*dt-256*primitive,37*dt+253*primitive);
      uniforms.velocity.value.set(46,246-256*eased,37+253*eased);
    }
  }
  return {object,update};
}