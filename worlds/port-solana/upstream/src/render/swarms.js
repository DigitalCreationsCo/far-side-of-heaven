import * as T from 'three';
import {flockData} from '../core/parallel.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// Keep state in local metres, independent of the world position of a swarm.
// Cyclic neighbourhoods preserve spatial locality within each stream. The
// larger index strides rotate, so nearby streams continually exchange motion.
const simulation=`
precision highp float;
precision highp int;
uniform sampler2D locations,speeds;
uniform int activeCount,width;
uniform float clock,radius,cruise,dt,scatter;
uniform vec3 target;
layout(location=0) out vec4 nextPosition;
layout(location=1) out vec4 nextVelocity;
ivec2 at(int i){int j=(i+activeCount)%activeCount;return ivec2(j%width,j/width);}
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);
  int id=q.y*width+q.x;
  vec4 origin=texelFetch(locations,q,0),velocity=texelFetch(speeds,q,0);
  vec3 p=origin.xyz,v=velocity.xyz;
  float theta=origin.w+clock*cruise/radius;
  float seed=velocity.w,group=floor(seed*6.);
  float spread=fract(seed*6.);
  float phase=theta*2.+clock*.24+group*.61;
  vec3 rail=vec3(cos(theta),.36*sin(phase)+.13*sin(theta*3.7+group),sin(theta)*.74);
  vec3 tangent=vec3(-sin(theta),.72*cos(phase),.74*cos(theta));
  vec3 guide=target+radius*(rail*(.53+.068*group+.082*spread)+vec3(.05*sin(group+clock),.07*(group-2.5),.05*cos(group)));
  vec3 repel=vec3(0.),center=vec3(0.),align=vec3(0.);
  float weight=.001;
  int stepID=int(clock*4.)&31;
  for(int k=0;k<8;k++){
    int delta=k<4?k/2+1:(k<6?11+stepID:activeCount/6+stepID);
    ivec2 uv=at(id+((k&1)==0?delta:-delta));
    vec3 difference=texelFetch(locations,uv,0).xyz-p;
    float d2=dot(difference,difference);
    float w=1.-smoothstep(.0,radius*radius*.042,d2);
    center+=difference*w;
    align+=texelFetch(speeds,uv,0).xyz*w;
    repel-=difference*(1.-smoothstep(0.,radius*radius*.00056,d2))/max(.035,d2);
    weight+=w;
  }
  vec3 adjustment=(center*.19+align*.45)/weight+repel*cruise*.73;
  vec3 burst=vec3(cos(float(id)*2.4),sin(float(id)*.79),sin(float(id)*2.4));
  vec3 desired=(guide-p)*1.7+tangent*cruise*.66+adjustment+burst*scatter*radius;
  v=mix(v,desired,1.-exp(-dt*2.85));
  v*=min(1.,cruise*1.85/max(length(v),.001));
  nextPosition=vec4(p+dt*v,origin.w);
  nextVelocity=vec4(v,seed);
}`;

