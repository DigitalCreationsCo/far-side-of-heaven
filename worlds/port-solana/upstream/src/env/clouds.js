import * as T from 'three';
import { sampleAtmosphere, target } from './atmosphere.js';

// Periodic base, cellular billows, erosion and fine detail. Generated once in
// slices on the GPU, no texture downloads or CPU volume transfer.
const noiseShader = /* glsl */`
  uniform float slice;
  vec3 random3(vec3 p){
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }
  float layer(vec3 p,float size){
    vec3 a=floor(p*size), d=fract(p*size);
    d=d*d*(3.-2.*d);
    vec3 b=mod(a+1.,size);
    return mix(
      mix(mix(random3(a).r,random3(vec3(b.x,a.yz)).r,d.x),
          mix(random3(vec3(a.x,b.y,a.z)).r,random3(vec3(b.xy,a.z)).r,d.x),d.y),
      mix(mix(random3(vec3(a.xy,b.z)).r,random3(vec3(b.x,a.y,b.z)).r,d.x),
          mix(random3(vec3(a.x,b.yz)).r,random3(b).r,d.x),d.y),d.z);
  }
  float cell(vec3 p,float size) {
    vec3 a=floor(p*size), d=fract(p*size);
    float v=1.;
    for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) {
      vec3 q=vec3(i,j,k);
      vec3 dist=q+.13+.74*random3(mod(a+q,size))-d;
      v=min(v,dot(dist,dist));
    }
    return 1.-sqrt(v);
  }
  void main() {
    vec3 p=vec3(uv0,slice);
    float smoothNoise=layer(p,4.)*.60+layer(p,8.)*.28+layer(p,16.)*.12;
    float flow=layer(p,7.)*.50+layer(p,14.)*.30+layer(p,28.)*.20;
    float billow=cell(p,8.)*.64+cell(p,16.)*.25+cell(p,32.)*.11;
    float detail=cell(p,21.)*.63+cell(p,42.)*.37;
    gl_FragColor=vec4(smoothNoise,billow,detail,flow);
  }
`;

const cloudCoordinates = /* glsl */`
  // Cylindrical sky atlas. Concentrate angular resolution at low elevations.
  vec3 atlasRay(vec2 uv){
    float a=uv.x*6.28318531-3.14159265;
    float el=uv.y*(.87+.70079633*uv.y);
    return vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el));
  }
  vec2 atlasUv(vec3 ray) {
    float y=asin(clamp(ray.y,0.,1.));
    return vec2(atan(ray.z,ray.x)*.159154943+.5,(sqrt(.7569+2.80318532*y)-.87)*.713474);
  }
`;

export const cloudSampling = cloudCoordinates + /* glsl */`
  uniform sampler2D cloudField;
  uniform sampler2D lensField;
  uniform mat3 lensRotation;
  uniform vec2 lensExtent;
  uniform float lensWeight;
  vec4 globalCloud(vec3 ray){
    vec2 uv=atlasUv(ray);
    vec2 halfPixel=1.26/vec2(textureSize(cloudField,0));
    // Reconstruct the centre sample and recover the low-contrast shoulder
    // of a billow. Bound the correction by its visible opacity.
    vec4 sum=texture2D(cloudField,uv+halfPixel)+texture2D(cloudField,uv-halfPixel)
            +texture2D(cloudField,uv+vec2(halfPixel.x,-halfPixel.y))
            +texture2D(cloudField,uv+vec2(-halfPixel.x,halfPixel.y));
    vec4 fine=texture2D(cloudField,uv);
    vec4 detail=fine-sum*.25;
    float scale=.73/(1.+8.*dot(detail,detail));
    vec4 L=max(vec4(0.),fine+detail*scale);
    L.a=min(1.,L.a);
    return L;
  }
  vec4 resolvedCloud(vec3 ray){
    vec4 resolved=globalCloud(ray);
    if(lensWeight>.0){
      vec3 v=ray*lensRotation;
      vec2 at=.5-.5*v.xy/(min(-.0001,v.z)*lensExtent);
      vec2 edge=abs(at-.5);
      float feather=1.-smoothstep(.477,.5,max(edge.x,edge.y));
      float blend=lensWeight*feather*step(v.z,-.001);
      resolved=mix(resolved,textureLod(lensField,at,0.),blend);
    }
    return resolved;
  }
  vec4 cloudAt(vec3 ray){
    // The atlas covers the upper hemisphere. Below it, clamping to its
    // bottom texel stretches the last cloud into a vertical stripe on
    // luminous meshes. Return unit transmittance in those directions.
    return mix(vec4(0.,0.,0.,1.),resolvedCloud(ray),smoothstep(0.,.022,ray.y));
  }
`;

