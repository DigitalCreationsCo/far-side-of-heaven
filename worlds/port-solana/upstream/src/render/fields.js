import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

const linearDepth=`
float psDepth(float d,vec2 clipPlanes){
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return clipPlanes.x*clipPlanes.y/(clipPlanes.x+d*(clipPlanes.y-clipPlanes.x));
  #else
    return clipPlanes.x*clipPlanes.y/(clipPlanes.y-d*(clipPlanes.y-clipPlanes.x));
  #endif
}`;

export function createHolography(g){
  const r=g.renderer;
  const backing=new T.WebGLRenderTarget(1,1,{format:T.RedFormat,depthTexture:new T.DepthTexture(1,1,T.FloatType)});
  backing.texture.name='Holography depth backing';
  const clip={value:new T.Vector2()},source={value:backing.depthTexture};
  let stamp=-1;
  const registered=new WeakSet();
  // Preserve Three's group and back-to-front order, with explicit ordering
  // for emissive shells that must sit either side of a transparent enclosure.
  const order=e=>e.renderOrder+(e.material.userData.psHolo?.order||0);
  r.setTransparentSort((a,b)=>a.groupOrder-b.groupOrder||order(a)-order(b)||b.z-a.z||a.id-b.id);
  function copyDepth(material){
    if(!registered.has(material)||stamp===window.__STATS__.frames)return;
    const frame=r.getRenderTarget();
    if(frame?.depthTexture!==g.render.composer.rawDepth)return;
    stamp=window.__STATS__.frames;
    clip.value.set(g.camera.near,g.camera.far);
    // First transparent emitter, after opaque geometry. WebGL forbids reading
    // from the bound depth attachment, even with depth writes disabled.
    backing.setSize(frame.width,frame.height);r.initRenderTarget(backing);
    r.copyTextureToTexture(frame.depthTexture,backing.depthTexture);
    r.setRenderTarget(frame)
  }
  function holo(m,{intensity=1,softness=.4,haze=1,rim=.55,order=0}={}){
    if(registered.has(m))return m;
    registered.add(m);
    const old=m.onBeforeCompile,key=m.customProgramCacheKey();
    const control={value:new T.Vector4(intensity,Math.max(softness,.001),haze,rim)};
    m.transparent=true;m.depthWrite=false;m.depthTest=true;m.blending=T.AdditiveBlending;
    m.forceSinglePass=true;m.side=T.DoubleSide;m.premultipliedAlpha=false;
    m.userData.psHolo={order,control};
    m.customProgramCacheKey=()=>key+'-volume1';
    m.onBeforeCompile=function(shader,renderer){
      old.call(this,shader,renderer);
      Object.assign(shader.uniforms,{psH_depth:source,psH_lens:clip,psH_opts:control,
        psH_clock:g.uniforms.uTime,psH_density:g.uniforms.uFogDensity,
        uMeridianPulse:g.uniforms.uMeridianPulse,uMeridianAttention:g.uniforms.uMeridianAttention});
      const header='varying vec3 psH_normal; varying vec3 psH_local;\n';
      function append(code,body){
        const i=code.lastIndexOf('}');
        return code.slice(0,i)+'\n'+body+'\n'+code.slice(i)
      }
      shader.vertexShader=header+append(shader.vertexShader,`
        vec3 psH_n=normal;
        #ifdef USE_INSTANCING
          psH_n=mat3(instanceMatrix)*psH_n;
        #endif
        psH_normal=normalMatrix*psH_n;
        psH_local=position;
      `);
      shader.fragmentShader=header+linearDepth+`
        uniform sampler2D psH_depth;
        uniform vec2 psH_lens;
        uniform vec4 psH_opts;
        uniform float psH_clock,psH_density;
      `+append(shader.fragmentShader,`
        float psH_z=1./gl_FragCoord.w;
        float psH_gap=psDepth(texelFetch(psH_depth,ivec2(gl_FragCoord.xy),0).x,psH_lens)-psH_z;
        float psH_veil=exp(-psH_z*psH_density*psH_opts.z);
        float psH_edge=1.-abs(normalize(psH_normal+vec3(.00001)).z);
        float psH_line=psH_local.y*91.-psH_clock*1.9;
        float psH_band=.94+.06*cos(psH_line)*exp(-.22*fwidth(psH_line));
        gl_FragColor.rgb*=psH_opts.x*psH_veil*psH_band*(.34+psH_opts.w*psH_edge*psH_edge);
        gl_FragColor.a*=smoothstep(0.,psH_opts.y,psH_gap);
      `)
    };
    m.needsUpdate=true;
    return m
  }
  return {holo,copyDepth}
}

