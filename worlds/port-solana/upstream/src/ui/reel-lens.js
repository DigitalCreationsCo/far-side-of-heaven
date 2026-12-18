// Loaded only by tools/reel.mjs. Work on the engine's linear HDR target,
// before bloom, with its own depth convention and stable reprojection.
// The standalone RC provides the native HDR lens. Keep the optional
// renderer dependencies out of its self-contained Three.js module graph.

// Distant flock members normally cover about 1.2 screen pixels. That
// signal disappears after TAA, shutter integration and 4:2:0 encoding.
// Enlarge only that optical footprint in the recorder. Reuse the live
// simulation, density function and depth test for all twenty thousand.
function resolveFlock(g){
  const mesh=g.gameplay?.activities?.flock?.mesh;
  mesh?.traverse(obj=>{
    const mat=obj.material;
    if(!obj.isPoints||!obj.userData.psSwarm||!mat?.uniforms?.field||mat.userData.filmDensity)return;
    const shader=mat.vertexShader.replace(/gl_PointSize\s*=[^;]+;/,
      s=>s+'\n gl_PointSize = mix(gl_PointSize, clamp(gl_PointSize*2.6,3.1,4.5),field);');
    if(shader===mat.vertexShader)return;
    mat.vertexShader=shader;mat.userData.filmDensity=true;mat.needsUpdate=true;
  });
}

// Resolve camera bookmarks in the browser, where gameplay has installed
// the actual scene. Jobs can sit in the shared queue across a world update.
// Anchor the dolly to the live bay formation instead of a fixed world point.
export function liveComposition(g,cut){
  if(cut?.id!=='murmuration')return cut;
  const mark=g.debug.shots.get('core_murmuration');
  if(!mark?.pos||!mark?.target)return cut;
  const [x,y,z]=mark.pos,[a,b,c]=mark.target;
  return {...cut,hour:mark.time??cut.hour,lens:[
    [x+18,y+5,z-14,a-3,b+2,c+4],
    [x,y,z,a,b,c],
    [x-21,y-5,z+14,a+4,b-1,c-4]
  ]};
}

export async function reelLens(g){
  resolveFlock(g);
  const pipe=g.render.composer;
  if(g.render.reel?.shutter!==undefined)return g.render.reel;
  const T=g.THREE;
  const {FullScreenQuad}=await import('three/addons/postprocessing/Pass.js');
  const {common,vertex}=await import('../render/post-shaders.js');
  const lens={shutter:.44,focus:0,aperture:0};
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const {pixel,reprojection,lens:clip,phase}=pipe.uniforms;
  const uniforms={pixel,reprojection,lens:clip,phase,source:{value:null},depthTex:{value:null},
    shutter:{value:0},focusM:{value:0},iris:{value:0}};
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms,vertexShader:vertex,toneMapped:false,depthWrite:false,depthTest:false,
    fragmentShader:common+`
    uniform float shutter,focusM,iris;
    void main(){
      float raw=texture2D(depthTex,st).x,z=viewZ(raw);
      vec3 color=texture2D(source,st).rgb;
      vec2 v=(previous(st,raw).xy-st)*shutter;
      float px=length(v/pixel);
      v*=min(1.,32./max(.01,px));
      // Keep near silhouettes clean. The near field is sampled only inside
      // the corresponding depth plane. A constant pattern avoids grain crawl.
      float coc=focusM>0.?min(15.,abs(1.-focusM/max(.03,z))*iris*16.):0.;
      if(coc>.7){
        float weights=1.;
        float a=ign(gl_FragCoord.xy)*6.283185;
        vec2 d=vec2(cos(a),sin(a));
        for(int i=0;i<40;i++){
          float f=(float(i)+.5)/40.;
          vec2 uv=st+d*sqrt(f)*pixel*coc+v*(f-.5);
          float other=readZ(uv);
          float w=smoothstep(.65,.97,other/min(z,focusM*1.48));
          color+=textureLod(source,uv,0.).rgb*w;weights+=w;
          d=mat2(-.73737,.67549,-.67549,-.73737)*d;
        }
        color/=weights;
      }else if(px>.4){
        float weights=1.;
        for(int i=0;i<12;i++){
          vec2 uv=st+v*((float(i)+.5)/12.-.5);
          float w=smoothstep(.46,.91,readZ(uv)/max(.001,z));
          color+=textureLod(source,uv,0.).rgb*w;weights+=w;
        }
        color/=weights;
      }
      gl_FragColor=vec4(color,1.);
    }`
  }));
  pipe.addPass(({renderer,input,rawDepth})=>{
    if(!pipe.uniforms.valid.value||(!lens.shutter&&!lens.aperture))return input;
    target.setSize(input.width,input.height);
    uniforms.source.value=input.texture;uniforms.depthTex.value=rawDepth;
    uniforms.shutter.value=lens.shutter;uniforms.focusM.value=lens.focus;
    uniforms.iris.value=lens.aperture;
    renderer.setRenderTarget(target);quad.render(renderer);
    return target;
  });
  return lens;
}
