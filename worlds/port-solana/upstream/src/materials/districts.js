import * as T from 'three';
import {survey,radiance} from './skyline.js';
import {elevations,reflectedElevation} from './elevations.js';

// Six 64² cube faces per slice. One RGBA8 array, one shared depth buffer.
// The extra slice indexes nearest capture anchors in plan, avoiding a
// nearest-neighbour search in every main-view fragment.
const dim=64,count=54,width=3*dim,height=2*dim;
const districts=[
  [1088,12,-748],[1084,12,646],[598,66,-887],[665,65,493],
  [64,189,283],[355,145,756],[-410,25,-303],[-153,26,6],
  [-282,35,280],[-399,24,813],[-131,75,-1037],[354,109,-1340],
  [-1040,17,-893],[-1126,15,481],[-701,47,-689],[-705,51,564],
  [246,820,-256],[89,760,-502]
];
const faces=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const lookupShader=/* glsl */ `
  uniform vec4 indexPS[54];
  void main(){
    vec2 P=(gl_FragCoord.xy/vec2(192.,128.)-.5)*3200.;
    float d=1.e10;
    vec4 site=vec4(0.);
    for(int i=0;i<52;i++){
      // Only the lower member of each pair is spatially indexed.
      if(indexPS[i].w<0.||(i<36&&i%2==1))continue;
      vec2 dp=P-indexPS[i].xz;
      float r=dot(dp,dp);
      if(i<36)r*=.73;
      if(r<d){
        d=r;
        site=vec4(float(i),0.,float(i<36),1.);
      }
    }
    gl_FragColor=site/255.;
  }`;

export function districtReflections(game){
  const anchors=Array.from({length:count},()=>new T.Vector4(-9999,0,-9999,0));
  const street=elevations(game);
  const uniforms={...street.uniforms,psAnchors:{value:anchors},psDistrictMap:{value:null},psDistrictOn:{value:-1}};
  const renderer=game.renderer,up=new T.Vector3(),dir=new T.Vector3(),clear=new T.Color();
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(90,1,1.2,4460);
  const jobs=[],stats={bytes:0,probes:0,triangles:0,passes:0,refreshes:0,pending:0,submittedMs:0};
  let target,proxy,indexMesh,indexDirty=true,previous='',enabled=true;
  function build(){
    if(!game.buildings?.tiles.length||!game.city||target)return;
    const {towers,geometry}=survey(game);
    street.build(towers);
    const index=anchors.map(()=>new T.Vector4(-9999,0,-9999,-1));
    function bind(i,x,y,z){
      anchors[i].set(x,y,z,0);
      index[i].set(x,y,z,1);stats.probes++;
    }
    towers.forEach((p,i)=>{
      bind(2*i,p.x,62,p.z);
      bind(2*i+1,p.x,Math.min(368,p.h*.55),p.z);
    });
    districts.forEach(([x,y,z],i)=>bind(i+36,x,y,z));
    target=new T.WebGLArrayRenderTarget(width,height,count+1,{depthBuffer:true,stencilBuffer:false});
    const t=target.texture;
    t.name='District reflection faces';t.magFilter=t.minFilter=T.LinearFilter;
    t.generateMipmaps=false;t.type=T.UnsignedByteType;t.format=T.RGBAFormat;
    t.colorSpace=T.NoColorSpace;target.scissorTest=true;
    uniforms.psDistrictMap.value=t;
    stats.bytes=width*height*4*(count+2); // includes a conservative 32-bit depth buffer
    stats.triangles=geometry.index.count/3;
    proxy=new T.Mesh(geometry,radiance(game));
    proxy.name='Surveyed district shell';proxy.frustumCulled=false;
    indexMesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      name:'District radiance index',depthTest:false,depthWrite:false,
      uniforms:{indexPS:{value:index}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:lookupShader
    }));
    indexMesh.frustumCulled=false;
    scene.add(indexMesh,proxy);
  }
  function choose(){
    const u=game.uniforms;
    const darkness=Math.round(u.uNight.value*5);
    const step=Math.floor(game.time.hours*(darkness>0&&darkness<5?6:2));
    const key=step+'|'+darkness+'|'+Math.round(u.uRain.value*2);
    if(key===previous)return;
    previous=key;stats.refreshes++;
    const p=game.camera.position;
    jobs.length=0;
    for(let i=0;i<count;i++)if(anchors[i].x>-9999)jobs.push(i);
    const score=i=>{
      const a=anchors[i];
      return (p.x-a.x)**2+(p.z-a.z)**2+.41*(p.y-a.y)**2;
    };
    jobs.sort((a,b)=>score(b)-score(a));
  }
  function rect(layer,x=0,y=0,w=width,h=height){
    target.viewport.set(x,y,w,h);target.scissor.set(x,y,w,h);
    renderer.setRenderTarget(target,layer);
    renderer.clear(true,true,false);
  }
  function capture(i){
    const a=anchors[i];
    eye.position.set(a.x,a.y,a.z);
    for(let f=0;f<6;f++){
      const [x,y,z]=faces[f];
      eye.up.copy(up.set(0,y?0:1,y));
      eye.lookAt(dir.set(x,y,z).add(eye.position));
      rect(i,f%3*dim,f<3?0:dim,dim,dim);
      renderer.render(scene,eye);
    }
    a.w=1+game.uniforms.uNight.value;
    stats.passes+=6;
  }
  function update(){
    if(!target||game.render.recovering||!enabled)return;
    street.update();
    choose();if(!jobs.length&&!indexDirty)return;
    const start=performance.now();
    const prior=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
    const auto=renderer.autoClear,alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);renderer.autoClear=false;renderer.setClearColor(0,0);
    try{
      if(indexDirty){
        proxy.visible=false;indexMesh.visible=true;
        rect(count);renderer.render(scene,eye);
        indexMesh.visible=false;proxy.visible=true;indexDirty=false;
      }
      if(jobs.length)capture(jobs.pop());
      uniforms.psDistrictOn.value=1;
    }finally{
      renderer.setRenderTarget(prior,face,mip);
      renderer.setClearColor(clear,alpha);renderer.autoClear=auto;
    }
    stats.pending=jobs.length;
    stats.submittedMs=performance.now()-start;
  }
  const ready=game.events.on('ready',build);
  const before=game.onBeforeRender(update);
  const restored=game.render.onRestore?.(()=>{
    indexDirty=true;previous='';uniforms.psDistrictOn.value=-1;
    for(const a of anchors)a.w=0;
  });
  return {uniforms,stats,street,get enabled(){return enabled;},
    set enabled(v){enabled=!!v;uniforms.psDistrictOn.value=enabled&&!indexDirty?1:0;},
    dispose(){
      ready();before();restored?.();target?.dispose();
      for(const m of [indexMesh,proxy]){m?.geometry.dispose();m?.material.dispose();}
    }};
}