// A periodic, progressive blue-noise rank tile. Each new sample occupies
// the largest void under a wrapped Gaussian footprint. Keep it on a
// separate clock from the 4x4 ray interleave.
function makeBlueNoise(random) {
  const side=32,n=side*side,energy=new Float32Array(n),data=new Uint8Array(n);
  const kernel=[];
  for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++)
    kernel.push([i,j,Math.exp(-(i*i+j*j)*.285)]);
  for(let i=0;i<n;i++)energy[i]=random()*.0002;
  for(let k=0;k<n;k++){
    let best=0;
    for(let i=1;i<n;i++)if(energy[i]<energy[best])best=i;
    data[best]=k>>2;
    energy[best]=Infinity;
    for(const [i,j,w] of kernel)energy[((((best>>5)+j)&31)<<5)+((best+i)&31)]+=w;
  }
  const tile=new T.DataTexture(data,side,side,T.RedFormat);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.needsUpdate=true;
  return tile;
}

const density = /* glsl */`
  uniform highp sampler3D vapour;
  uniform vec3 origin;
  float shape(vec3 p, bool full) {
    float y=(p.y-.91)/3.6;
    if(y<=0. || y>=1.) return 0.;
    // Low, flat condensation level. Weather cells control tower height.
    vec4 synoptic=textureLod(vapour,vec3(p.xz*.039,.385),0.);
    float mass=synoptic.r*.74+synoptic.a*.26;
    // Sea breeze convection offshore. Lift the most humid cells into towers.
    float tower=smoothstep(4.2,10.2,p.x)*smoothstep(.54,.75,mass);
    mass+=.127*tower;
    float top=.24+.71*smoothstep(.43,.73,mass)+.25*storm;
    float cap=smoothstep(top*.37,top,y);
    vec3 q=vec3(p.x+.28*y,p.y*.79,p.z);
    vec4 n=textureLod(vapour,q*.116,0.);
    float cloud=.44*mass+.355*n.r+.205*n.g;
    cloud+=.154*(cover-.24)+.014*stratus;
    // A shared lifting condensation level gives each cloud a horizontal
    // foot. Convective lobes grow above it, never below the moist layer.
    cloud-=.569+.238*cap;
    cloud+=.019*(1.-smoothstep(.015,.16,y))*smoothstep(.41,.6,mass);
    cloud-=.095*stratus*(.5-synoptic.g);
    if(cloud<-.039) return 0.;
    if(full){
      // Advect nested cellular lobes by a coarser turbulent field. Stronger
      // erosion on exposed edges leaves solid cores and scalloped caps.
      vec4 erosion=textureLod(vapour,q*.48+n.agr*.125,0.);
      vec4 fine=textureLod(vapour,q.zxy*1.35+erosion.arg*.062,0.);
      float detail=.112*(erosion.g-.55)+.039*(erosion.b-.55)+.092*(n.b-.55)
                  +.037*(fine.g-.55)+.012*(fine.b-.55);
      detail*=.36+.64*smoothstep(.007,.091,y);
      cloud+=detail*(1.-smoothstep(.028,.14,cloud));
    }
    return smoothstep(-.003,.045,cloud)*smoothstep(0.,.005,y)*(1.-smoothstep(.77,1.,y));
  }
`;

