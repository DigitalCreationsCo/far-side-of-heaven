import * as T from 'three';
import { createPasses, target } from './atmosphere.js';

// Display-linear output. The composer applies the print LUT, sRGB transfer
// and final dither. Keep the adaptation independent of resolution and TAA.
export const cameraGLSL = /* glsl */`
  #define PS_CAMERA
  uniform float psCamOn, psCamExp;
  uniform vec3 psCamWB;
  uniform vec2 psCamLens, psCamPrint;
  vec3 psCamera(vec3 hdr) {
    vec3 negative=max(hdr,vec3(0.))*psCamWB*psCamExp;
    // ACES fitted input/output bases. Retain a linear contribution near
    // black and reserve highlight headroom before conversion back to sRGB.
    const mat3 inset=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
    const mat3 outset=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    vec3 v=inset*negative*(1./.60);
    vec3 film=(v*(v+.0245786))/(v*(.983729*v+.432951)+.238081);
    film+=v*.105*exp(-v*26.);
    vec3 x=outset*film;
    float y=dot(x,vec3(.2126,.7152,.0722));
    // Compress chroma only in the toe. The cooler skylight and warm
    // artificial key retain their separation through the midtones.
    x=mix(vec3(y),x,psCamPrint.x*mix(.52,1.,smoothstep(.001,.027,y)));
    // Pull saturated, out-of-gamut colours back towards the same luminance
    // before the shoulder. This preserves hue in red signs and aqua neon.
    float floorC=min(x.r,min(x.g,x.b));
    x=mix(vec3(y),x,min(1.,max(y,0.)/max(.00001,y-floorC)));
    float peak=max(x.r,max(x.g,x.b));
    float headroom=1.-psCamPrint.y;
    float shoulder=psCamPrint.y+headroom*(1.-exp(-max(0.,peak-psCamPrint.y)/headroom));
    return max(x,vec3(0.))*min(1.,shoulder/max(.00001,peak));
  }
`;

// 24 x 12 centre-weighted log meter with 4 subsamples per tile. The
// resolved HDR image already includes local lights and occlusion. Reject
// outliers in stops, before averaging, so the sun and signs cannot pump it.
const meterShader = /* glsl */`
  uniform sampler2D negative;
  void main(){
    float value=0.;
    for(int i=0;i<4;i++){
      vec2 a=(vec2(float(i%2),float(i/2))-.5)/vec2(48.,24.);
      float y=dot(texture2D(negative,uv0+a).rgb,vec3(.2126,.7152,.0722));
      value+=clamp(log2(max(y,.000244)),-12.,3.);
    }
    gl_FragColor=vec4((value*.25+12.)/15.,0.,0.,1.);
  }
`;

export function createCamera(game) {
  const {params,render,uniforms:u,renderer}=game;
  const {clamp,lerp,smoothstep}=T.MathUtils;
  const uniforms={
    psCamOn:{value:1},psCamExp:{value:1},psCamWB:{value:new T.Vector3(1,1,1)},
    psCamLens:{value:new T.Vector2(.137,.0038)},psCamPrint:{value:new T.Vector2(1,.825)},
  };
  const display=render.composer?.uniforms;
  const tile=target(24,12,{type:T.UnsignedByteType});
  const pixels=new Uint8Array(24*12*4),weights=new Float32Array(24*12);
  let sum=0;
  for(let i=0;i<weights.length;i++){
    const dx=(i%24-11.5)/12,dy=(Math.floor(i/24)-5.1)/6;
    sum+=weights[i]=.18+Math.exp(-2.1*dx*dx-3.1*dy*dy);
  }
  const src={value:null};
  const read=createPasses(renderer)('Incident light meter',{negative:src},meterShader);
  let interval=0,busy=false,revision=0,measured=null,adapted=0,ev=0,white=5500,fallback=1;
  let enabled=params.look!=='0' && params.tone!=='agx';
  render.composer?.addPass(({input,dt})=>{
    if(!enabled || game.state==='paused' || game.state==='map' || u.uLightning.value>.01)return input;
    interval-=dt;
    if(interval>0 || busy || !renderer.readRenderTargetPixelsAsync)return input;
    interval=.18;
    const serial=revision;
    src.value=input.texture;
    read(tile);
    busy=true;
    renderer.readRenderTargetPixelsAsync(tile,0,0,24,12,pixels).then(()=>{
      if(serial!==revision)return;
      let log=0;
      for(let i=0;i<weights.length;i++)log+=weights[i]*(pixels[i*4]*(15/255)-12);
      measured=log/sum;
    }).catch(()=>{interval=3}).finally(()=>{busy=false});
    return input;
  });
  function update(dt,snap,base,day,dawn,glow,cloud,rain) {
    if(snap){measured=null;revision++;adapted=0;interval=0}
    fallback=lerp(fallback,base,snap?1:1-Math.exp(-dt*1.25));
    const night=u.uNight.value;
    // The game uses scaled lights for float precision. A grey card on a
    // sunlit street is ~4000 cd/m² at noon, ~1 cd/m² after dark.
    const grey=lerp(.022,.221,day*(1-.45*glow))*(1-.35*cloud);
    const cardNits=2**lerp(-.1,12.03,day)*(1-.75*glow)*(1-.71*cloud);
    const reference=Math.log2(8*cardNits); // ISO 100 reflected meter K=12.5
    const logY=measured??Math.log2(grey);
    const meterEV=Math.log2(8*cardNits/grey)+logY;
    // Blend the reflected reading with the incident light reference to
    // prevent bright windows and dark interiors from flattening the image.
    const trim=clamp((meterEV-reference)*.255,-.43,.38);
    if(u.uLightning.value<.01)adapted=lerp(adapted,trim,1-Math.exp(-dt*(trim>adapted?2.7:1.06)));
    ev=reference+adapted;
    const exposure=fallback*2**(-adapted);
    white=lerp(4240,5630,day)-day*glow*620+cloud*430+dawn*180;
    const amber=(white-5500)/5500;
    const w=uniforms.psCamWB.value;
    w.set(1+amber*.205+.012*dawn,1+.039*glow+.006*cloud+.011*night,1-.25*amber-.012*dawn);
    uniforms.psCamPrint.value.set(1.012-.034*night-.024*cloud,.824-.065*night);
    uniforms.psCamLens.value.set(enabled?.135+.02*night:.27,enabled?.0035+.0016*night:.006);
    uniforms.psCamOn.value=enabled?1:0;
    uniforms.psCamExp.value=exposure;
    if(display?.halation && params.bloom==null)display.halation.value=enabled?.047+.008*night+.007*rain:.063;
    if(display?.strength && params.grade==null)display.strength.value=enabled?.47-.105*glow-.045*night:.72;
    render.setExposure(enabled?exposure:fallback);
  }
  return {uniforms,glsl:cameraGLSL,update,
    get ev100(){return ev},get whiteBalance(){return white},get meteredLuminance(){return measured===null?null:2**measured},
    get enabled(){return enabled}, set enabled(v){enabled=!!v},
  };
}