function body(count){
  const geometry=new T.InstancedBufferGeometry(),xyz=[],kind=[];
  const nose=[0,0,.73],tail=[0,0,-.47],top=[0,.19,-.08],bottom=[0,-.11,-.02];
  const wing=[-.76,.036,-.27],other=[.76,.036,-.27];
  const facet=(a,b,c,id)=>{xyz.push(...a,...b,...c);kind.push(id,id,id)};
  for(const tip of [wing,other]){
    const s=Math.sign(tip[0]);
    facet(nose,top,tip,0);facet(top,tail,tip,1);
    facet(bottom,nose,tip,1);facet(tail,bottom,tip,1);
    const x=.49*s;
    facet([x-.105,.07,-.23],[x+.105,.07,-.23],[x,.01,-.40],2);
    facet([x-.14,-.008,-.21],[x+.14,-.008,-.21],[x,-.065,-.45],2);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('surface',new T.Float32BufferAttribute(kind,1));
  geometry.instanceCount=count;
  return geometry
}
const vector=p=>p?.isVector3?p.clone():new T.Vector3().fromArray(p);
export function createSwarms(g){
  const r=g.renderer,swarms=new Set(),u=g.uniforms;
  function create({count=20000,position=[0,0,0],target=position,radius=80,speed=12,size=.65,seed=1}={}){
    count=Math.max(1,Math.trunc(count));
    const w=Math.ceil(Math.sqrt(count)),h=Math.ceil(count/w),rand=g.rng('flock:'+seed);
    const opts={count:2,depthBuffer:false,type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter};
    const states=[new T.WebGLRenderTarget(w,h,opts),new T.WebGLRenderTarget(w,h,opts)];
    const prepared=count===20000&&speed===15&&radius===48&&seed===101&&g.loading.flock;
    const [p,v]=prepared||flockData(count,radius,speed,rand);
    if(prepared){g.loading.flock=null;g.loading.timings.parallel.flockUsed=true}
    const initial=[p,v].map(array=>{
      const data=new T.DataTexture(array,w,h,T.RGBAFormat,T.FloatType);data.needsUpdate=true;return data
    });
    const sim={locations:{value:initial[0]},speeds:{value:initial[1]},width:{value:w},activeCount:{value:count},
      clock:{value:0},dt:{value:0},scatter:{value:0},radius:{value:radius},cruise:{value:speed},target:{value:new T.Vector3()}};
    const quad=new FullScreenQuad(new T.RawShaderMaterial({
      uniforms:sim,glslVersion:T.GLSL3,depthTest:false,depthWrite:false,name:'Drone neighbourhoods',
      vertexShader:'precision highp float;in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:simulation
    }));
    const material=new T.ShaderMaterial({
      name:'Maintenance wing',side:T.DoubleSide,
      uniforms:{...sim,sun:u.uSunDir,key:u.uSunColor,ambient:u.uSkyAmbient,night:u.uNight,
        haze:u.uFogDensity,sky:u.uFogColor,size:{value:size},pulse:u.uMeridianPulse},
      vertexShader:`
        uniform sampler2D locations,speeds;
        uniform int width;uniform float size;uniform vec4 pulse;
        attribute float surface;
        varying vec3 P;varying float finish,blink;
        void main(){
          ivec2 q=ivec2(gl_InstanceID%width,gl_InstanceID/width);
          vec3 p=texelFetch(locations,q,0).xyz;
          vec4 state=texelFetch(speeds,q,0);
          vec3 z=normalize(state.xyz+vec3(.0001)),x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);
          vec3 world=p+mat3(x,y,z)*position*size;
          P=(modelMatrix*vec4(world,1.)).xyz;
          finish=surface;
          blink=smoothstep(.89,1.,cos((state.w*3.-pulse.w)*6.283));
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader:`
        uniform vec3 sun,key,ambient,sky;uniform float haze,night;
        varying vec3 P;varying float finish,blink;
        void main(){
          vec3 n=normalize(cross(dFdx(P),dFdy(P)));
          vec3 albedo=mix(vec3(.61,.66,.66),vec3(.058,.077,.095),step(.5,finish));
          vec3 rgb=albedo*(ambient+key*max(0.,dot(n,sun))*.3183);
          if(finish>1.5)rgb=vec3(.36,.90,1.)*(2.1+blink*8.);
          rgb+=night*(.045+blink*.32)*vec3(.47,.84,1.);
          float path=length(cameraPosition-P);
          gl_FragColor=vec4(mix(sky,rgb,exp(-path*haze*.64)),1.);
        }`
    });
    const mesh=new T.Mesh(body(count),material);
    mesh.name='Meridian maintenance flock';mesh.userData.psSwarm=true;
    // GPU positions are not part of the tiny CPU wing mesh. Bound the
    // entire moving flock conservatively instead of drawing 240k triangles
    // behind the camera. Continue the integration when out of frame.
    mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(),radius*2.5);
    mesh.position.copy(vector(position));
    g.scene.add(mesh);
    let index=0;
    const reset=g.render.onRestore(()=>{
      sim.locations.value=initial[0];sim.speeds.value=initial[1];sim.clock.value=0;index=0
    });
    const swarm={mesh,count,position:mesh.position,target:vector(target),radius,size,speed,scatter:0,
      get visible(){return mesh.visible},set visible(v){mesh.visible=v},
      step(dt){
        if(!mesh.visible)return;
        sim.target.value.subVectors(swarm.target,mesh.position);
        sim.scatter.value=T.MathUtils.clamp(swarm.scatter,0,1);
        sim.dt.value=Math.min(dt,.05);sim.clock.value+=sim.dt.value;
        sim.radius.value=Math.max(1,swarm.radius);sim.cruise.value=swarm.speed;
        material.uniforms.size.value=swarm.size;
        mesh.geometry.boundingSphere.radius=sim.target.value.length()+sim.radius.value*2.5+swarm.size;
        const next=states[index];index=1-index;
        r.setRenderTarget(next);quad.render(r);
        sim.locations.value=next.textures[0];sim.speeds.value=next.textures[1]
      },
      remove(){
        if(!swarms.delete(swarm))return;
        reset();mesh.removeFromParent();mesh.geometry.dispose();material.dispose();quad.material.dispose();
        for(const s of [...states,...initial])s.dispose()
      }
    };
    swarms.add(swarm);
    return swarm
  }
  return {create,get count(){return swarms.size},update(dt){
    if(!swarms.size||g.state==='paused'||g.state==='map')return;
    const old=r.getRenderTarget();
    for(const swarm of swarms)swarm.step(dt);
    r.setRenderTarget(old)
  }}
}
