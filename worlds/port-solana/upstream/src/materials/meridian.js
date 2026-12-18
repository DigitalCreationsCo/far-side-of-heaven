import {districtReflections,districtGLSL} from './districts.js';
import {curtain} from './curtain.js';
import {beds} from './deposits.js';
import {applyMembrane} from './conservation.js';
import {encode} from "./type.js";
import * as T from 'three';

export const pulseGLSL=/* glsl */ `
#ifndef PS_MERIDIAN_WAVE
#define PS_MERIDIAN_WAVE
uniform vec4 psWaveOrigin;
float psMeridian(vec3 P){
  // The wrap is continuous. 500 m/s, a 4 km front and a weaker trailing echo.
  float a=fract(psWaveOrigin.w-length(P-psWaveOrigin.xyz)*.00025+.5)-.5;
  return exp(-a*a*5970.)+.17*exp(-pow(abs(a-.028),2.)*2470.);
}
#endif
`;

export const signals=/* glsl */ `
#ifndef PS_SIGNAL_MATTER
#define PS_SIGNAL_MATTER
uniform float psSolarNight,psSignalClock;
float psFHash(vec2 i){
  vec3 v=fract(i.xyx*vec3(.103,.137,.109));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float psFNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 x=vec4(i.x,i.x+1.,i.x,i.x+1.);
  vec4 y=vec4(i.yy,i.yy+1.);
  x=fract(x*.103);y=fract(y*.119);vec4 k=(x+19.19)*(y+3.17);
  vec4 v=fract(k*(x+y+k));
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
float psFLine(float distanceToLine,float width,float aa){
  return (1.-smoothstep(max(.0,width-aa),width+aa,abs(distanceToLine)))*min(1.,width/max(.00001,aa));
}
// Facades use a surface distance, so the front climbs each building.
// The spherical wave used by lanes would illuminate a whole short wall
// at once because its distance from the source barely changes with Y.
#define PS_FACADE_PULSE
float psFacadeDelay(vec3 P){
  float travel=length(P.xz-psWaveOrigin.xz)+max(0.,P.y-psWaveOrigin.y);
  return 4000.*(fract(psWaveOrigin.w-travel*.00025+.5)-.5);
}
float psFacadeBand(float delay,float height){
  // At 500 m/s the main lobe spans at least one rendered frame at 60 Hz.
  float width=mix(5.4,10.,smoothstep(64.,170.,height));
  float d=delay/width;
  return exp(-d*d)+.105*exp(-abs(delay-12.)*.47);
}
vec3 psPulseLight(vec3 tint,float intensity){
  // Budget the additional light only. The 1.45 channel ceiling also
  // bounds relative luminance and preserves colour after the night grade.
  return min(vec3(1.45),tint*max(0.,intensity));
}
void psSmart(vec2 uv, vec3 P,inout vec3 rgb,inout float rough,inout vec3 glow){
  float wave=psFacadeBand(psFacadeDelay(P),P.y);
  float t=psSignalClock*.27;
  float aa=max(length(fwidth(uv)),.00001);
  // Anisotropic particle chains change alignment under the travelling field.
  vec2 q=uv*vec2(2.16,1.45);
  float current=psFNoise(q*1.73+vec2(-t*.38,.2*t));
  float warp=.17*sin(4.7*q.x+t)+.32*current;
  q.y+=warp;
  float flows=psFNoise(q*vec2(6.,19.)-vec2(t,0.));
  float arc=3.72*length(q-vec2(.91,1.22))-.53*t+.25*current;
  float crest=psFLine(fract(arc)-.5,.021,aa*7.);
  float streak=psFLine(fract(33.*q.y+flows*.62)-.5,.054,aa*64.);
  float bead=psFHash(floor(vec2(q.x*52.-t*1.5,q.y*33.)));
  float dust=smoothstep(.23,.82,bead)*streak;
  float flux=clamp(.28*flows+.33*current+.15*streak+.26*crest,0.,1.);
  rgb*=mix(vec3(.62,.77,.89),vec3(1.34,1.1,.86),flux);
  rgb+=vec3(.062,.119,.125)*(dust+crest*.66);
  rough=clamp(rough+.103*(flows-.4)-.094*crest,.075,.76);
  glow+=vec3(.34,.78,.86)*(crest*.36+dust*.26)*(.37+1.92*psSolarNight);
  glow+=psPulseLight(vec3(.24,.76,1.),wave*(.46+.83*psSolarNight)*(.56+.33*flows+.11*current));
}
float psLayerTrace(vec2 q,float aa,float seed){
  // Diffusion bonded channels, stepped junctions and finite runs.
  vec2 tile=floor(q),f=fract(q);
  float branch=psFHash(vec2(tile.x+seed,seed));
  float y=f.y;
  float start=.16+.32*psFHash(tile+seed*.17);
  float bend=(branch>.5?.25:-.24)*clamp((y-start)*4.16,0.,1.);
  float x=f.x-.43-.16*branch-bend;
  float run=psFHash(tile+seed);
  float line=psFLine(x,.012,aa);
  float chamfer=psFLine(x-.074,.004,aa);
  float dotLight=psFLine(length(vec2(x,(y-start)*2.)),.038,aa);
  float flow=.39+.61*smoothstep(.82,.99,cos(q.y*4.-psSignalClock*1.4+branch*92.));
  float mask=smoothstep(.01,.16,f.y)*(1.-smoothstep(.81,.99,f.y));
  return mask*(line*(.13+.87*flow)+.42*chamfer+.97*dotLight)*step(.29,run);
}
void psCompute(vec2 uv, vec3 P,vec2 slope,inout vec3 rgb,inout float rough,inout vec3 glow){
  #ifdef PS_DISTRICT_MAP
    vec3 psPlane=normalize(cross(dFdx(P),dFdy(P)));
    psLocalSpecular(P,psPlane,psDistrictSite(P),.83,.44,psSolarNight,rgb,glow);
  #endif
  float wave=psFacadeBand(psFacadeDelay(P),P.y);
  vec2 q=uv*vec2(11.,3.2);
  q.y+=psFHash(vec2(floor(q.x),3.7))*.73;
  float aa=max(.0001,.52*length(fwidth(q)));
  float outer=psLayerTrace(q+slope*.32,aa,7.);
  float inner=psLayerTrace(q*1.36+slope*1.13+1.92,aa*1.36,54.);
  float deep=psLayerTrace(q*2.03+slope*2.36+.71,aa*2.03,86.);
  float bus=psFLine(fract(q.x)-.041,.012,aa);
  float chamber=psFNoise(q*.83+slope*.21);
  rgb*=.56+.62*chamber+.24*bus;
  rough=clamp(rough+.027*(chamber-.5)-.024*bus,.052,.63);
  vec3 path=vec3(.25,.78,.95)*outer+vec3(.18,.38,.67)*inner+vec3(.77,.44,.21)*deep*.49;
  glow+=path*(.47+1.47*psSolarNight);
  glow+=psPulseLight(vec3(.25,.78,.96),wave*(.46+.39*chamber+.54*min(1.,path.b)));
}
#endif
`;
export const messageGLSL=/* glsl */ `
uniform sampler2D psSignalType;
uniform vec4 psMessageCodes[5];
uniform vec3 psMessageInfo;
float psMessage(vec2 uv){
  float n=psMessageInfo.x;
  float time=psSignalClock-psMessageInfo.y;
  if(n<.5||time<.0||time>psMessageInfo.z)return 0.;
  vec2 p=(uv-.5)*vec2(n+2.,max(4.,n*.7))+vec2(.5*n,.5);
  float k=floor(p.x);
  int index=int(clamp(k,0.,19.));
  float code=psMessageCodes[index/4][index%4];
  float visible=step(0.,k)*(1.-step(n,k))*step(.0,p.y)*(1.-step(1.,p.y));
  vec2 cell=vec2(mod(code,8.),5.-floor(code/8.));
  vec2 coords=(cell+mix(vec2(.04),vec2(.96),fract(p)))/vec2(8.,6.);
  float ink=textureGrad(psSignalType,coords,dFdx(p)/vec2(8.,6.),dFdy(p)/vec2(8.,6.)).a;
  float reveal=smoothstep(.0,.26,time-uv.x*.38)*smoothstep(.0,.58,psMessageInfo.z-time);
  return visible*ink*reveal;
}
`;
export function future(game,letters,aa){
  const u=game.uniforms,districts=districtReflections(game),bedsNear=beds(game);
  const codes=encode(''),info=new T.Vector3();
  function announce({text='',duration=8}={}){
    codes.set(encode(text));info.set(Math.min(20,text.length),u.uTime.value,Math.max(0,duration));
  }
  const remove=game.events.on('meridian:proclamation',announce);
  return {
    districts,bedsNear,uniforms:{...districts.uniforms,...bedsNear.uniforms,...aa?.uniforms,psInteriorAmount:{value:1},psExposureWear:{value:1},psSignalClock:u.uTime,psSolarNight:u.uNight,
      psFacadeHour:{get value(){return game.time.hours;}},
      psWaveOrigin:u.uMeridianPulse??{value:new T.Vector4(108,0,583,0)},
      psSignalType:{value:letters},psMessageCodes:{value:codes},psMessageInfo:{value:info}},
    pulseGLSL,baseGLSL:pulseGLSL+signals,glsl:districtGLSL+pulseGLSL+signals+curtain,
    curtain:true,applyMembrane,messageGLSL,letters,announce,
    dispose(){remove();bedsNear.dispose();districts.dispose();letters.dispose();}
  };
}