const march = sampleAtmosphere + cloudCoordinates + density + /* glsl */`
  uniform vec2 atlasSize, phase;
  uniform float jitter;
  uniform sampler2D cloudBlue;
  #ifdef LOCAL_CLOUDS
    uniform mat3 lensRotation;
    uniform vec2 lensExtent;
    layout(location=1) out highp float rangeOut;
  #endif
  void main(){
    #ifdef LOCAL_CLOUDS
      vec2 px=floor(gl_FragCoord.xy);
      vec2 pos=(px+.5+phase)/atlasSize;
      vec3 ray=lensRotation*normalize(vec3((pos*2.-1.)*lensExtent,-1.));
      rangeOut=40.;
      if(ray.y<=.001){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      float firstMoment=0.;
    #else
      vec2 px=floor(gl_FragCoord.xy)*4.+phase;
      vec3 ray=atlasRay((px+.5)/atlasSize);
    #endif
    float curvature=.0000784;
    float base=.91-origin.y;
    float entry=2.*base/(sqrt(ray.y*ray.y+4.*curvature*base)+ray.y);
    float depth=base+3.6;
    float exitD=min(34.,2.*depth/(sqrt(ray.y*ray.y+4.*curvature*depth)+ray.y));
    if(entry>=exitD){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
    float stepD=(exitD-entry)/float(STEPS);
    float rank=texelFetch(cloudBlue,ivec2(px)&ivec2(31),0).r;
    float d=entry+stepD*(.09+.82*fract(rank+jitter));
    float trans=1.;
    vec3 light=vec3(0.);
    vec3 direction=uSunDir.y<-.08 ? uMoonDir : uSunDir;
    float alignment=max(0.,dot(ray,direction));
    float silver=pow(alignment,20.)*.78+pow(alignment,125.)*3.15;
    float setting=1.-smoothstep(.0,.59,abs(uSunDir.y));
    float sunVis=smoothstep(-.105,.03,uSunDir.y);
    float dawn=smoothstep(0.,.85,uSunDir.x)*(1.-smoothstep(.02,.34,uSunDir.y));
    vec3 rim=mix(vec3(1.,.91,.81),mix(vec3(1.,.18,.035),vec3(.91,.265,.216),dawn),setting);
    vec3 key=mix(vec3(.012,.016,.021),rim*2.38,sunVis)*(1.-stratus*.986);
    vec3 sky=airLight(ray);
    vec3 fill=uSkyAmbient*mix(vec3(1.),vec3(1.0,.73,.63),setting);
    vec3 city=vec3(.059,.027,.024)*uNight*(.57+.43*stratus)*urban;
    fill=mix(fill,vec3(.009,.013,.017),uNight*.89);
    for(int i=0;i<STEPS;i++) {
      vec3 p=origin+d*ray;
      p.y+=curvature*d*d;
      float rho=shape(p,true);
      if(rho>.001){
        // Integrate back towards the entry surface at a shorter interval.
        // Wide grazing steps otherwise turn into dark horizontal contours.
        if(trans>.88 && stepD>.045){
          vec3 nearP=p-ray*(stepD*.47);
          float front=shape(nearP,true);
          p=mix(p,nearP,smoothstep(.0,.29,front)*.92);
          rho=mix(rho,front,.38);
        }
        // Exponential intervals towards the key capture self-shadowing on
        // both fine billows and kilometre-scale cloud banks.
        float tau=.105*shape(p+direction*.055,true)
                 +.205*shape(p+direction*.16,true)
                 +.41*shape(p+direction*.45,false)
                 +.93*shape(p+direction*1.12,false);
        float beer=exp(-10.5*tau);
        float powder=1.-exp(-rho*4.2);
        float scatter=(.85*beer+.15*exp(-1.5*tau))*(.72+.28*powder);
        float alt=clamp((p.y-.9)*.37,0.,1.);
        float foot=1.-smoothstep(.91,1.31,p.y);
        vec3 ambient=fill*(.24+.90*alt+.52*exp(-tau*4.5))+city*(1.-alt);
        ambient*=mix(vec3(1.),vec3(.74,.80,.89),foot*sunVis);
        ambient*=mix(1.,.32+textureLod(vapour,p*.14,0.).r*1.3,stratus);
        vec3 sunlit=key*(.71+silver)*scatter*(1.-.49*foot);
        sunlit+=key*(.11+.09*alt)*exp(-4.2*tau)*smoothstep(.07,.36,alt);
        sunlit+=key*setting*.13*(1.-alt)*exp(-tau*2.);
        vec3 L=ambient+sunlit;
        float mist=1.-exp(-d*(.013+.031*stratus+.045*storm));
        L=mix(L,sky,mist);
        float opacity=1.-exp(-rho*min(stepD,.19)*19.);
        #ifdef LOCAL_CLOUDS
          firstMoment+=d*(trans*opacity);
        #endif
        light+=L*(trans*opacity);
        trans*=1.-opacity;
        if(trans<.008) break;
      }
      d+=stepD;
    }
    #ifdef LOCAL_CLOUDS
      if(trans<.999)rangeOut=firstMoment/max(.001,1.-trans);
    #endif
    gl_FragColor=vec4(light,trans);
  }
`;

