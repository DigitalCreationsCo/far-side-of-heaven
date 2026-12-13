import * as THREE from 'three';
import { createDaylight } from './daylight.js';
import { createVolume } from './volume.js';
import { createOcclusion } from './occlusion.js';
import { prepareCanopyGaps } from './gaps.js';
import { createLens } from './lens.js';
import { randomStream } from '../procedural.js';

function driftingFibres(scene,openLight) {
  const rand=randomStream(94571),a=[],phase=[];
  for(let i=0;i<74;i++){a.push((rand()-.5)*17,rand()*6.5,(rand()-.5)*21);phase.push(rand()*6.283);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));
  g.setAttribute('phase',new THREE.Float32BufferAttribute(phase,1));
  const uniforms={observer:{value:new THREE.Vector3()},clock:{value:0},heightPx:{value:650},openLight,
    shadowMatrix:{value:new THREE.Matrix4()},shadowTex:{value:null},hasShadow:{value:0}};
  const m=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,depthTest:true,
    vertexShader:`
      attribute float phase;
      uniform vec3 observer;uniform mat4 shadowMatrix;
      uniform float clock,heightPx;
      varying vec4 shadowUV;varying float strength;varying float sizeSeed;
      void main(){
        vec3 span=vec3(17.,6.5,21.);
        vec3 drift=vec3(clock*.085+sin(clock*.23+phase)*.33,sin(clock*.21+phase)*.28,cos(clock*.16+phase)*.32);
        vec3 p=observer+mod(position+drift-observer+span*.5,span)-span*.5;
        p.y+=.6;
        vec4 view=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        sizeSeed=.0014+.0027*fract(phase*7.141);
        gl_PointSize=clamp(sizeSeed*heightPx/max(.10,-view.z),.78,2.65);
        strength=smoothstep(.4,1.7,-view.z)*(1.-smoothstep(5.5,10.,-view.z));
        shadowUV=shadowMatrix*vec4(p,1.);
      }
    `,fragmentShader:`
      #include <packing>
      uniform sampler2D shadowTex;uniform float hasShadow;uniform vec3 openLight;
      varying vec4 shadowUV;varying float strength;varying float sizeSeed;
      void main(){
        float a=1.-smoothstep(.10,.50,length(gl_PointCoord-.5));
        vec3 p=shadowUV.xyz/shadowUV.w;
        float direct=0.;
        if(hasShadow>.5 && all(greaterThan(p,vec3(0.))) && all(lessThan(p,vec3(1.))))
          direct=step(p.z-.0005,unpackRGBAToDepth(texture2D(shadowTex,p.xy)));
        gl_FragColor=vec4(mix(vec3(.26,.29,.23),vec3(1.22,1.12,.83),direct)*openLight,a*strength*(.058+.29*direct));
      }
    `,
  });
  const points=new THREE.Points(g,m);points.frustumCulled=false;points.name='Airborne plant fibres';scene.add(points);
  return {uniforms,update(camera,t,sun){
    uniforms.clock.value=t;uniforms.observer.value.copy(camera.position);
    if(sun.shadow.map){uniforms.hasShadow.value=1;uniforms.shadowMatrix.value.copy(sun.shadow.matrix);uniforms.shadowTex.value=sun.shadow.map.texture;}
  }};
}

