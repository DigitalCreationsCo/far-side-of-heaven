import {noise} from './light.js';

// Metal lifts around the melt, then tears along radial seams. The fracture
// pattern stays stationary in material space while the pool solidifies.
const frame=/* glsl */`
attribute vec4 centreSize, tangentPower, bitangentSeed, thermal;
varying vec4 pulse;
varying vec2 local;
varying vec3 platePosition;
`;
export const meltVertex=/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${frame}
${noise}
void main(){
  vec3 xAxis=tangentPower.xyz, yAxis=bitangentSeed.xyz;
  vec3 zAxis=cross(xAxis,yAxis);
  vec2 p=position.xy;
  float key=bitangentSeed.w;
  float r=length(p*vec2(.84,1.12));
  float shear=(turbulence(5.*p+key)-.5)*.25+(turbulence(15.*p-key)-.5)*.085;
  float lip=exp2(-190.*pow2(r-.415+shear));
  float lift=(lip*(.052+.092*turbulence(24.*p+key))+.004)*thermal.w;
  float scale=centreSize.w*thermal.w;
  platePosition=centreSize.xyz+scale*(p.x*xAxis+p.y*yAxis+zAxis*lift);
  local=p;
  pulse=vec4(key,tangentPower.w,thermal.xy);
  gl_Position=projectionMatrix*vec4(platePosition,1.);
  #include <logdepthbuf_vertex>
}`;

export const meltFragment=/* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${noise}
varying vec4 pulse;
varying vec2 local;
varying vec3 platePosition;
float crust(vec2 p){
  vec2 b=floor(p),f=fract(p);
  vec2 nearest=vec2(3.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 q=vec2(x,y);
    vec2 n=vec2(rnd(b+q),rnd(b+q+17.1));
    vec2 d=q+.19+.62*n-f;
    float r=dot(d,d);
    nearest=vec2(min(nearest.x,r),min(nearest.y,max(nearest.x,r)));
  }
  return sqrt(nearest.y)-sqrt(nearest.x);
}
void main(){
  #include <logdepthbuf_fragment>
  vec2 p=local;
  float seed=pulse.x;
  float time=pulse.z;
  float temp=pulse.w;
  vec2 radial=p*vec2(.84,1.12);
  float radius=length(radial);
  vec2 dir=radial/max(.001,radius);
  float across=turbulence(dir*13.+seed);
  float rib=turbulence(dir*43.+radius*4.);
  float n=turbulence(p*5.+seed);
  float fine=turbulence(15.*p-seed);
  float grain=turbulence(89.*p+fine);
  float ash=turbulence(p*170.+grain*.84+seed);
  float r=radius+.25*(n-.5)+.085*(fine-.5)+.071*(grain-.5);
  float wind=.24*(across-.5)+.15*(rib-.5);
  float rim=exp2(-132.*pow2(r-.415));
  float spall=1.-smoothstep(.57,.97,r-.49*wind);
  float flakes=smoothstep(.61,.89,ash)*smoothstep(.54,.71,grain)*.75;
  float charred=1.-smoothstep(.41,.84,r-wind*.69);
  float alpha=(charred+(.54*spall+.24*flakes)*(1.-charred))*(1.-smoothstep(.87,1.,max(abs(p.x),abs(p.y))));
  float pools=turbulence(9.*p+.77*n+grain*.17+seed);
  float chunks=crust(13.*p+seed+grain*.29+fine*.72);
  float width=max(.009,min(.14,fwidth(chunks)));
  float cracks=1.-smoothstep(.008,.029+width,chunks);
  float filament=smoothstep(.66,.83,.51*across+.49*rib);
  float molten=1.-smoothstep(.08,.39,r+.10*(1.-pools));
  float inner=temp*(.52+.54*pools+.26*grain);
  float heat=temp*(.065+.20*rim+molten*inner+.14*fine+.31*filament+.43*cracks*(.4+.66*grain)+.09*ash);
  heat*=1.-smoothstep(.36,.72,r-wind);
  float centre=exp2(-19.*r*r)*temp*temp;
  vec3 metal=mix(vec3(.019,.013,.017),vec3(.069,.058,.052),rim+.21*ash);
  vec3 tint=mix(vec3(.095,.044,.017),vec3(.015,.029,.085),smoothstep(.52,.80,r));
  metal=mix(metal,tint,.40*spall);
  vec3 normal=normalize(cross(dFdx(platePosition),dFdy(platePosition)));
  float facing=max(.02,dot(normal,normalize(-platePosition)));
  metal*=.3+.24*ash+.37*grain+.30*across+.20*fine;
  metal+=vec3(.38,.32,.26)*rim*(.19+.81*ash)*pow(1.-facing,2.);
  // Cooler islands retain a red edge between the white pool and blue oxide.
  float a=clamp(heat+.51*centre,0.,1.46);
  vec3 emission=vec3(2.98*pow(a,2.7),.49*pow(a,4.45),.047*pow(a,7.4));
  vec3 light=vec3(1.84,.75,.28)*centre*centre;
  gl_FragColor=vec4(metal+min(emission+light,vec3(15.)),alpha*pulse.y);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const spallVertex=/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 centreSize, tangentPower, bitangentSeed, thermal;
varying vec3 shine;
${noise}
void main(){
  vec3 xAxis=tangentPower.xyz, yAxis=bitangentSeed.xyz;
  vec3 zAxis=cross(xAxis,yAxis);
  vec2 key=vec2(float(gl_InstanceID%80),bitangentSeed.w);
  float impulse=rnd(key+3.);
  float az=rnd(key+41.5)*6.2831853;
  float delay=pow(rnd(key+19.),2.)*.33*(1.-.73*thermal.z);
  float t=max(0.,thermal.x-delay);
  float size=.0035+.012*pow(rnd(key+11.),3.);
  vec3 flight=(cos(az)*xAxis+sin(az)*yAxis)*(.64+.8*impulse)+zAxis*(.19+.69*rnd(key+61.));
  float reach=t*(1.97+1.84*rnd(key+47.));
  vec3 p=flight*(.089+reach);
  float turn=rnd(key+9.)+t*(4.+19.*impulse);
  float gain=smoothstep(0.,.052,t)*(1.-smoothstep(.18,.65,t));
  vec3 facet=xAxis*position.x+yAxis*position.y+zAxis*position.z;
  p+=gain*size*(facet+flight*(1.4*position.x*cos(turn)+position.y*sin(turn)));
  float heat=1.-smoothstep(.07,.61,t);
  shine=vec3(5.3,.24+2.*heat,.033+.91*heat*heat)*(.45+impulse)*gain*tangentPower.w;
  gl_Position=projectionMatrix*vec4(centreSize.xyz+centreSize.w*p,1.);
  #include <logdepthbuf_vertex>
}`;

export const spallFragment=/* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 shine;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor=vec4(shine,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
