import * as T from 'three'
import {mix,PI,ss,abs,cos,sin,bell,exp,V} from './craft.js'
const waves=[
 [ .39,.94, .105,2.90],[-.77,.63,.076,2.31],[-.92,-1.63,.045,3.77],[.85,2.5,.041,4.45],[-1.79,2.08,.036,4.96],[-3.12,.73,.023,5.55],[2.11,4.09,.024,5.97],[-3.28,5.83,.016,8.03],[-2.34,-6.15,.014,7.67],[4.78,7.95,.012,8.65],[-7.71,4.51,.007,9.16],[-6.12,12.47,.007,11.45],[5.43,16.02,.004,13.17],[14.56,-13.92,.004,15.19]
]
export function water(x,z,t,f=14){
 let h=0
 for(let i=0;i<f;i++){
  let [a,b,c,d]=waves[i],s=cos(x*a+z*b-t*d)
  h+=c*(s+.31*s*s-.155)
 }
 let r=z+.214*x-(t-15.68)*2.45;
 return h+.61*exp(-r*r*.86-(t-15.68)**2*.29-.018*x*x)
}
export const wavesGL=`
vec3 wave(vec2 p,float t){
 vec3 h=vec3(0.);
 ${waves.map(([a,b,c,d])=>`{
 vec2 k=vec2(${a},${b});float f=dot(p,k)-t*${d};float s=cos(f);
 h+=${c}*vec3(s+.31*s*s-.155,-k*sin(f)*(1.+s*.62));
 }`).join('\n')}
 float r=p.y+.214*p.x-(t-15.68)*2.45;
 float slam=.61*exp(-r*r*.86-(t-15.68)*(t-15.68)*.29-.018*p.x*p.x);
 return h+slam*vec3(1.,-1.72*r*.214-.036*p.x,-1.72*r);
}
`
export const header=`
uniform sampler2D mistTex, skyTex, boltTex;
uniform float t,energy,glare;
uniform vec3 lamp,hullPos,swimmer;
uniform mat4 inv;
uniform vec4 zone,stroke;
float sq(float x){return x*x;}
float sat(float f){return clamp(f,0.,1.);}
float no(vec2 p){return texture2D(mistTex,p).b;}
float fn(vec2 p){return texture2D(mistTex,p).a;}
const vec3 spark=vec3(.67,.82,1.48);
const vec3 fire=vec3(1.,.368,.055);
`
const skyFn=`
vec3 sky(vec3 ray,bool refl){
 float phi=atan(ray.x,-ray.z);
 float el=asin(clamp(ray.y,-.999,.999));
 vec2 a=vec2(phi,el);
 vec2 uv=vec2(.5+(phi-.523)/2.374,.025+max(el,-.001)/.686);
 if(uv.x<0.||uv.x>1.) uv.x=abs(fract(uv.x*.5+.5)*2.-1.);
 float move=smoothstep(.12,.54,uv.y);
 uv.x+=move*.0019*(t-12.0);
 uv.y+=move*.022*(no(uv*.32+t*.0031)-.5);
 vec3 col=textureLod(skyTex,uv,refl?4.3:0.).rgb;
 float cloud=dot(col,vec3(.26,.60,.14));
 float veil=(.27+.65*no(vec2(phi*.46+t*.004,el*1.53))+.14*fn(vec2(phi*.29+el*.11+t*.002,el*.051)));
 vec3 haze=vec3(.096,.174,.215);
 col=mix(col,haze,.77*veil*exp(-max(.0,el)*18.));
 col*=1.-.43*smoothstep(.285,.88,el);
 if(energy+glare>.001){
  float l=phi-zone.x;
  vec2 st=vec2(l,el)/zone.y;st.x+=.5;
  float q=textureLod(boltTex,vec2((sat(st.x)+zone.z)*.25,sat(st.y)),refl?3.6:0.).r;
  q*=smoothstep(0.,.08,st.x)*smoothstep(0.,.08,1.-st.x)*smoothstep(0.,.06,1.-st.y);
  q*=smoothstep(zone.w-.01,zone.w+.026,el);
  col+=spark*energy*sq(q)*21.;
  float back=exp(-sq(l*3.7)-sq((el-zone.y*.62)*5.3));
  col+=spark*glare*(.07+back)*(.077+1.078*sqrt(cloud))*(.44+.56*smoothstep(.03,.15,el));
 }
 return col;
}
`
export function lake(scene,u){
 const skyDome=new T.Mesh(new T.SphereGeometry(540,42,36),new T.ShaderMaterial({
 uniforms:u,side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
 fragmentShader:header+skyFn+`varying vec3 dir;
 void main(){gl_FragColor=vec4(sky(normalize(dir),false),1.);}`}))
 skyDome.renderOrder=-20;scene.add(skyDome)
 let g=new T.PlaneGeometry(2,2,424,424);
 const w=new T.Mesh(g,new T.ShaderMaterial({
  uniforms:u,side:T.DoubleSide,
  vertexShader:header+wavesGL+`
 varying vec3 pos;varying vec2 slope;
 void main(){
  vec2 p=position.xy*(9.6+24.*pow(abs(position.xy),vec2(4.))+380.*pow(abs(position.xy),vec2(24.)))+vec2(hullPos.x,0.);
  vec3 wt=wave(p,t);
  vec2 dp=p-vec2(-.88,1.25);
  float r=length(dp),age=t-16.84,dt=r-.46-1.55*age;
  float ripple=.107*smoothstep(0.,.19,age)*exp(-1.66*age-11.*sq(dt));
  wt+=ripple*vec3(cos(dt*13.),-14.*sin(dt*13.)*normalize(dp+.001));
  pos=vec3(p.x,wt.x,p.y);slope=wt.yz;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
 fragmentShader:header+skyFn+`
 varying vec3 pos;varying vec2 slope;
 float widthAt(float u){return .505*(1.-pow(u,1.91))+.007;}
 vec2 grad(vec2 st){return texture2D(mistTex,st).rg-.5;}
 void main(){
 vec3 b=(inv*vec4(pos,1.)).xyz;
 float x=abs(b.x*.4);
 float wd=widthAt(min(1.,x));float rail=.284+.32*pow(min(x,1.),4.);
 float base=-.178+.10*x*x+.24*pow(min(x,1.),11.);
 float edge=abs(b.z)-wd*pow(max(0.,1.-sq(sat((rail-b.y)/max(.001,rail-base)))),.375);
 if(x<1. && edge<-.006)discard;
 vec2 p=pos.xz;
 vec3 v=normalize(cameraPosition-pos);
 float d=length(cameraPosition-pos);
 vec2 warp=grad(.098*p-t*.045);
 vec2 sw=p+.083*warp;
 vec2 m=grad(sw*.258+vec2(.066,-.185)*t)+.57*grad(sw.yx*.367-.198*t).yx+.46*grad(sw*.809+vec2(.21,.37)*t);
 m+=.24*grad(sw*2.46-t*.87);
 vec3 n=normalize(vec3(-slope*(1.-smoothstep(20.,120.,d))-.67*m,1.).xzy);
 vec3 r=reflect(-v,n);
 float nv=sat(dot(n,v)),fr=.032+.918*pow(1.-nv,4.);
 float exposed=smoothstep(-.17,.145,r.y);
 vec3 light=sky(normalize(vec3(r.x,max(.005,r.y),r.z)),true);
 vec3 col=vec3(.0012,.009,.013)*(1.+glare*2.);
 col+=fr*mix(vec3(.008,.021,.03)*(1.+glare*1.8),light*1.61,exposed);
 col+=vec3(.003,.041,.045)*pow(1.-nv,2.)*smoothstep(-.02,.4,pos.y);
 // Reflection and contact darkening by the hull
 vec3 br=mat3(inv)*r;
 float k=(-b.z)/br.z;
 vec3 pp=b+br*k;
 float blackness=(1.-smoothstep(2.32,2.75,abs(pp.x)))*(1.-smoothstep(.34,.73,pp.y))*step(0.,k)*step(-.19,pp.y);
 float outer=max(abs(b.z)-wd,x*2.5-2.47);
 float occ=exp(-max(0.,outer)*4.)*.72;
 col=mix(col,vec3(.032,.005,.001),blackness*.79);
 float body=length((pos-swimmer).xz);
 float reach=smoothstep(19.,20.,t);
 occ=max(occ,reach*exp(-body*3.));
 col*=1.-occ;
 vec3 L=lamp-pos;
 float ld=dot(L,L),l=max(dot(n,normalize(v+normalize(L))),0.);
 float candle=(10.*pow(l,218.)+pow(l,63.)*.78)*smoothstep(-.03,.33,L.y);
 col+=fire*candle/(.32+ld)*smoothstep(.1,.47,ld);
 // Foam advection on whitecaps, bow wake and disturbed water
 vec2 adv=p-vec2(-.032,t*.181)+warp*.043;
 float holes=fn(adv*.33)*.53+fn(adv*.91)*.35+fn(adv*2.07)*.22;
 float lace=1.-smoothstep(.012,.13,abs(no(adv*.8)*.75+fn(adv*.41)*.36-.52));
 float froth=no(adv*.28);
 float impulse=exp(-sq((length((p-vec2(-.88,1.25))*vec2(.72,1.))-.28-(t-16.82)*.72)*2.7))*smoothstep(16.74,16.94,t)*exp(-max(0.,t-17.19)*.86);
 float crest=smoothstep(.159,.34,pos.y+.41*(froth-.5)-.32*exp(-sq((t-15.68)*.54)-.89*sq((pos.z+.214*pos.x-(t-15.68)*2.45))-.019*sq(pos.x)));
 float edgeFoam=exp(-abs(edge-.026)*13.)*smoothstep(-.16,.0,b.y)*(1.-smoothstep(.78,.94,x));
 float churn=stroke.w*exp(-5.*length(p-stroke.xz));
 float force=clamp(.804*crest*(.376+.94*no(adv*.192))+.66*edgeFoam+impulse+churn*.77+reach*exp(-body*2.5),0.,1.);
 float foam=smoothstep(.07,.83,force)*sat((lace*.61+.19)*smoothstep(.39,.63,holes)*.91 + smoothstep(.71,1.02,holes+.18*froth));
 col=mix(col,(vec3(.25,.4,.47)+spark*glare*.64+fire*.05/(.2+ld))*(.54+.6*holes)*(1.-.6*occ),foam);
 if(d>5.)col=mix(col,sky(normalize(vec3(-v.x,.0,-v.z)),false),1.-exp(-.026*max(0.,d-5.)*(.7+.65*no(.028*p+t*.006))));
 gl_FragColor=vec4(col,1.);
 }`}))
 w.frustumCulled=false;scene.add(w)
}

