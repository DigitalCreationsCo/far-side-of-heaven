import * as T from 'three';
import {objectMotion} from './motion.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import * as GLSL from './post-shaders.js';
import {exposure} from './reel.js';
import {createMeter} from './meter.js';
import {createUploads,serviceLayout} from './warm.js';
import {waterGLSL} from './materials.js';

function target(name,depth=false,ao=false){
  const rt=new T.WebGLRenderTarget(1,1,{
    depthBuffer:depth,depthTexture:depth?new T.DepthTexture(1,1,T.FloatType):null,
    type:T.HalfFloatType,format:ao?T.RGFormat:T.RGBAFormat,
    minFilter:ao?T.NearestFilter:T.LinearFilter,magFilter:ao?T.NearestFilter:T.LinearFilter
  });
  rt.texture.name='Coast · '+name;return rt
}
function gradeLUT(){
  const data=new Uint8Array(32**3*4);
  for(let i=0;i<data.length/4;i++){
    const r=(i&31)/31,g=(i>>5&31)/31,b=(i>>10)/31;
    const y=r*.2126+g*.7152+b*.0722;
    const highlights=y*y*(1-y),shadows=y*(1-y)*(1-y);
    const value=x=>Math.round(255*T.MathUtils.clamp(x,0,1));
    data.set([value(r+.072*highlights-.026*shadows),value(g+.03*shadows+.009*highlights),
      value(b+.066*shadows-.052*highlights),255],i*4)
  }
  const t=new T.Data3DTexture(data,32,32,32);
  t.name='Coastal print';t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t
}
function halton(i,b){let f=1,val=0;while(i>0){f/=b;val+=f*(i%b);i=Math.floor(i/b)}return val}
const jitter=Array.from({length:16},(_,i)=>[halton(i+1,2)-.5,halton(i+1,3)-.5]);
export function createComposer(g,api,updateScene){
  const {scene,renderer:r,camera:c,params}=g;
  const meter=api.meter=createMeter(g),uploads=api.uploads=createUploads(g);
  const frame=target('HDR',true),ao=target('obscurance',false,true);
  const reverse=r.capabilities.reversedDepthBuffer;
  const legacyDepth=new T.WebGLRenderTarget(1,1,{format:T.RedFormat,type:T.FloatType,depthBuffer:false,
    magFilter:T.NearestFilter,minFilter:T.NearestFilter});
  const accum=[target('odd'),target('even')],filtered=target('SMAA');
  const down=Array.from({length:6},(_,i)=>target('down'+i)),up=down.slice(1).map((_,i)=>target('up'+i));
  const quad=new FullScreenQuad(),previousVP=new T.Matrix4(),currentVP=new T.Matrix4(),cleanProjection=new T.Matrix4();
  let smaa,w=1,h=1,index=0,ready=false,elapsed=0,pressure=0,headroom=0,manual=false;
  const passes=new Set();
  const u=Object.fromEntries(Object.entries({
    wetHalf:down[0].texture,wetQuarter:down[1].texture,wetEighth:down[2].texture,
    viewToWorld:new T.Matrix3(),eye:c.position,wet:0,pools:0,seconds:0,
    pixel:new T.Vector2(),lens:new T.Vector2(),frustum:new T.Vector2(),stepUV:new T.Vector2(),
    source:null,depthTex:frame.depthTexture,aoTex:ao.texture,history:null,reprojection:new T.Matrix4(),phase:0,
    temporal:true,valid:false,useAO:true,bloomTex:up[0].texture,fine:null,
    grade:gradeLUT(),strength:Number(params.grade??.72),halation:Number(params.bloom??.063),
    photo:false,blur:0,sharpen:.2
  }).map(([k,value])=>[k,{value}]));
  const motion=api.motion=objectMotion(g,u);
  function material(code,display=false){
    return new T.ShaderMaterial({uniforms:u,vertexShader:GLSL.vertex,fragmentShader:GLSL.common+code,
      toneMapped:display,depthTest:false,depthWrite:false,blending:T.NoBlending})
  }
  const reflection=material(waterGLSL(g,u)+GLSL.reflections),obscurance=material(GLSL.occlusion),resolve=material(GLSL.resolve),shrink=material(GLSL.downsample),
    grow=material(GLSL.upsample),output=material(GLSL.finish,true);
  // No extra render target or program in interactive gameplay.
  const reel=api.reel={enabled:params.reel==='1',shutter:.44,focus:0,aperture:0};
  let film,negative,poolProbe,needLayouts=true;
  g.events.on('render:restored',()=>{needLayouts=true});
  const convertDepth=material('void main(){gl_FragColor=vec4(1.-texture2D(depthTex,st).r);}');
  function draw(shader,dest,input){
    u.source.value=input.texture;
    u.stepUV.value.set(1/input.width,1/input.height);
    quad.material=shader;r.setRenderTarget(dest);quad.render(r)
  }
  function adapt(dt){
    if(manual||params.drs==='0'||params.scale||window.__STATS__.frames<80)return;
    const {gpuMs,frameMs}=window.__STATS__;
    const ms=Math.max(frameMs,gpuMs||0);
    elapsed+=dt;
    pressure=ms>16.5?pressure+dt:Math.max(0,pressure-dt*.5);
    headroom=ms<12.5?headroom+dt:0;
    if(elapsed<1)return;
    const scale=api.scale;
    if((pressure>.6&&scale>.7)||(headroom>2&&scale<1)){
      api.setScale(scale+(pressure>.6?-.075:.05),true);
      pressure=headroom=elapsed=0
    }
  }
  const composer={
    uniforms:u,get depthTexture(){return reverse?legacyDepth.texture:frame.depthTexture},
    get rawDepth(){return frame.depthTexture},
    addPass(fn){passes.add(fn);return ()=>passes.delete(fn)},
    setManual(flag){manual=flag},
    reset(){ready=false},
    async prewarm(){
      // Env loads after composer construction. Resolve the same world-space
      // rain curtain as the opaque and vertical material shaders.
      const water=GLSL.common+waterGLSL(g,u)+GLSL.reflections;
      if(reflection.fragmentShader!==water){
        reflection.fragmentShader=water;
        reflection.needsUpdate=true
      }
      const response=g.env?.camera;
      if(response?.glsl&&response.uniforms&&!output.fragmentShader.includes('#define PS_CAMERA')){
        Object.assign(u,response.uniforms);
        output.fragmentShader=response.glsl+'\n'+output.fragmentShader;
        output.needsUpdate=true
      }
      const candidates=api.takeDormant();
      // Buildings bind nature's water at their first lateUpdate. At boot
      // their tiles still point at a temporary material. Prime the shader
      // used on the first distant rooftop or the flyover links it in flight.
      if(g.buildings&&g.nature?.waterMaterial){
        const pool=g.nature.waterMaterial('pool');
        candidates.add(pool);
        if(params.compile!=='0'&&params.poolPrime!=='0'){
          // compileAsync runs before the owners' first lateUpdate, which
          // replaces the construction material. Exercise the real water
          // permutation once with final lights, atlas and HDR target. A
          // zero draw range still enters setProgram without emitting pixels.
          const geometry=new T.PlaneGeometry(1,1);
          geometry.setDrawRange(0,0);
          poolProbe=new T.Mesh(geometry,pool);
          poolProbe.frustumCulled=false;poolProbe.receiveShadow=true;
          poolProbe.name='Pool program warm-up'
        }
      }
      if(params.compile==='0')return;
      const last=r.getRenderTarget();
      try{
        r.setRenderTarget(frame);
        await uploads.prime(scene,c,candidates)
      }finally{r.setRenderTarget(last)}
    },
    setSize(width,height){
      w=width;h=height;ready=false;
      legacyDepth.setSize(w,h);
      frame.setSize(w,h);ao.setSize(Math.ceil(w/2),Math.ceil(h/2));
      accum.forEach(t=>t.setSize(w,h));filtered.setSize(w,h);
      smaa?.setSize(w,h);
      for(let i=0;i<down.length;i++){
        const a=Math.max(1,w>>(i+1)),b=Math.max(1,h>>(i+1));
        down[i].setSize(a,b);up[i]?.setSize(a,b)
      }
      u.pixel.value.set(1/w,1/h)
    },
    render(dt){
      adapt(dt);
      meter.guard();uploads.flush();
      api.swarms.update(dt);
      updateScene();
      const high=api.quality==='high'||api.quality==='ultra';
      const temporal=high&&params.taa!=='0';
      const useAO=api.quality!=='low'&&params.ao!=='0';
      // Pair the same threshold across overlapping LOD levels, without
      // freezing their coverage into the screen as a permanent stipple.
      g.uniforms.uDitherPhase.value=temporal&&params.coverage!=='0'?((index*7)&15)/16:0;
      const taps=jitter[index%jitter.length];
      const projection=c.projectionMatrix,pe=projection.elements;
      cleanProjection.copy(projection);
      if(temporal){
        pe[8]+=2*taps[0]/w;pe[9]+=2*taps[1]/h;
        c.projectionMatrixInverse.copy(projection).invert()
      }
      // Jitter only samples, never the presentation grid. Reproject between
      // stable pixel centres to avoid re-blurring history on static shots.
      currentVP.multiplyMatrices(cleanProjection,c.matrixWorldInverse);
      motion.update(currentVP,previousVP,ready&&temporal);
      u.reprojection.value.copy(currentVP).invert().premultiply(previousVP);
      u.lens.value.set(c.near,c.far);u.frustum.value.set(1/pe[0],1/pe[5]);
      u.phase.value=index%16;u.valid.value=ready;u.temporal.value=temporal;u.useAO.value=useAO;
      g.profiler.begin('scene');
      if(poolProbe)scene.add(poolProbe);
      const layout=needLayouts&&params.compile!=='0'&&params.skinPrime!=='0'?serviceLayout(g):null;
      if(layout)scene.add(layout);
      needLayouts=false;
      r.setRenderTarget(frame);
      try{r.render(scene,c)}
      finally{
        if(layout){
          uploads.stats.serviceProgram=r.properties.get(layout.material).currentProgram?.id;
          scene.remove(layout);layout.geometry.dispose()
        }
      }
      if(poolProbe){
        uploads.stats.poolProgram=r.properties.get(poolProbe.material).currentProgram?.id;
        scene.remove(poolProbe);poolProbe.geometry.dispose();poolProbe=null
      }
      g.profiler.end('scene');g.profiler.begin('post');
      projection.copy(cleanProjection);c.projectionMatrixInverse.copy(projection).invert();
      if(useAO)draw(obscurance,ao,frame);
      u.history.value=accum[1-(index&1)].texture;
      let image=accum[index&1];
      const shared=g.uniforms;
      // Prime the reflection shader and its half-float target behind the loader.
      // A dry first frame still has zero reflection weight. Avoid a synchronous
      // first draw when the weather crosses the wetness threshold mid-drive.
      const reflected=high&&params.ssr!=='0'&&(index===0||shared.uWetness.value>.05||shared.uDistrictWet?.value.y>.05);
      if(reflected){
        u.viewToWorld.value.setFromMatrix4(c.matrixWorld);u.seconds.value=shared.uTime.value;
        u.wet.value=shared.uWetness.value;u.pools.value=shared.uPuddles.value;
        // Reuse bloom storage before the temporal and bloom passes.
        for(let i=0;i<3;i++)draw(shrink,down[i],i?down[i-1]:frame);
        draw(reflection,filtered,frame)
      }
      draw(resolve,image,reflected?filtered:frame);
      if(!temporal){
        if(!smaa){smaa=new SMAAPass();smaa.setSize(w,h)}
        smaa.render(r,filtered,image);image=filtered
      }
      image=api.heat.render(image,frame.depthTexture);
      // Preserve the original non-linear depth convention for third-party
      // post passes. Native depth and all internal math remain float reversed-Z.
      if(reverse&&passes.size)draw(convertDepth,legacyDepth,frame);
      for(const fn of passes){
        try{image=fn({renderer:r,input:image,depth:composer.depthTexture,rawDepth:frame.depthTexture,depthMode:api.depthMode,game:g,dt})||image}
        catch(e){passes.delete(fn);g.fail('post',e)}
      }
      if(ready&&reel.enabled&&(reel.shutter>0||reel.aperture>0&&reel.focus>0)){
        if(!film){
          Object.assign(u,{shutter:{value:0},aperture:{value:0},focusM:{value:0}});
          film=material(exposure);negative=target('Reel negative')
        }
        negative.setSize(w,h);
        u.shutter.value=T.MathUtils.clamp(reel.shutter,0,1);
        u.focusM.value=Math.max(0,reel.focus);u.aperture.value=T.MathUtils.clamp(reel.aperture,0,2);
        draw(film,negative,image);image=negative
      }
      const levels=high?6:4;
      for(let i=0;i<levels;i++)draw(shrink,down[i],i?down[i-1]:image);
      let wide=down[levels-1];
      for(let i=levels-2;i>=0;i--){
        u.fine.value=down[i].texture;draw(grow,up[i],wide);wide=up[i]
      }
      u.photo.value=g.debug.photo;
      u.blur.value=ready&&high&&!reel.enabled&&params.blur==='1'?T.MathUtils.smoothstep(g.player?.vehicle?.speed??0,16,47)*.48:0;
      u.sharpen.value=temporal?.21:.08;
      r.toneMappingExposure=g.uniforms.uExposure.value;
      draw(output,null,image);
      g.profiler.end('post');
      previousVP.copy(currentVP);index++;ready=true
    }
  };
  return composer
}