const assign=(v,x)=>x?.isVector3?v.copy(x):v.fromArray(x);
const capacity=512;
export function createHeat(g){
  const r=g.renderer,permanent=new Set();
  const origins=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  const jets=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1));
  geo.setAttribute('startR',origins);geo.setAttribute('jet',jets);
  const field=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false});
  const result=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const u={sceneZ:{value:null},lens:{value:new T.Vector2()},clock:g.uniforms.uTime,
    source:{value:null},offsetMap:{value:field.texture}};
  const volume=new T.Mesh(geo,new T.ShaderMaterial({
    name:'Convection field',uniforms:u,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,depthTest:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 startR,jet;
      varying vec2 q;
      varying float strength,seed;
      void main(){
        vec3 a=(viewMatrix*vec4(startR.xyz,1.)).xyz;
        vec3 v=mat3(viewMatrix)*jet.xyz;
        vec2 axis=normalize(v.xy+vec2(.0001));
        q=uv;
        vec3 p=a+v*uv.y;
        p.xy+=startR.w*(vec2(axis.y,-axis.x)*(uv.x*2.-1.)*(1.+uv.y*.72)+axis*(uv.y-.5)*.36);
        // Scale by angular width. At 10 m a small lift nozzle must not
        // bend an entire street as much as a 4 m industrial exhaust.
        float projected=startR.w*projectionMatrix[1][1]/max(.5,-p.z);
        strength=jet.w*smoothstep(.001,.012,projected)*min(1.,projected*5.6);
        seed=dot(startR.xyz,vec3(.231,.03,.37));
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:linearDepth+`
      uniform sampler2D sceneZ;uniform vec2 lens;uniform float clock;
      varying vec2 q;varying float strength,seed;
      void main(){
        float z=psDepth(texture2D(sceneZ,gl_FragCoord.xy*2./vec2(textureSize(sceneZ,0))).r,lens);
        float mask=smoothstep(0.,.3,z-1./gl_FragCoord.w);
        float x=q.x*2.-1.,t=q.y*15.-clock*9.+seed;
        float body=(1.-smoothstep(.08,1.,abs(x)))*smoothstep(0.,.08,q.y)*(1.-smoothstep(.03,1.,q.y));
        vec2 air=vec2(sin(t+x*5.)+.43*sin(t*2.2-x*7.),cos(x*11.+t*.73)+.28*sin(2.83*t));
        gl_FragColor=vec4(air*body*mask*strength*vec2(.0033,.0028),0.,1.);
      }`
  }));
  volume.frustumCulled=false;volume.name='Thermal volumes';
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    name:'Air refraction',depthTest:false,depthWrite:false,uniforms:u,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D source,offsetMap;varying vec2 st;
      void main(){
        vec2 v=texture2D(offsetMap,st).rg;
        // A smooth cap prevents overlapping nozzles from summing into
        // a moving lens. Keep an equal angular limit on both axes.
        vec2 limit=vec2(.0036,.0064);
        v*=inversesqrt(1.+dot(v/limit,v/limit));
        gl_FragColor=texture2D(source,st+v);
      }`
  }));
  let n=0;
  const p=new T.Vector3(),d=new T.Vector3();
  function emit({position,direction=[0,1,0],radius=1,length=3,strength=1,active=true}){
    if(!active||n>=capacity||!strength||!position)return;
    assign(p,position);assign(d,direction).normalize().multiplyScalar(length);
    if(p.distanceToSquared(g.camera.position)>(radius*420+40)**2)return;
    origins.setXYZW(n,p.x,p.y,p.z,radius);jets.setXYZW(n,d.x,d.y,d.z,strength);n++
  }
  function add(opts={}){
    const item={active:true,radius:1,length:3,strength:1,...opts,
      position:assign(new T.Vector3(),opts.position||[0,0,0]),
      direction:assign(new T.Vector3(),opts.direction||[0,1,0]),remove:()=>permanent.delete(item)};
    permanent.add(item);return item
  }
  function render(input,depth){
    for(const e of permanent)emit(e);
    geo.instanceCount=n;n=0;
    if(!geo.instanceCount||g.params.heat==='0')return input;
    for(const a of [origins,jets]){
      a.clearUpdateRanges();a.addUpdateRange(0,geo.instanceCount*4);a.needsUpdate=true
    }
    field.setSize(Math.ceil(input.width*.5),Math.ceil(input.height*.5));
    result.setSize(input.width,input.height);
    u.sceneZ.value=depth;u.source.value=input.texture;u.lens.value.set(g.camera.near,g.camera.far);
    const auto=r.autoClear;
    r.setRenderTarget(field);r.autoClear=false;
    r.getContext().clearBufferfv(r.getContext().COLOR,0,zero);
    try{r.render(volume,g.camera)}finally{r.autoClear=auto}
    r.setRenderTarget(result);quad.render(r);
    return result
  }
  const zero=new Float32Array(4);
  return {emit,add,render,get count(){return geo.instanceCount}}
}
