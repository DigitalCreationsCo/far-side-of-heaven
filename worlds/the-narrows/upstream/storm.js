import * as T from 'three'
import {wavesGL,header,water} from './lake.js'
import {PI,sin,cos,V,ss,exp,bell,tau} from './craft.js'
let seed=932011
export function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const strikes=[
 // time, azimuth, angular height, channel, elevation of distant ridge, intensity
 [2.38,.719,.389,0,.044,1],
 [5.24,-.169,.37,2,.13,.29],
 [8.53,.796,.359,1,.046,1.21],
 [13.22,.621,.34,2,.038,.65],
 [15.936,.466,.412,3,.026,1.63],
 [21.98,.241,.338,0,.049,.86],
 [24.94,.976,.29,2,.071,.33]
]
export function flash(t,u){
 u.energy.value=u.glare.value=0
 for(let i=0;i<strikes.length;i++){
  let [time,x,y,c,h,amp]=strikes[i],a=t-time;
  if(a<-.27||a>1.3)continue
  const hit=(b,rate)=>ss(b-.02,b,a)*exp(-Math.max(0,a-b)*rate);
  let e=hit(0,8.6)+hit(i===4?.317:.219,i===0?7.6:9.9)*(.72+.16*sin(i*7))
  let g=.6*e+.31*hit(.062,5.5)+.29*hit(.249,4.91)+.14*bell(-.042,.086,a);
  u.zone.value.set(x,y,c,h);u.energy.value=e*amp*(i===1||i===6?0:1);u.glare.value=g*amp
 }
}
export function storm(scene,u,beats){
 function attr(g,name,size,count,gen){let a=new Float32Array(count*size)
 for(let i=0;i<count;i++)a.set(gen(i),i*size);
 g.setAttribute(name,new T.BufferAttribute(a,size))}
 // Wind-driven rain. Stretched quads have a finite exposure time.
 let base=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry();
 g.index=base.index;g.attributes=base.attributes
 let n=74000,s=new Float32Array(n*4);for(let i=0;i<s.length;i++)s[i]=rand()
 g.instanceCount=n;g.setAttribute('seed',new T.InstancedBufferAttribute(s,4))
 function effect(geo,v,f,type=T.Points,mode=T.NormalBlending,order=0){
   let obj=new type(geo,new T.ShaderMaterial({vertexShader:header+v,fragmentShader:header+f,transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,blending:mode,forceSinglePass:true}));
   obj.frustumCulled=false;obj.renderOrder=order;scene.add(obj)
 }
 effect(g,`
 attribute vec4 seed;
 varying vec2 edge;
 varying vec4 col;
 void main(){
  vec3 vel=vec3(-2.53+seed.w*.57,-7.91-seed.w*2.3,1.8);
  vec3 origin=vec3(hullPos.x-13.,-.53,-13.);
  vec3 domain=vec3(26.,8.,25.);
  vec3 p=mod(seed.xyz*domain+vel*t+vec3(.78*sin(t*1.4+seed.y),0.,.31*sin(t*2.)),domain);
  p.x=mod(p.x-origin.x,domain.x);
  p+=origin;
  vel.x+=1.07*cos(t*1.4+seed.y);
  p+=vel*position.y*(.012+.009*seed.w);
  vec3 eye=(viewMatrix*vec4(p,1.)).xyz;
  float dist=-eye.z;
  float rad=max(.0022,.00097*dist)+.0125*(1.-smoothstep(.55,2.85,dist));
  eye.x+=position.x*rad;
  gl_Position=projectionMatrix*vec4(eye,1.);
  edge=position.xy*2.;
  float opacity=.093*smoothstep(.24,1.25,dist)*.0045/rad*(.25+seed.w);
  vec3 color=vec3(.48,.666,.829)+spark*glare*1.88+fire*.55/(.063+dot(lamp-p,lamp-p));
  col=vec4(color,opacity);
 }`,`
 varying vec4 col;varying vec2 edge;
 void main(){gl_FragColor=vec4(col.rgb,col.a*exp(-dot(edge,edge*vec2(3.6,1.84))));}`,T.Mesh,T.AdditiveBlending,3)
 // Small crown ejections at the water surface
 const drops=new T.BufferGeometry()
 attr(drops,'position',3,136000,i=>[(rand()-.5)*28,rand(),(rand()-.5)*22])
 const v=`
 varying vec4 col;uniform vec2 res;
 void drop(vec3 P,vec3 C,float a,float size){
   vec4 j=viewMatrix*vec4(P,1.);
   float radius=res.y*projectionMatrix[1][1]*size/max(-j.z,.15);
   gl_Position=projectionMatrix*j;
   gl_PointSize=clamp(radius,1.6,170.);
   col=vec4(C,sat(radius*.61)*a);
 }
 `
 const f=`varying vec4 col;
 void main(){vec2 uv=gl_PointCoord*2.-1.;float w=dot(uv,uv);
 gl_FragColor=vec4(col.rgb,col.a*(1.-smoothstep(.18,1.,w)));}`
 effect(drops,v+wavesGL+`
 void main(){
  vec2 p=position.xz+vec2(-2.8,0.);
  float a=position.y;
  float age=fract(t*(5.+3.*a)+position.x);
  float rise=4.*age*(1.-age);
  vec3 wavelet=wave(p,t);
  float spindrift=smoothstep(.166,.38,wavelet.x);
  vec3 P=vec3(p.x-age*(.012+.19*spindrift),wavelet.x-.004+rise*(.032+.087*spindrift)*a,p.y);
  vec3 b=(inv*vec4(P,1.)).xyz;
  vec3 C=vec3(.47,.633,.73)+spark*glare*1.3+fire*.33/(.054+dot(P-lamp,P-lamp));
  drop(P,C,step(.53*(1.-sq(b.x*.4)),abs(b.z))*rise*(.175+.34*a),.0029*a+.00135);
 }`,f)
 // Recorded impulses at stroke entry and exit, bow strikes, fall and resurfacing
 let list=[]
 function burst(x,y,z,T,num,speed,R,vx,vz,span=.135,long=.97){
   for(let j=0;j<num;j++){
    let a=rand()*tau,d=R*(.31+rand()*.69),ex=cos(a),ez=sin(a)
    let k=speed*(.19+rand()*.81),vy=speed*(.31+rand()*.99)
    let time=T+rand()*span,p=[x+ex*d*long,y,z+ez*d];
    if(y===null)p[1]=water(p[0],p[2],time)-.036
    list.push([p,[k*.46*ex+vx,vy,k*.47*ez+vz],[time,rand(),rand(),speed]])
   }
 }
 for(let b of beats) burst(...b);
 burst(-.84,null,1.17,16.73,15300,3.36,.37,-.18,.61,.243,1.58);
 burst(-.82,null,1.25,16.79,7900,2.29,.35,.1,.27,.41,1.68)
 burst(-.96,null,1.47,19.28,1800,1.48,.27,.0,.1,.45)
 const fl=new T.BufferGeometry()
 attr(fl,'position',3,list.length,i=>list[i][0]);attr(fl,'speed',3,list.length,i=>list[i][1]);attr(fl,'timing',4,list.length,i=>list[i][2])
 effect(fl,v+`
 attribute vec3 speed;attribute vec4 timing;
 void main(){
   float age=(t-timing.x)*mix(1.,.69,smoothstep(2.7,3.3,timing.w));
   if(age<0.||age>1.28){gl_Position=vec4(3.,0.,1.,1.);gl_PointSize=1.;col=vec4(0.);return;}
   float h=timing.y;
   vec3 P=position+age*speed-age*age*vec3(.887,4.88,-.31);
   vec3 C=(vec3(.32,.45,.51)+glare*spark*.97+fire*.29/(.16+dot(P-lamp,P-lamp)))*(.3+1.34*timing.z);
   bool fog=h>.942;
   drop(P,C,(fog?.034:.72)*smoothstep(0.,.043,age)*(1.-smoothstep(.67,1.,age)),(fog?.032+.055*age:.0015+.0065*h*h)*(.5+.16*timing.w));
 }`,f,T.Points,T.NormalBlending,2);
 // Irregular, thinning sheets inside the impact spray
 for(let k=0;k<3;k++)effect(new T.PlaneGeometry(1,1,186,34),wavesGL+`
 varying vec2 tx;varying float life;varying vec3 pos;
 void main(){
  float a=uv.x*6.283;
  vec2 dir=vec2(cos(a),sin(a));
  tx=vec2(uv.x*2.3+${k}.7,uv.y);
  float age=(t-16.74-${k}.0*.063);
  life=sat(age*.99);
  float wr=no(vec2(uv.x*1.8,${k}.1));
  float h=max(.0,age*(2.75-2.81*age))*(.215+wr*1.06+.21*sin(a*5.));
  vec2 p=vec2(-.88,1.19)+dir*(vec2(.395,.195)+wr*.127+age*vec2(1.,1.14)*(.445+(.61+.14*wr)*uv.y));
  p.y+=.21*age;
  pos=vec3(p.x,min(.071,wave(p,t).x)-.06+h*uv.y,p.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,`
 varying vec2 tx;varying float life;varying vec3 pos;
 void main(){
  float x=no(tx*vec2(3.,1.)-life*.31)+.46*fn(tx*vec2(1.,.223));
  float opacity=1.-smoothstep(.61,1.08,life*.79+tx.y*.48+abs(x-.7)*1.89);
  vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
  float light=abs(dot(N,normalize(vec3(.7,1.,-1.))));
  gl_FragColor=vec4(vec3(.161,.275,.318)*(.5+x*x)*(.3+light),opacity*.61*smoothstep(.0,.12,life)*(1.-smoothstep(.59,.93,life)));
 }`,T.Mesh,T.NormalBlending,1)
}

