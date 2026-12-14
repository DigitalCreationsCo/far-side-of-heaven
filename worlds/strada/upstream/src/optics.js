import * as T from 'three'
import {airPass,applyAir} from './air.js'
import {reconstruct} from './reconstruct.js'
import {clamp} from './route.js'

// A small jitter cycle decorrelates the wires, leaf tips and the long LED strips.
// Positions are in fractions of a pixel. Neither the physics nor the HUD jitters.
// A centred eight-tap grid. Rotation keeps one sample per octant and
// one sample per row and column, avoiding structure in the wire fences.
const offsets=[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[7,-7],[-7,-1],[3,7]].map(p=>p.map(x=>x/16))
// Complementary opacity tests on the proxy and its geometry must share a
// phase. Only a stationary integrated image varies the leaf threshold.
const coverage=[[0,0],[.5,.063],[.25,-.063],[.75,.132],[.375,-.196],[.875,.196],[.125,-.132],[.625,0]]
const V2=T.Vector2,V3=T.Vector3,M=T.Matrix4
const vert=/*glsl*/`
  varying vec2 uv0;
  void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`
const common=/*glsl*/`
  varying vec2 uv0;
  uniform sampler2D mainColor,zBuffer,accumulated,bright,veil;
  uniform mat4 worldFlow,bodyFlow,skyFlow;
  uniform vec2 px,smallPixel,displayPixel;
  uniform vec4 jitter;
  uniform float dusk,elapsed,carry,shutter,aspect,woods,inside,sampleMix,airQuality;
  uniform vec3 lightUV;
  uniform vec4 aperture;
  float noise(vec2 p){return fract(52.982*.999*fract(dot(p,vec2(.06711056,.00583715))));}
  float lum(vec3 c){return dot(c,vec3(.31,.565,.125));}
  float sat(float a){return clamp(a,0.,1.);}
  vec4 toClip(vec2 uv,float z){return vec4(uv*2.-1.,z*2.-1.,1.);}
  float encodeDepth(float v){return min(1.,sqrt(max(0.,1.-v))*1.78);}
`
// A neighbourhood clamp and depth test reject old colours after disocclusion.
// Body pixels reproject with the rigid transform of the chassis, while other
// surfaces use the camera transform. Dynamic traffic uses a shorter history.
const resolve=/*glsl*/`
  // A five-tap reconstruction of the Catmull–Rom cross. The two central
  // lobes share one bilinear tap. Omit the very small corner terms and
  // renormalize so the lacquer does not darken during a long straight.
  vec3 lacquerHistory(vec2 at){
    vec2 dx=displayPixel;
    vec2 p=at/dx-.5;
    vec2 f=fract(p);
    vec2 u=(floor(p)+.5)*dx;
    vec2 one=1.-f;
    vec2 a=-.5*f*one*one;
    vec2 b=-.5*one*f*f;
    vec2 body=1.-a-b;
    vec2 center=u+dx*(.5*f+f*f*(2.-1.5*f))/body;
    vec3 v=textureLod(accumulated,center,0.).rgb*body.x*body.y;
    v+=textureLod(accumulated,vec2(u.x-dx.x,center.y),0.).rgb*a.x*body.y;
    v+=textureLod(accumulated,vec2(u.x+2.*dx.x,center.y),0.).rgb*b.x*body.y;
    v+=textureLod(accumulated,vec2(center.x,u.y-dx.y),0.).rgb*a.y*body.x;
    v+=textureLod(accumulated,vec2(center.x,u.y+2.*dx.y),0.).rgb*b.y*body.x;
    return v/(1.-(a.x+b.x)*(a.y+b.y));
  }
  ${reconstruct}
  // A single off-axis view stands for a patch of the iris. Integrate
  // its area as well as its centre or a bright diamond repeats at each
  // of the 16–24 sampled camera positions. Each patch has zero width
  // on the focus plane. Neighbouring in-focus surfaces keep their edges.
  vec3 irisCell(vec3 c,float depth){
    float signedRadius=(1.-depth)*aperture.x+aperture.y;
    float r=abs(signedRadius);
    if(r<=.57)return c;
    vec2 stepSize=px*min(r,17.);
    vec2 direction=aperture.zw;
    vec3 sum=c*c;
    float coverage=1.;
    for(int i=1;i<=16;i++){
      float radial=float(i)/16.;
      vec2 uv=uv0+stepSize*direction*sqrt(radial);
      float delta=(depth-textureLod(zBuffer,uv,0.).x)*aperture.x;
      float weight=(1.-.786*radial)*(1.-smoothstep(.31,1.05,abs(delta)/r));
      vec3 tap=textureLod(mainColor,uv,0.).rgb;
      sum+=tap*tap*weight;
      coverage+=weight;
      direction=mat2(-.737369,.67549,-.67549,-.737369)*direction;
    }
    return sqrt(max(sum/coverage,vec3(0.)));
  }
  void main(){
    if(displayPixel.y<px.y*.986){gl_FragColor=reconstructScene();return;}
    vec4 raw=texture2D(mainColor,uv0);
    if(aperture.x>0.){
      float depth=texture2D(zBuffer,uv0).r;
      float linear=encodeDepth(depth);
      vec3 sampleRGB=irisCell(raw.rgb,depth);
      // Accumulate contact and volumetric light in each shifted view.
      // Applying the last sample's occlusion to the entire exposure put a
      // second sharply outlined tree over an otherwise defocused sky.
      vec2 medium=nearby(uv0,linear);
      sampleRGB*=1.-medium.x*.57;
      float volume=medium.y*(.092+.682*woods)*(1.-.614*dusk);
      volume*=(1.-smoothstep(.397,.764,linear))*(1.-weatherRain);
      vec3 tint=mix(vec3(1.,.82,.562),vec3(1.,.497,.238),dusk);
      sampleRGB=mix(sampleRGB,tint*1.481,volume);
      if(sampleMix>0.){
        vec3 prevRGB=texture2D(accumulated,uv0).rgb;
        sampleRGB=sqrt(mix(sampleRGB*sampleRGB,prevRGB*prevRGB,sampleMix));
      }
      gl_FragColor=vec4(sampleRGB,encodeDepth(depth));
      return;
    }
    // A parked camera can integrate actual subpixel colours without
    // disocclusion rejection or clipping to the current neighbourhood.
    if(sampleMix>0.){
      vec3 prior=texture2D(accumulated,uv0).rgb;
      gl_FragColor=vec4(mix(raw.rgb,prior,sampleMix),encodeDepth(texture2D(zBuffer,uv0).r));
      return;
    }
    vec3 C=raw.rgb;
    vec2 h=vec2(px.x,0.),v=vec2(0.,px.y);
    vec3 N=texture2D(mainColor,uv0+v).rgb;
    vec3 S=texture2D(mainColor,uv0-v).rgb;
    vec3 W=texture2D(mainColor,uv0-h).rgb;
    vec3 E=texture2D(mainColor,uv0+h).rgb;
    vec3 lo=min(min(N,S),min(E,W));
    vec3 hi=max(max(N,S),max(E,W));
    vec3 boxMin=min(C,lo),boxMax=max(C,hi);
    vec3 avg=(N+S+W+E)*.25;
    float contrast=lum(boxMax-boxMin);
    float z=texture2D(zBuffer,uv0).r;
    float history=carry;
    vec4 clip=toClip(uv0,z);
    bool infinite=z>=1.;
    vec4 prev=infinite?skyFlow*clip:worldFlow*clip;
    if(raw.a<.39)prev=bodyFlow*clip;
    else if(raw.a<.95)history*=.39;
    vec2 old=.5+prev.xy/max(.00001,prev.w)*.5;
    vec4 then=texture2D(accumulated,old);
    if(raw.a<.39&&history>.0){
      then.rgb=mix(then.rgb,lacquerHistory(old),.833);
    }
    if(infinite){
      // A branch sliding off the sun should reveal the new sky at once.
      float edge=abs(lum(C-then.rgb));
      history*=.96-.886*smoothstep(.017,.187,edge);
    }
    float near=encodeDepth(prev.z/max(.00001,prev.w)*.5+.5);
    float diff=abs(near-then.a);
    history*=1.-smoothstep(.006+near*.018,.028+near*.075,diff);
    history*=sat(min(min(old.x,1.-old.x),min(old.y,1.-old.y))*93.);
    vec3 center=mix((boxMin+boxMax)*.5,avg*.692+C*.308,.244);
    vec3 halfRange=(boxMax-boxMin)*.517+.007;
    vec3 from=then.rgb-center;
    vec3 fraction=abs(from)/halfRange;
    float peak=max(fraction.r,max(fraction.g,fraction.b));
    vec3 prevRGB=center+from/max(1.,peak);
    history*=1.-.41*smoothstep(1.31,5.,peak);
    vec3 base=C;
    if(contrast>.056&&(airQuality>.72||contrast>.125)){
      vec3 NW=texture2D(mainColor,uv0+v-h).rgb;
      vec3 NE=texture2D(mainColor,uv0+v+h).rgb;
      vec3 SW=texture2D(mainColor,uv0-v-h).rgb;
      vec3 SE=texture2D(mainColor,uv0-v+h).rgb;
      vec2 dir=vec2(lum(SW+SE-NW-NE),lum(NW+SW-NE-SE));
      float guard=max(.025,lum(NW+NE+SW+SE)*.024);
      dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+guard),vec2(-7.),vec2(7.))*px;
      vec3 a=(texture2D(mainColor,uv0+dir*.167).rgb+texture2D(mainColor,uv0-dir*.167).rgb)*.5;
      vec3 b=.5*a+.25*(texture2D(mainColor,uv0+dir*.5).rgb+texture2D(mainColor,uv0-dir*.5).rgb);
      float y=lum(b);
      vec3 edge=y<lum(boxMin)||y>lum(boxMax)?a:b;
      float isolated=smoothstep(.22,.6,abs(lum(C-avg)));
      edge=mix(edge,avg,isolated*.14);
      base=mix(C,edge,smoothstep(.056,.196,contrast)*(.878-.674*history)*(raw.a<.39?.76:1.));
    }
    gl_FragColor=vec4(mix(base,prevRGB,history),encodeDepth(z));
  }
`
// Bilinear taps cover a 4x4 footprint. Keep both brake light energy and a
// separate sky transmission mask for the low-resolution scattering pass.
const isolate=/*glsl*/`
  vec4 tap(vec2 p){
    vec3 c=texture2D(mainColor,p).rgb;
    float white=smoothstep(.684,.99,lum(c));
    // Sunlit maple leaves and oxidised stone share the hue of warm
    // incandescent light. Only a narrow red tail or reflector should
    // scatter additional red into the adjoining pixels.
    float deep=1.-smoothstep(.164,.47,c.g/max(.001,c.r));
    float red=smoothstep(.666,.987,c.r)*smoothstep(.356,.71,c.r-c.g)*deep;
    float open=smoothstep(.9834,.99977,texture2D(zBuffer,p).r);
    return vec4(c*white+vec3(1.,.049,.016)*red*1.72,open*smoothstep(.333,.937,lum(c)));
  }
  void main(){
    vec2 t=px*.986;
    gl_FragColor=.25*(tap(uv0-t)+tap(uv0+t)+tap(uv0+vec2(-t.x,t.y))+tap(uv0+vec2(t.x,-t.y)));
  }
`
const scatter=/*glsl*/`
  void main(){
    vec2 h=vec2(smallPixel.x,0.),v=vec2(0.,smallPixel.y),uv=uv0;
    vec3 c=texture2D(bright,uv).rgb*.134;
    c+=.106*(texture2D(bright,uv+h*1.62).rgb+texture2D(bright,uv-h*1.62).rgb+
       texture2D(bright,uv+v*1.62).rgb+texture2D(bright,uv-v*1.62).rgb);
    c+=.077*(texture2D(bright,uv+(h+v)*1.45).rgb+texture2D(bright,uv-(h+v)*1.45).rgb+
       texture2D(bright,uv+(h-v)*1.45).rgb+texture2D(bright,uv-(h-v)*1.45).rgb);
    c+=.0335*(texture2D(bright,uv+h*4.).rgb+texture2D(bright,uv-h*4.).rgb+
       texture2D(bright,uv+v*4.).rgb+texture2D(bright,uv-v*4.).rgb);
    float acc=0.;
    vec2 ray=lightUV.xy-uv;
    float distance2=dot(ray*vec2(aspect,1.),ray*vec2(aspect,1.));
    if(lightUV.z>.3&&distance2<1.6){
      float t0=noise(gl_FragCoord.xy)-.5;
      int steps=airQuality<.746?10:airQuality<.87?14:18;
      float stride=18./float(steps);
      vec2 stepRay=ray/float(steps);
      vec2 sampleAt=uv+stepRay*(.63+t0);
      for(int i=0;i<steps;i++){
        float f=1.01-(float(i)+.5)*stride*.02;
        vec2 edge=min(sampleAt,1.-sampleAt);
        float mask=clamp(min(edge.x,edge.y)*16.+.06,0.,1.);
        acc+=textureLod(bright,sampleAt,0.).a*f*mask;
        sampleAt+=stepRay;
      }
      acc*=.068*stride*(1.-smoothstep(.18,1.6,distance2));
    }
    gl_FragColor=vec4(c,acc);
  }
`
const final=/*glsl*/`
  // Exposure spans a fixed fraction of a second. Only the landscape and
  // asphalt streak past the car. Dynamic objects keep their own silhouettes.
  vec3 develop(vec2 uv){
    vec4 sm=texture2D(accumulated,uv);
    vec3 c=sm.rgb;
    vec2 sceneUV=uv-jitter.xy;
    vec2 medium=aperture.x>0.?vec2(0.):nearby(sceneUV,sm.a);
    float z=1.-sm.a*sm.a*.3156167;
    vec2 flow=vec2(0.);
    if(shutter>.0&&sm.a>.005&&texture2D(mainColor,sceneUV).a>.955){
      vec4 q=worldFlow*toClip(sceneUV,z);
      if(q.w>.001)flow=(q.xy/q.w*.5+.5+jitter.zw-uv)*shutter;
    }
    float pixels=length(flow/px);
    if(pixels>1.3){
      float span=min(1.,.027/max(.00001,length(flow)));
      vec2 d=flow*.217*span;
      vec2 base=uv+d*(noise(gl_FragCoord.xy)-.5)*.623;
      vec4 a=texture2D(accumulated,base-d);
      vec4 b=texture2D(accumulated,base+d);
      vec4 f=texture2D(accumulated,base-d*2.);
      vec4 g=texture2D(accumulated,base+d*2.);
      vec4 delta=abs(vec4(a.a,b.a,f.a,g.a)-sm.a);
      vec4 w=1.-smoothstep(vec4(.024),vec4(.068),delta);
      vec3 blurred=(a.rgb*w.x+b.rgb*w.y+f.rgb*w.z+g.rgb*w.w+c)/(1.+dot(w,vec4(1.)));
      c=mix(c,blurred,.921*smoothstep(1.3,4.,pixels));
    }else{
      vec3 a=texture2D(accumulated,uv+displayPixel*vec2(1.,0.)).rgb+texture2D(accumulated,uv-displayPixel*vec2(1.,0.)).rgb;
      vec3 b=texture2D(accumulated,uv+displayPixel*vec2(0.,1.)).rgb+texture2D(accumulated,uv-displayPixel*vec2(0.,1.)).rgb;
      c+=clamp(c-(a+b)*.25,vec3(-.129),vec3(.164))*(.335+.096*carry+.123*(1.-airQuality)+.81*(1.-displayPixel.y/px.y));
    }
    vec2 off=uv-.5;
    float vig=dot(off,off);
    vec2 p=smallPixel*.81;
    vec4 aura=texture2D(veil,uv);
    if(airQuality>.756){
      aura=aura*.4+(texture2D(veil,uv+p)+texture2D(veil,uv-p)+
        texture2D(veil,uv+vec2(-p.x,p.y))+texture2D(veil,uv+vec2(p.x,-p.y)))*.15;
    }
    vec3 glow=texture2D(bright,uv).rgb;
    float lightRed=max(0.,aura.r-aura.g);
    float hot=max(0.,glow.r-glow.g);
    vec2 ray=(uv-lightUV.xy)*vec2(aspect,1.);
    float d=length(ray);
    c*=1.-medium.x*.57;
    float fog=(.135+.234*woods)*(1.-inside)*(.67+.33*dusk)*(1.-weatherRain);
    vec3 sunTint=mix(vec3(1.,.82,.562),vec3(1.,.497,.238),dusk);
    float air=1.-smoothstep(.002,.392,sm.a);
    float beams=aura.a*(.23+.77*air)*fog;
    float backlight=smoothstep(.525,.877,lum(c))*air;
    beams*=1.-.782*backlight;
    float volume=medium.y*(.092+.682*woods)*(1.-.614*dusk);
    volume*=(1.-smoothstep(.397,.764,sm.a))*(1.-weatherRain);
    c=mix(c,sunTint*1.26,volume);
    c+=sunTint*volume*.221;
    c+=sunTint*beams*(.425+exp(-d*3.35)*1.11);
    c+=vec3(1.,.968,.932)*(.093*aura.rgb+.052*glow)*(1.-.581*backlight);
    c+=vec3(1.,.046,.009)*(.482*lightRed+.347*hot);
    c+=vec3(.17,.18,.146)*hot*max(.0,c.r-.6);
    float y=lum(c);
    // Warm sky, neutral paint and a cool toe in the shadows.
    c=(c-.345)*1.087+.351;
    c+=vec3(.009,.011,.016)*(1.-smoothstep(.08,.51,y));
    c=mix(vec3(lum(c)),c,.944+.062*dusk-.091*weatherRain);
    c*=1.033-.479*vig;
    // Compress the bright shoulder after glare without tinting the red LEDs.
    float broad=lum(c);
    float excess=max(0.,broad-.746);
    float compressed=.311*excess/(.311+excess*.771);
    c*=1.-(excess-compressed)*.854/max(.001,broad);
    c+=.0073*(noise(gl_FragCoord.xy)-.5);
    return c;
  }
  void main(){gl_FragColor=vec4(develop(uv0),1.);}
`

