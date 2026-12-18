import {ShaderChunk} from 'three';

const aerial=`
uniform vec3 psE_fog, psE_sun, psE_color;
uniform float psE_density, psE_height;
vec3 psE_air(vec3 radiance,vec3 pos){
  vec3 delta=pos-cameraPosition;
  float d=length(delta);
  vec2 h=max(vec2(cameraPosition.y,pos.y),vec2(0.))/max(psE_height,1.);
  float diff=abs(h.x-h.y);
  float meanDensity=exp(-min(h.x,h.y))*(diff<.001?1.:(1.-exp(-diff))/diff);
  float mist=1.-exp(-d*psE_density*(.2+.8*meanDensity));
  float mu=max(0.,dot(delta/max(d,.001),psE_sun));
  vec3 sky=psE_fog+psE_color*(.011*pow(mu,5.)+.031*pow(mu,38.));
  return mix(radiance,sky,mist);
}`;
// Env supplies the district boundary. An isolated module or a failed sky
// initialization still has global film and puddle amounts.
export function waterGLSL(g,uniforms){
  if(g.uniforms.uDistrictWet&&g.env?.waterGLSL){
    uniforms.uDistrictWet=g.uniforms.uDistrictWet;
    return g.env.waterGLSL
  }
  return 'vec2 psLocalWater(float x,float film,float pools){return vec2(film,pools);}\n'
}
const moisture=`
uniform float psE_film,psE_basins,psE_rain,psE_clock;
float psE_hash(vec2 c){
  vec3 q=fract(c.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float psE_noise(vec2 p){
  vec2 f=fract(p),i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(psE_hash(i),psE_hash(i+vec2(1,0)),f.x),
             mix(psE_hash(i+vec2(0,1)),psE_hash(i+1.),f.x),f.y);
}
vec2 psE_ripple(vec2 p){
  vec2 i=floor(p);
  float phase=psE_hash(i);
  vec2 delta=fract(p)-.25-.5*vec2(phase,psE_hash(i-41.));
  float d=length(delta),age=fract(psE_clock*1.8+phase);
  return delta/max(.005,d)*(sin((d-age*.28)*113.)*
    (1.-smoothstep(.03,.12,abs(d-age*.28)))*(1.-age)*(1.-smoothstep(.16,.26,d)));
}`;
const wetBody=puddles=>`
vec2 psE_local=psLocalWater(psE_pos.x,psE_film,psE_basins);
float psE_wet=psE_local.x,psE_pool=psE_local.y;
if(psE_wet>.002){
  vec3 psE_n=normal*mat3(viewMatrix);
  float psE_up=smoothstep(.48,.95,psE_n.y);
  float psE_amount=psE_wet*psE_up;
  diffuseColor.rgb*=1.-.39*psE_amount;
  roughnessFactor=mix(roughnessFactor,max(.097,roughnessFactor*.34),psE_amount);
  ${puddles?`
  if(psE_pool>.001&&psE_up>.0){
    vec2 psE_uv=psE_pos.xz;
    float psE_low=.67*psE_noise(psE_uv*.54)+.23*psE_noise(psE_uv*1.87)+.1*psE_noise(psE_uv*7.52);
    float psE_edge=.87-.56*psE_pool;
    float psE_f=psE_up*smoothstep(psE_edge,psE_edge+.078,psE_low)*min(1.,psE_pool*5.);
    roughnessFactor=mix(roughnessFactor,.057,psE_f);
    vec2 psE_wave=vec2(0.);
    if(psE_rain>.01&&psE_f>.001&&length(psE_pos-cameraPosition)<50.)
      psE_wave=(psE_ripple(psE_uv*2.9)+psE_ripple(psE_uv*3.8+4.))*psE_rain*.047;
    normal=normalize(mix(normal,mat3(viewMatrix)*vec3(psE_wave.x,1.,psE_wave.y),psE_f*.975));
  }`:''}
}`;
function inject(shader,m,opts,g,lights,fade){
  const u=g.uniforms;
  shader.uniforms.uMeridianPulse=u.uMeridianPulse;
  shader.uniforms.uMeridianAttention=u.uMeridianAttention;
  let vert=shader.vertexShader,frag=shader.fragmentShader;
  if(!vert.includes('#include <project_vertex>')||!frag.includes('#include <opaque_fragment>'))return;
  const lit=frag.includes('#include <lights_fragment_begin>'),wet=opts.wetness!==false&&m.isMeshStandardMaterial;
  Object.assign(shader.uniforms,{
    psE_sun:u.uSunDir,psE_color:u.uSunColor,psE_fog:u.uFogColor,psE_density:u.uFogDensity,psE_height:u.uHazeHeight,
    psE_film:u.uWetness,psE_basins:u.uPuddles,psE_rain:u.uRain,psE_clock:u.uTime,psE_fade:fade
  });
  const varying='varying vec3 psE_pos;\n';
  vert=varying+vert.replace('#include <project_vertex>',`#include <project_vertex>
    psE_pos=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
  `);
  let declarations=varying+aerial;
  if(opts.lodFade){
    declarations+='uniform float psE_fade;\n';
    frag=frag.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float psE_mask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(psE_fade>=0.?psE_mask>psE_fade:psE_mask<1.+psE_fade)discard;
    `)
  }
  if(wet){
    declarations+=waterGLSL(g,shader.uniforms)+moisture;
    frag=frag.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+wetBody(opts.puddles)+'\n'+(g.env?.wetVerticalGLSL??''))
  }
  if(lit){
    Object.assign(shader.uniforms,lights.uniforms);declarations+=lights.glsl;
    let lighting=ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,','if ( directLight.visible ) RE_Direct( directLight,');
    if(u.uCloudShadow&&u.uCloudShadowTransform){
      Object.assign(shader.uniforms,{psE_cloud:u.uCloudShadow,psE_cloudUV:u.uCloudShadowTransform});
      declarations+='uniform sampler2D psE_cloud;uniform vec4 psE_cloudUV;\n';
      lighting=lighting.replace('getSunLightInfo( sunLight, directLight );',
        'getSunLightInfo( sunLight, directLight ); directLight.color*=texture2D(psE_cloud,psE_pos.xz*psE_cloudUV.xy+psE_cloudUV.zw).r;')
    }
    frag=frag.replace('#include <lights_fragment_begin>',lighting+`
      vec3 psE_glints;
      #ifdef STANDARD
        vec3 psE_extra=psLocalLighting(psE_pos,normal*mat3(viewMatrix),roughnessFactor,psE_glints);
        reflectedLight.directSpecular+=psE_glints;
      #else
        vec3 psE_extra=psLightIrradiance(psE_pos,normal*mat3(viewMatrix));
      #endif
      reflectedLight.directDiffuse+=psE_extra*diffuseColor.rgb*0.31831
      #ifdef STANDARD
       *(1.-metalnessFactor)
      #endif
      ;
    `)
  }
  frag=frag.replace('#include <opaque_fragment>',`
    outgoingLight=psE_air(outgoingLight,psE_pos);
    #include <opaque_fragment>
  `).replace('#include <fog_fragment>','');
  shader.vertexShader=vert;shader.fragmentShader=declarations+'\n'+frag
}
// Complementary near and far LOD tests must address the same sample. Rotate
// the shared ordered pattern through sixteen phases only when temporal AA runs.
// This also covers custom billboard shaders that omit Three's lighting chunks.
const screenHash='fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))';
function phaseCoverage(shader,phase){
  const frag=shader.fragmentShader;
  if(!phase||!frag.includes(screenHash)||frag.includes('uniform float psE_phase'))return;
  shader.uniforms.psE_phase=phase;
  shader.fragmentShader='uniform float psE_phase;\n'+frag.replaceAll(screenHash,
    'fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+psE_phase)')
}
export function materialTools(game,lights){
  const prepared=new WeakMap();
  let dormant=new Set();
  function prepareMaterial(m,opts={}){
    if(!m||prepared.has(m))return m;
    // Plain props may exist as materials until the first NPC animation spawns
    // their mesh. Keep them only during boot, then discard this strong set.
    if(dormant&&m.isMeshStandardMaterial&&!m.vertexColors&&!opts.onBeforeCompile)dormant.add(m);
    const old=m.onBeforeCompile,key=m.customProgramCacheKey();
    const fade=typeof opts.lodFade==='object'&&opts.lodFade?opts.lodFade:{value:1};
    prepared.set(m,fade);
    m.onBeforeCompile=function(shader,r){
      old.call(this,shader,r);opts.onBeforeCompile?.call(this,shader,r);
      inject(shader,this,opts,game,lights,fade);
      phaseCoverage(shader,game.uniforms.uDitherPhase)
    };
    const keyPart=[key,opts.key??opts.onBeforeCompile?.toString()??'',opts.wetness!==false,!!opts.puddles,!!opts.lodFade].join('|');
    m.customProgramCacheKey=()=>keyPart;
    m.needsUpdate=true;
    return m
  }
  function prepareObject(object){
    object.traverse(child=>{
      if(!child.isMesh)return;
      const materials=[].concat(child.material);
      const mode=child.userData.shadow??object.userData.shadow??(materials[0]?.transparent?'receive':'both');
      child.castShadow=mode==='cast'||mode==='both';child.receiveShadow=mode==='receive'||mode==='both';
      for(const m of materials)prepareMaterial(m)
    });
    return object
  }
  function takeDormant(){
    const candidates=dormant;dormant=null;
    return candidates||new Set()
  }
  return {prepareMaterial,prepareObject,fadeFor:m=>prepared.get(m),takeDormant}
}
