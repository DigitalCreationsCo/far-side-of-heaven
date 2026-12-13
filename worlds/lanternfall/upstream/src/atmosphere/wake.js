import * as THREE from 'three';
import {randomSource} from './sea/spindrift.js';
import {waveHeight} from './sea/waves.js';

export const wakeGLSL=/* glsl */`
  uniform vec4 uPath[33];
  uniform vec2 uSwells[33];
  uniform float uWake;
  uniform vec3 uPilot;
  float wakeAge(float z){
    if(z<uPath[0].y||z>=uPath[32].y)return -1.;
    int i=0;
    for(int j=0;j<5;j++){
      int k=i+(16>>j);
      if(uPath[k].y<=z)i=k;
    }
    float f=(z-uPath[i].y)/max(.01,uPath[i+1].y-uPath[i].y);
    return .025*(float(i)+f);
  }
  vec2 surgeAt(float age,float side,float z){
    float idx=clamp(age*40.,0.,31.999);
    int i=int(idx);
    vec2 peaks=mix(uSwells[i],uSwells[i+1],fract(idx));
    float nearSide=side<0.?peaks.x:peaks.y;
    float wind=.154*sin(.202*z+side*3.9)+.092*sin(.47*z-1.52*side);
    float pressure=clamp(.6+.43*nearSide+wind,.06,1.12);
    return vec2(pressure,nearSide);
  }
  vec4 footprintAt(float age){
    float idx=clamp(age*40.,0.,31.999);
    int i=int(idx);
    return mix(uPath[i],uPath[i+1],fract(idx));
  }
`;

const vertexShader=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${wakeGLSL}
  attribute vec4 impulse;
  uniform float epoch, px, datum;
  varying vec4 colour;
  varying float kind;
  varying vec3 sprayPhase;
  void main(){
    float drop=impulse.w;
    float mode=step(.69,drop);
    float vapour=step(.9,drop);
    float height,age,size,alpha;
    vec3 point;
    vec3 salt=vec3(.845,1.11,1.25);
    #ifdef BOW
      // A particle is assigned an absolute time of launch. The force front
      // follows the wing, while suspended spray remains behind in world space.
      float side=position.x;
      float phase=position.y;
      age=fract(epoch*1.25+phase)*.8;
      float born=epoch-age;
      vec4 path=footprintAt(age);
      vec2 swell=surgeAt(age,side,path.y);
      float variation=.49+.73*swell.x+.11*sin(47.*born+side)+.14*sin(83.*born+1.19*side);
      float fan=(1.-exp(-age*5.45));
      float draft=sin(.31*path.y+side)+.49*sin(path.y*.68-side*.72);
      float travel=fan*(2.+impulse.x*22.+draft*3.4+4.*swell.y)+impulse.z*3.3;
      if(impulse.y<.22)travel*=.48;
      float spray=(.49+impulse.y*1.09)*(variation+.2*draft);
      height=spray*min(1.,path.z)*fan*6.2-8.1*age;
      point=vec3(path.x + side*(2.2+travel) + 4.86*age,
                 mix(path.w,swell.y,.72)+.06+height, path.y + 7.8 + impulse.z*6.8 + 1.54*impulse.x);
      float fade=smoothstep(.001,.042,age)*(1.-smoothstep(.29,.79,age));
      alpha=path.z*uWake*fade*(.55-.34*mode-.14*vapour)*(.41+.76*swell.x);
      size=mix(.014+.059*impulse.z,.18+.88*age,mode);
      size=mix(size,2.12+5.38*age,vapour);
      salt*=.64+.35*impulse.x+.076*height;
      salt+=vec3(.019,.22,.37)*exp(-age*5.);
    #else
      float localTime=epoch*1.57+.073*position.x+.17*position.z;
      float peak=.39+.46*sin(localTime)+.25*sin(.39*localTime+.05*position.z);
      float life=.6+1.38*impulse.z;
      age=fract(epoch/life+position.y);
      float lift=4.905*life*life*age*(1.-age);
      height=.19+lift*(.64+.8*peak);
      point=vec3(position.x+impulse.x*age+age*1.7,
                 height,position.z+impulse.y*age-age*1.34);
      size=mix(.057+.24*impulse.z,.81+1.27*age,mode);
      size=mix(size,3.1+2.3*age,vapour);
      alpha=smoothstep(.05,.82,peak)*sin(PI*age)*(.66-.45*mode-.15*vapour);
      salt*=.52+.64*peak;
    #endif
    point.y+=datum;
    vec3 diff=point-cameraPosition;
    float d=length(diff);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*diff,1.);
    float diameter=size*px*projectionMatrix[1][1]/max(.1,gl_Position.w);
    alpha*=smoothstep(.55,4.2,d)*(1.-smoothstep(300.,670.,d))*min(1.,diameter*diameter);
    if(alpha<.001 || height<-.75)gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=clamp(diameter,1.,96.);
    kind=mode+vapour;
    sprayPhase=vec3(impulse.xy*2.5,age*.49+impulse.z);
    colour=vec4(salt,alpha);
    #include <logdepthbuf_vertex>
  }
