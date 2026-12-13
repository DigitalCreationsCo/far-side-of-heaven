import {tideGLSL} from './tidal.js';
import {cloudDensityShader} from '../clouds/shaders.js';

const io=/* glsl */ `
varying vec3 vSite, vFace, vData;
varying vec2 vUV;
varying float vTone;
uniform float time, storm, lightBurst, coastFade, seaLevel;
uniform vec3 sun, airColor;
`;
export const vertex=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${io}
#ifdef CANOPY
  attribute vec3 botany;
#else
  attribute vec3 geology;
#endif
void main() {
  #ifdef CANOPY
    vec4 p=instanceMatrix*vec4(position,1.);
    float phase=instanceColor.y+.34*p.x+.261*p.z;
    float flutter=sin(1.77*time+.43*phase)+.46*sin(3.11*time+phase);
    float leaf=1.-botany.y;
    p.xz+=vec2(.59,-.87)*position.y*position.y*flutter*(.16+.12*storm)*(.34+.66*leaf);
    p.y+=.04*leaf*position.y*sin(time*4.+phase+position.z);
    vSite=p.xyz;
    vData=botany;
    vUV=uv;
    vTone=instanceColor.r;
    mat3 im=mat3(instanceMatrix);
    vec3 wt=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]));
    vFace=normalize(im*(normal/wt));
  #else
    vFace=normal;
    vSite=position;
    vData=geology;
    vUV=vec2(0.);
    vTone=0.;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vSite,1.);
  #include <logdepthbuf_vertex>
}
`;

export const fragment=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${io}
${tideGLSL}
#ifdef CAST_WEATHER
  uniform highp sampler3D water;
  ${cloudDensityShader}
#endif
uniform sampler2D mineral, leaves;
float cloudLight(vec3 site){
  #ifdef CAST_WEATHER
    vec3 l=sun/max(.08,sun.y);
    vec3 q=site*.001;
    float density=.72*waterMass(q+1.08*l,.5,true)
               + waterMass(q+1.51*l,.63,true)
               + .91*waterMass(q+2.12*l,.85,true);
    return .20+.80*exp(-4.6*density);
  #else
    return 1.-.66*storm;
  #endif
}
vec4 stone(vec3 x,vec3 blend){
  vec4 xPlane=texture2D(mineral,x.zy);
  vec4 yPlane=texture2D(mineral,x.xz);
  vec4 zPlane=texture2D(mineral,x.xy);
  return xPlane*blend.x+yPlane*blend.y+zPlane*blend.z;
}
// Surface gradient from world-space differentials. Micro-relief fades with
// the projected footprint of a pixel rather than sparkling at grazing angles.
vec3 gradient(vec3 n,vec3 pos,float height,float strength) {
  vec3 sx=dFdx(pos), sy=dFdy(pos);
  vec3 rx=cross(sy,n), ry=cross(n,sx);
  float det=dot(sx,rx);
  vec3 g=(dFdx(height)*rx+dFdy(height)*ry)*(sign(det)/max(1e-10,abs(det)));
  return normalize(n-strength*g/(1.+length(g)*.47));
}
// At close range the fracture planes must continue from one cliff face
// to the next. Clip strata with warped solid cells in metres. Keep both
// distances so an open joint can run through the dark side of the rock.
vec3 jointField(vec3 pos) {
  vec3 base=floor(pos), p=fract(pos);
  float nearest=9., nextDist=9., hardness=.5;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 c=vec3(float(x),float(y),float(z));
    uvec3 q=uvec3(ivec3(c+base));
    q=q*1664525u+1013904223u;
    q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y;
    q^=q>>16u;
    q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y;
    vec3 random=vec3(q)*(1./4294967296.);
    vec3 delta=c+.11+.78*random-p;
    float r=dot(delta,delta);
    if(r<nearest) {
      nextDist=nearest; nearest=r; hardness=random.y;
    } else nextDist=min(nextDist,r);
  }
  return vec3(sqrt(nextDist)-sqrt(nearest),hardness,sqrt(nearest));
}
float reflection(vec3 n, vec3 v, float r) {
  vec3 h=normalize(sun+v);
  float nv=max(.002,dot(n,v)), nl=max(.0001,dot(n,sun));
  float nh=saturate(dot(n,h)), a2=r*r*r*r;
  float denom=nh*nh*(a2-1.)+1.;
  float vis=.5/max(.002,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  float fres=.036+.964*pow(1.-saturate(dot(v,h)),5.);
  return min(1.8,a2*vis*fres*nl/(PI*denom*denom));
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 site=vSite;
  vec3 view=cameraPosition-vec3(0.,seaLevel,0.)-site;
  float d=max(.001,length(view));
  vec3 V=view/d;
  vec3 basis=normalize(vFace);
  float ao=vData.x;
  vec3 N, pigment, scatter=vec3(0.);
  float sheen=0.;
  vec3 key=vec3(1.,.866,.712);
  #ifdef CANOPY
    vec4 spray=texture2D(leaves,vUV);
    float bark=vData.y;
    if(spray.a<.57-.275*smoothstep(44.,690.,d) && bark<.5) discard;
    vec3 normalFace=gl_FrontFacing?basis:-basis;
    vec2 p=vUV-.5;
    N=normalize(vec3(normalFace.x,.59+.35*abs(normalFace.y),normalFace.z)
      +vec3(p.x,.37*spray.b,p.y)*.84);
    float shade=spray.r/max(.13,spray.a);
    float tone=saturate(vTone+.25*(spray.g-.52));
    float leafDetail=texture2D(mineral,site.xz*.31+site.y*.22).a;
    float pocket=.31+smoothstep(.14,1.13,.32*spray.g+.68*leafDetail+.14*shade);
    pigment=mix(vec3(.023,.007,.059),vec3(.094,.022,.169),smoothstep(.02,.58,tone));
    pigment=mix(pigment,vec3(.226,.056,.187),smoothstep(.54,.86,tone));
    pigment*=(.24+shade*1.13)*(.35+.82*pocket);
    float lobe=pow(saturate(dot(-V,sun)),4.);
    scatter=pigment*vec3(1.56,.86,1.35)*(.18+.72*lobe)*(1.-bark);
    if(bark>.5) {
      vec4 barkGrain=texture2D(mineral,site.xz*1.41+site.y*.033);
      pigment=vec3(.086,.055,.047)*(.47+.87*barkGrain.g+.44*barkGrain.a);
      N=normalFace;
    }
    ao*=.44+.56*saturate(vData.x);
  #else
    vec3 face=normalize(cross(dFdx(site),dFdy(site)));
    vec3 macro=normalize(mix(basis,face,.49));
    vec3 blend=abs(basis);
    blend=blend*blend*blend;
    blend/=max(.0001,dot(blend,vec3(1.)));
    vec3 p=vec3(site.x,site.y+.084*site.x-.146*site.z,site.z);
    vec4 bed=stone(p*vec3(.021,.046,.024),blend);
    vec4 flake=stone(p*vec3(.047,.111,.062),blend);
    vec4 stain=stone(p*vec3(.319,.018,.337)+bed.r*.11,blend);
    vec4 fracture=stone(p*vec3(.162,.078,.171)+.23*bed.rrr,blend);
    vec4 grains=stone(site*vec3(.713,1.66,.513)+.21*fracture.rgr+.19*flake.grb,blend);
    vec4 pores=stone(site*5.62,blend);
    vec4 chips=stone(site*2.61+.11*grains.rga,blend);
    vec4 dust=stone(site*8.53+.045*pores.ggg,blend);
    float flow=p.y+4.42*bed.r+1.17*flake.r+.38*fracture.r;
    float footprint=fwidth(flow);
    float bands=.5+.27*sin(flow*3.15)+.2*sin(flow*8.3+.73)+.1*sin(flow*1.63);
    float stratum=smoothstep(.62,.925,bands)*(1.-smoothstep(.1,.93,footprint))
                   *smoothstep(.21,.62,flake.g+.26*bed.g);
    float pocket=smoothstep(.34,.67,.56*grains.r+.22*flake.r+.26*fracture.g);
    float splits=fracture.b*(.41+.65*bed.r)+.65*flake.b;
    float scab=smoothstep(.44,.72,.52*stain.g+.26*grains.g+.23*pores.a);
    float cleave=(.31+.73*fracture.r)*.24*grains.r;
    float granular=texture2D(mineral,site.xy*3.18+site.z*.118).a;
    float relief=.88*bed.r+.46*flake.r+.18*fracture.r+.037*grains.r+.0057*pores.r
      +.0056*chips.r+.0025*dust.r-.0024*chips.b-.066*stratum-.136*splits
      -.012*grains.b*pocket-.092*stain.r+.007*granular+.012*scab+cleave;
    float cavity=0., scaleFlake=0., jointTone=0., inclusion=0.;
    if(d<46.){
      float detail=1.-smoothstep(14.,46.,d);
      vec3 drift=.117*(grains.rgr-.5)+.029*(chips.grr-.5)+.011*(pores.rgr-.5);
      vec3 seam=jointField(p*vec3(2.13,1.05,2.13)+drift);
      float exposure=smoothstep(.365,.802,.59*fracture.g+.36*grains.r+.17*chips.r);
      float edge=seam.x+.005*(dust.a-.5);
      float widening=.004+.045*exposure;
      float dark=1.-smoothstep(.001,widening,edge);
      cavity=detail*dark*(.14+.84*exposure);
      scaleFlake=detail*(1.-smoothstep(.012,.106,edge))*(1.-dark)*(.21+.79*chips.g);
      jointTone=detail*(seam.y-.5)*(.24+.56*exposure);
      inclusion=detail*smoothstep(.515,.768,.6*chips.g+.28*dust.a+.24*pores.g);
      relief+=.019*jointTone-.022*cavity+.0064*scaleFlake+.0049*inclusion;
    }
    N=gradient(macro,site,relief,.93);
    float tideMark=site.y+1.64*bed.g+.49*fracture.r;
    float wet=1.-smoothstep(1.46,5.8,tideMark);
    float veins=smoothstep(.48,.92,grains.g+.31*fracture.g+.12*pores.a);
    float color=saturate(.59*bed.g+.31*fracture.r+.19*grains.g+vData.z*.28-.09*stain.r);
    pigment=mix(vec3(.046,.054,.071),vec3(.281,.172,.102),color);
    pigment*=.23+.5*bed.r+.61*fracture.a+.55*grains.r+.21*pores.a+.26*flake.g;
    pigment*=max(.18,1.-.33*stratum- .59*splits-.22*grains.b*pocket);
    pigment*=.78+.49*stain.r+.22*stain.g;
    pigment+=vec3(.041,.034,.022)*veins;
    pigment+=vec3(.113,.107,.078)*smoothstep(.66,.87,.61*stain.g+.59*bed.g)*(.22+grains.g);
    pigment*=.21+.57*chips.a+.69*dust.g+.15*pores.g+.29*granular;
    pigment+=scab*vec3(.145,.079,.036)*(.23+grains.g);
    pigment+=vec3(.11,.12,.12)*smoothstep(.56,.78,.38*grains.b*pocket+.38*chips.g+.32*pores.a);
    pigment*=vec3(1.)+jointTone*vec3(.67,.53,.38);
    pigment*=1.-.84*cavity;
    pigment+=vec3(.084,.071,.044)*scaleFlake+vec3(.14,.125,.096)*inclusion;
    pigment*=1.-wet*.63;
    // Salt efflorescence, then dark lichens and wind-pruned violet heath.
    float salt=(1.-smoothstep(.04,.42,abs(tideMark-3.74)))*smoothstep(.33,.68,grains.g);
    pigment+=vec3(.15,.153,.131)*salt;
    float heath=smoothstep(.32,.85,vData.y+.53*(bed.g-.47)+.77*(fracture.r-.45))
               *smoothstep(.16,.78,basis.y+.33*(grains.g-.5));
    vec3 shrub=mix(vec3(.029,.016,.045),vec3(.094,.025,.147),grains.g);
    pigment=mix(pigment,shrub*(.56+bed.r+fracture.a*.37),heath);
    sheen=reflection(N,V,mix(.73,.285,wet))*(1.-heath);
    ao*=.72+.48*flake.r;
  #endif
  float visibility=coastalShadow(site+N*.52);
  float direct=(.08+.92*visibility)*cloudLight(site);
  float nl=saturate(dot(N,sun));
  float hemi=saturate(.55+.45*N.y);
  vec3 sky=mix(vec3(.128,.239,.278),vec3(.379,.511,.697),hemi);
  sky*=1.-.34*storm;
  sky+=vec3(.45,.61,1.)*lightBurst;
  vec3 bounce=vec3(.028,.139,.145)*exp(-max(site.y,0.)*.034)*(1.-hemi);
  vec3 col=pigment*(sky+bounce)*ao+(pigment*nl+scatter+sheen)*key*(direct*1.69);
  float explosion=smoothstep(3.4,3.49,time)*(1.-smoothstep(3.56,4.14,time));
  vec3 toFlame=vec3(38.,17.,-997.)-site;
  float hot=1./(240.+dot(toFlame,toFlame));
  col+=vec3(1.,.246,.037)*explosion*hot*5600.*pigment*(.14+.86*saturate(dot(N,normalize(toFlame))));
  float haze=1.-exp(-d*(.000224+.000186*storm)*mix(1.,.57,smoothstep(.24,.83,V.y)));
  float aerial=1.-smoothstep(3500.,5600.,length(site.xz-vec2(-100.,-690.)));
  col=mix(col,airColor,haze);
  gl_FragColor=vec4(col,coastFade*aerial);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
