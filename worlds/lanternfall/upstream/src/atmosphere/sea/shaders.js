import { wakeGLSL } from '../wake.js';
import { shoreGLSL } from '../surf.js';
import { waveGLSL } from './waves.js';
import { tideGLSL } from '../coast/tidal.js';
import { cloudDensityShader } from '../clouds/shaders.js';

const common = /* glsl */ `
uniform vec3 uOrigin, uSky, sun;
uniform float uBase, time, storm, flash;
uniform sampler2D uSurface;
const vec2 wind = vec2(.429,-.903);
const mat2 turn = mat2(.79015,.61292,-.61292,.79015);
float sat(float v) { return clamp(v,0.,1.); }
`;
const io = /* glsl */ `
varying vec3 vNormal, vWorld;
varying vec3 vPressure;
varying float vStack;
varying vec2 vTravel;
`;

export const vertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${waveGLSL}
${common}
${io}
uniform vec4 uGrid;
uniform vec3 uEyeDelta;
uniform mat3 uRayDelta;
#if STACK_COUNT > 0
uniform vec4 uStacks[STACK_COUNT];
#endif
void main() {
  float radius = uGrid.x * (exp(position.y * uGrid.y)-1.);
  float stepLength = max(uGrid.z*uGrid.y*(radius+uGrid.x),radius*uGrid.w);
  vec2 coord = uOrigin.xz + radius * position.xz;
  vec2 pressure;
  vec3 amp = surface(coord,time+16.,stepLength,vNormal,pressure);
  coord += amp.xy;
  float curvature = dot(coord-uOrigin.xz,coord-uOrigin.xz)/12400000.;
  vWorld = vec3(coord.x,amp.z-curvature,coord.y);
  vPressure = vec3(pressure,amp.z);
  vStack = 1.e5;
  #if STACK_COUNT > 0
  for (int i=0;i<STACK_COUNT;i++) {
    vec4 stack = uStacks[i];
    vStack = min(vStack,length(coord-stack.xy)-stack.z);
  }
  #endif
  vec3 relative = vWorld - uOrigin;
  vec3 hop=uEyeDelta+uRayDelta*relative;
  vec2 shift=hop.xz-relative.xz*(hop.y/min(-.5,relative.y));
  vTravel=shift*(1.17/max(1.,.87*length(shift)));
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*relative,1.);
  gl_Position.z = min(gl_Position.z,gl_Position.w*.9999999);
  #include <logdepthbuf_vertex>
}
`;

export const fragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${common}
${io}
${tideGLSL}
#ifdef WAKE
${wakeGLSL}
#endif
#ifdef SURVEY
${shoreGLSL}
#endif

#ifdef CLOUD_CAST
uniform highp sampler3D water;
${cloudDensityShader}
#endif

// Combine the spatial footprint of the pixel and the distance travelled
// within one shutter sample. Preserve glints and foam edges transverse to
// the motion using the surface texture's anisotropic sampler.
vec4 swept(vec2 uv,vec2 motion) {
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  float size=max(dot(dx,dx),dot(dy,dy));
  float run=dot(motion,motion);
  if(run>size) {
    dx=motion;
    dy=vec2(-motion.y,motion.x)*sqrt(size/max(1e-12,run));
  }
  return textureGrad(uSurface,uv,dx,dy);
}
float shadowOnSea(vec2 p) {
  #ifdef CLOUD_CAST
    vec3 l = sun/max(.08,sun.y);
    vec3 q = vec3(p.x,0.,p.y)*.001;
    float density = waterMass(q+1.08*l,.5,true)*.72
                  + waterMass(q+1.51*l,.63,true)
                  + waterMass(q+2.12*l,.85,true)*.91;
    return .20+.80*exp(-4.6*density);
  #else
    float cover = texture2D(uSurface, (p - time*vec2(16.,-9.)) * .00029).b;
    return 1.-.76*smoothstep(.44,.78,cover);
  #endif
}

// Rough dielectric at the air-water boundary. Variance lost to mipmaps
// reappears in the width of the sun's reflected path.
float highlight(vec3 N, vec3 V, float nv, float width) {
  vec3 H = normalize(V+sun);
  float nl = max(0.,dot(N,sun)), nh = max(0.,dot(N,H));
  float a2=width*width;
  float d=1.-nh*nh*(1.-a2);
  float D = a2/(3.14159265*d*d);
  float smith = .5/max(.008,nv*sqrt(nl*nl*(1.-a2)+a2)+nl*sqrt(nv*nv*(1.-a2)+a2));
  float fresnel = .0204 + .9796*pow(1.-sat(dot(V,H)),5.);
  return min(D*smith*fresnel*nl, 4.25);
}

vec3 reflectedSky(vec3 ray, vec2 p, float direct) {
  float y = max(ray.y,0.);
  vec2 uv = (ray.xz / max(.16,y+.12) + p*.00077) * .125;
  float overcast = texture2D(uSurface,uv,1.5).b;
  float cloud = smoothstep(.45,.73,overcast+.32*storm);
  vec3 vault = mix(vec3(.044,.184,.484),vec3(.085,.155,.24),storm);
  vec3 sky = mix(uSky,vault,1.-exp(-4.2*y));
  vec3 underside = vec3(.21,.318,.434) * (1.-.46*storm);
  vec3 banks = underside+vec3(.82,.77,.68)*smoothstep(.47,.91,overcast)*direct;
  sky = mix(sky,banks,cloud*.79);
  // A ray reflected below the macro-horizon sees the shaded face of
  // the next wave, rather than a second image of the sky.
  return mix(vec3(.014,.109,.141),sky,smoothstep(-.16,.16,ray.y));
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 V = uOrigin-vWorld;
  float distanceToEye = max(.01,length(V));
  V /= distanceToEye;
  vec2 p = vWorld.xz;
  vec2 coast = tide(p);
  float shore = min(vStack,coast.x);
  #ifdef SURVEY
    float contour=relief(p).y;
    shore=mix(shore,contour,validity(p));
  #endif
  float turbidity = exp(-max(0.,shore)*.027);
  vec2 footprints = max(abs(dFdx(p)),abs(dFdy(p)));
  float texel = min(16.,length(footprints));
  float rough = smoothstep(.008,.38,texel);
  vec2 current = p - .41*time*wind;
  vec4 whirl = swept(current*.01357,vTravel*.01357);
  vec2 curl = (whirl.rg-.5)*.35;
  vec4 crosswave = swept(turn*(p - 1.72*time*wind)*.041,turn*vTravel*.041);
  vec4 chop = swept((p - 1.12*time*wind)*.1097 + curl*.042,vTravel*.1097);
  vec4 ripple = swept(turn*(p - .56*time*wind)*.437 + curl*.19,turn*vTravel*.437);
  vec4 capillary = swept((p - .19*time*wind)*1.92 + curl*.52,vTravel*1.92);
  float reefNoise = texture2D(uSurface,p*.00093 - time*wind*.002).b;
  float windStress = .67 + .59*reefNoise;
  vec2 slope = (whirl.rg-.5)*.147+(crosswave.rg-.5)*.344 + (chop.rg-.5)*.266
             + (ripple.rg-.5)*.181 + (capillary.rg-.5)*.124;
  vec3 n = normalize(vNormal);
  n.xz += slope * windStress * (1.+storm*.31);
  n = normalize(n);
  float nv = max(.014,dot(n,V));
  vec3 reflection = reflect(-V,n);
  float cloud = shadowOnSea(p);
  float direct = cloud * coast.y * (1.-.79*storm) * smoothstep(-.1,.19,sun.y);
  #ifdef WAKE
    // Shadow of the passing silhouette and direct reflection from the two
    // hot exhausts in the tips of water facets facing the nozzles.
    vec3 over=uPilot-vWorld;
    vec2 k=over.xz-sun.xz*over.y/max(.15,sun.y);
    float outline=abs(k.x)-mix(1.05,8.2,smoothstep(-9.,5.,-k.y));
    float cover=(1.-smoothstep(-.78,.96,outline))*(1.-smoothstep(5.5,9.7,abs(k.y)));
    direct*=1.-uWake*cover*.87*(1.-smoothstep(16.,45.,over.y));
  #endif
  float incidence = sat(dot(n,sun));
  float forwardScatter = pow(sat(dot(-V,sun)),3.);
  float compression = vPressure.x*.79 + vPressure.y*.38;
  float crest = smoothstep(.10,.48,compression+.14*vPressure.z);
  float backlit = (1.-incidence)*(.34+forwardScatter*1.7)*crest;
  float shallows = sat(.65*reefNoise + .52*turbidity + .17*whirl.b);
  vec3 column = mix(vec3(.003,.058,.118),vec3(.012,.407,.372),shallows);
  column *= .47 + direct*(.26+1.08*incidence);
  column *= (.81+.27*sat(vPressure.z+.42))*(.85+.27*reefNoise);
  column += vec3(.015,.382,.287)*direct*(backlit+.19*crest);
  float fresnel=.0204+.9796*pow(1.-nv,5.);
  fresnel *= 1.-.42*rough;
  vec3 sky = reflectedSky(reflection,p,direct);
  #ifdef SURVEY
    if (fresnel>.034) sky=reflectCoast(p,reflection,sky,contour,rough,distanceToEye);
  #endif
  sky *= .62 + .36*coast.y;
  vec3 color = mix(column,sky,fresnel);
  float travel=length(vTravel);
  float glint = highlight(n,V,nv,mix(.034,.156,max(rough,.51*smoothstep(.08,.49,travel))));
  color += direct * vec3(1.,.916,.782) * 3.9*glint;
  color += flash*vec3(.16,.224,.396)*(.28+1.1*fresnel);

  // White water appears where the horizontal mapping folds. Oscillatory
  // wash at the waterline pushes froth, then leaves thin lacy remnants.
  float structure = .51*(whirl.b-.5)+.31*(chop.b-.5)+.18*(ripple.b-.5);
  // Refracted swell, stranded froth and turbulent backwash all have
  // different length scales. Keep only a broken fringe at the boundary,
  // never an opaque disk filling the footprint of a stack.
  vec2 shoalUV = turn*(current + 1.4*curl + crosswave.rg*.72);
  float shoal = texture2D(uSurface,shoalUV*.00673).b-.5;
  float eddy = texture2D(uSurface,shoalUV*.0387 + curl*.08).b-.5;
  float band = shore - 8.4*shoal - 4.2*eddy - 3.7*structure;
  float wash = band - 1.84*vPressure.z;
  float surge = .5+.5*sin(.68*wash+2.8*whirl.b+2.19*time+3.1*eddy);
  float white = (.73+.24*surge) * (1.-smoothstep(-.6,9.7,wash));
  float sheet = (1.-smoothstep(2.,19.,wash))*pow(surge,3.)*.49;
  float holes = .53*eddy+.57*structure+.21*(chop.a-.5);
  float edge = (white+sheet)*smoothstep(-12.,-1.,band)*clamp(.81+1.75*holes,.19,1.09);
  edge+=.66*(1.-smoothstep(0.,3.4,shore))*(.74+.44*chop.b);
  edge *= 1.-smoothstep(2200.,3800.,distanceToEye);
  float pressure = compression + .59*structure + .063*crosswave.b;
  // A narrow nonlinear crest threshold would otherwise bring single
  // separated peaks back out of the filtered water texture on pull-up.
  float glide=smoothstep(.31,.99,travel);
  float w=.055*smoothstep(.077,.46,travel)+.107*glide;
  float breakers = smoothstep(.334-w,.521+w,pressure);
  float threads = smoothstep(.16,.376,pressure)*smoothstep(.512,.764,chop.b)*.37*(1.-.82*glide);
  #ifdef WAKE
    if (uWake>0.) {
      float seconds=wakeAge(p.y-10.);
      vec4 path=footprintAt(seconds);
      float shift=p.x-path.x-max(seconds,0.)*4.86;
      vec2 sideWave=surgeAt(seconds,sign(shift),path.y);
      float strut=abs(shift) + 2.78*structure + 3.1*eddy;
      float radius=2.35+(15.1+3.92*sideWave.y)*(1.-exp(-max(seconds,0.)*5.45));
      float fan=1.-smoothstep(1.,2.63+6.*max(seconds,0.),abs(strut-radius));
      float whitewater=1.-smoothstep(.5*radius,1.42*radius,strut);
      float rush=path.z*smoothstep(-.019,.025,seconds)*(1.-smoothstep(.26,.78,seconds));
      float churn=smoothstep(.25,.67,chop.b+.31*eddy+.25*whirl.r-.09);
      edge+=rush*((.43+.33*sideWave.x)*fan+(.27+.46*churn)*whitewater)
            *(.75+1.74*structure+1.17*eddy)*(.57+.68*sideWave.x);
      color+=rush*vec3(.013,.117,.08)*whitewater;
      vec3 ignition=over+vec3(0.,0.,13.);
      float gleam=pow(sat(dot(reflection,normalize(ignition))),15.);
      color+=vec3(.056,.51,1.03)*gleam*exp(-.001*dot(ignition,ignition));
    }
  #endif
  float air = sat(edge+breakers+.19*structure+threads);
  float cells = .55*chop.a + .30*ripple.a + .15*capillary.a;
  float textureFoam = .281 + .40*ripple.b + .34*capillary.b + .267*chop.b;
  float membranes=mix(ripple.a,capillary.a,.68);
  textureFoam*=.84+.38*(1.-smoothstep(.0,.67,membranes));
  float lace = (1.-smoothstep(.08,.42,cells))*.41;
  float bubbles = sat(air*(.72+lace)+smoothstep(.14,.86,air)*.34);
  float froth = smoothstep(.04,.93,bubbles);
  float bubbleMask=.32*smoothstep(.46,.94,membranes)*smoothstep(.22,.74,capillary.b);
  froth=mix(froth*(1.-bubbleMask),air*.85,glide*.89);
  vec3 foam = vec3(.255,.374,.429)*(.99-.4*storm);
  foam += vec3(1.,.967,.873)*direct*(.52+incidence*.92);
  foam += flash*vec3(.23,.38,.63);
  color = mix(color,foam*textureFoam,froth*.94);
  float explosion=smoothstep(3.4,3.49,time)*(1.-smoothstep(3.56,4.14,time));
  if(explosion>.0){
    vec3 toFlame=vec3(42.,17.,-1001.)-vWorld;
    float r2=dot(toFlame,toFlame);
    float specular=pow(sat(dot(normalize(toFlame),reflection)),11.);
    color+=vec3(1.,.278,.054)*explosion*(.18+4.1*specular)*1360./(470.+r2);
  }

  float through=1.-smoothstep(.17,.82,V.y);
  float haze = 1.-exp(-distanceToEye * (.000149+.00016*storm)*(.42+.58*through)/(1.+.00032*uOrigin.y));
  float tangent = length(p-uOrigin.xz)*inversesqrt(12400000.*uOrigin.y);
  haze = max(haze,smoothstep(.58,.99,tangent));
  vec3 airColor = uSky + vec3(.33,.28,.19)*direct*forwardScatter;
  color = mix(color,airColor,haze);
  float alpha = 1.-smoothstep(6000.,18000.,uOrigin.y);
  gl_FragColor=vec4(color,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const sprayVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${common}
${waveGLSL}
attribute vec3 scatterSeed;
uniform float uSize;
varying vec3 vTint;
varying float vOpacity;
void main() {
  float life=.32+scatterSeed.z*.61;
  float age=fract(time/life+position.y);
  vec2 anchor=mod(position.xz-uOrigin.xz+79.,158.)-79.;
  vec2 pressure;
  vec3 normal;
  vec3 D=surface(anchor+uOrigin.xz,time+16.-age*life,0.,normal,pressure);
  vec2 drift=wind*(1.95+scatterSeed.y*3.46)+2.5*(scatterSeed.xz-.5);
  vec2 xz=anchor+D.xy+age*life*drift;
  float elevation=D.z+4.905*life*life*age*(1.-age)+.038;
  vec3 p=vec3(xz.x,elevation-uOrigin.y,xz.y);
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
  float lift=smoothstep(.29,.50,.76*pressure.x+.42*pressure.y+.058*D.z);
  float fade=(1.-smoothstep(49.,76.,length(anchor))) * (1.-smoothstep(49.,82.,uOrigin.y));
  float size=mix(.027,.235,pow(scatterSeed.y,5.));
  float d=size*uSize*projectionMatrix[1][1]/max(.04,clip.w);
  vOpacity=lift*fade*sin(3.14159*age)*min(1.,d*d)*(.93-.65*scatterSeed.y);
  vTint=vec3(1.48,1.60,1.62)*(1.-.53*storm)+flash*vec3(.32,.55,.91);
  gl_Position=vOpacity>.008?clip:vec4(2.,0.,0.,1.);
  gl_PointSize=clamp(d,1.,56.);
  #include <logdepthbuf_vertex>
}`;

export const sprayFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 vTint;
varying float vOpacity;
void main(){
  #include <logdepthbuf_fragment>
  vec2 q=gl_PointCoord-.5;
  float alpha=vOpacity*exp(-dot(q,q)*15.);
  gl_FragColor=vec4(vTint,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;