// Reproject the previous world-space atlas to a representative cloud height.
// A 4 x 4 interleave amortises the march without camera-rotation ghosting.
const resolve = cloudCoordinates + /* glsl */`
  uniform sampler2D history, fresh;
  uniform vec2 atlasSize, phase;
  uniform vec3 delta;
  uniform bool reset;
  void main(){
    vec2 p=floor(gl_FragCoord.xy);
    vec4 now=texture2D(fresh,(p-phase+2.)/atlasSize);
    // Immediately replace stale weather on cuts, then refine over 16 frames.
    if(reset){ gl_FragColor=now; return; }
    bool current=all(equal(mod(p,4.),phase));
    vec3 ray=atlasRay(uv0);
    vec2 motion=atlasUv(normalize(ray+delta*(ray.y/1.52)))-uv0;
    motion.x-=round(motion.x);
    vec2 stepPx=motion*atlasSize;
    vec2 snap=floor(stepPx+.5);
    vec2 sub=stepPx-snap;
    // A windowed subpixel offset avoids convolving the atlas on each
    // quiet wind frame. Full motion is retained at driving speeds.
    float fast=smoothstep(.04,.31,length(sub));
    vec4 old=texture2D(history,uv0+(snap+sub*mix(.34,1.,fast))/atlasSize);
    // Blend the coarse map only where opacity agrees with history.
    // Let the current phase resolve high-contrast edges at full detail.
    float variation=abs(old.a-now.a);
    float trust=1.-smoothstep(.09,.43,variation);
    float speed=smoothstep(.0003,.003,abs(motion.x)+abs(motion.y));
    float update=current?mix(.40,.74,speed):mix(.0004,.0045,trust);
    gl_FragColor=mix(old,now,update);
  }
`;

const shadow = sampleAtmosphere + density + /* glsl */`
  void main(){
    float weather=textureLod(vapour,vec3(uv0,.385),0.).r;
    float shade=smoothstep(.49,.78,weather+.15*(cover-.24));
    gl_FragColor=vec4(1.-shade*.38,0.,0.,1.);
  }
`;

// With a long lens a single horizon atlas texel can cover 13 screen pixels.
// March a guard-banded camera frustum in that case. Accumulate radiance and
// cloud range independently so a foreground edge cannot drag the far bank.
const localResolve=/* glsl */`
  uniform sampler2D history, fresh, newDepth, pastDepth;
  uniform mat3 lensRotation, previousRotation;
  uniform vec2 atlasSize, lensExtent, previousExtent, phase;
  uniform vec3 delta;
  uniform bool reset;
  layout(location=1) out highp float rangeOut;
  void main(){
    vec2 at=uv0-phase/atlasSize;
    vec2 unit=1./atlasSize;
    float reference=texture2D(newDepth,at).r;
    vec4 centre=texture2D(fresh,at);
    float range=0., total=0.;
    vec4 mean=vec4(0.);
    vec4 lo=centre,hi=centre;
    // Cross-bilateral reconstruction in optical distance and coverage.
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 offset=vec2(i,j);
      vec2 q=at+offset*unit;
      vec4 c=texture2D(fresh,q);
      float z=texture2D(newDepth,q).r;
      float dz=abs(z-reference)/max(.8,reference);
      float w=exp(-.85*dot(offset,offset)-3.5*dz-3.*abs(centre.a-c.a));
      mean+=w*c;
      range+=w*z;
      total+=w;
      lo=min(lo,c);
      hi=max(hi,c);
    }
    range/=total;
    vec4 now=mix(mean/total,centre,.27);
    rangeOut=range;
    gl_FragColor=now;
    if(reset)return;
    vec3 dir=lensRotation*normalize(vec3((uv0*2.-1.)*lensExtent,-1.));
    vec3 prev=(dir*range+delta)*previousRotation;
    vec2 q=.5-.5*prev.xy/(min(-.0001,prev.z)*previousExtent);
    if(prev.z>=0. || any(greaterThan(abs(q-.5),vec2(.497))))return;
    float err=abs(texture2D(pastDepth,q).r-length(prev))/max(.75,range);
    vec4 old=texture2D(history,q);
    float valid=(1.-smoothstep(.032,.38,err))*(1.-smoothstep(.05,.56,abs(old.a-now.a)));
    vec4 pad=.19*(hi-lo)+vec4(.003);
    gl_FragColor=mix(now,clamp(old,lo-pad,hi+pad),.87*valid);
  }
`;

