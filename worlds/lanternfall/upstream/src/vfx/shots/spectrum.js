// The strip remains a 3D object for depth testing. Only its cross-section is
// expanded on the sensor, letting unresolved hot fragments retain their energy.
export const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 viewport;
attribute vec4 baseWidth;
attribute vec4 tipPower;
attribute vec4 tintMode;
varying vec2 sensor;
varying vec4 emission;
varying vec3 profile;
varying float mode;
void main(){
  vec4 a=projectionMatrix*vec4(baseWidth.xyz,1.);
  vec4 b=projectionMatrix*vec4(tipPower.xyz,1.);
  vec2 delta=(b.xy/b.w-a.xy/a.w)*viewport*.5;
  float span=length(delta);
  vec2 tangent=span>.0001?delta/span:vec2(1.,0.);
  vec2 side=vec2(-tangent.y,tangent.x);
  float end=position.x*.5+.5;
  vec4 eye=mix(a,b,end);
  float r=.5*viewport.y*projectionMatrix[1][1]*baseWidth.w/eye.w;
  float cap=viewport.y*(tintMode.w==2.?.067:.0115);
  float footprint=length(vec2(min(r,cap),1.05));
  float energy=pow(min(1.,r/footprint),.85)*min(1.,cap/max(.001,r));
  float margin=tintMode.w==2.?2.3:4.3;
  float breadth=margin*footprint;
  vec2 offset=breadth*position.xy;
  eye.xy+=(tangent*offset.x+side*offset.y)*(2.*eye.w)/viewport;
  sensor=vec2(span*end+offset.x,offset.y)*eye.w;
  emission=vec4(tintMode.xyz,energy*tipPower.w);
  profile=vec3(span,footprint,min(1.,r*.35));
  mode=tintMode.w;
  gl_Position=eye;
  #include <logdepthbuf_vertex>
}
`;
export const fragmentShader=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 sensor;
varying vec4 emission;
varying vec3 profile;
varying float mode;
void main(){
  #include <logdepthbuf_fragment>
  // Undo perspective interpolation solely for the projected centreline.
  vec2 s=sensor*gl_FragCoord.w;
  float span=profile.x;
  float r=profile.y;
  float pos=clamp(s.x,0.,span);
  float u=(pos+r)/(span+r);
  float x=(s.x-pos)/r, y=s.y/r;
  float d2=x*x+y*y;
  float head=(s.x-span)/r;
  vec3 hue=emission.rgb;
  vec3 rgb;
  if(mode==2.){
    // Thin expanding pockets of ionisation. Superposing many sheared chords
    // gives the plume depth, with no opaque edges or billowing smoke.
    float envelope=exp2(-2.12*d2);
    float pressure=1.-.72*u*u;
    rgb=mix(hue,vec3(1.),.15*envelope)*envelope*pressure;
  } else {
    float heat=u*u;
    float rail=mode==1.?1.:0.;
    float spark=mode==3.?1.:0.;
    float radius=.72+.26*u;
    float core=exp2(-2.48*d2/(radius*radius));
    float mantle=exp2(-.57*d2);
    float spit=exp2(-1.64*(head*head+y*y));
    float decay=mix(u,heat,.62);
    float shape=max(.0,1.-.18*profile.z);
    vec3 hot=mix(hue,vec3(1.),(.31+.19*rail)*heat+.13*spit);
    rgb=(hot*core*shape+hue*mantle*(.17+.08*rail))*decay
        +spit*mix(hue,vec3(1.),.63)*(.82+.27*rail);
    rgb*=1.-.34*spark;
  }
  gl_FragColor=vec4(rgb*emission.a,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
