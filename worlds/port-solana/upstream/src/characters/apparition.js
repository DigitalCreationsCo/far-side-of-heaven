import * as T from 'three';
import {tau} from './rig.js';

// All three layers use real 3D depth. The scattering integral runs inside
// the bounding ellipsoid only, and the engine resolves intersections with
// the opaque world using the same depth and haze as the other holograms.
function aerial(fragment){
  const last=fragment.lastIndexOf('}');
  return fragment.slice(0,last)+`
    float blue=smoothstep(140.,5200.,1./gl_FragCoord.w);
    gl_FragColor.rgb*=mix(vec3(1.),vec3(.61,.828,1.18),blue);
  `+fragment.slice(last);
}
const volumeVertex=`
varying vec3 p,eye;
void main(){
  p=position;
  eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const volumeFragment=`
uniform float clock;
varying vec3 p,eye;
void main(){
  if(!gl_FrontFacing)discard;
  vec3 ray=normalize(p-eye);
  float travel=max(0.,-2.*dot(ray,p));
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 sum=vec3(0.);
  for(int i=0;i<14;i++){
    vec3 x=p+ray*((float(i)+jitter)*travel/14.);
    float r=length(x.xz);
    float d=dot(x,x);
    float v=clock*.42+x.y*4.;
    float fold=sin(14.*x.x+v)*sin(14.*x.z+v)*sin(x.y*12.-clock);
    float core=2.73*exp(-18.*r-3.*abs(x.y));
    float mist=exp(-4.83*d)*(.23+.13*fold);
    float nimbus=exp(-8.8*abs(r-.44+.211*x.y*x.y+.033*fold))*(1.-smoothstep(.49,.93,abs(x.y)));
    sum+=vec3(.043,.58,.964)*(mist+nimbus*.24)+vec3(1.7,.783,.255)*core;
  }
  gl_FragColor=vec4(sum*(travel/14.),.84);
}`;
// Bent transparent shells, with different spatial frequencies and angular
// velocities on each skin. Adjacent ribs scatter light at grazing angles.
const skinVertex=`
uniform float clock;
uniform float layer;
varying vec3 q;
varying vec2 st;
varying vec3 toCamera;
void main(){
  st=uv;
  float h=uv.y*2.-1.,a=uv.x*6.2831853;
  float t=clock*(.24-.179*layer);
  float arc=max(.0001,1.-h*h);
  float lobe=cos(5.*a+3.17*h+layer*2.+t);
  float flank=pow(arc,.71)*(.54+.107*layer+.111*lobe);
  float groove=cos(10.*a+6.*h+layer*4.+t*2.);
  float flare=.056*groove+.12*cos(3.*h+t);
  float radius=(flank+pow(arc,.59)*flare)*(.659+.174*layer);
  a+=.67*h+t+.174*sin(2.8*h+t);
  q=vec3(radius*sin(a),h*(1.09-.127*layer),radius*cos(a));
  vec4 pos=modelViewMatrix*vec4(q,1.);
  toCamera=-pos.xyz;
  gl_Position=projectionMatrix*pos;
}`;
const skinFragment=`
uniform float clock;
uniform float layer;
varying vec3 q,toCamera;
varying vec2 st;
void main(){
  vec3 n=normalize(cross(dFdx(toCamera),dFdy(toCamera)));
  float rim=1.-abs(dot(n,normalize(toCamera)));
  float t=clock*.29;
  float phase=st.x*31.41593+st.y*6.3+t+layer*2.47;
  float curl=sin(phase)+.3*sin(phase*2.+t);
  float wave=st.y*9.+curl-t;
  float flare=.5+.5*sin(wave);
  float vein=1.-smoothstep(.003,.016+fwidth(wave),abs(fract(wave+.072*layer)-.5));
  float streak=pow(.5+.5*cos(phase*3.+st.y*4.-t),9.);
  float eta=pow(rim,2.8);
  vec3 cold=mix(vec3(.026,.265,.89),vec3(.049,1.39,1.04),flare);
  vec3 c=mix(cold,vec3(2.16,.922,.293),smoothstep(1.,1.91,layer));
  float e=(.031+.107*flare+.116*streak+.682*eta+.22*vein)*(.52+.48*abs(curl));
  gl_FragColor=vec4(c*e,.61);
}`;
function stream(g,time){
  const count=3900,geo=new T.InstancedBufferGeometry().copy(new T.OctahedronGeometry(1,0));
  const a=new Float32Array(count*4),rand=g.rng('meridian-current');
  for(let i=0;i<count*4;i++)a[i]=rand();
  geo.instanceCount=count;
  geo.setAttribute('current',new T.InstancedBufferAttribute(a,4));
  const material=new T.ShaderMaterial({uniforms:{clock:time},
    vertexShader:`
    uniform float clock;
    attribute vec4 current;
    varying float power,sun;
    void main(){
      float w=fract(current.x+clock*(.045+.022*current.w));
      float h=w*2.-1.;
      float k=floor(current.y*15.);
      float phase=k*.418879+clock*.28+h*(1.79+current.z*.15)+.19*current.w;
      float r=(.073+.8*sin(3.14159*w))*(.71+.28*current.z)+.016*cos(k*59.+w*7.);
      vec3 q=vec3(sin(phase)*r,h*1.051,cos(phase)*r);
      vec3 tangent=normalize(vec3(cos(phase)*r,1.,-sin(phase)*r));
      q+=(position+4.9*dot(tangent,position)*tangent)*(.00091+.0024*current.w);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      power=.33+.56*current.w+.11*cos(clock*2.+current.x*184.);
      sun=step(.72,current.z);
    }`,
    fragmentShader:`
    varying float power,sun;
    void main(){
      gl_FragColor=vec4(mix(vec3(1.72,5.8,6.2),vec3(6.5,3.6,1.3),sun),power);
    }`});
  material.fragmentShader=aerial(material.fragmentShader);
  return new T.Mesh(geo,g.render.holo(material,{intensity:1.16,rim:.07,haze:.7,order:8}));
}
export function apparition(g){
  const root=new T.Group(),time={value:0};
  const surface=(geom,shader,opts)=>{
    shader.fragmentShader=aerial(shader.fragmentShader);
    const m=new T.Mesh(geom,g.render.holo(new T.ShaderMaterial(shader),opts));
    m.name='Meridian / refraction';root.add(m);return m;
  };
  const haze=surface(new T.SphereGeometry(1,36,22),{uniforms:{clock:time},vertexShader:volumeVertex,
    fragmentShader:volumeFragment},{intensity:1.083,rim:.01,haze:.62,order:4});
  haze.scale.set(1.41,1.34,1.41);
  const basis=new T.SphereGeometry(1,96,48);
  basis.boundingSphere=new T.Sphere(new T.Vector3(),1.3);
  for(let i=0;i<3;i++){
    surface(basis,{uniforms:{clock:time,layer:{value:i}},vertexShader:skinVertex,fragmentShader:skinFragment},
      {intensity:i===2?.546:.924,rim:.17,haze:.61,order:5+i});
  }
  const particles=stream(g,time);particles.name='Meridian / streams';root.add(particles);
  // A suspended inner crystal gives a stable silhouette as the membranes turn.
  const heart=surface(new T.OctahedronGeometry(1,0),{
    uniforms:{clock:time},vertexShader:volumeVertex,fragmentShader:`
      uniform float clock;
      varying vec3 p,eye;
      void main(){
        float edge=1.-smoothstep(.0,.037,min(abs(p.x),min(abs(p.y),abs(p.z))));
        float sun=.43+.33*cos(clock*.4+p.x*2.+p.y*3.)+.22*sign(p.x*p.z);
        gl_FragColor=vec4(vec3(4.71,1.78,.44)*(.28+sun*.39+edge),.83);
      }`},{intensity:.99,haze:.61,order:8});
  heart.scale.set(.202,.459,.202);
  return {root,animate(t){
    time.value=t;heart.rotation.y=t*.193;
    root.rotation.y=t*.137;
    root.scale.setScalar(1+.033*Math.sin(t*.893));
  }};
}
