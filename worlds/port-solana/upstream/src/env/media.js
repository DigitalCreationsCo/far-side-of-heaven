import { coastline } from './horizon.js';
import { cloudSampling } from './clouds.js';
import { showers } from './showers.js';
import { solarShafts, controlledShafts } from './shafts.js';

// Integrate the four live, occluder-limited vehicle projectors. Clip the ray
// analytically against the truncated cone before taking any samples. This
// keeps even a grazing cone stable when seen from across a junction.
const projectors = /* glsl */`
  uniform int projectorCount;
  uniform vec4 lens[4], cone[4], beam[4];
  vec3 projector(vec3 ray,float limit,int i) {
    vec3 axis=cone[i].xyz, rel=eye-lens[i].xyz;
    float range=inversesqrt(max(lens[i].w,.000625));
    float dz=dot(ray,axis), offset=dot(rel,axis);
    float t0=.14, t1=min(85.,limit);
    float invZ=1./(abs(dz)<1.e-5?1.e-5:dz);
    vec2 caps=(vec2(.08,range)-offset)*invZ;
    t0=max(t0,min(caps.x,caps.y));t1=min(t1,max(caps.x,caps.y));
    if(t1<=t0) return vec3(0.);
    float aperture=cone[i].w, c2=aperture*aperture;
    float A=c2-dz*dz, B=c2*dot(rel,ray)-offset*dz;
    float C=c2*dot(rel,rel)-offset*offset;
    float disc=B*B-A*C;
    if(disc<0.)return vec3(0.);
    if(abs(A)>.00001){
      float root=sqrt(disc);
      vec2 interval=(-B+vec2(-root,root))/A;
      if(A>0.){ t0=max(t0,interval.x); t1=min(t1,interval.y); }
      else if(dz>0.) t0=max(t0,interval.x);
      else t1=min(t1,interval.y);
    }
    if(t1<=t0) return vec3(0.);
    float stepT=(t1-t0)/10.;
    float energy=0.;
    for(int k=0;k<10;k++){
      float t=t0+(float(k)+.5)*stepT;
      vec3 p=rel+ray*t;
      float axial=offset+t*dz;
      float d2=dot(p,p);
      float beamProfile=smoothstep(aperture,beam[i].w,axial*inversesqrt(max(.001,d2)));
      float falloff=max(0.,1.-axial*axial*lens[i].w);
      energy+=beamProfile*falloff*falloff/(.68+d2);
    }
    float phase=.35+.22*max(0.,-dz)+.82*pow(max(0.,-dz),12.);
    float scatter=.00092+uRain*.0175+uSeaFog*.035;
    vec3 radiance=beam[i].rgb*(energy*phase*scatter*stepT);
    return radiance/(1.+radiance*.53);
  }
`;

// The planet is flat at city scale. Sample a shallow density field advected
// inland from the ocean, with a second narrow bank pooled over the bay.
const marine = /* glsl */`
  uniform highp sampler3D vapour;
  uniform float uTime, marineLayer;
  float marineDepth(vec3 ray,float limit) {
    float ceiling=31.+uSeaFog*37.;
    float extent=min(limit,2500.);
    float start=0.;
    if(ray.y>.0001) extent=min(extent,(ceiling-eye.y)/ray.y);
    else if(ray.y<-.0001) start=max(start,(ceiling-eye.y)/ray.y);
    if(extent<=start || marineLayer<.001) return 0.;
    float tau=0.;
    float segment=(extent-start)/12.;
    for(int k=0;k<12;k++) {
      vec3 p=eye+ray*(start+segment*(float(k)+.5));
      float bay=smoothstep(421.,577.,p.x)*(1.-smoothstep(783.,938.,p.x));
      float water=max(bay,smoothstep(1140.,1250.,p.x));
      water=mix(water,1.,uSeaFog*.64);
      vec2 uv=p.xz*.00071+vec2(.00091,-.00037)*uTime;
      vec4 f=textureLod(vapour,vec3(uv,.322),0.);
      float moisture=smoothstep(.36,.67,.65*f.r+.22*f.a+.13*f.g);
      float height=1.6+(10.+31.*uSeaFog)*moisture*moisture;
      float profile=exp(-max(p.y-1.2,0.)/height);
      tau+=water*profile*(.18+.82*moisture)*(1.-smoothstep(ceiling*.57,ceiling,p.y));
    }
    return segment*tau*marineLayer*(.00032+.00404*uSeaFog);
  }
`;

