// The pass only emits light inside air or an actual cloud chord. Its optical
// depth varies continuously at the edge even when a source starts inside gas.
export const noise=/* glsl */`
float rnd(vec2 v){
  vec3 p=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float turbulence(vec2 p){
  vec2 f=fract(p),i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),
             mix(rnd(i+vec2(0,1)),rnd(i+vec2(1)),f.x),f.y);
}
`;
export const beamVertex=/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 startRadius, endPower, dyeSeed, radial;
uniform vec2 viewport;
varying vec4 colour;
varying vec4 line;
varying vec2 grain;
void main() {
  vec4 a=projectionMatrix*vec4(startRadius.xyz,1.);
  vec4 b=projectionMatrix*vec4(endPower.xyz,1.);
  vec2 delta=(b.xy/b.w-a.xy/a.w)*viewport;
  float n=length(delta);
  vec2 side=(n>.001?vec2(-delta.y,delta.x)/n:vec2(0.,1.));
  float u=uv.x;
  vec4 p=mix(a,b,u);
  float pixels=.5*viewport.y*projectionMatrix[1][1]*startRadius.w/p.w;
  float width=length(vec2(min(pixels,.008*viewport.y),1.28));
  float gain=min(1.,pixels/width)*min(1.,.008*viewport.y/max(pixels,.00001));
  float x=position.y*6.;
  p.xy+=side*(x*width*2.*p.w)/viewport;
  colour=vec4(dyeSeed.rgb,endPower.w*gain);
  line=vec4(x,mix(radial.x,radial.y,u),radial.z,u);
  grain=vec2(dyeSeed.w,radial.w);
  gl_Position=p;
  #include <logdepthbuf_vertex>
}`;

export const beamFragment=/* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 colour;
varying vec4 line;
varying vec2 grain;
${noise}
void main() {
  #include <logdepthbuf_fragment>
  float density=1.-smoothstep(.025,.999,line.y*line.y);
  // The narrow scattered image sits inside a wider halo from the nearby
  // aerosol, with a more granular dependence on local crystal density.
  vec2 p=vec2(line.y*7.5+grain.x,grain.y*.48+line.x*.064);
  float pockets=turbulence(p)+.48*turbulence(3.6*p+line.y);
  float fines=turbulence(p*vec2(14.1,3.1)+grain.x);
  float edge=.48+.65*pockets+.15*fines;
  float square=line.x*line.x;
  float core=exp2(-3.8*square);
  float veil=exp2(-.49*square);
  float aura=exp2(-.23*square)*pockets;
  float clump=.25+.92*pockets*pockets+.49*fines;
  vec3 rgb=colour.rgb*(.054*veil*edge+.012*aura)+mix(colour.rgb,vec3(1.),.24)*core;
  rgb*=clump*density*line.z*colour.a;
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
