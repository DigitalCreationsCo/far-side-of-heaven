import * as T from 'three';
import {prepare,primeComposite} from './common.js';
import {turbulence,boilAtlas,fireballs} from './volume.js';

const vertexShader=`
  attribute vec4 birth, motion, shape, tint, params;
  uniform float clock;
  uniform vec2 wind;
  varying vec2 vUV;
  varying vec4 vTint, vFx, vTile;
  varying vec3 vWorld;
  void main(){
    float t=max(0.,clock-birth.w), u=clamp(t/motion.w,0.,1.);
    float style=params.x, spin=params.z+params.w*u;
    if(style<.5&&shape.z<.7)spin*=.032;
    float ca=cos(spin),sa=sin(spin);
    float a=1.-pow(1.-u,2.);
    vec3 centre=birth.xyz+motion.xyz*t;
    float width=mix(shape.x,shape.y,a), height=width*shape.z;
    if(style<2.5){
      centre=birth.xyz+motion.xyz*t/(1.+t*.86);
      centre.y+=shape.w*t;
      centre.xz+=wind*t*min(.52,t*.092);
    }else if(style>2.5&&style<5.5){
      centre.y-=shape.w*t*t;
    }
    vec4 q=viewMatrix*vec4(centre,1.);
    vec2 offset=position.xy*vec2(width,height);
    if(style>2.5&&style<5.5){
      vec3 velocity=motion.xyz;velocity.y-=2.*shape.w*t;
      vec3 travel=mat3(viewMatrix)*velocity;
      vec2 projected=travel.xy-travel.z*q.xy/min(-.01,q.z);
      vec2 axis=normalize(projected+vec2(.0001));
      offset.y*=clamp(length(projected)/max(.0001,length(travel)),.065,1.);
      if(style<3.5 || style>4.5){
        offset=vec2(axis.y,-axis.x)*offset.x+axis*offset.y;
      }else offset=mat2(ca,sa,-sa,ca)*offset;
      q.xy+=offset;
    }else if(style>5.5){
      q=viewMatrix*vec4(centre+vec3(offset.x,0.,offset.y),1.);
    }else q.xy+=mat2(ca,sa,-sa,ca)*offset;
    vWorld=(vec4(q.xyz-viewMatrix[3].xyz,0.)*viewMatrix).xyz;
    vUV=uv;vTint=tint;
    vFx=vec4(style,u,width,-q.z);
    vTile=vec4(mod(params.y,4.),floor(params.y/4.),ca,sa);
    gl_Position=projectionMatrix*q;
  }`;
