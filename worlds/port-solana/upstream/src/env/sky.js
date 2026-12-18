import * as T from 'three';
import { coastline } from './horizon.js';
import { lunar } from './lunar.js';
import { createPasses, bakeAir, sampleAtmosphere } from './atmosphere.js';
import { createClouds, cloudSampling } from './clouds.js';
import { addOptics } from './optics.js';
import { createProbe } from './reflection.js';
import { orbitalParameters, buildThread, orbit } from './orbit.js';

const celestial = /* glsl */`
  uniform float uTime;
  float hash(vec2 x) {
    vec3 p=fract(vec3(x.xyx)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float valueNoise(vec2 x) {
    vec2 p=floor(x),d=fract(x);
    d=d*d*(3.-2.*d);
    return mix(mix(hash(p),hash(p+vec2(1.,0.)),d.x),
               mix(hash(p+vec2(0.,1.)),hash(p+vec2(1.,1.)),d.x),d.y);
  }
  float nebula(vec2 p) {
    return valueNoise(p)*.54+valueNoise(p*2.37)*.27+valueNoise(p*5.15)*.13+valueNoise(p*12.)*.06;
  }
  uniform float openNight;
  vec3 stars(vec3 dir) {
    vec2 p=dir.xz/(1.+max(0.,dir.y))*132.;
    vec2 cell=floor(p);
    float id=hash(cell);
    vec2 delta=fract(p)-.15-.7*vec2(hash(cell.yx-5.),hash(cell+49.));
    float d=length(delta);
    float high=smoothstep(.13,.59,dir.y);
    float dark=clamp((1.-urban)+openNight*high,0.,1.);
    float stripe=dot(dir,vec3(.43,.41,-.805))+(valueNoise(p*.075)-.5)*.117;
    float galaxyDust=nebula(p*.13);
    float crest=exp(-stripe*stripe*22.);
    float rift=stripe+(galaxyDust-.48)*.24;
    float band=crest*smoothstep(.19,.75,galaxyDust)*(.23+.77*nebula(p*.63));
    band*=1.-.89*exp(-rift*rift*1100.);
    float bright=smoothstep(.99938,1.,id);
    float visibility=mix(bright,smoothstep(.961-.037*band,1.,id)*pow(id,39.),dark);
    float energy=visibility*(.59+.61*band)*(.84+.16*sin(64.*id+uTime*3.));
    float s=exp(-d*d*149.)*energy;
    vec3 sky=s*mix(vec3(.65,.78,1.),vec3(1.,.81,.64),hash(cell+7.));
    sky+=mix(vec3(.018,.021,.034),vec3(.029,.021,.018),galaxyDust)*band*dark;
    return sky*smoothstep(.06,.37,dir.y)*uNight;
  }
`+lunar+/* glsl */`
  vec3 sun(vec3 dir, bool probe) {
    float ds=distance(dir,uSunDir);
    float radius=.0066;
    float x=ds/radius;
    float limb=.37+.63*sqrt(max(0.,1.-x*x));
    float disc=limb*(1.-smoothstep(radius-.00055,radius+.00055,ds));
    float corona=.047*exp(-ds*14.)+.21*exp(-ds*63.);
    return uSunColor*(corona+(probe?1.:22.)*disc)*(1.-stratus);
  }
`;