const vertex=`
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragment=`
  #include <common>
  #include <packing>
  varying vec2 vUv;
  uniform sampler2D beautyTex,depthTex,volumeTex,occlusionTex;
  uniform vec2 nearFar,volumeSize,aoSize;
  uniform float nightAmount;
  const vec3 observerLuma=vec3(.2126,.7152,.0722);
  float linearDepth(vec2 uv){
    return -perspectiveDepthToViewZ(texture2D(depthTex,uv).r,nearFar.x,nearFar.y);
  }
  // Bilateral interpolation uses the full-resolution depth buffer at each low-res texel center.
  // In-scattering in a distant gap therefore cannot glow over the leaf in front of it.
  vec4 gatherEffect(sampler2D effect,vec2 size,float d,vec4 fallback){
    vec2 location=vUv*size-.5,frac=fract(location),base=floor(location);
    float total=0.;vec4 accum=vec4(0.);
    for(int j=0;j<2;j++)for(int i=0;i<2;i++){
      vec2 ofs=vec2(float(i),float(j)),uv=(base+ofs+.5)/size;
      vec2 axis=mix(vec2(1.)-frac,frac,ofs);
      float delta=abs(linearDepth(uv)-d)/(.14+.079*d);
      float weight=axis.x*axis.y*max(.00002,exp(-delta));
      accum+=texture2D(effect,uv)*weight;total+=weight;
    }
    return mix(fallback,accum/max(.000001,total),smoothstep(.001,.055,total));
  }
  void main(){
    float depth=linearDepth(vUv);vec3 reflected=texture2D(beautyTex,vUv).rgb;
    vec4 aerial=gatherEffect(volumeTex,volumeSize,depth,vec4(0.,0.,0.,1.));
    float visibility=gatherEffect(occlusionTex,aoSize,depth,vec4(1.)).r;
    float lum=dot(reflected,observerLuma);
    reflected*=mix(1.,visibility,.74/(1.+lum*1.3));
    vec3 radiance=max(vec3(0.),reflected*aerial.a+aerial.rgb)*vec3(1.016,1.,1.009);
    float brightness=dot(radiance,observerLuma);
    float peak=max(radiance.r,max(radiance.g,radiance.b));
    float chroma=(peak-min(radiance.r,min(radiance.g,radiance.b)))/(.025+peak);
    // Preserve the color of sunlit mist and open up the low-light greens and
    // ochres that distinguish the shaded layers immediately around the trail.
    float separation=.10*smoothstep(.07,.34,chroma)*(1.-smoothstep(.36,1.12,brightness));
    float shadowChroma=nightAmount*(.25+.28*(1.-smoothstep(.01,.13,brightness)));
    radiance=max(vec3(0.),mix(vec3(brightness),radiance,1.+separation*(1.-nightAmount)-shadowChroma));
    radiance*=1.+.035*(1.-smoothstep(.035,.17,brightness));
    // The night exposure opens the toe of the response for dark-adapted
    // vision under the canopy. Moon and foam highlights retain their headroom.
    radiance*=1.+.210*nightAmount/(sqrt(.0022+brightness)*(1.+6.*brightness));
    radiance*=mix(vec3(1.),vec3(.82,.95,1.14),nightAmount*(1.-smoothstep(.36,1.,brightness)));
    // Reversible luminance compression keeps tiny sky gaps from spilling into
    // adjacent leaves during edge reconstruction. The lens restores scene light.
    gl_FragColor=vec4(radiance/(1.+dot(radiance,observerLuma)),1./depth);
  }
`;

export function createAtmosphere(renderer,scene,camera,forest,{economy=false,nightAmount={value:0}}={}) {
  const daylight=createDaylight(renderer,scene,camera,forest,economy,nightAmount);
  prepareCanopyGaps(scene,daylight.dayDirection);
  const volume=createVolume(renderer,camera,daylight,economy),occlusion=createOcclusion(renderer,camera,economy);
  const particles=driftingFibres(scene,daylight.openLight);
  const beauty=new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
    generateMipmaps:false,depthBuffer:true,stencilBuffer:false,
  });
  beauty.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  beauty.depthTexture.minFilter=beauty.depthTexture.magFilter=THREE.NearestFilter;
  const uniforms={beautyTex:{value:beauty.texture},depthTex:{value:beauty.depthTexture},nightAmount,
    nearFar:{value:new THREE.Vector2(camera.near,camera.far)},volumeSize:{value:new THREE.Vector2()},
    aoSize:{value:new THREE.Vector2()},volumeTex:{value:null},occlusionTex:{value:null}};
  const mat=new THREE.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
    depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending});
  const lens=createLens(vertex);
  const composite=new THREE.Scene(),screenCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);plane.frustumCulled=false;composite.add(plane);
  const size=new THREE.Vector2();
  function resize(){
    renderer.getDrawingBufferSize(size);
    beauty.setSize(size.x,size.y);volume.resize(size.x,size.y);occlusion.resize(size.x,size.y);lens.resize(size.x,size.y);
    particles.uniforms.heightPx.value=size.y;
  }
  function render(t){
    daylight.update(t,camera);
    // The lens closes progressively as open sky replaces the forest ceiling.
    const clearing=THREE.MathUtils.smoothstep(-camera.position.z,58,77);
    renderer.toneMappingExposure=THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.045,.80,clearing),
      THREE.MathUtils.lerp(1.03,.81,clearing),nightAmount.value);
    particles.update(camera,t,daylight.sun);
    renderer.setRenderTarget(beauty);renderer.render(scene,camera);
    const sky=volume.render(beauty,t),ao=occlusion.render(beauty);
    uniforms.volumeTex.value=sky;uniforms.occlusionTex.value=ao;
    uniforms.volumeSize.value.set(sky.image.width,sky.image.height);
    uniforms.aoSize.value.set(ao.image.width,ao.image.height);
    lens.update(camera);
    plane.material=mat;renderer.setRenderTarget(lens.target);renderer.render(composite,screenCam);
    plane.material=lens.material;renderer.setRenderTarget(null);renderer.render(composite,screenCam);
  }
  return {resize,render,daylight,setImpact:p=>volume.setImpact(p)};
}
