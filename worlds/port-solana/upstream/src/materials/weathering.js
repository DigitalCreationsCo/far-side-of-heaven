// Both stand-alone PBR meshes and the merged buildings shader call this.
// P and grade are in metres. Uses only math so it costs no texture units in
// the architectural shader, which already has a number of atlas samplers.
import {heritageMask} from './heritage.js';
import {conservation} from './conservation.js';
export const weathering = Object.freeze({conservation:true,glsl:heritageMask+/* glsl */ `
float psPatinaNoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f*=f*(3.-2.*f);
  // Hash the four lattice corners together, keeping the inputs small enough
  // for fine vertical runs out at the edge of the city.
  vec4 x=fract((i.x+vec4(0.,1.,0.,1.))*.1031);
  vec4 y=fract((i.y+vec4(0.,0.,1.,1.))*.0973);
  vec4 v=(x+19.19)*(y+3.17);
  vec4 h=fract((x+y+v)*v);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
float psWeather(inout vec3 paint, vec3 P, vec3 N, float grade, float amount){
  if(!psHeritage(P))return 0.;
  // Wind off the bay strikes the west edge of the Key, the Atlantic
  // reaches the opposite face. Keep sheltered reveals and inland blocks
  // intact. Salt concentrates low down as moisture leaves porous lime.
  float fromBay=(1.-smoothstep(916.,1052.,P.x))*max(.0,-N.x);
  float fromSea=smoothstep(1062.,1195.,P.x)*max(.0,N.x);
  float spray=(fromBay+.83*fromSea)*(1.-smoothstep(3.1,16.,P.y-grade));
  if(N.y>.75){
    float sand=psPatinaNoise(P.xz*2.63);
    float cap=amount*smoothstep(.82,1.,N.y)*(.027+.078*sand);
    paint=mix(paint,vec3(.678,.583,.439),cap);
    return cap;
  }
  float wall=1.-smoothstep(.32,.81,abs(N.y));
  float u=abs(N.x)>abs(N.z)?P.z+.179*P.x:P.x-.217*P.z;
  float y=P.y-grade;
  vec2 p=vec2(u,y);
  vec2 px=fwidth(p);
  float range=1.-smoothstep(.014,.094,max(px.x,px.y));
  if(wall*range*amount<.001)return 0.;

  float north=clamp(-N.z,0.,1.);
  float district=psPatinaNoise(P.xz*.044+3.2);
  // Axis-aligned lots have different setbacks. Use the wall plane, never
  // a hashed pixel normal, to keep an individual frontage temporally stable.
  float addr=abs(N.x)>.992?P.x:abs(N.z)>.992?P.z:dot(P.xz,vec2(.043,.025));
  float frontage=psPatinaNoise(vec2(addr*.88+1.42,37.));
  float upkeep=smoothstep(.19,.75,.61*frontage+.39*district);
  float broad=psPatinaNoise(p*vec2(.38,.47)+district);
  float mottling=psPatinaNoise(p*2.9+vec2(.77,-.91)*broad);
  float grain=psPatinaNoise(p*19.37+mottling);
  float flecks=psPatinaNoise(p*87.21);
  flecks=mix(flecks,.5,smoothstep(.003,.015,max(px.x,px.y)));
  float speck=(grain-.5)*.6+(flecks-.5)*.43;
  float psVeil=.48*broad+.39*mottling+.13*grain;
  // Splash-back height varies between approximately 30cm and 1.2m.
  float rim=.29+.82*broad+.24*(mottling-.5)+.09*speck;
  float damp=1.-smoothstep(.01,rim,max(.0,y));
  float toe=1.-smoothstep(.025,.17+.13*mottling,y+.06*speck);
  float algae=smoothstep(.42,.87,psVeil+.51*speck+.087*north)*(.82*damp+.19*north);
  float salt=0.;
  if(spray>.001){
    float pores=psPatinaNoise(p*vec2(6.7,12.1)+.36*mottling);
    float band=abs(y-(.71+.34*broad+.136*mottling));
    float efflorescence=1.-smoothstep(.01,.13+.18*pores,band+.12*speck);
    float evaporation=smoothstep(.56,.84,.45*pores+.31*mottling+.24*grain+.084*speck);
    salt=spray*(.57*efflorescence+.74*evaporation+.11*damp);
  }
  // Sills, equipment and drainage run through runoff.add. No assumed
  // storey pitch or horizontal bands on walls without those fixtures.
  // Only part of a distorted contour opens into a fine crack.
  float seam=psPatinaNoise(p*vec2(1.26,.69)+.096*mottling+.036*grain+.008*flecks+addr*.42);
  float width=max(.0017,.62*max(px.x,px.y));
  float fracture=(1.-smoothstep(.0,width,abs(seam-.54)))*smoothstep(.65,.84,broad+.116*mottling)
    *min(1.,.0023/width);
  float fade=smoothstep(.36,.82,psVeil+.19*speck)*(.71-.44*north);
  float age=amount*wall*range*(.29+1.1*upkeep);
  vec3 coating=mix(paint,vec3(dot(paint,vec3(.24,.65,.11)))+.12,.17*fade);
  coating*=1.+.23*(psVeil-.5)+.059*speck;
  // Soot and oxidised iron are absorbing films. Warm the deposit itself
  // so the green and blue base coats cannot tint all rain tracks cyan.
  float luma=dot(paint,vec3(.24,.65,.11));
  coating=mix(coating,vec3(.48,.312,.196)*(.28+.72*luma),.41*damp+.21*toe);
  coating=mix(coating,vec3(.056,.07,.024)*(.4+.6*luma),min(.76,algae*.84));
  // Old fissures still show through traditional lime washes. Newer repairs
  // clamp the joint with a pale mineral fill and a fine brass tracer.
  float fill=smoothstep(.29,.62,mottling+.12*grain);
  float jointWidth=max(.003,.76*max(px.x,px.y));
  float joint=(1.-smoothstep(.001,jointWidth,abs(seam-.54)))*smoothstep(.54,.73,broad)
    *min(1.,.005/jointWidth);
  float flake=smoothstep(.64,.81,.47*grain+.28*flecks+.25*mottling)*smoothstep(.46,.79,broad);
  coating=mix(coating,vec3(.64,.58,.44)*(.5+.6*luma),flake*.51);
  coating=mix(coating,paint*vec3(1.11,1.067,.998)+.029,.54*fill);
  coating*=1.-.44*fracture-.1*joint;
  // Feathered edges of different campaigns of lime plaster. A richer,
  // ochre ground shows where whole pieces were reunited and stabilised.
  float island=psPatinaNoise(p*vec2(.91,1.33)+.044*grain+.008*flecks+addr*.35);
  float newLime=smoothstep(.593,.632,island+.042*speck);
  float amber=joint*fill;
  coating=mix(coating,paint*vec3(1.112,.995,.91)+.043,.41*newLime);
  coating=mix(coating,vec3(.78,.493,.187)*(.66+.53*grain),amber*.66);
  coating=mix(coating,vec3(.812,.783,.678)*(.826+.21*grain),.44*salt);
  paint=max(vec3(.001),mix(paint,coating,min(age,1.055)));
  return age*(damp*.32+algae*.4+fade*.28+.29*salt);
}`+conservation});