function createLens(game,pass,shared){
  const rt=(w,h)=>{
    const t=target(w,h,{count:2});
    t.textures[1].format=T.RedFormat;
    t.textures[1].name='Cumulus optical range';
    return t;
  };
  const coarse=rt(432,244);
  let last=rt(864,488),next=rt(864,488);
  const rotation=new T.Matrix3(),extent=new T.Vector2(1.,1.),prevOrigin=new T.Vector3();
  const view=new T.Matrix4();
  Object.assign(shared,{
    lensRotation:{value:rotation},lensExtent:{value:extent},
    lensWeight:{value:0},lensField:{value:last.texture}
  });
  const u={...shared,origin:{value:new T.Vector3()},
    fresh:{value:coarse.texture},history:{value:last.texture},
    newDepth:{value:coarse.textures[1]},pastDepth:{value:last.textures[1]},
    phase:{value:new T.Vector2()},atlasSize:{value:new T.Vector2(coarse.width,coarse.height)},
    previousRotation:{value:new T.Matrix3()},previousExtent:{value:new T.Vector2(1,1)},
    delta:{value:new T.Vector3()},jitter:{value:0},reset:{value:true}
  };
  const trace=pass('Telephoto cloud samples',u,march,{LOCAL_CLOUDS:1,STEPS:184});
  const resolveLens=pass('Bilateral cloud resolve',u,localResolve);
  let active=false,warmed=false,sequence=0;
  return (reset,origin)=>{
    const c=game.camera;
    const amount=1-T.MathUtils.smoothstep(c.fov,25,41);
    shared.lensWeight.value=amount;
    if(warmed&&!amount){active=false;return}
    u.previousRotation.value.copy(rotation);
    u.previousExtent.value.copy(extent);
    rotation.setFromMatrix4(view.makeRotationFromQuaternion(c.quaternion));
    const size=1.06*Math.tan(c.fov*Math.PI/360)/c.zoom;
    extent.set(size*c.aspect,size);
    u.reset.value=reset||!active;
    u.origin.value.copy(origin);
    u.delta.value.subVectors(origin,prevOrigin);
    prevOrigin.copy(origin);
    sequence=(sequence+1)%4096;
    u.phase.value.set((sequence*.754877666)%1-.5,(sequence*.569840296)%1-.5);
    u.jitter.value=(sequence*.61803398875)%1;
    u.history.value=last.texture;
    u.pastDepth.value=last.textures[1];
    trace(coarse);
    resolveLens(next);
    const old=last;last=next;next=old;
    shared.lensField.value=last.texture;
    warmed=true;
    active=amount>0;
  };
}