function surface(){
  return new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false})
}
export class Optics{
  constructor(target,u){
    this.previous=surface()
    this.current=surface()
    this.localAir=surface()
    this.previousAir=surface()
    this.light=surface()
    this.scatter=surface()
    this.projection=new M()
    this.oldVP=new M()
    this.skyRay=new M()
    this.oldBody=new M()
    this.tmp=new M()
    this.valid=false
    this.cycle=0
    const unit=value=>({value})
    this.u={mainColor:unit(target.texture),zBuffer:unit(target.depthTexture),accumulated:unit(this.previous.texture),
      px:unit(new V2()),displayPixel:unit(new V2()),jitter:unit(new T.Vector4(0,0,0,0)),smallPixel:unit(new V2()),worldFlow:unit(new M()),bodyFlow:unit(new M()),skyFlow:unit(new M()),
      localAir:unit(this.localAir.texture),previousAir:unit(this.previousAir.texture),airPixel:unit(new V2()),
      clipNear:unit(.2),clipFar:unit(6600),viewExtent:unit(new V2()),lightView:unit(new V3()),viewToLight:unit(new M()),
      shadeDepth:u.shadeDepth,shadeLast:u.shadeLast,shadeHistory:u.shadeHistory,viewToPreviousLight:unit(new M()),
      weatherRain:u.rainCloud,framePhase:unit(0),airQuality:unit(1),viewShift:unit(new V2()),canopySample:u.canopySample??unit(new V2()),
      bright:unit(this.light.texture),veil:unit(this.scatter.texture),dusk:u.dusk,elapsed:u.clock,inside:u.under,
      aperture:unit(new T.Vector4()),sampleMix:unit(0),carry:unit(0),shutter:unit(0),woods:u.forest,aspect:unit(1),lightUV:unit(new V3())}
    this.sun=u.sun.value
    this.shadowVP=u.shadeVP.value
    this.lastShadowVP=u.shadeLastVP?.value??this.shadowVP
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    this.passes=[applyAir+resolve,isolate,scatter,applyAir+final,airPass].map(glsl=>{
      const mat=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:this.u,
        vertexShader:vert,fragmentShader:common+glsl})
      const pass=new T.Mesh(geometry,mat)
      pass.frustumCulled=false
      return pass
    })
  }
  resize(w,h,quality=1,outW=w,outH=h){
    const scale=quality>1.2?1.54:quality>1.05?1.94:quality>=.96?2.45:quality>=.75?2.95:3.47
    const aw=Math.max(2,Math.ceil(w/scale)),ah=Math.max(2,Math.ceil(h/scale))
    this.u.airQuality.value=quality
    this.u.airPixel.value.set(1/aw,1/ah)
    this.localAir.setSize(aw,ah);this.previousAir.setSize(aw,ah)
    const stride=quality>1.2?2.85:quality>1.05?3.46:4
    const sw=Math.max(2,Math.ceil(w/stride)),sh=Math.max(2,Math.ceil(h/stride))
    this.u.px.value.set(1/w,1/h)
    this.u.displayPixel.value.set(1/outW,1/outH)
    this.u.jitter.value.set(0,0,0,0)
    this.upscale=outH>h*1.015
    this.u.smallPixel.value.set(1/sw,1/sh)
    for(const a of [this.previous,this.current])a.setSize(outW,outH)
    for(const a of [this.light,this.scatter])a.setSize(sw,sh)
    this.valid=false
  }
  // Compute reprojection on the CPU in double precision. This is important
  // for the last few kilometres where the global coordinates are large.
  expose(cam,car,time,reset,still,motion,sample=0,lens=null){
    const u=this.u,dt=time-this.time
    const continuous=this.valid&&!reset&&dt>0&&dt<.136&&!still
    this.time=time
    u.aspect.value=cam.aspect
    const v=u.lightUV.value.copy(this.sun).transformDirection(cam.matrixWorldInverse)
    u.lightView.value.copy(v)
    u.clipNear.value=cam.near;u.clipFar.value=cam.far
    u.viewExtent.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5])
    u.viewToLight.value.multiplyMatrices(this.shadowVP,cam.matrixWorld)
    u.viewToPreviousLight.value.multiplyMatrices(this.lastShadowVP,cam.matrixWorld)
    // In a perspective depth buffer reciprocal distance is affine in z.
    // Approximate a tapered equal-area aperture cell without reconstructing
    // positions in world coordinates near the end of the road.
    if(still&&lens?.radius>0){
      const size=.164*lens.radius/(u.px.value.y*u.viewExtent.value.y)
      const phase=sample*1.019
      u.aperture.value.set(size*(1/cam.near-1/cam.far),size*(1/cam.far-1/lens.focus),Math.cos(phase),Math.sin(phase))
    }else u.aperture.value.set(0,0,0,0)
    u.sampleMix.value=sample/(sample+1)
    u.framePhase.value=continuous?this.cycle%32:sample
    u.canopySample.value.fromArray(coverage[sample%coverage.length])
    const jitter=u.jitter.value
    jitter.set(0,0,jitter.x,jitter.y)
    if(!still||sample>0){
      const xy=offsets[(still?sample:this.cycle++)%offsets.length]
      const e=cam.projectionMatrix.elements
      if(this.upscale){jitter.x=xy[0]*u.px.value.x;jitter.y=xy[1]*u.px.value.y}
      e[8]+=xy[0]*2*u.px.value.x
      e[9]+=xy[1]*2*u.px.value.y
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    // The asymmetric frustum in the garage and finish view must also
    // displace AO, shaft origins and light glints. Include the TAA shift.
    u.viewShift.value.set(cam.projectionMatrix.elements[8],cam.projectionMatrix.elements[9])
    const proximity=-v.z
    v.applyMatrix4(cam.projectionMatrix)
    v.set(v.x*.5+.5,v.y*.5+.5,proximity)
    const vp=this.projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    const inv=this.tmp.copy(vp).invert()
    u.carry.value=continuous?clamp(.798-3.23*Math.max(0,dt-1/60),.46,.798):u.sampleMix.value
    u.shutter.value=continuous&&motion?clamp(.00542/dt,.037,.97):0
    // Sky is a direction, not a point attached to the far plane. Drop
    // both view translations and retain only rotation, FOV and TAA phase.
    const ray=this.skyRay.copy(cam.matrixWorld).setPosition(0,0,0).multiply(cam.projectionMatrixInverse)
    const m=ray.elements
    m[3]=m[7]=m[11]=m[15]=0
    u.skyFlow.value.multiplyMatrices(this.oldVP,ray)
    u.worldFlow.value.multiplyMatrices(this.oldVP,inv)
    u.bodyFlow.value.copy(car.matrixWorld).invert().multiply(inv).premultiply(this.oldBody).premultiply(this.oldVP)
    this.oldVP.copy(vp);this.oldBody.copy(car.matrixWorld)
    this.valid=!still
  }
  finish(r){
    const [filter,isolate,scatter,film,air]=this.passes
    this.u.previousAir.value=this.previousAir.texture
    r.setRenderTarget(this.localAir);r.render(air,this.camera)
    this.u.localAir.value=this.localAir.texture
    this.u.accumulated.value=this.previous.texture
    r.setRenderTarget(this.current);r.render(filter,this.camera)
    // Defocused headlamps should not grow a sharp second image at the
    // last lens position. Extract glare from the integrated exposure.
    const main=this.u.mainColor.value
    if(this.u.aperture.value.x>0)this.u.mainColor.value=this.current.texture
    r.setRenderTarget(this.light);r.render(isolate,this.camera)
    this.u.mainColor.value=main
    r.setRenderTarget(this.scatter);r.render(scatter,this.camera)
    this.u.accumulated.value=this.current.texture
    r.setRenderTarget(null);r.render(film,this.camera)
    const tmp=this.previousAir
    this.previousAir=this.localAir;this.localAir=tmp
    const prev=this.previous
    this.previous=this.current;this.current=prev
  }
}
