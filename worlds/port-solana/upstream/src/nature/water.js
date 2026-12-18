import {shallowMaterial} from './basins.js';
import * as T from 'three';
import { windRipples } from './wrack.js';
import { lace } from './foam.js';
import { planktonMap } from './plankton.js';
import { swellTexture,offshore } from './pelagic.js';
import { tideline } from './strand.js';
import { reflections,trace } from './reflections.js';

const TAU = Math.PI * 2;
const swell = [ // unit direction (towards land), amplitude, wavelength, phase
  [-.985, .172, .163, 15.8, 0], [-.94,-.342,.105, 9.2, 1.73],
  [-.8,.6,.073,6.2,3.7], [-.993,-.118,.049,3.9,2.23],
  [-.31,-.951,.029,2.6,5.91], [-.77,.638,.022,1.71,4.31],
];
const waveCode = swell.map(([dx,dz,a,l,p]) =>
  `wave(vec2(${dx},${dz}), ${a}, ${(TAU/l).toFixed(6)}, ${Math.sqrt(9.81*TAU/l).toFixed(6)}, ${p.toFixed(3)});`).join('\n');

// A tileable slope field. Blue packs a warped cellular distance for
// refracted caustics and offshore whitecaps. Alpha drives shore turbulence.
function surfaceMap(rng) {
  const n = 512, size = n*n, vals = new Float32Array(size), out = new Uint8Array(size*4);
  const field = k => Float32Array.from({length:k*k}, () => rng());
  const ease = t => t*t*(3-2*t);
  for (const f of [4,8,16,32,64,128]) {
    const r=field(f);
    for (let y=0,i=0;y<n;y++) {
      const v=y*f/n, a=Math.floor(v), b=(a+1)%f, fy=ease(v-a);
      for(let x=0;x<n;x++,i++) {
        const u=x*f/n, c=Math.floor(u), d=(c+1)%f, fx=ease(u-c);
        vals[i] += ((r[a*f+c]*(1-fx)+r[a*f+d]*fx)*(1-fy)
                  +(r[b*f+c]*(1-fx)+r[b*f+d]*fx)*fy-.5)*Math.pow(f/4,-.8);
      }
    }
  }
  const k=24, cx=field(k), cy=field(k);
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++) {
    const dx=vals[y*n+(x+1)%n]-vals[y*n+(x+n-1)%n];
    const dz=vals[(i+n)%size]-vals[(i+size-n)%size];
    const u=x*k/n+vals[i]*1.65, v=y*k/n+vals[(i+82317)%size]*1.65;
    let a=10,b=10;
    for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++)for(let h=Math.floor(u)-1;h<=Math.floor(u)+1;h++) {
      const m=(j+k)%k*k+(h+k)%k, q=(h+cx[m]-u)**2+(j+cy[m]-v)**2;
      if(q<a){b=a;a=q;}else if(q<b)b=q;
    }
    out[4*i]=T.MathUtils.clamp(128+dx*3300,0,255);
    out[4*i+1]=T.MathUtils.clamp(128+dz*3300,0,255);
    out[4*i+2]=255*Math.exp(-7*(Math.sqrt(b)-Math.sqrt(a)));
    out[4*i+3]=T.MathUtils.clamp(128+vals[i]*212,0,255);
  }
  const map=new T.DataTexture(out,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function shore(city,z) {
  if(!city) return 1250;
  if(city.shoreX)return city.shoreX(z);
  let a=1160,b=1320;
  for(let i=0;i<13;i++) {
    const x=(a+b)*.5;
    if(city.groundHeight(x,z)>0)a=x;else b=x;
  }
  return (a+b)*.5;
}

function terrain(city) {
  const n=768, data=new Uint8Array(n*n);
  for(let j=0,i=0;j<n;j++)for(let h=0;h<n;h++,i++) {
    const x=((h+.5)/n-.5)*3200, z=((j+.5)/n-.5)*3200;
    data[i]=T.MathUtils.clamp(128-12*(city?city.groundHeight(x,z):x>1150?(1250-x)*.03:-4),0,255);
  }
  const depth=new T.DataTexture(data,n,n,T.RedFormat);
  depth.magFilter=depth.minFilter=T.LinearFilter; depth.needsUpdate=true;
  const coast=new Uint8Array(4096);
  for(let i=0;i<2048;i++){
    const x=Math.round(T.MathUtils.clamp(shore(city,((i+.5)/2048-.5)*3200)-1186,0,127.998)*512);
    coast[i*2]=x>>8;coast[i*2+1]=x&255;
  }
  const edge=new T.DataTexture(coast,1,2048,T.RGFormat);
  edge.magFilter=edge.minFilter=T.LinearFilter;edge.needsUpdate=true;
  return {depth:{value:depth},edge:{value:edge}};
}

const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime, uRain;
uniform vec2 uWind;
uniform sampler2D edge;
varying vec3 vP, vN;
varying vec4 vCoast;
vec3 dP=vec3(0.);
vec2 q, slope=vec2(0.);
float dist,wind;
void wave(vec2 dir,float amp,float k,float omega,float phase) {
  float a=amp*wind*(1.-smoothstep(150.,610.,dist*k));
  float theta=dot(dir,q)*k-uTime*omega+phase;
  float c=cos(theta), s=sin(theta);
  dP.xz+=.54*dir*a*c;
  dP.y+=a*s;
  slope+=dir*(a*k*c);
}
void main() {
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  #ifdef SEA
    p.xz+=cameraPosition.xz;
  #endif
  q=p.xz;dist=length(q-cameraPosition.xz);
  float coast=q.x-(1186.+dot(texture2D(edge,vec2(.5,q.y/3200.+.5)).rg,vec2(127.5,.498046875)));
  float beach=smoothstep(1140.,1200.,q.x)*(1.-smoothstep(1475.,1580.,abs(q.y)));
  float ocean=max(smoothstep(1120.,1230.,q.x),smoothstep(1520.,1860.,abs(q.y)));
  ocean=max(ocean,smoothstep(2640.,3560.,-q.x));
  wind=.75+min(.078*length(uWind),.8)+.47*uRain;
  #ifndef SEA
    ocean=0.;beach=0.;
  #endif
  ${waveCode}
  float shoal=mix(1.,smoothstep(-2.,22.,coast),beach);
  float strength=mix(.064,ocean, ocean)*shoal;
  #ifdef POOL
    strength=.007;
  #endif
  float front=coast*.443+uTime*1.6+sin(q.y*.19)*.67+sin(q.y*.036+uTime*.19)*1.63;
  float breaker=pow(.5+.5*cos(front),5.);
  float surge=(.053+.078*cos(front-.45)+.021*sin(q.y*.55+uTime)+.011*sin(q.y*1.03+.72*uTime))*beach;
  p+=dP*strength;
  p.y+=mix(surge,0.,smoothstep(0.,6.,coast))+
        breaker*.22*beach*smoothstep(-1.,4.,coast)*(1.-smoothstep(9.,20.,coast));
  slope.x-=.17*sin(front)*beach*(1.-smoothstep(4.,17.,coast));
  vN=vec3(-slope.x*strength,1.,-slope.y*strength);
  vCoast=vec4(coast,front,beach,ocean);
  vP=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  #include <logdepthbuf_vertex>
}`;

const fragmentShader = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP,vN;
varying vec4 vCoast;
uniform vec3 uSunDir,uSunColor,uSkyAmbient,uFogColor,uMoonDir;
uniform float uNight,uTime,uRain,uFogDensity,uHazeHeight;
uniform vec2 uWind;
uniform sampler2D ripple,depth,berthShade;
uniform float useMarina;
uniform samplerCube skyRadiance;
  #ifdef CLOUD
    uniform sampler2D uCloudShadow;
    uniform vec4 uCloudShadowTransform;
  #endif
uniform float useSky;
uniform vec4 vessel[4];
uniform float speed[4];
uniform int boats;
${trace}
${lace}
#ifdef SEA
${offshore}
#endif
vec2 drops(vec2 p) {
  vec2 seed=floor(p);
  vec3 h=fract(vec3(seed.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  vec2 v=fract(p)-.28-.44*h.xy;
  float t=fract(uTime*1.76+h.z);
  float r=length(v)-.31*t;
  return normalize(v+.0001)*sin(146.*r)*exp(-42.*abs(r))*(1.-t);
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 V=cameraPosition-vP;
  float d=length(V);V/=max(d,.001);
  float coast=vCoast.x, surf=vCoast.z, sea=vCoast.w;
  vec2 p=vP.xz, adv=uTime*(vec2(-.31,.09)+uWind*.04);
  vec4 a=texture2D(ripple,(p-adv)*.052);
  vec4 b=texture2D(ripple,(p.yx+adv.yx*.54)*vec2(-.156,.156));
  vec4 c=texture2D(ripple,(p+adv.yx*.28)*.57);
  float rough=mix(.147,.274,sea)+.078*uRain+min(length(uWind)*.004,.08);
  #if !defined(SEA) && !defined(POOL)
    // Rainwater caught on a cracked inland slab has a tannin-rich
    // silt floor and is sheltered from most of the open-water fetch.
    bool enclosed=p.x< -1510. && vP.y>.14;
    if(enclosed)rough=.061+.073*uRain;
  #endif
  #ifdef POOL
    rough=.112;
  #endif
  vec2 tilt=((a.xy-.5)+.63*(b.yx-.5)+.42*(c.xy-.5))*rough;
  if(uRain>.005 && d<60.) tilt+=.25*uRain*(1.-smoothstep(15.,60.,d))*
    (drops(p*3.35)+drops(p.yx*4.23+42.));
  float wake=0.,farSea=0.,openFoam=0.,footprint=.0;
  vec4 rollers=vec4(0.);
  #ifdef SEA
    vec2 dx=dFdx(p),dy=dFdy(p);
    footprint=sqrt(abs(dx.x*dy.y-dx.y*dy.x));
    farSea=sea*max(smoothstep(86.,410.,d),smoothstep(21.,135.,cameraPosition.y));
    if(farSea>.001) {
      rollers=seaState(p,footprint,max(length(dx),length(dy)),uTime);
      float windWave=.71+min(.046*length(uWind),.54)+.33*uRain;
      vec2 swell=rollers.rg*vec2(.55,.39)*windWave;
      tilt=mix(tilt,.21*tilt+swell,farSea);
      openFoam=farSea*smoothstep(.33,.55,rollers.a)*smoothstep(.085,.36,rollers.b)*.39;
    }
    for(int i=0;i<4;i++) {
      if(i>=boats)break;
      vec2 offset=p-vessel[i].xy, dir=vessel[i].zw;
      float t=-dot(offset,dir);
      vec2 right=vec2(dir.y,-dir.x);
      float side=dot(offset,right);
      float ridge=abs(side)-.29*t-1.;
      float f=smoothstep(.2,3.,t)*(1.-smoothstep(5.,34.,t))*speed[i];
      tilt+=right*sign(side)*(.16*cos(ridge*2.4)*exp(-abs(ridge)))*f;
      wake+=f*(exp(-abs(ridge)*1.3)+.78*exp(-abs(side)*.55));
    }
  #endif
  vec3 N=normalize(vN+vec3(tilt.x,0.,tilt.y));
  vec3 R=reflect(-V,N);
  float nv=clamp(dot(N,V),0.,1.);
  
  float sunlight=max(0.,uSunDir.y);
  vec3 flux=uSkyAmbient+.31*uSunColor*sunlight;
  #ifdef CLOUD
    flux*=.72+.28*textureLod(uCloudShadow,p*uCloudShadowTransform.xy+uCloudShadowTransform.zw,0.).r;
  #endif
  vec3 reflected=mix(uFogColor,uSkyAmbient*1.33,smoothstep(.0,.48,R.y));
  if(useSky>.5)reflected=mix(reflected,textureLod(skyRadiance,vec3(R.x,abs(R.y),R.z),1.45).rgb,.91);
  #if !defined(SEA) && !defined(POOL)
    if(enclosed)reflected*=vec3(.25,.31,.22)*(.46+.56*a.a);
  #endif
  float viewCos=nv;
  if(useTrace>.5 && sea<.95 && d<600.) {
    // Use the mean wave slope across the reflected pixel only. Sun glitter,
    // wakes and the Fresnel term retain the fine-scale surface normal.
    float spread=smoothstep(10.,57.,d);
    vec2 low=textureLod(ripple,(p-adv)*.052,1.4+2.94*spread).xy-.5;
    vec2 slope=mix(tilt,rough*low,.975*spread);
    vec3 meanN=normalize(vN+vec3(slope.x,0.,slope.y));
    viewCos=mix(nv,clamp(dot(meanN,V),0.,1.),.72*spread);
    vec3 ray=reflect(-V,meanN);
    vec3 bounce=ray.y>.008?harbor(vP,ray,reflected,d,rough):reflected;
    reflected=mix(bounce,reflected,max(sea,smoothstep(400.,600.,d)));
  }
  // Air to seawater, n=1.333. The last few degrees of the view are
  // dominated by reflected sky, including masking by intervening crests.
  float f=mix(.063,.021,sea)+mix(.78,.65,sea)*pow(1.-viewCos,5.);
  if(farSea>.001){
    float fresnel=.02037+.97963*pow(1.-abs(dot(N,V)),5.);
    float horizon=smoothstep(-.135,.093,R.y);
    reflected*=mix(1.,mix(.43,1.,horizon),farSea);
    f=mix(f,fresnel,farSea);
  }
  float bed=(texture2D(depth,p/3200.+.5).r*255.-128.)/12.;
  bed=max(bed,max(.06*coast,(abs(p.y)-1510.)*.1));
  #ifdef SEA
    // The west edge of the depth map cuts through five canals. Clamping
    // that last column repeated each channel all the way to the horizon.
    // Extend the sloughs into a shallow estuary, then the deep sea.
    if(p.x< -1580.){
      float marsh=texture2D(ripple,p*.00091).a;
      float estuary=.43+.87*marsh+.021*max(0.,-p.x-2420.);
      bed=mix(bed,estuary,smoothstep(1580.,1790.,-p.x));
    }
  #endif
  bed=max(.025,bed+vP.y);
  float reef=0.;
  #ifdef SEA
    float shoalDist=max(coast,abs(p.y)-1510.);
    if(sea>.1&&p.x> -1800.&&shoalDist>38.&&shoalDist<1510.){
      vec3 shelf=shoalDepth(p,shoalDist,bed,uTime,footprint);
      float change=sea*smoothstep(-1800.,-1450.,p.x)*smoothstep(38.,144.,shoalDist)*(1.-smoothstep(1060.,1510.,shoalDist));
      bed=mix(bed,shelf.x,change);
      openFoam+=shelf.y*change*(.79+1.47*max(0.,rollers.a));
      reef=shelf.z*change;
    }
  #endif
  #ifdef POOL
    bed=1.35;
  #endif
  vec3 sand=vec3(.384,.353,.244);
  float caustic=pow(max(0.,1.-abs(a.z-b.z)),8.)*smoothstep(.23,.62,a.z+b.z);
  sand*=.93+.16*c.a+.45*caustic;
  vec3 blue=mix(vec3(.009,.101,.126),vec3(.006,.043,.094),smoothstep(2.,14.,bed));
  blue+=vec3(.004,.081,.059)*smoothstep(0.,.65,sea)*(1.-smoothstep(2.,8.,bed));
  blue=mix(blue,vec3(.009,.265,.244),smoothstep(.01,.76,reef)*.84);
  blue*=1.+farSea*(.56*rollers.b+.18*rollers.g);
  vec3 transmission=exp(-vec3(1.27,.54,.61)*bed/max(.60,nv));
  #ifdef POOL
    sand=vec3(.13,.55,.595);
  #endif
  #if !defined(SEA) && !defined(POOL)
    if(enclosed){
      float litter=smoothstep(.29,.79,b.a*.52+c.a*.41+.22*c.g);
      sand=mix(vec3(.018,.016,.007),vec3(.104,.079,.028),litter)*(.57+.56*b.w);
      blue=vec3(.009,.029,.024);
      transmission=exp(-vec3(1.2,2.5,4.2)*(.20+.45*a.a)/max(.27,nv));
      f=.034+.884*pow(1.-viewCos,4.6);
    }
  #endif
  vec3 water=mix(blue,sand,transmission)*flux;
  water+=vec3(.038,.22,.17)*uSunColor*max(0.,vP.y)*sea*
         pow(max(dot(-V,uSunDir),0.),4.);
  vec3 color=mix(water,reflected,f);
  if(useMarina>.5 && p.x>478. && p.x<558. && p.y> -256. && p.y<64.) {
    float ao=textureLod(berthShade,(p+tilt-vec2(478.,-256.))/vec2(80.,320.),.39).r;
    color*=.21+.79*ao;
  }
  #ifdef GRID
    if(uNight>.02 && sea<.5){
      vec3 specular;
      vec3 local=psLocalLighting(vP,N,.236,specular);
      color+=.057*local*vec3(.24,.62,.71)+.36*specular;
    }
  #endif
  vec3 H=normalize(V+uSunDir);
  float spec=clamp(dot(N,H),0.,1.);
  float gloss=mix(3000.,280.,smoothstep(10.,380.,d))*(1.-.45*uRain);
  float highlight=pow(spec,gloss)*(.024+f)*gloss*.055;
  if(farSea>.001) {
    // A bright, narrow solar reflection over a much softer shoulder.
    // Use the unsmoothed swell normal for small glints inside the path.
    float peak=mix(1420.,334.,smoothstep(3.,38.,footprint));
    float scintillation=pow(spec,peak)*peak*.043+.49*pow(spec,86.);
    float glint=scintillation*(.022+.61*f)*smoothstep(.0,.051,sunlight);
    highlight=mix(highlight,glint,farSea);
  }
  color+=uSunColor*highlight*pow(1.-uRain,3.);
  color+=vec3(.31,.42,.58)*uNight*(1.-uRain)*pow(max(0.,dot(R,uMoonDir)),900.)*.84;
  float foam=wake+openFoam;
  float stirred=wake*1.14+openFoam*.54;
  float lip=0.;
  vec3 wash=vec3(0.);
  if(surf>.01 && coast<32.) {
    stirred+=footPulseAt(p);
    float wave=.5+.5*cos(vCoast.y+(a.w-.5)*1.25+.32*(b.w-.5)+.49);
    float breaking=smoothstep(.56,.98,wave)*(1.-smoothstep(6.,24.,coast));
    float swash=1.-smoothstep(-1.6,1.75,coast);
    float fringe=1.-smoothstep(.008,.123,vP.y+.049*coast+.037*(b.w-.5));
    float sheet=.14+.71*breaking+.45*fringe+.13*swash;
    float elevation=coast<0.?1.91*(1.-exp(coast/39.)):-coast*(.057+.0008*coast);
    lip=surf*(1.-smoothstep(.01,.054,abs(vP.y-elevation+.003)));
    float crest=froth(p,vCoast.y,mix(min(1.,sheet),.61,lip),uTime);
    wash=washColor(crest,uSkyAmbient+.29*uSunColor*sunlight);
    foam+=surf*crest*max(.29+.64*swash,breaking)*(.78+.39*c.a);
    stirred+=surf*mix(.035*swash+crest*crest*(.39+.61*breaking)+.176*breaking,
                       .68*crest*crest,lip);
    color*=1.-.24*swash;
    color+=vec3(.144,.213,.21)*flux*breaking*(.09+b.w);
  }
  foam+=uRain*smoothstep(.29,.56,vP.y)*smoothstep(.15,.84,b.a+b.b)*sea;
  color=mix(color,flux*vec3(.69,.77,.80)*(.72+.38*c.w),clamp(foam,0.,1.));
  color=mix(color,wash,lip);
  color+=plankton(p,stirred,uNight,uTime);
  float fog=1.-exp(-uFogDensity*d*(.25+.75*exp(-max(0.,cameraPosition.y)*.45/max(2.,uHazeHeight))));
  float distant=mix(smoothstep(3400.,8700.,d),smoothstep(4700.,9300.,d),farSea);
  float scatter=fog*(1.-.31*farSea*(1.-uRain));
  // Meet the atmospheric horizon smoothly. Taking max of these two
  // optical depths produced a contour at their crossover at altitude.
  scatter=mix(max(scatter,distant),scatter+(1.-scatter)*distant,farSea);
  color=mix(color,uFogColor,scatter);
  #ifdef SEA
    // Decorrelate the low-contrast dusk ramp before the HDR buffer write.
    // Scale with linear radiance and taper to zero at the sky boundary.
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.00583715,-.06711056))))-.5;
    color*=1.+.023*noise*farSea*smoothstep(1280.,3200.,d)*(1.-smoothstep(.81,1.,scatter));
  #endif
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function water(game,root) {
  const {uniforms:u}=game;
  const uniforms={...u,...terrain(game.city),...reflections(game),ripple:{value:surfaceMap(game.rng('sea'))},
    skyRadiance:{value:null},useSky:{value:0},berthShade:{value:null},useMarina:{value:0},boats:{value:0},
    vessel:{value:Array.from({length:4},()=>new T.Vector4())},speed:{value:new Float32Array(4)}};
  uniforms.colonies={value:planktonMap(game)};
  uniforms.pulseCount={value:0};
  uniforms.pulses={value:Array.from({length:4},()=>new T.Vector4())};
  uniforms.swellField={value:swellTexture(game.rng('ocean:spectrum'))};
  const lights=game.render.lights;
  const grid=lights?.glsl?.includes('psLocalLighting');
  if(grid)Object.assign(uniforms,lights.uniforms);
  const cache={};
  function waterMaterial(kind='bay') {
    if(cache[kind])return cache[kind];
    if(kind==='shallow')return cache[kind]=shallowMaterial(game,uniforms);
    const mat=new T.ShaderMaterial({name:'Solana '+kind,uniforms,vertexShader,
      fragmentShader:grid?'#define GRID\n'+lights.glsl+'\n'+fragmentShader:fragmentShader,
      defines:kind==='ocean'?{SEA:1}:kind==='pool'?{POOL:1}:{},side:T.DoubleSide});
    if(u.uCloudShadow&&u.uCloudShadowTransform)mat.defines.CLOUD=1;
    game.render.prepareMaterial(mat,{wetness:false,key:'nature-water-'+kind});
    return cache[kind]=mat;
  }
  const n=game.render.quality==='low'?144:288;
  const geo=new T.PlaneGeometry(2,2,n,n).rotateX(-Math.PI*.5);
  const pos=geo.attributes.position;
  // Power-law spacing, sub-metre triangles near the viewer, 10 km at the edge.
  const spread=t=>t*29+Math.sign(t)*10200*Math.pow(Math.abs(t),10);
  for(let i=0;i<pos.count;i++) pos.setXYZ(i,spread(pos.getX(i)),0,spread(pos.getZ(i)));
  const mesh=new T.Mesh(geo,waterMaterial('ocean'));
  mesh.frustumCulled=false;mesh.name='Atlantic / Lumen Bay';mesh.userData.shadow='none';
  mesh.renderOrder=8;
  root.add(mesh);
  tideline(game,root,uniforms);
  windRipples(game,root,uniforms.ripple);
  const distances=new Float32Array(4);
  const {data:bed,width:side}=uniforms.depth.value.image;
  const cellsPerMetre=side/3200;
  // Reuse the bathymetry grid that was already baked for the sea floor.
  // Exact shoreline queries are only needed in mixed cells, on very
  // shallow shelves, and beyond the boundary of the texture.
  function floating(x,z){
    const ix=Math.floor(x*cellsPerMetre+side*.5-.5);
    const iz=Math.floor(z*cellsPerMetre+side*.5-.5);
    if(ix>=0&&iz>=0&&ix<side-1&&iz<side-1){
      const n=ix+iz*side,a=bed[n],b=bed[n+1],c=bed[n+side],d=bed[n+side+1];
      if(Math.max(a,b,c,d)<126)return false;
      if(Math.min(a,b,c,d)>129)return true;
    }
    return game.city?.isWater?.(x,z);
  }
  function update() {
    const sky=game.render.envMap || game.scene.environment;
    uniforms.useSky.value=sky?.isCubeTexture?1:0;
    uniforms.skyRadiance.value=sky?.isCubeTexture?sky:null;
    let count=0;
    const list=game.vehicles?.list,eye=game.camera.position;
    distances.fill(640*640);
    if(list)for(let i=0;i<list.length;i++) {
      const v=list[i],p=v.position;
      if(!p||p.y>8.5||p.y< -1)continue;
      const speed=Math.abs(v.speed??0);
      if(speed<.24)continue;
      const ship=v.type==='boat_speed'||v.type==='boat';
      // Keep a fixed shader budget while always showing nearby wakes, even
      // when the traffic pool is ordered by spawn time across the city.
      const d=(p.x-eye.x)**2+(p.z-eye.z)**2;
      if(d>=distances[3])continue;
      if(!ship&&(p.y>6.5||!floating(p.x,p.z)))continue;
      let slot=3;
      while(slot&&d<distances[slot-1]){
        distances[slot]=distances[slot-1];
        uniforms.vessel.value[slot].copy(uniforms.vessel.value[slot-1]);
        uniforms.speed.value[slot]=uniforms.speed.value[slot-1];
        slot--;
      }
      distances[slot]=d;
      const yaw=v.heading??v.yaw??0;
      uniforms.vessel.value[slot].set(p.x,p.z,Math.sin(yaw),Math.cos(yaw));
      uniforms.speed.value[slot]=Math.min(1,speed*.12)*(ship?1:1-Math.max(0,p.y-1)/6);
      count=Math.min(count+1,4);
    }
    uniforms.boats.value=count;
  }
  function heightAt(x,z) {
    const t=u.uTime.value;
    let h=0;
    for(const [dx,dz,a,l,p] of swell)h+=a*Math.sin((dx*x+dz*z)*TAU/l-t*Math.sqrt(9.81*TAU/l)+p);
    const smooth=T.MathUtils.smoothstep, absZ=Math.abs(z);
    const ocean=Math.max(smooth(x,1120,1230),smooth(absZ,1520,1860));
    const beach=smooth(x,1140,1200)*(1-smooth(absZ,1475,1580));
    const wind=.75+Math.min(.078*u.uWind.value.length(),.8)+.47*u.uRain.value;
    const swellY=h*wind*(.064+(ocean-.064)*ocean);
    if(!beach)return swellY;
    const coast=x-shore(game.city,z);
    const front=coast*.443+t*1.6+Math.sin(z*.19)*.67+Math.sin(z*.036+t*.19)*1.63;
    const surge=.053+.078*Math.cos(front-.45)+.021*Math.sin(z*.55+t)+.011*Math.sin(z*1.03+.72*t);
    const breaker=(.5+.5*Math.cos(front))**5;
    return swellY*(1-beach*(1-smooth(coast,-2,22)))+beach*(
      surge*(1-smooth(coast,0,6))+breaker*.22*smooth(coast,-1,4)*(1-smooth(coast,9,20)));
  }
  return {waterMaterial,heightAt,update,setMarinaMask(map){
    uniforms.berthShade.value=map;uniforms.useMarina.value=1;
  }};
}