export function createClouds(game, pass, uniforms) {
  const quality = game.render.quality;
  const resolutions = { low: 1280, medium: 2048, high: 3584, ultra: 4096 };
  const width = resolutions[quality] ?? resolutions.high;
  const height = width / 4;
  const settings = { wrapS: T.RepeatWrapping };
  const volumeSize = quality === 'low' ? 64 : 128;
  const volume = new T.WebGL3DRenderTarget(volumeSize, volumeSize, volumeSize, { depthBuffer: false });
  Object.assign(volume.texture, {
    wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping,
    minFilter: T.LinearFilter, magFilter: T.LinearFilter,
  });
  const slice = { value: 0 };
  const bake = pass('Periodic vapour volume', { slice }, noiseShader);
  for (let z = 0; z < volumeSize; z++) {
    slice.value = (z + .5) / volumeSize;
    bake(volume, z);
  }
  const fresh = target(width / 4, height / 4, settings);
  let prior = target(width, height, settings), next = target(width, height, settings);
  const map = target(256, 256, { ...settings, wrapT: T.RepeatWrapping, type: T.UnsignedByteType, format: T.RedFormat });
  const transform = new T.Vector4();
  game.uniforms.uCloudShadow = { value: map.texture };
  game.uniforms.uCloudShadowTransform = { value: transform };
  const delta = new T.Vector3(), origin = new T.Vector3(), phase = new T.Vector2();
  const rng = game.rng('weather:fronts');
  const drift = new T.Vector2();
  if (game.params.seed !== 1) drift.set(rng() * 9, rng() * 9);
  Object.assign(uniforms, {
    atlasSize: { value: new T.Vector2(width, height) },
    cloudBlue: { value: makeBlueNoise(game.rng('weather:angular-jitter')) },
    vapour: { value: volume.texture }, cloudField: { value: prior.texture }, origin: { value: origin },
    phase: { value: phase }, reset: { value: true }, jitter: { value: 0 },
    history: { value: prior.texture }, fresh: { value: fresh.texture }, delta: { value: delta },
  });
  const lens = createLens(game,pass,uniforms);
  const trace = pass('Cumulus scattering', uniforms, march, { STEPS: quality === 'low' ? 48 : 116 });
  const reconstruct = pass('Cloud reprojection', uniforms, resolve);
  const coverMap = pass('Cloud shadows', uniforms, shadow);
  const order = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
  let frame = 0, lastCover = -1, resized = true, elapsed = 0, lastWeather;
  const candidate = new T.Vector3(), lastSun = new T.Vector3();
  game.events.on('quality:changed', () => {
    const w = resolutions[game.render.quality];
    if (!w || w === prior.width) return;
    fresh.setSize(w / 4, w / 16);
    prior.setSize(w, w / 4);
    next.setSize(w, w / 4);
    uniforms.atlasSize.value.set(w, w / 4);
    resized = true;
  });
  return (dt, snap) => {
    const pos = game.camera.position, sun = uniforms.uSunDir.value;
    drift.addScaledVector(uniforms.uWind.value, -.001 * dt);
    candidate.set(pos.x * .001 + drift.x, Math.min(.72, pos.y * .001), pos.z * .001 + drift.y);
    delta.subVectors(candidate, origin);
    const shift = 1.46 / Math.max(sun.y, .13);
    transform.set(.000039, .000039, (drift.x + sun.x * shift) * .039, (drift.y + sun.z * shift) * .039);
    if (Math.abs(lastCover - uniforms.cover.value) > .02) {
      coverMap(map);
      lastCover = uniforms.cover.value;
    }
    const change = lastSun.distanceToSquared(sun) > 3e-7 || Math.abs(lastWeather - uniforms.cover.value) > .005;
    const reset = resized || delta.lengthSq() > .02 || (snap && change);
    // Keep the full resolution view moving even between atlas updates.
    // The optical volume uses a separate origin for those intermediate poses.
    lens(reset,candidate);
    elapsed += dt;
    // At street level calm clouds move about one texel per second. Keep the
    // normal interleave for fast cameras, developing fronts and fresh cuts.
    if (!reset && (dt <= 0 || (frame >= 32 && elapsed < 1 / 32 && delta.lengthSq() < 4e-7 && !change))) return;
    if (reset) frame = 0;
    resized = false;
    elapsed = 0;
    lastSun.copy(sun);
    lastWeather = uniforms.cover.value;
    origin.copy(candidate);
    const id = order[frame & 15];
    phase.set(id & 3, id >> 2);
    uniforms.reset.value = reset;
    uniforms.jitter.value = ((frame >> 4) * .6180339) % 1;
    trace(fresh);
    uniforms.history.value = prior.texture;
    reconstruct(next);
    const temp = next;
    next = prior;
    prior = temp;
    frame++;
    uniforms.cloudField.value = prior.texture;
  };
}