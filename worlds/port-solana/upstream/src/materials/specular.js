// Three uses the non-perturbed normal for its geometry term. Include the
// final shading normal too (relief, wet ripple, fin bevel or clearcoat).
// Perceptual roughness r has GGX alpha = r². Add variance to alpha²,
// bounding the kernel to preserve separate lobes either side of a crease.
export const filtering=/* glsl */ `
#ifndef PS_SPEC_SWITCH
#define PS_SPEC_SWITCH
uniform float psSpecFilter;
#endif
float psFilteredRoughness(float r,vec3 N,float pixelMetres){
  vec3 dx=dFdx(N),dy=dFdy(N);
  float variance=.236*(dot(dx,dx)+dot(dy,dy));
  // A flat extruded member has zero intra-triangle derivatives. Fade
  // subpixel glints when a pixel covers the 5–35 cm pressure caps.
  float cap=smoothstep(.045,.35,pixelMetres);
  float alpha=r*r;
  float filtered=sqrt(sqrt(min(1.,alpha*alpha+min(.0324,variance+.0082*cap*cap))));
  return mix(r,filtered,psSpecFilter);
}
`;
const hook='#include <lights_physical_fragment>';
const filtered=/* glsl */ `
  float psPixelMetres=min(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
  roughnessFactor=psFilteredRoughness(roughnessFactor,normal,psPixelMetres);
  #include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoatRoughness=psFilteredRoughness(material.clearcoatRoughness,clearcoatNormal,psPixelMetres);
  #endif
`;
export function specularAA(game){
  const uniforms={psSpecFilter:{value:1}};
  const applied={};
  function apply(shader,scope){
    let frag=shader.fragmentShader;
    if(!frag.includes(hook)||frag.includes('float psPixelMetres='))return;
    // An engine integration may call this for all prepared materials.
    // Opt in only surfaces with a matching shading convention.
    scope??=frag.includes('archKind')?'architecture':frag.includes('vhPaint')?'fleet':
      frag.includes('poolChop')?'basin':null;
    if(!scope)return;
    Object.assign(shader.uniforms,uniforms);
    if(scope==='architecture'){
      // At 30 cm, adjacent pixels on a 1 km world-space facade can be
      // separated by only a few FP32 steps. Differentiate in view space
      // and rotate the unquantised face normal back into world space.
      frag=frag.replaceAll('cross(dFdx(archPos),dFdy(archPos))',
        '(cross(dFdx(vViewPosition),dFdy(vViewPosition))*mat3(viewMatrix))');
    }
    const ledges=scope==='architecture'&&frag.includes('void psLedge(')&&frag.includes('int ak=int(archKind');
    const applyFinish=ledges?`
      if(ak==37||ak==39||ak==44)
        psLedge(archPos,normal*mat3(viewMatrix),psPixelMetres,diffuseColor.rgb,roughnessFactor);
    `:'';
    const body=filtered.replace('roughnessFactor=psFilteredRoughness',applyFinish+'roughnessFactor=psFilteredRoughness');
    shader.fragmentShader=filtering+frag.replace(hook,body);
    applied[scope]=(applied[scope]??0)+1;
  }
  // The basin and fleet expose a prepared Three material but do not
  // call apply() yet. Bind their shared materials once as the owner group
  // joins the scene, before renderer prewarm. No per-frame scene walks.
  const bound=new WeakSet(),watching=[];
  function bind(m,scope){
    if(!m?.isMeshStandardMaterial||bound.has(m))return;
    bound.add(m);
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      apply(shader,scope);
    };
    m.customProgramCacheKey=()=>key+'|ps-filter';
  }
  function watch(parent,callback){
    parent.addEventListener('childadded',callback);
    watching.push(()=>parent.removeEventListener('childadded',callback));
  }
  function district({child}){
    if(child.name==='Traffic'){
      watch(child,({child:mesh})=>{
        const m=mesh.material;
        if(m?.name==='Pearlescent airframe'||m?.name==='Laminated flight glazing')bind(m,'fleet');
      });
    }else if(child===game.city?.group){
      watch(child,({child:batch})=>{
        batch.traverse(mesh=>{
          if(mesh.material?.name==='Meridian · basin')bind(mesh.material,'basin');
        });
      });
    }
  }
  function detach(){while(watching.length)watching.pop()();}
  if(game?.scene){
    watch(game.scene,district);
    game.events.on('ready',detach);
  }
  return {uniforms,apply,glsl:filtering,applied,detach,
    get enabled(){return !!uniforms.psSpecFilter.value;},
    set enabled(value){uniforms.psSpecFilter.value=value?1:0;}};
}