export const districtGLSL=/* glsl */ `
#define PS_DISTRICT_MAP
${reflectedElevation}
uniform highp sampler2DArray psDistrictMap;
uniform highp vec4 psAnchors[54];
uniform float psDistrictOn;

vec3 psDistrictSite(vec3 P){
  if(psDistrictOn<-.5)return vec3(0.);
  ivec2 ij=ivec2(clamp((P.xz/3200.+.5)*vec2(192.,128.),vec2(0.),vec2(191.,127.)));
  return floor(texelFetch(psDistrictMap,ivec3(ij,54),0).rgb*255.+.5);
}
vec4 psFaceAt(vec3 v,float layer){
  vec3 a=abs(v);vec2 uv;float face;
  if(a.x>=max(a.y,a.z)){
    face=v.x>0.?0.:1.;
    uv=vec2(sign(v.x)*v.z,v.y)/a.x;
  }else if(a.y>=a.z){
    face=v.y>0.?2.:3.;
    uv=vec2(v.x,sign(v.y)*v.z)/a.y;
  }else{
    face=v.z>0.?4.:5.;
    uv=vec2(-sign(v.z)*v.x,v.y)/a.z;
  }
  vec2 tile=vec2(mod(face,3.),floor(face/3.));
  vec2 coord=(tile+clamp(uv*.5+.5,vec2(.00782),vec2(.99218)))/vec2(3.,2.);
  return textureLod(psDistrictMap,vec3(coord,layer),0.);
}
vec4 psLocalLayer(int slot,vec3 P,vec3 R,float night){
  vec4 anchor=psAnchors[slot];
  if(anchor.w<.5)return vec4(0.);
  float gain=1.-smoothstep(.23,.82,abs(1.+night-anchor.w));
  vec3 eye=P-anchor.xyz;
  // Intersect the receiver ray with the local cell, then sample as seen
  // from the anchor. Filter coverage separately at the skyline to avoid
  // dark contours or phantom parallax from interpolated depth discontinuities.
  vec3 span=max(abs(eye)+36.,vec3(142.,291.,142.));
  vec3 hit=(span-sign(R)*eye)/max(abs(R),vec3(.0001));
  float t=max(12.,min(hit.x,min(hit.y,hit.z)));
  vec4 samplePS=psFaceAt(eye+R*t,float(slot));
  vec3 hdr=samplePS.rgb/max(.043,samplePS.a);
  return vec4(hdr*hdr*3.226,gain*samplePS.a);
}
vec4 psLocalImage(vec3 site,vec3 P,vec3 R,float night){
  if(psDistrictOn<.5)return vec4(0.);
  int slot=int(site.x);
  // Blend only in narrow bands at the two vertical transitions. Interpolate
  // associated radiance so a sky texel never darkens the neighbouring glass.
  if(site.z<.5||P.y<=171.)return psLocalLayer(slot,P,R,night);
  int top=P.z< -387.?53:52;
  if(P.y>=690.)return psLocalLayer(top,P,R,night);
  if(P.y>=220.&&P.y<=576.)return psLocalLayer(slot+1,P,R,night);
  bool high=P.y>576.;
  vec4 a=psLocalLayer(high?slot+1:slot,P,R,night);
  vec4 b=psLocalLayer(high?top:slot+1,P,R,night);
  float t=high?smoothstep(576.,690.,P.y):smoothstep(171.,220.,P.y);
  float weight=mix(a.a,b.a,t);
  return vec4(mix(a.rgb*a.a,b.rgb*b.a,t)/max(.001,weight),weight);
}
void psLocalSpecular(vec3 P,vec3 N,vec3 site,float smoothness,float f0,float night,
                     inout vec3 glass,inout vec3 radiance){
  vec3 V=normalize(cameraPosition-P);
  float grazing=1.-clamp(abs(dot(V,N)),0.,1.);
  vec3 R=reflect(-V,N);
  vec4 local=psLocalImage(site,P,R,night);
  if(psDistrictOn>.5&&psStreetCount>0&&abs(N.y)<.24){
    float nearGlass=1.-smoothstep(33.,88.,length(cameraPosition-P));
    float plane=1.-smoothstep(.027,.24,abs(N.y));
    psStreetReflection(P,R,night,nearGlass*plane*smoothstep(.13,.69,smoothness)*.92,local);
  }
  float fresnel=f0+(1.-f0)*pow(grazing,5.);
  float weight=smoothness*local.a;
  glass*=1.-.823*weight;
  radiance+=weight*local.rgb*fresnel;
}
`;