export const field = cloudSampling + /* glsl */`
  uniform sampler2D depthMap,source;
  uniform vec2 planes, focal;
  uniform mat3 viewToWorld;
  uniform vec3 eye, uFogColor, uSunDir, uSunColor;
  uniform float uSeaFog, uRain, cover, stratus;
  uniform sampler2D skyView;
` + projectors + marine + coastline + showers + solarShafts + controlledShafts + /* glsl */`
  void main(){
    float Z=texture2D(depthMap,uv0).r;
    float depth=planes.x*planes.y/(planes.y-Z*(planes.y-planes.x));
    vec3 dir=vec3((uv0*2.-1.)/focal,-1.);
    float distanceToSurface=depth*length(dir);
    vec3 ray=viewToWorld*normalize(dir);
    vec3 L=glare>.001?shafts(Z,depth):vec3(0.);
    for(int i=0;i<4;i++){
      if(i>=projectorCount)break;
      L+=projector(ray,distanceToSurface,i);
    }
    float tau=marineDepth(ray,distanceToSurface);
    // A thin higher layer separates distant towers without filling the
    // gaps between nearby hotels. Limit this part to solid geometry.
    float air=0.;
    if(Z<.9999999){
      float path=max(0.,min(distanceToSurface,4200.)-350.);
      float humid=max(uSeaFog,smoothstep(.25,.86,cover));
      float height=abs(eye.y+ray.y*distanceToSurface*.45);
      air=path*(.000013+.000092*humid)*exp(-height/(104.+131.*humid));
    }
    float forward=pow(max(0.,dot(ray,uSunDir)),11.);
    vec3 hue=uFogColor*vec3(.94,1.01,1.12)+uSunColor*(.047*forward);
    float veil=1.-exp(-tau-air);
    L+=hue*veil;
    // Resolve BOTH sides of the outer water grid in a single field.
    // A depth mask alone aliases its 10 km footprint under a high camera.
    // The sea-plane hit continues through the sky and ignores depth steps.
    // At sea level the reconstruction filter straddles the horizon.
    // Extend the same endpoint a few pixels onto unobscured sky so the
    // first water pixel gets full coverage on either side of a TAA offset.
    bool skyEdge=ray.y>=0. && ray.y<.008 && Z>=.9999999 && eye.y<84.;
    bool waterRay=ray.y<0. && (distanceToSurface>4400. || (ray.y>-.013 && eye.y<84. && distanceToSurface>55.));
    if(eye.y>=0. && (waterRay || skyEdge)){
      // At eye level several kilometres of sea fit inside a single
      // pixel. Feather that footprint over the last fraction of a degree.
      float grazing=(1.-smoothstep(.002,.013,-ray.y))*(1.-smoothstep(14.,84.,eye.y));
      float range=eye.y/max(.000001,-ray.y);
      float distant=skyEdge ? grazing*(1.-smoothstep(.0028,.008,ray.y)) : smoothstep(4650.,8870.,range);
      // Beyond the outermost water tiles the dome already supplies the
      // same radiance. Stop resolving there or a transparent object in
      // front of that dome would vanish below zero elevation. Keep an
      // overlap on the square rim for bilinear reconstruction and jitter.
      if(Z>=.9999999 && !skyEdge){
        float extent=range*max(abs(ray.x),abs(ray.z));
        float overlap=clamp(860000./max(1.,eye.y),420.,6700.);
        distant=max(grazing,distant*(1.-smoothstep(10240.+overlap,10240.+2.*overlap,extent)));
      }
      vec3 hit=eye+ray*distanceToSurface;
      if(Z<.9999999){
        float offshore=max(smoothstep(1190.,1280.,hit.x),smoothstep(1470.,1760.,abs(hit.z)));
        float plane=1.-smoothstep(.65,1.48,abs(hit.y));
        distant=max(distant,grazing*offshore*plane*smoothstep(55.,187.,distanceToSurface));
        float clearance=max(0.,eye.y*.018+2.);
        distant*=1.-smoothstep(clearance,clearance+max(5.,eye.y*.04),hit.y);
        // Protect the painted ships and terminal from the water treatment.
        if(hit.y>1. && distance(hit.xz,vec2(7150.,3890.))<590.)distant=0.;
      }
      if(distant>0.){
        float ca=dot(normalize(ray.xz+vec2(1e-7)),normalize(uSunDir.xz));
        vec3 horizon=textureLod(skyView,vec2(acos(clamp(ca,-1.,1.))/3.14159265,0.),0.).rgb;
        horizon=mix(horizon,uFogColor*.94,uSeaFog*.80);
        vec3 sea=openSea(ray,eye,horizon);
        if(eye.y>90. && range>6210.){
          // Transparent radiance sits above the resolved colour. Preserve
          // it when replacing the far tiles, whose opaque contribution
          // has converged to the fog colour. Reject TAA samples that
          // contain the opposite surface at the rim. Towards the dome
          // water is brighter, towards the water the dome is darker.
          bool dome=Z>=.9999999;
          vec3 base=dome?sea:uFogColor;
          vec3 light=textureLod(source,uv0,0.).rgb;
          if(dome || range>9400.){
            vec2 delta=vec2(viewToWorld[0].y,viewToWorld[1].y)*3./vec2(textureSize(source,0));
            vec3 adjacent=textureLod(source,uv0+(dome?delta:-delta),0.).rgb;
            light=dome?min(light,adjacent):max(light,adjacent);
          }
          sea+=max(vec3(0.),light-base)*smoothstep(6210.,8950.,range);
        }
        L=mix(L,sea,distant);
        veil=mix(veil,1.,distant);
      }
    }
    if(Z<.9999999){
      vec3 p=eye+ray*distanceToSurface;
      vec4 tower=upperAir(p,distanceToSurface,ray);
      L=L*(1.-tower.a)+tower.rgb;
      veil=1.-(1.-veil)*(1.-tower.a)*(1.-ringShade(p));
    }
    L+=spireLight(ray,distanceToSurface)+apertureLight(ray,distanceToSurface)+canopyLight(ray,distanceToSurface);
    vec4 curtains=fallstreaks(ray,distanceToSurface);
    vec4 wall=boundary(ray,distanceToSurface);
    curtains.rgb=curtains.rgb*(1.-wall.a)+wall.rgb+weatherGrid(ray,distanceToSurface);
    curtains.a=1.-(1.-curtains.a)*(1.-wall.a);
    vec4 steam=evaporation(ray,distanceToSurface);
    L=L*(1.-curtains.a)+curtains.rgb+rainbow(ray,distanceToSurface);
    L=L*(1.-steam.a)+steam.rgb;
    veil=1.-(1.-veil)*(1.-curtains.a)*(1.-steam.a);
    gl_FragColor=vec4(L,veil);
  }
`;

// Isolate true emitters before diffusion. A narrow and a very broad colour
// lobe preserve the colour of signs and sodium lamps through the ACES shoulder.
export const emitters = /* glsl */`
  uniform sampler2D source;
  uniform vec2 pixel;
  void main(){
    vec3 glow=vec3(0.);
    for(int i=0;i<4;i++){
      vec2 d=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.);
      vec3 L=texture2D(source,uv0+d*pixel).rgb;
      float peak=max(L.r,max(L.g,L.b));
      glow+=L*smoothstep(.5,1.5,peak)/(1.+peak*.028);
    }
    gl_FragColor=vec4(.25*glow,1.);
  }
`;
export const diffuse = /* glsl */`
  uniform sampler2D emission;
  uniform vec2 axis;
  void main(){
    vec3 L=texture2D(emission,uv0).rgb*.144;
    for(int i=1;i<=6;i++){
      float t=float(i)*1.81-1.;
      float w=exp(-t*t*.013);
      L+=w*(texture2D(emission,uv0+axis*t).rgb+texture2D(emission,uv0-axis*t).rgb)*.114;
    }
    gl_FragColor=vec4(L,1.);
  }
`;
