import * as T from 'three';
import {fields} from './fields.js';
import {surfaces} from './catalog.js';

const vertexShader = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 tex;
void main(){tex=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}`;
// One tile of random vectors reused by periodic value noise and Worley. This
// keeps the compiler from inlining hundreds of copies of the hash into fields.
const seeds = /* glsl */ `
precision highp float;
precision highp int;
uniform uint salt;
out vec4 result;
void main(){
  uvec3 v=uvec3(uvec2(gl_FragCoord.xy),salt);
  v=v*1664525u+1013904223u;
  v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y;
  v^=v>>16u;
  v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y;
  result=vec4(vec3(v>>8u)/16777216.,1.);
}`;
const normals = /* glsl */ `
precision highp float;
uniform sampler2D relief;
uniform float gain;
out vec4 result;
float h(ivec2 q){
  ivec2 size=textureSize(relief,0);
  return texelFetch(relief,(ivec2(gl_FragCoord.xy)+q+size)%size,0).a;
}
void main(){
  float a=h(ivec2(-1,1)), b=h(ivec2(0,1)), c=h(ivec2(1,1));
  float d=h(ivec2(-1,0)),                 f=h(ivec2(1,0));
  float g=h(ivec2(-1,-1)),i=h(ivec2(0,-1)),j=h(ivec2(1,-1));
  vec2 slope=vec2(a+2.*d+g-c-2.*f-j,g+2.*i+j-a-2.*b-c);
  result=vec4(.5+.5*normalize(vec3(slope*gain,1.)),1.);
}`;

// Shared, tightly tiled microstructure. RG is slope, B roughness, A relief.
// Each layer covers ~45 cm. Keep the large maps as separate sampler2D
// attachments because the engine, vehicles and nature all bind them directly.
const microShader=/* glsl */ `
precision highp float;
in vec2 tex;
uniform sampler2D relief,slopes;
out vec4 detail;
void main(){
  vec4 orm=textureLod(relief,tex,0.);
  detail=vec4(textureLod(slopes,tex,0.).rg,orm.g,orm.a);
}`;
const fullRes=new Set([0,1,2,3,5,6,8,9,12,15,20,21,23,24,25,28,30,33,34,37]);
const microSources=[0,1,5,10,9,20];
const reliefGain = [
  .72,.59,.82,.88,.57,.76,.77,.65,.8,1.02,.58,.46,.87,2.54,.61,4.9,
  .83,.82,.28,1.28,.54,.95,.73,1.33,1.39,.82,.54,.36,.55,.37,.66,.86,
  .74,1.55,1.36,.96,.69,1.04
];
export function mipBytes(w,h=w) {
  // RGBA8, including the 1x1 level.
  let bytes=0;
  while(true){
    bytes+=w*h*4;
    if(w===1&&h===1)return bytes;
    w=Math.max(1,w>>1);h=Math.max(1,h>>1);
  }
}
export async function bake(game,reuse=null) {
  const r=game.renderer, quality=reuse?.quality??game.render.quality;
  const programs={vertexShader,glslVersion:T.GLSL3,depthWrite:false,depthTest:false,toneMapped:false};
  const rand=game.rng('materials:bake');
  const grain=new T.WebGLRenderTarget(1024,1024,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false});
  const seed=new T.RawShaderMaterial({...programs,fragmentShader:seeds,uniforms:{salt:{value:Math.floor(rand()*4294967296)}}});
  // Small shaders compile much faster in ANGLE than a single branch tree.
  // Keep families in sync with the six branches in fields.js.
  const recipes=[
    [0,1,2,32],
    [3,4,5,6,7,8,14,16,17],
    [9,10,11,12,13,15,18,19],
    [20,21,22,23,24,25],
    [26,27,28,29,30,33],
    [31,34,35,36,37]
  ];
  const batches=recipes.map((ids,i)=>new T.RawShaderMaterial({...programs,fragmentShader:fields,
    defines:{FAMILY:i},uniforms:{kind:{value:ids[0]},grain:{value:grain.texture}}}));
  const normal=new T.RawShaderMaterial({...programs,fragmentShader:normals,uniforms:{relief:{value:null},gain:{value:1}}});
  const micro=new T.RawShaderMaterial({...programs,fragmentShader:microShader,uniforms:{relief:{value:null},slopes:{value:null}}});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),seed);
  quad.frustumCulled=false;
  const camera=new T.Camera();
  const opts={minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
    wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,generateMipmaps:true,
    anisotropy:Math.min(quality==='low'?2:8,r.capabilities.getMaxAnisotropy()),depthBuffer:false};
  const preview=new T.Scene();
  for(const material of [seed,normal,micro,...batches]) preview.add(new T.Mesh(quad.geometry,material));
  await r.compileAsync(preview,camera);
  const initial=r.getRenderTarget();
  try {
    quad.material=seed;
    r.setRenderTarget(grain);r.render(quad,camera);
  } finally {
    r.setRenderTarget(initial);
  }
  let bytes=0;
  const targets=[],sets=[],names=new Map();
  const families=recipes.flat();
  const detailSize=quality==='low'?128:256;
  const detail=reuse?.detail??new T.WebGLArrayRenderTarget(detailSize,detailSize,microSources.length,opts);
  detail.texture.name='PS shared surface relief';
  detail.texture.generateMipmaps=true;
  detail.texture.wrapS=detail.texture.wrapT=T.RepeatWrapping;
  detail.texture.minFilter=opts.minFilter;
  detail.texture.anisotropy=opts.anisotropy;
  bytes+=mipBytes(detailSize)*microSources.length;
  let last=performance.now();
  for(const id of families) {
    // Reserve full resolution for exposed aggregate, lettering, leaves,
    // timber and patterns with hard boundaries. Halve broad finishes.
    const base=quality==='low'?512:quality==='medium'?768:1024;
    const size=fullRes.has(id)?base:base>>1;
    const data=reuse?.targets[targets.length]??new T.WebGLRenderTarget(size,size,{...opts,count:2});
    // Three r187 unpacks RG8 tangent XY. Preserve full XYZ for external paint samplers.
    const packed=id!==28;
    const norm=reuse?.targets[targets.length+1]??new T.WebGLRenderTarget(size,size,{...opts,format:packed?T.RGFormat:T.RGBAFormat});
    const [map,ormMap]=data.textures,normalMap=norm.texture;
    map.colorSpace=T.SRGBColorSpace;
    map.name='PS pigment '+id; normalMap.name='PS slope '+id; ormMap.name='PS finish '+id;
    targets.push(data,norm);
    bytes+=mipBytes(size)*(packed?2.5:3);
    const saved=r.getRenderTarget();
    try {
      const field=batches[recipes.findIndex(ids=>ids.includes(id))];
      field.uniforms.kind.value=id;
      quad.material=field;
      r.setRenderTarget(data);r.render(quad,camera);
      normal.uniforms.relief.value=ormMap;
      normal.uniforms.gain.value=reliefGain[id]*(size/1024);
      quad.material=normal;
      r.setRenderTarget(norm);r.render(quad,camera);
      const layer=microSources.indexOf(id);
      if(layer!==-1){
        micro.uniforms.relief.value=ormMap;micro.uniforms.slopes.value=normalMap;
        quad.material=micro;
        r.setRenderTarget(detail,layer);r.render(quad,camera);
      }
    } finally {
      r.setRenderTarget(saved);
    }
    sets[id]={map,normalMap,ormMap};
    const count=targets.length/2;
    if(performance.now()-last>24||count%8===0){
      if(!reuse)game.loading.progress('materials',count/families.length*.87,'Baking surfaces '+count+'/'+families.length);
      await game.yieldFrame();
      last=performance.now();
    }
  }
  micro.dispose();seed.dispose();grain.dispose();normal.dispose();quad.geometry.dispose();
  for(const batch of batches)batch.dispose();
  if(reuse)return;
  for(const [name,s] of Object.entries(surfaces))names.set(name,{...sets[s.id],scale:s.scale});
  // Three recreates GL storage after a lost context, but a procedurally
  // rendered texture has no CPU pixels to upload. Keep object identities
  // so bound textures, uniforms, and the quality at bake time all survive.
  return {names,bytes,detail:detail.texture,count:families.length,
    restore:()=>bake(game,{quality,targets,detail}),
    dispose(){detail.dispose();for(const t of targets)t.dispose();}
  };
}