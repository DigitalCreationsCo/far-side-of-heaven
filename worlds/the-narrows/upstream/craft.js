import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const V=(...a)=>new T.Vector3(...a), {sin,cos,abs,pow,exp,sqrt,PI}=Math, tau=2*PI;
export const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,x)=>a+(b-a)*x, ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},bell=(a,b,x)=>exp(-pow((x-a)/b,2));
export const group=p=>{let g=new T.Group();p?.add(g);return g}
export let noise;
export function setup(n){noise=n}
export function mat(color,roughness=.5,metalness=0,kind='',grain=1){
 let m=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
 if(!kind)return m;
 m.customProgramCacheKey=()=>kind;
 m.onBeforeCompile=s=>{
  s.uniforms.noiseTex={value:noise};s.uniforms.grain={value:grain}
  s.vertexShader='varying vec3 loc;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nloc=position;');
  s.fragmentShader='varying vec3 loc;uniform sampler2D noiseTex;uniform float grain;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 Q=loc*grain;
   vec2 tQ=vec2(Q.x+.417*Q.z,Q.y+.62*Q.z);
   float co=texture2D(noiseTex,tQ*.72).b;
   float fine=texture2D(noiseTex,tQ*2.).a;
   float micro=texture2D(noiseTex,tQ*8.).a;
   float speck=smoothstep(.66,.85,fine);
   float bump=.00017*micro+.00047*speck;
   diffuseColor.rgb*=.67+co*.43+fine*.23;
  `+(kind==='wood'||kind==='red'?`
   vec2 tc=vec2(Q.x*.23,Q.y*4.+Q.z*2.);
   tc.y+=.05*texture2D(noiseTex,tc*.12).b;
   float threads=texture2D(noiseTex,tc).a;
   float ring=texture2D(noiseTex,tc*.87).b;
   bump+=.00026*threads;
   diffuseColor.rgb*=.4+.75*threads+.46*ring;
   `+(kind==='red'? `
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.18,.09),smoothstep(.74,.86,threads*.48+ring*.33+co*.28)*.6);
   `:''):`bump+=.00035*fine;
   diffuseColor.rgb*=.77+micro*.44;`)).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.73+co*.5)-.1*speck,.12,1.);')
  .replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 R1=cross(dy,normal),R2=cross(normal,dx);
   float det=dot(dx,R1);
   normal=normalize(abs(det)*normal-sign(det)*(R1*dFdx(bump)+R2*dFdy(bump))+normal*1.e-10);
  `);
 }
 return m
}
export function mesh(p,g,m,x=0,y=0,z=0){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o
}
export function orb(p,m,x,y,z,a,b=a,c=a,n=24){let o=mesh(p,new T.SphereGeometry(1,n,Math.ceil(n*.67)),m,x,y,z);o.scale.set(a,b,c);return o}
export function box(p,m,x,y,z,a,b,c){return mesh(p,new T.BoxGeometry(a,b,c),m,x,y,z)}
export function pipe(p,m,pts,r=.005,n=8,div=0){
 let cr=new T.CatmullRomCurve3(pts.map(a=>a.isVector3?a:V(...a)));
 return mesh(p,new T.TubeGeometry(cr,div||Math.max(5,pts.length*2),r,n,false),m)
}
export const sample=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
export function surf(p,m,n,k,f){let v=[],ix=[],uv=[];
 for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){v.push(...f(i/n,j/k));uv.push(i/n,j/k);
 if(i*j!==0){let a=i+j*(n+1);ix.push(a-n-2,a-1,a, a,a-n-1,a-n-2)}}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return mesh(p,g,m)
}
export function batch(p){
 let b=new Map();
 for(const o of [...p.children])if(o.isMesh){
   o.updateMatrix();let g=o.geometry.applyMatrix4(o.matrix);
   if(!b.has(o.material))b.set(o.material,[]);
   b.get(o.material).push(g.index?g.toNonIndexed():g);p.remove(o)
 }
 for(let [m,gs] of b)mesh(p,mergeGeometries(gs),m)
}
export const width=u=>.505*(1-pow(abs(u),1.91))+.007, top=u=>.284+.32*pow(abs(u),4), bot=u=>-.178+.10*pow(abs(u),2)+.24*pow(abs(u),11);
function hull(u,a,d=0){
 return [u*2.5,top(u)-(top(u)-bot(u)-d)*cos(a),Math.max(.002,width(u)-d)*Math.sign(sin(a))*pow(abs(sin(a)),.75)]
}
export function canoe(scene){
 let b=group(scene), red=mat(0x882b22,.3,.16,'red'),gold=mat(0xffd896,.38,.32),brass=mat(0xa47737,.31,.65),dark=mat(0x391e11,.3,.04,'wood'),wood=mat(0xa66432,.34,.05,'wood'),maple=mat(0xdba468,.32,.08,'wood'),iron=mat(0x292826,.33,.64),rope=mat(0x9f865b,.81,0,'cloth');
 for(let i of [0,1])surf(b,i?wood:red,112,52,(u,v)=>hull(u*2-1,(v-.5)*PI,i*.019));
 for(let s of [-1,1]){
  const run=(a,d,m,r)=>pipe(b,m,sample(68,u=>hull(2*u-1,a*s,d)),r,10);
  run(PI/2,.010,dark,.025);run(PI/2,-.005,maple,.013);run(PI/2,.025,wood,.015);
  run(1.42,-.001,gold,.006);run(1.385,-.001,gold,.0021);
  for(let i=1;i<9;i++)run(PI*i/18,.019,dark,.0017);
  for(let i=-20;i<=20;i++)orb(b,brass,...hull(i/21,s*1.52,-.009),.0055,.0055,.0055,8);
  pipe(b,brass,sample(8,u=>[s*2.5, mix(bot(1),top(1),u),0]),.014);
  surf(b,dark,24,2,(u,v)=>{let a=s*mix(.84,1,u);return[2.5*a,top(a)-.007,(2*v-1)*width(a)]});
  pipe(b,brass,[[s*2.27,.49,-.04],[s*2.27,.535,0],[s*2.27,.49,.04]],.005);
 }
 for(let i=-17;i<=17;i++){
  surf(b,maple,4,26,(u,v)=>hull(i/19+(u-.5)*.016,(v-.5)*3.09,.021+.009*pow(sin(PI*u),.4)));
 }
 for(let x of [-.75,.955]){
  for(let i of [-1,1]){
   box(b,wood,x+i*.102,.156,0,.043,.039,width((x+i*.102)/2.5)*1.8);
   for(let s of [-1,1])pipe(b,dark,[[x+i*.102,.132,s*width((x+i*.102)/2.5)*.89],[x+i*.102,.28,s*(width((x+i*.102)/2.5)-.03)]],.015);
  }
  for(let j=-15;j<=15;j++)box(b,rope,x,.161,j*.019,.205,.008,.015);
  for(let j=-4;j<=4;j++)box(b,dark,x+j*.018,.163,0,.008,.0045,.61);
 }
 // Thwart, a strapped canvas bedroll, painter and coils
 box(b,wood,1.6,.305,0,.052,.028,.56);
 let bag=mat(0x505241,.63,0,'cloth'),belt=mat(0x382520,.54,0,'cloth')
 surf(b,bag,68,60,(u,v)=>{
   let z=(v-.5)*.65,a=tau*u,r=.195*pow(sin(PI*v),.085)*(1+.024*sin(8*a+v*25)+.013*cos(a*13-v*43)-.09*bell(.17,.037,abs(z)));
   return [.51+cos(a)*r,.125+sin(a)*r,z]})
 for(let s of [-1,1]){
   surf(b,belt,54,4,(u,v)=>[.51+.185*cos(u*tau),.125+.185*sin(u*tau),.17*s+.033*(v-.5)]);
   box(b,brass,.51,.315,.17*s,.042,.009,.043);
   box(b,belt,.51,.319,.17*s,.032,.006,.032);
 }
 pipe(b,rope,sample(216,t=>[-1.53+.196*sin(t*16*PI)*(.86+.18*t),-.055+.137*t,.162*cos(t*16*PI)]),.011);
 pipe(b,rope,[[-1.53,.082,.161],[-1.78,.017,.07],[-2.02,.18,.017],[-2.12,.46,0],[-2.27,.516,0]],.011)
 // Kerosene hurricane lantern
 const lx=.943,ly=.169,lz=.051,l=group(b);l.position.set(lx,ly,lz);
 function cyl(m,y,h,r,d=r){mesh(l,new T.CylinderGeometry(r,d,h,48),m,0,y,0)}
 cyl(iron,.03,.06,.086,.103);cyl(brass,.059,.012,.087);cyl(iron,.081,.035,.066,.087);cyl(brass,.105,.018,.056)
 let emitter=new T.MeshBasicMaterial({color:new T.Color(9,3.6,.46)})
 orb(l,emitter,0,.19,0,.063,.1,.063);
 cyl(iron,.282,.042,.04,.081);cyl(brass,.301,.008,.054);cyl(iron,.317,.028,.04);cyl(iron,.332,.007,.058)
 for(let a of [-1,1])pipe(l,iron,[[a*.076,.047,0],[a*.106,.09,0],[a*.099,.265,0],[a*.066,.298,0],[a*.037,.298,0]],.011);
 pipe(l,brass,sample(22,t=>[.095*cos(t*PI),.265+.165*sin(t*PI),0]),.0036)
 for(let a of [-1,1])for(let s of [-1,1])pipe(l,iron,sample(15,t=>[.07*sin((t-.5)*2.65)*s,.109+.158*t,.069*cos((t-.5)*2.65)*a]),.0028);
 batch(l);batch(b);
 let light=new T.PointLight(0xffa846,2.55,3.95,2);light.position.set(lx,ly+.19,lz);b.add(light)
 let paddle=group(scene);
 // handle at origin, blade down -Y
 pipe(paddle,wood,[[0,.032,0],[0,-1.28,0]],.018,16);
 orb(paddle,maple,0,.02,0,.028,.03,.057)
 surf(paddle,maple,40,40,(u,v)=>{
  let w=(.02+.065*ss(0,.29,v))*(1-ss(.9,1,v)*.96);
  return [(.018-.011*v)*cos(u*tau),-.99-.59*v,w*sin(u*tau)]})
 for(let s of [-1,1])pipe(paddle,wood,[[.018*s,-1,0],[.014*s,-1.23,0],[.007*s,-1.56,0]],.003);
 for(let i=0;i<8;i++)mesh(paddle,new T.CylinderGeometry(.019,.019,.005,16),i%2?dark:rope,0,-.93-i*.006,0);
 batch(paddle);
 return {b,paddle,light,emitter}
}