const compose = /* glsl */`
  uniform vec3 uLightningDir;
  uniform float uSeaFog;
  uniform highp sampler3D vapour;
` + coastline + /* glsl */`
  vec3 skyRadiance(vec3 ray, bool probe) {
    vec3 L=airLight(ray);
    float altitude=probe?0.:max(0.,cameraPosition.y);
    float highView=smoothstep(80.,1250.,altitude);
    if(ray.y<0.){
      vec3 base=mix(L,uFogColor*.94,uSeaFog*.80);
      L=openSea(ray,probe?vec3(0.):cameraPosition,base);
    }else{
      L+=sun(ray,probe)*smoothstep(.0,.006,ray.y);
      if(uNight>.001) {
        float lunarVis=smoothstep(0.,.065,uMoonDir.y)*uNight*(1.-stratus);
        float disc=1.-smoothstep(.00892,.00908,distance(ray,uMoonDir));
        L*=1.-.42*lunarVis*disc;
        L+=moon(ray)*lunarVis+(probe?vec3(0.):stars(ray)*(1.-disc)*(1.-stratus));
        if(!probe)L+=(orbitTraffic(ray)+ionosphere(ray))*uNight*(1.-stratus);
      }
      L=orbitalRing(L,ray,probe);
      if(ray.y>0.) {
        vec2 high=ray.xz/(ray.y+.07);
        vec2 flow=vec2(high.x*1.3+high.y*.5,high.y*4.5+high.x*1.3);
        flow.y+=nebula(high*1.8)*.72;
        float cirrus=smoothstep(.49,.82,nebula(flow*6.6+nebula(flow*.49)*3.8+uTime*.004));
        cirrus*=.031*smoothstep(.08,.56,ray.y)*(1.-stratus);
        L=mix(L,uSkyAmbient*1.3+uSunColor*.245,cirrus);
        vec4 cloud=resolvedCloud(ray);
        float edge=smoothstep(.0,.022+.046*highView,ray.y);
        L=mix(L,L*cloud.a+cloud.rgb,edge);
        if (!probe && flash>.001) {
          // Channel behind different thicknesses of vapour and anvil. Keep
          // fast changes independent of reprojection and reflection history.
          float d=distance(ray,uLightningDir);
          float folds=nebula(high*3.8+nebula(high*1.1));
          float veil=(1.-cloud.a)*(.22+.78*smoothstep(.25,.73,folds));
          float scatter=exp(-d*d*11.3)*1.01+exp(-d*14.)*2.45;
          L+=edge*flash*vec3(.54,.69,1.)*((.087+scatter)*veil+.11*exp(-d*4.));
        }
      }
      L=mix(L,uFogColor*(.94+.09*ray.y),uSeaFog*(.28+.52*exp(-max(.0,ray.y)*6.)));
    }
    return L;
  }
`;

export function createSky(game, projectors) {
  const pass = createPasses(game.renderer);
  const orbitState=orbitalParameters(game);
  const uniforms = {
    ...game.uniforms, ...orbitState.uniforms,
    openNight: { value: 0 }, urban: { value: 1 }, cover: { value: 0 }, stratus: { value: 0 }, storm: { value: 0 }, flash: { value: 0 },
  };
  const updateAir = bakeAir(pass, uniforms);
  const updateClouds = createClouds(game, pass, uniforms);
  const shader = sampleAtmosphere + cloudSampling + celestial + orbit + compose;
  const updateProbe = createProbe(game, pass, uniforms, shader);
  const updateLift=buildThread(game,uniforms,cloudSampling);
  addOptics(game, pass, { ...uniforms, ...projectors });
  const dome = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms,
    vertexShader: `
      varying vec3 vRay;
      void main(){
        vRay = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: shader + `
      varying vec3 vRay;
      void main(){
        gl_FragColor=vec4(skyRadiance(normalize(vRay),false),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.name = 'Marine atmosphere';
  dome.frustumCulled = false;
  dome.userData.shadow = 'none';
  dome.renderOrder = 999;
  // Cool diffuse bounce from the open ocean remains visible under overhangs.
  const bounce = new T.HemisphereLight(0xa8cfff, 0x958784, 0);
  bounce.name = 'Marine sky fill';
  game.scene.add(dome, bounce);
  return {
    update(dt, cover, overcast, storm, flash, urban, snap) {
      const low = 1 - T.MathUtils.smoothstep(game.uniforms.uSunDir.value.y, .25, .7);
      const night = game.uniforms.uNight.value;
      bounce.intensity = T.MathUtils.lerp((.07 + .32 * low) * (1 - .72 * overcast),
        (.29 + .17 * urban) * (1 - .63 * overcast), night);
      const x=game.camera.position.x;
      const fade=T.MathUtils.smoothstep;
      const bay=fade(x,387,553)*(1.-fade(x,781,931));
      uniforms.openNight.value=.90*Math.max(bay,fade(x,1165,1550),.44*fade(game.camera.position.y,130,750));
      uniforms.urban.value = urban;
      uniforms.cover.value = cover;
      uniforms.stratus.value = overcast;
      uniforms.storm.value = storm;
      uniforms.flash.value = flash;
      orbitState.update();
      updateLift();
      updateAir();
      updateClouds(dt, snap);
      updateProbe(dt, snap);
    },
  };
}