`;
const fragmentShader=/* glsl */`
  uniform highp sampler3D sprayDensity;
  #include <logdepthbuf_pars_fragment>
  varying vec4 colour;
  varying float kind;
  varying vec3 sprayPhase;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 p=gl_PointCoord-.5;
    p.x+=.24*p.y;
    p.y*=.71+.09*kind;
    float profile=exp(-dot(p,p)*(17.+3.*kind))*(1.-smoothstep(.36,.5,abs(gl_PointCoord.y-.5)));
    if(kind>.5){
      vec4 cell=textureLod(sprayDensity,sprayPhase+vec3(p*vec2(.52,.37),0.),0.);
      float spray=clamp(2.3*cell.g+1.78*cell.a-.97,0.,1.6);
      profile*=spray*mix(.92,1.28,step(1.5,kind));
    }
    gl_FragColor=vec4(colour.rgb,colour.a*profile);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The surf is seeded along actual face/sea-level intersections, so crests
// break around even a small isolated rock and vanish behind its silhouette.
function emitters(ctx,bow) {
  const final=ctx.quality==='final';
  const rand=randomSource(ctx.seed+(bow?172:341));
  const pos=[],params=[];
  if(bow){
    const count=final?51000:23000;
    for(let i=0;i<count;i++){
      pos.push(i%2===0?-1:1,rand(),0);
      params.push(rand(),rand(),rand(),rand());
    }
  }else{
    for(const [ax,az,bx,bz,length] of ctx.relief.segments) {
      if(Math.abs(ax)>335||Math.abs(az+644)>1160)continue;
      const n=Math.floor((final?27:13)*length+rand());
      for(let j=0;j<n;j++){
        const u=rand(),ang=6.2831853*rand();
        const x=Math.cos(ang),z=Math.sin(ang);
        pos.push(ax+(bx-ax)*u+x*rand()*2.4,rand(),az+(bz-az)*u+z*rand()*2.4);
        params.push(x*6.7,z*6.7,Math.pow(rand(),1.6),rand());
      }
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geom.setAttribute('impulse',new THREE.Float32BufferAttribute(params,4));
  return geom;
}
export function createWake(ctx) {
  const object=new THREE.Group();
  object.name='Brine blown off rocks and compression wake';
  const path=new Float32Array(33*4),swells=new Float32Array(33*2);
  const uniforms={
    sprayDensity:{value:ctx.water},datum:{value:0},epoch:{value:0},px:{value:1024},
    uPath:{value:path},uSwells:{value:swells},uWake:{value:0},uPilot:{value:new THREE.Vector3()}
  };
  const viewport=new THREE.Vector4();
  for(const bow of [false,true]){
    const m=new THREE.ShaderMaterial({
      name:bow?'Wake droplets':'Surf at the foot of the headlands',
      uniforms,vertexShader,fragmentShader,defines:bow?{BOW:1}:{},
      transparent:true,depthTest:true,depthWrite:false
    });
    const p=new THREE.Points(emitters(ctx,bow),m);
    p.name=m.name; p.renderOrder=bow?-440:-455; p.frustumCulled=false;
    p.onBeforeRender=r=>{uniforms.px.value=r.getCurrentViewport(viewport).w*.5;};
    object.add(p);
  }
  function update(s){
    const t=s.t;
    object.visible=s.altitude<670;
    uniforms.uWake.value=0;
    if(!object.visible)return;
    uniforms.datum.value=s.datum; uniforms.epoch.value=t-16;
    uniforms.uPilot.value.copy(s.heroPos).y-=s.datum;
    object.children[1].visible=t>16.18&&t<20.95;
    if(!object.children[1].visible)return;
    uniforms.uWake.value=1;
    for(let i=0;i<=32;i++){
      const ti=t-i/40;
      const {x,y,z}=s.heroAt(ti);
      const h=y-s.datum;
      const strength=THREE.MathUtils.smoothstep(ti,16.19,16.37)*(1-THREE.MathUtils.smoothstep(ti,20.04,20.23));
      const a=4*i;
      path[a]=x;path[a+1]=z;
      path[a+2]=strength*(1-THREE.MathUtils.smoothstep(h,14,42));
      path[a+3]=waveHeight(x,z+10,ti);
      swells[i*2]=waveHeight(x-4.65,z+9.4,ti);
      swells[i*2+1]=waveHeight(x+4.65,z+9.4,ti);
    }
  }
  return {object,uniforms,update};
}