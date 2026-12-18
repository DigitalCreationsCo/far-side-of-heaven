import { curtainGLSL } from './front.js';
import { waterGLSL } from './wet.js';

// Distant precipitation and close evaporation in the same depth-clipped
// integration as the sea haze. Distances in metres, sun vectors point out.
export const showers = /* glsl */`
  uniform float uStorm,uRainbow,uSteam,uLightning;
  uniform vec3 uLightningDir, uLightningOrigin;
  uniform vec4 uVolumeGains;
  uniform sampler2D streetMap;
  uniform float uLattice,systemPhase;
  uniform vec4 bandShadow;
  ${curtainGLSL}
  ${waterGLSL}
  uniform float uWetness,uPuddles;
  // Projection onto the actual condensation plane. Rows at half-height
  // offset form a continuous hex grid over the eastern districts.
  vec3 weatherGrid(vec3 ray,float depth){
    if(uLattice<.01 || ray.y<.075)return vec3(0.);
    float d=(898.-eye.y)/ray.y;
    if(d>depth || d<0.)return vec3(0.);
    vec2 floorPos=eye.xz+ray.xz*d;
    vec2 p=floorPos/184.;
    vec2 pitch=vec2(1.,1.7320508);
    vec2 a=mod(p,pitch)-.5*pitch;
    vec2 b=mod(p+.5*pitch,pitch)-.5*pitch;
    vec2 cell=dot(a,a)<dot(b,b)?a:b;
    vec2 q=abs(cell);
    float line=.5-max(dot(q,vec2(.5,.8660254)),q.x);
    float aa=clamp(.0039*d/184.,.007,.08);
    float edge=exp(-abs(line)/aa);
    float joint=exp(-80.*abs(length(q)-.57735));
    float pulse=.5+.5*cos(length(floorPos-vec2(108.,583.))*.00157-systemPhase*6.283185);
    float flicker=.46+.54*sin(dot(p-cell,vec2(.68,.3))+uTime*.72);
    float strength=(.11+.44*pulse+.28*flicker)*smoothstep(.07,.31,ray.y);
    float block=smoothstep(curtainX-41.,curtainX+5.,floorPos.x);
    vec3 network=vec3(.028,.096,.122)*(edge+.68*joint)*strength;
    if(uLightning>.004 && uVolumeGains.w>0.){
      // The return stroke energises individual cells in the cloud deck.
      // Evaluate distance to both the panel centre and the actual discharge
      // to get a wide blue halo with sharper, connected paths at the seams.
      vec2 strike=uLightningOrigin.xz;
      float ring=length((p-cell)*184.-strike);
      float voltage=exp(-ring*.00163)*(.62+.38*cos(ring*.016+uLightning*2.7));
      float arc=exp(-length(floorPos-strike)*.00235);
      float inside=smoothstep(.055,.24,ray.y);
      vec3 corona=vec3(.18,.61,1.)*(edge*1.45+joint*2.45)*(.38*arc+voltage);
      vec3 vapourLight=vec3(.125,.24,.51)*(arc*.53+voltage*.36);
      network+=uVolumeGains.w*uLightning*inside*(corona+vapourLight);
    }
    return network*uLattice*block;
  }

  vec4 boundary(vec3 ray,float depth){
    if(uLattice<.01 || abs(ray.x)<.0001)return vec4(0.);
    float d=(curtainX-eye.x)/ray.x;
    if(d<0. || d>depth || d>3500.)return vec4(0.);
    vec3 p=eye+ray*d;
    float vertical=smoothstep(0.,31.,p.y)*(1.-smoothstep(720.,938.,p.y));
    vec2 uv=vec2(p.z*.0025,(p.y+uTime*43.)*.00017);
    vec4 silk=textureLod(vapour,vec3(uv,.127),0.);
    float fine=textureLod(vapour,vec3(uv*vec2(5.4,2.1),.37),0.).a;
    float film=.11+.34*silk.r+.37*fine;
    float a=vertical*smoothstep(40.,360.,d)*uLattice*film*(1.-smoothstep(1380.,3500.,d));
    return vec4((uFogColor*vec3(.83,1.04,1.15)+uLightning*vec3(.195,.298,.433))*a,a);
  }

  vec4 upperAir(vec3 p,float d,vec3 ray){
    if(p.y<74.)return vec4(0.);
    float high=smoothstep(120.,2900.,p.y);
    float path=smoothstep(100.,3200.,d);
    // Slant path above the humid boundary layer. In-scatter is driven by
    // the visible sky rather than the warm haze near the horizon.
    float humid=smoothstep(.26,.76,cover);
    float optical=high*path*(.16+.32*humid);
    float light=smoothstep(-.1,.52,uSunDir.y);
    vec3 blue=mix(uFogColor,vec3(.095,.263,.577)*light,.83);
    vec2 track=p.xz+vec2(.89,-.43)*uTime*13.-uSunDir.xz*p.y*.96;
    vec4 deck=textureLod(vapour,vec3(track*.00026,p.y*.00011),0.);
    float veil=smoothstep(670.,890.,p.y)*(1.-smoothstep(990.,1450.,p.y));
    float cloud=smoothstep(.39,.71,deck.r*.72+.28*deck.a);
    float fog=cloud*veil*(.045+humid*.475)*smoothstep(120.,893.,d);
    float shade=(1.-smoothstep(900.,1600.,p.y))*cloud*smoothstep(81.,285.,p.y)*.19;
    shade*=smoothstep(.01,.12,uSunDir.y);
    vec3 L=blue*optical*(1.-fog)+(uFogColor+uSunColor*.034)*fog;
    float T=(1.-optical)*(1.-fog)*(1.-shade);
    if(p.y>908. && ray.y>.012 && eye.y<1750.){
      // A foreground slice of the same sky atlas crosses the aperture.
      // Keep clouds behind the geometry when the endpoint lies below
      // their condensation altitude. Wind advects a separate layer of scud.
      vec4 skyCloud=cloudAt(ray);
      float span=smoothstep(910.,2510.,p.y)*(.24+.60*humid);
      float opacity=(1.-skyCloud.a)*span;
      L=L*(1.-opacity)+skyCloud.rgb*span;
      T*=1.-opacity;
      vec3 wind=vec3(uTime*.011,0.,-uTime*.006);
      for(int i=0;i<2;i++){
        float level=1100.+float(i)*780.;
        float range=(level-eye.y)/ray.y;
        if(range<0. || range>d)continue;
        vec3 q=(eye+ray*range)*.001+wind;
        vec4 roll=textureLod(vapour,q*vec3(.35,.32,.35),0.);
        vec4 folds=textureLod(vapour,q*1.41+roll.agr*.21,0.);
        float wisp=smoothstep(.44,.68,.54*roll.r+.18*roll.a+.16*folds.g+.12*folds.r);
        float wet=humid*wisp*smoothstep(0.,271.,p.y-level)*(.33+.24*folds.a);
        vec3 white=mix(uFogColor,vec3(.65,.765,.92)*light,.56)*(.76+.4*folds.a);
        L=mix(L,white,wet);
        T*=1.-wet;
      }
    }
    return vec4(L,1.-T);
  }
  float ringShade(vec3 p) {
    if(bandShadow.w<.001)return 0.;
    // A stellar disc averages thousands of collector rows. Keep the broad
    // penumbra and its low-frequency variation, avoiding a strobe at 60x time.
    float footprint=dot(bandShadow.xy,p.xz);
    float sweep=.5+.5*cos(footprint*.0021+bandShadow.z*.000015);
    return (.027+.072*smoothstep(.22,.88,sweep))*bandShadow.w*(1.-smoothstep(150.,950.,p.y));
  }

  vec4 fallstreaks(vec3 ray,float depth) {
    if(uStorm<.025 || depth<440. || ray.y<-.12 || ray.y>.94) return vec4(0.);
    vec3 L=vec3(0.);
    float alpha=0.;
    float alignment=max(0.,dot(ray,uLightningDir));
    float pulse=uLightning*(.104+1.39*pow(alignment,19.));
    // Wind shear offsets each layer beneath the 900 m condensation level.
    // The wind solution includes gusts, but advection is monotonic in time.
    for(int i=0;i<4;i++) {
      float k=float(i);
      float d=595.+k*(390.+k*185.);
      float visibility=smoothstep(d*.76,d*1.21,depth);
      vec3 p=eye+ray*d;
      if(visibility<=0. || p.y>1060.)break;
      vec2 column=p.xz+vec2(.31,-.123)*p.y + vec2(6.,-2.6)*uTime;
      vec3 q=vec3(column*.00032,.59+.033*k);
      vec4 weather=textureLod(vapour,q,0.);
      vec4 grain=textureLod(vapour,q*vec3(7.4,7.4,1.)+vec3(0.,0.,uTime*.009),0.);
      float filaments=textureLod(vapour,vec3(column*.015,p.y*.00026+uTime*.015),0.).a;
      float front=smoothstep(.38,.64,weather.r*.76+.24*weather.a);
      float height=819.+196.*weather.a;
      float mantle=smoothstep(-.30,.53,p.y/height)*(1.-smoothstep(height-134.,height+76.,p.y));
      float vertical=.56+.7*grain.a+.74*(filaments-.5);
      float density=front*vertical*mantle*(.2+.8*smoothstep(.14,.63,grain.r));
      visibility*=rainMask(p.x);
      float opacity=clamp(visibility*density*sqrt(uStorm)*.63,0.,.65);
      vec3 colour=uFogColor*mix(vec3(.32,.39,.50),vec3(.93,1.04,1.11),grain.a);
      colour+=vec3(.55,.72,1.)*pulse*(.16+.62*filaments);
      L+=colour*((1.-alpha)*opacity);
      alpha+=(1.-alpha)*opacity;
    }
    return vec4(L,alpha);
  }

  vec3 rainbow(vec3 ray,float depth) {
    float ca=dot(ray,-uSunDir);
    if(uRainbow<.001 || ca<.65 || ca>.83 || depth<235.)return vec3(0.);
    // Primary bow around the antisolar vector. Red has the largest radius.
    float arc=acos(ca)*57.29578;
    vec3 diff=(arc-vec3(42.32,41.48,40.54))*.91;
    vec3 drops=exp(-diff*diff)+.32*exp(-diff*diff*.31);
    float wetAir=textureLod(vapour,ray*.32+vec3(.45,.92,.41),0.).r;
    float gain=smoothstep(235.,873.,depth)*smoothstep(-.02,.086,ray.y);
    return drops*(gain*uRainbow*(.074+.092*wetAir))*vec3(1.,.80,1.08);
  }

  vec4 evaporation(vec3 ray,float depth) {
    if(uSteam<.001 || eye.y>32. || depth<1.2)return vec4(0.);
    float limit=min(24.,depth);
    float haze=0.;
    vec2 advection=vec2(.26,-.118)*uTime;
    float scale=limit/12.;
    for(int i=0;i<12;i++) {
      vec3 p=eye+ray*((float(i)+.56)*scale);
      vec2 ground=textureLod(streetMap,p.xz/56.,0.).rg;
      float h=p.y-ground.x;
      if(ground.y<.5 || h<.04 || h>1.65) continue;
      vec3 q=vec3((p.xz+advection+vec2(.41,-.15)*h)*.139,h*.24-uTime*.083);
      vec4 eddy=textureLod(vapour,q,0.);
      float curl=smoothstep(.44,.72,.74*eddy.r+.26*eddy.a);
      float thin=smoothstep(.0,.15,h)*(1.-smoothstep(.16,1.34,h));
      float film=psLocalWater(p.x,uWetness,uPuddles).x;
      haze+=thin*curl*curl*smoothstep(.0,.45,film);
    }
    float tau=min(.42,haze*scale*.094*uSteam);
    vec3 scatter=uFogColor*.84+uSunColor*(.058+.117*pow(max(0.,dot(ray,uSunDir)),4.));
    return vec4(scatter*tau,tau);
  }
`;