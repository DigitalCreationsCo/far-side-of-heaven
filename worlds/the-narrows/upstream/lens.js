import * as T from 'three'
import {header} from './lake.js'
export function lens(renderer,u,samples){
 const rt=new T.WebGLRenderTarget(16,16,{samples,type:T.HalfFloatType,
  minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
 rt.depthTexture=new T.DepthTexture(16,16);
 const fs=new T.Scene(),cam=new T.Camera();
 Object.assign(u,{frame:{value:rt.texture},depth:{value:rt.depthTexture},focus:{value:4},fade:{value:1},star:{value:new T.Vector3()}})
 let pass=new T.ShaderMaterial({uniforms:u,vertexShader:`
 varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
 `,fragmentShader:header+`
 varying vec2 v;uniform vec2 res;uniform sampler2D depth,frame;uniform float focus,fade,weight;uniform vec3 star;
 vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 float hash(vec2 p){
   vec3 k=fract(vec3(p.xyx)*vec3(.1057,.1394,.1153));k+=dot(k,k.yzx+32.32);
   return fract((k.x+k.y)*k.z);
 }
 vec2 dew(vec2 p,float id,float d,float splash){
   vec2 i=floor(p);
   float a=hash(i+id), time=mix(fract(t*.375+a),sat((t-17.06-.49*a)*.59),splash);
   d*=smoothstep(.01,.06,time)*(1.-smoothstep(.57,1.,time))*(.52+.56*hash(i+7.13));
   vec2 q=fract(p)-vec2(.26+.42*hash(i*3.+1.9),.71-.46*sq(time));
   q.y*=.81+.21*a;
   return step(mix(.818,.598,splash),hash(i+.93))*q/(d+.001)*(1.-smoothstep(d*.48,d,length(q)));
 }
 float dis(vec2 uv){return .04/(1.-.99995*texture2D(depth,uv).r);}
 void main(){
  vec2 fs=vec2(res.x/res.y,1.);
  vec2 c=(v-.5);
  vec2 glass=(dew(v*fs*6.6,0.,.203,0.)+dew(v*fs*13.1,7.,.124,0.))*smoothstep(.273,.538,length(c));
  glass+=dew(v*fs*8.12+9.3,5.,.23,1.);
  vec2 uv=v+.083*glass/fs;
  float d=dis(uv);
  float blur=min(.008,abs(1./d-1./focus)*.00396)+length(glass)*.046;
  float lod=max(log2(blur*res.y)-1.8,0.);
  vec3 val=textureLod(frame,uv,lod).rgb;
  float wt=1.;
  for(int i=1;i<=12;i++){
   float k=float(i);
   vec2 offset=vec2(cos(2.4*k),sin(2.4*k))*sqrt(k/12.);
   vec2 v1=uv+offset*blur/fs;
   float w=d>focus*1.2?smoothstep(focus*.94,focus*1.21,dis(v1)):1.;
   val+=w*textureLod(frame,v1,lod).rgb;wt+=w;
  }
  val/=wt;
  // Small-scale occlusion from positive depth discontinuities on both sides.
  float ao=0.;
  if (d<15.){
   for(int i=0;i<12;i++){
    float rad=.016+.15*float(i)/12.;
    vec2 q=vec2(cos(float(i)*2.4),sin(float(i)*2.4))*rad*1.66/(max(d,.8)*fs);
    float a=clamp((d-dis(uv+q))/rad,-3.,16.),b=clamp((d-dis(uv-q))/rad,-3.,16.);
    ao+=smoothstep(.12,2.,a+b)*(1.-smoothstep(3.,13.,max(a,b)));
   }
  }
  val*=1.-.046*ao;
  float ml=log2(res.y/1000.);
  vec3 halo=vec3(0.);
  for(int j=0;j<5;j++)halo+=textureLod(frame,uv,ml+3.2+float(j)).rgb;
  val=val*.905+halo*.038;
  vec2 f=(v-star.xy)*fs;
  vec3 source=textureLod(frame,star.xy,3.+ml).rgb;
  float hot=sat((source.r-source.b-.18)*1.27);
  float rd=length(f)*star.z;
  val+=fire*hot*(.098*exp(-rd*2.57)+.108*exp(-abs(f.y)*693.-abs(f.x)*11.));
  val*=1.-.75*dot(c,c);
  val=film(val*.881);
  val=pow(max(val,vec3(0.)),vec3(.448));
  val=mix(val,vec3(dot(val,vec3(.2126,.7152,.0722))),.066);
  val=mix(vec3(.016,.021,.03),val,.983);
  val+=vec3(.019)*(hash(gl_FragCoord.xy+floor(t*30.)*67.)-.50);
  gl_FragColor=vec4(fade*val*weight,1.);
 }`})
 fs.add(new T.Mesh(new T.PlaneGeometry(2,2),pass))
 u.weight={value:1};
 return {rt,shoot(scene,camera){
   renderer.setRenderTarget(rt);renderer.render(scene,camera)
   const accumulate=u.weight.value<1;
   if(accumulate){pass.transparent=true;pass.depthTest=false;pass.blending=T.AdditiveBlending;}
   renderer.setRenderTarget(null);renderer.autoClear=!accumulate;renderer.render(fs,cam);renderer.autoClear=true
 }}
}