const fragmentShader=`
  uniform sampler2D atlas;
  #ifdef PS_SOFT
    uniform sampler2D sceneDepth;
    uniform vec2 lens, screen;
  #endif
  uniform vec3 sun,solar,ambient;
  varying vec2 vUV;
  varying vec4 vTint, vFx, vTile;
  varying vec3 vWorld;
  void main(){
    float style=vFx.x,u=vFx.y;
    vec2 p=vUV*2.-1.;
    float rr=dot(p,p);
    vec3 col=vTint.rgb;
    float alpha=vTint.a;
    if(style<2.5){
      float frame=min(6.999,u*7.);
      vec2 lookup=(vec2(floor(frame),vTile.x)+.012+vUV*.976)*vec2(.125,.25);
      vec4 vol=mix(texture2D(atlas,lookup),texture2D(atlas,lookup+vec2(.125,0.)),fract(frame));
      vec2 xy=vol.rg*2.-1.;
      xy=mat2(vTile.z,vTile.w,-vTile.w,vTile.z)*xy;
      vec3 normal=normalize(vec3(xy,sqrt(max(.015,1.-dot(xy,xy)))));
      vec3 viewSun=mat3(viewMatrix)*sun;
      float lighting=pow(max(0.,dot(viewSun,normal)*.48+.52),1.6);
      vec3 irradiance=ambient*(.52+vol.b*.52)+solar*(.045+lighting*.38);
      if(style<.5){
        float selfShadow=clamp(.62+lighting*.82-vol.b*.32,.17,1.24);
        col*=irradiance*selfShadow;
        alpha*=vol.a*(1.-smoothstep(.17,1.,u))*smoothstep(0.,vFx.z>1.65?.123:.045,u);
      }else if(style<1.5){
        float heat=clamp(vol.b*1.21-u*.78-.42*rr,0.,1.);
        vec3 hot=mix(vec3(1.35,.041,.001),vec3(6.4,.94,.022),smoothstep(.09,.68,heat));
        hot=mix(hot,vec3(10.,4.8,.69),smoothstep(.58,1.,heat));
        col=mix(irradiance*.062,hot*col,smoothstep(.035,.49,heat));
        alpha*=vol.a*(1.-smoothstep(.54,1.,u));
      }else{
        alpha*=exp(-rr*5.8)*(1.-u)*(1.-u)*pow(clamp(1.-rr,0.,1.),2.);
      }
    }else if(style<3.5||style>4.5&&style<5.5){
      alpha*=(1.-smoothstep(.04,1.,abs(p.x)))*(1.-p.y*p.y)*(1.-smoothstep(.46,1.,u));
    }else if(style<4.5){
      if(abs(p.x)+abs(p.y*.65)>.93||p.x-p.y*.45>.5)discard;
      col*=ambient+solar*(.1+.22*abs(cos(u*18.)));
      alpha*=1.-smoothstep(.7,1.,u);
    }else{
      float d=(sqrt(rr)-.87)*14.;
      alpha*=exp(-d*d)*(1.-u)*(1.-u);
    }
    alpha*=smoothstep(.14,max(.29,vFx.z*.63),vFx.w);
    #ifdef PS_SOFT
      float rawDepth=texture2D(sceneDepth,gl_FragCoord.xy/screen).x;
      float sceneZ=lens.x*lens.y/(lens.y-rawDepth*(lens.y-lens.x));
      float depthGap=sceneZ-vFx.w;
      float softness=style<2.5?min(.78,vFx.z*.28):.025;
      alpha*=smoothstep(0.,max(.01,softness),depthGap);
    #endif
    if(alpha<.00002)discard;
    gl_FragColor=vec4(col,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Only live instances get uploaded, in 48 distance buckets, far to near.
// Trajectories, expansion, curl, spin, light and extinction run on the GPU.
export function particlePool(game,rng) {
  const cap=game.render?.quality==='low'?780:2400;
  const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry();
  geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);geo.setAttribute('uv',quad.attributes.uv);
  const attr=new T.InstancedInterleavedBuffer(new Float32Array(cap*20),20).setUsage(T.DynamicDrawUsage);
  for(const [i,k] of ['birth','motion','shape','tint','params'].entries())geo.setAttribute(k,new T.InterleavedBufferAttribute(attr,4,i*4));
  const volume=turbulence(rng);
  const u=game.uniforms,uniforms={atlas:{value:boilAtlas(volume)},clock:{value:0},wind:u.uWind,sun:u.uSunDir,
    solar:u.uSunColor,ambient:u.uSkyAmbient};
  const composer=game.render?.composer,soft=!!(composer?.addPass&&composer.depthTexture);
  if(soft)Object.assign(uniforms,{screen:{value:new T.Vector2()},lens:{value:new T.Vector2()},sceneDepth:{value:null}});
  const mat=prepare(game,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
    depthWrite:false,depthTest:!soft,defines:soft?{PS_SOFT:1}:{}}));
  const mesh=new T.Mesh(geo,mat);
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=8;mesh.name='Solana • particle volumes';
  game.scene.add(mesh);
  let balls,hot=false,cloud;
  if(soft){
    const scene=new T.Scene();scene.add(mesh);
    balls=fireballs(game,scene,uniforms,volume);
    for(const item of scene.children)primeComposite(game,item);
    // Depth belongs to the opaque frame. Blend into resolved HDR before bloom,
    // preserving the existing colour and the renderer's clear state.
    composer.addPass(({renderer,input,depth})=>{
      if(!mesh.visible&&!hot&&!cloud?.visible)return;
      uniforms.sceneDepth.value=depth;
      uniforms.screen.value.set(input.width,input.height);
      uniforms.lens.value.set(game.camera.near,game.camera.far);
      const clear=renderer.autoClear,previous=renderer.getRenderTarget();
      try{
        renderer.autoClear=false;renderer.setRenderTarget(input);renderer.render(scene,game.camera);
      }finally{renderer.setRenderTarget(previous);renderer.autoClear=clear}
    });
  }
  const data=new Float32Array(cap*20),active=new Int32Array(cap),next=new Int32Array(cap),buckets=new Int32Array(48);
  let count=0,time=0;
  for(let i=0;i<cap;i++)active[i]=i;
  function put(type,p,x,y,z,dx,dy,dz,life,start,end,aspect,gravity,r,g,b,opacity,spin=0){
    if(count>=cap)return;
    let i=active[count++]*20;
    data[i++]=p.x+x;data[i++]=p.y+y;data[i++]=p.z+z;data[i++]=time;
    data[i++]=dx;data[i++]=dy;data[i++]=dz;data[i++]=life;
    data[i++]=start;data[i++]=end;data[i++]=aspect;data[i++]=gravity;
    data[i++]=r;data[i++]=g;data[i++]=b;data[i++]=opacity;
    data[i++]=type;data[i++]=Math.floor(rng()*8);data[i++]=rng()*6.28;data[i++]=spin;
  }
  function update(dt){
    hot=balls?.update(dt);
    time+=dt;uniforms.clock.value=time;buckets.fill(-1);
    const c=game.camera.position;
    let i=0;
    while(i<count){
      const id=active[i],k=id*20,t=time-data[k+3];
      if(t>=data[k+7]){active[i]=active[--count];active[count]=id;continue}
      const dx=data[k]+data[k+4]*t-c.x,dy=data[k+1]+data[k+5]*t-c.y,dz=data[k+2]+data[k+6]*t-c.z;
      const bin=Math.min(47,Math.floor(Math.sqrt(dx*dx+dy*dy+dz*dz)*1.4));
      next[id]=buckets[bin];buckets[bin]=id;i++;
    }
    let dst=0;
    for(let b=47;b>=0;b--)for(let id=buckets[b];id>=0;id=next[id]){
      const base=id*20;
      for(let j=0;j<20;j++)attr.array[dst++]=data[base+j];
    }
    geo.instanceCount=count;mesh.visible=count>0;
    if(count){attr.clearUpdateRanges();attr.addUpdateRange(0,dst);attr.needsUpdate=true}
  }
  return {put,update,mesh,balls,volume,attachWake(object){
    cloud=object;mesh.parent.add(object);
    if(soft)primeComposite(game,object);
  },get count(){return count},capacity:cap};
}
