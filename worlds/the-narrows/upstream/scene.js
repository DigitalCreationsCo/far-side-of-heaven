import * as T from 'three';
import {V,setup,canoe,PI,tau,sin,cos,exp,ss,bell,mix,clamp} from './craft.js'
import {water,lake} from './lake.js'
import {paddler,down} from './man.js'
import {storm,flash} from './storm.js'
import {lens} from './lens.js'
export const duration=27, ratio=64/27, cuts=[6.4,11.6,18.9];
const Q=()=>new T.Quaternion(),eul=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,'YZX'));
function helm(t){
 const l=t-15.91, x=l<0?l*.585:.336*l+.236*(1-exp(-1.06*l));
 const z=.081*sin(.85*t)-.09*Math.max(l,0), yaw=.062*sin(1.52*t)+.073+.267*ss(15.71,17.26,t)-.41*ss(17.39,23.45,t)
 let way=(r,s)=>water(x+r*cos(yaw)+s*sin(yaw),z-r*sin(yaw)+s*cos(yaw),t-.081,6)
 const pitch=Math.atan((way(1.45,0)-way(-1.45,0))/2.84)+.017*sin(t*2.11);
 let roll=(.053+.72*(way(.12,-.6)-way(.12,.6))+.071*sin(t*3.076))*(1-.95*bell(16.18,.648,t))
 roll+=.928*bell(16.215,.404,t)-.362*bell(16.88,.38,t)+.125*bell(17.49,.286,t);
 let h=way(0,0)*.266+(way(-.71,0)+way(.71,0))*.227+(way(-1.39,0)+way(1.39,0))*.14
 return [V(x,h+.018+.046*ss(16,17,t)+.11*bell(16.166,.282,t),z),eul(roll,yaw,pitch)]
}
function seat(q,c){return V(-.761,.254,0).applyQuaternion(q).add(c)}
function stroke(t){
 let a=t*tau/2.16+.22*sin(.94*t),r=Math.max(0,-sin(a)),lean=cos(a);
 let tense=ss(13.4,14.12,t),raise=ss(15.1,15.89,t)
 let A=V(.428+.05*sin(a)+.064*lean,.583+.078*cos(a)+.26*r,.142+.034*sin(a))
 let D=V(.49*lean-.23,-.845+.337*r,.614+.264*r)
 A.lerp(V(.423,.749+.143*raise,.066),tense)
 D.lerp(V(-.445+.662*raise,-.58,.839),tense)
 return [A,D.normalize(),lean*(1-tense),r]
}
function blade(t){
 let [b,q]=helm(t),[g,d]=stroke(t)
 return [seat(q,b).add(g.applyQuaternion(q)),d.applyQuaternion(q)]
}
function action(t,b,q){
 let pos=seat(q,b),rot=q.clone(),out=ss(15.82,16.31,t);
 // Hips slip to the rail, then follow a descending arc into the trough.
 let a=t-16.28
 pos.lerp(V(-.54-.46*a,.535-.15*a-1.31*a*a,.528+.875*a),out)
 rot.slerp(eul(.723+1.837*a,-.495-.454*a,.29+.17*a),out)
 let transition=ss(17.19,18.40,t)
 let x=-.992+.192*Math.max(0,t-20.25),z=1.52-.132*Math.max(0,t-20.63)
 let rise=ss(18.86,19.78,t);
 let y=water(x+.05,z,t-.089,6)*.81-1.44+1.044*rise+.089*bell(19.75,.239,t)+.05*sin(t*5.6)
 pos.lerp(V(x,y,z),transition)
 rot.slerp(eul(.123*cos(t*4.1),.73+.29*bell(19.87,.753,t)+.124*sin(t*3.24),-.131+.102*cos(t*5.11)),transition)
 return [pos,rot]
}
function oar(t,p,q){
 const slip=15.91
 let Tm=Math.min(t,slip)
 let [g,d]=stroke(Tm)
 if(t>slip)[p,q]=action(slip,...helm(slip))
 let P=g.clone().applyQuaternion(q).add(p),D=d.clone().applyQuaternion(q);
 let rot=q.clone().multiply(Q().setFromUnitVectors(down,d));
 if(t<=slip)return [P,rot]
 let a=t-slip,mid=P.clone().addScaledVector(D,.86)
 mid.x+=1.282*a;mid.z+=.426*a;mid.y+=.85*a-1.96*a*a
 let bob=ss(16.47,16.92,t)
 let x=1.133+.033*(t-17),z=1.32+.119*(t-17);
 mid.lerp(V(x,water(x,z,t,5)-.001,z),bob)
 let angle=.63+.121*(t-17)+.074*sin(t*2.65)
 let dx=cos(angle),dz=sin(angle),tilt=(water(x+dx*.55,z+dz*.55,t,6)-water(x-dx*.55,z-dz*.55,t,6))*.91;
 let axis=V(dx,tilt,dz).normalize()
 let zax=V(dz,0,-dx),yax=axis.clone().negate()
 let target=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(yax.clone().cross(zax),yax,zax))
 rot.slerp(target,ss(15.93,16.81,t))
 return [mid.addScaledVector(down.clone().applyQuaternion(rot),-.86),rot]
}
function impacts(){
 let beats=[],prev=false
 for(let t=.025;t<15.75;t+=.025){
   let [p,axis]=blade(t);
   p.addScaledVector(axis,1.39)
   let wet=p.y<water(p.x,p.z,t)
   if(wet!==prev) beats.push([p.x,null,p.z,t-.045,wet?408:640,wet?1.6:1.88,.15,wet?.053:-.62,.13,.189])
   prev=wet
 }
 for(let t=.07;t<25;t+=.22){
  let [p,q]=helm(t)
  for(let s of [1,-1]){
   let pt=V(1.83,.086,s*.164).applyQuaternion(q).add(p)
   if(pt.y<water(pt.x,pt.z,t)+.02)beats.push([pt.x,null,pt.z,t,460,1.88,.102,-.481,s*.392,.173])
  }
 }
 for(let i=0;i<12;i++)beats.push([-1.74+i*.303,null,-.29,15.545+i*.017,1363,2.59,.225,.0,.68,.24])
 beats.push([1.15,null,1.35,16.61,820,1.57,.37,.4,.05])
 for(let t=20.02;t<26;t+=.496){
   let [a,q]=action(t,...helm(t))
   beats.push([a.x+.221,null,a.z,t,682,1.37,.43,-.15,.09,.217])
 }
 return beats
}
function shot(cam,u,t,b,man){
 let eye,aim,fov,roll=.011*cos(1.69*t)+.005*sin(t*4.78),focus
 let [x,y,z]=b.toArray()
 if(t<cuts[0]){
   let r=t/cuts[0],d=mix(9.96,6.52,r),a=mix(.195,.606,r);
   eye=V(x-d*sin(a),.784-.198*r+.114*sin(t*1.37),z+d*cos(a));
   aim=V(x+.558,1.68-1.04*r+.04*cos(1.8*t),z);
   fov=33.8-5.8*r;focus=d
 }else if(t<cuts[1]){
   let r=(t-cuts[0])/(cuts[1]-cuts[0]);
   eye=V(x-2.61-.199*r,.788+.296*r+.58*y,z+.75+.816*r);
   aim=V(x+.03,.803-.21*r+.151*bell(8.43,1.45,t)+y*.52,z-.491+.37*r);fov=34;focus=2.13+.62*r;
   roll+=.019*sin(t*2.89)
 }else if(t<cuts[2]){
   let r=(t-cuts[1])/(cuts[2]-cuts[1]),jolt=ss(15.56,16.74,t),swell=bell(15.79,.62,t)
   eye=V(x-2.12+2.11*r+.48*jolt,.82+.19*cos(t*1.36)+.53*bell(16.35,.9,t)+.258*jolt,z+4.164+.638*swell+.38*jolt);
   aim=V(x-.391-.994*ss(16,18.5,t),.739+.33*swell+.18*bell(16.46,.34,t)-.415*jolt,z+.967*jolt);
   roll+=-.052*swell+.067*bell(16.61,.36,t)+.02*sin(t*33)*bell(16.94,.36,t)
   fov=26.2+6.2*swell+4.13*jolt;focus=eye.distanceTo(aim)
 }else{
   let r=(t-cuts[2])/(duration-cuts[2])
   eye=V(man.x-1.958+1.28*r,.513-.071*r+.074*cos(t*2.29),man.z+2.65+1.55*r)
   aim=V(man.x+1.37,.384+.092*sin(.98*t),man.z-.732)
   focus=eye.distanceTo(man)+.54;fov=28.7
 }
 eye.y+=.021*sin(3.81*t)
 cam.fov=fov;cam.position.copy(eye);cam.lookAt(aim);cam.rotateZ(roll);
 cam.updateProjectionMatrix();cam.updateMatrixWorld();u.focus.value=focus
}
export async function film(canvas,urls,capture){
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:capture});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(), cam=new T.PerspectiveCamera(30,ratio,.04,800)
 const textures=await Promise.all(urls.map(f=>new T.TextureLoader().loadAsync(f)))
 const [mist,sky,bolt]=textures;sky.colorSpace=T.SRGBColorSpace
 mist.wrapS=mist.wrapT=T.RepeatWrapping;mist.anisotropy=4;setup(mist)
 const u={};for(let [k,v] of Object.entries({mistTex:mist,skyTex:sky,boltTex:bolt,t:0,res:new T.Vector2(),energy:0,glare:0,zone:new T.Vector4(),stroke:new T.Vector4(),lamp:V(),swimmer:V(),hullPos:V(),inv:new T.Matrix4()}))u[k]={value:v}
 const {b,paddle,light,emitter}=canoe(scene), {p,pose}=paddler(scene);
 const grade=lens(renderer,u,capture?4:2);
 const cl=new T.HemisphereLight(0xbacde7,0x72635a,.762);
 let key=new T.DirectionalLight(0xc6e9ff,1.281),flashlight=new T.DirectionalLight(0xe4ebff,0);
 scene.add(cl,key,key.target,flashlight,flashlight.target);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{left:-3,right:3,top:2.75,bottom:-2.75,near:.5,far:17});key.shadow.bias=-.00031;key.shadow.normalBias=.003
 // PBR reflections use the same storm sky as the lake.
 const e=document.createElement('canvas');e.width=1024;e.height=512;
 let ctx=e.getContext('2d');ctx.fillStyle='#173243';ctx.fillRect(0,0,1024,512);
 for(let i=0;i<3;i++)ctx.drawImage(sky.image,i*342,111,342,147);
 ctx.fillStyle='#0f2029';ctx.fillRect(0,258,1024,254);
 let env=new T.CanvasTexture(e);env.colorSpace=T.SRGBColorSpace;env.mapping=T.EquirectangularReflectionMapping;scene.environment=env;scene.environmentIntensity=1.03;
 lake(scene,u);const beats=impacts();storm(scene,u,beats);
 function resize(w,h){
  renderer.setSize(w,h,false);grade.rt.setSize(w,h);u.res.value.set(w,h)
 }
 function render(t){
  let [c,q]=helm(t),[a,r]=action(t,c,q),[op,oq]=oar(t,a,r);
  b.position.copy(c);b.quaternion.copy(q);p.position.copy(a);p.quaternion.copy(r);
  pose(t,...stroke(Math.min(t,15.91)))
  paddle.position.copy(op);paddle.quaternion.copy(oq)
  u.t.value=t;u.hullPos.value.copy(c);u.swimmer.value.copy(a)
  let d=down.clone().applyQuaternion(oq);
  let blade=op.clone().addScaledVector(d,Math.min(1.41,-op.y/Math.min(d.y,-.036)))
  u.stroke.value.set(blade.x,blade.y,blade.z,ss(.22,0.,blade.y)*ss(16.06,15.91,t))
  b.updateMatrixWorld();u.inv.value.copy(b.matrixWorld).invert()
  light.getWorldPosition(u.lamp.value);flash(t,u)
  const power=u.glare.value,az=u.zone.value.x
  key.position.copy(c).add(V(-2.6,3.28,-5.68));key.target.position.copy(c);
  flashlight.intensity=power*5.81;flashlight.position.copy(c).add(V(sin(az)*6,3.91,-cos(az)*6));flashlight.target.position.copy(c)
  cl.intensity=.52+power*1.485
  let flutter=.99+.047*sin(t*13.11)+.038*cos(t*33.89)-.35*bell(16.31,.16,t)
  light.intensity=flutter*1.68;emitter.color.setRGB(11.,4.73,.765).multiplyScalar(flutter);
  shot(cam,u,t,c,a);
  let star=u.lamp.value.clone().project(cam);u.star.value.set(.5+.5*star.x,.5+.5*star.y,cam.position.distanceTo(u.lamp.value))
  u.fade.value=(.76+.24*ss(0,.59,t))*(1-ss(25.53,26.96,t))
  grade.shoot(scene,cam)
 }
 // Accumulate an approximately 156-degree shutter without sampling across edits.
 function expose(t,n=4){
  u.weight.value=1/n;renderer.setRenderTarget(null);renderer.clear();
  for(let j=0;j<n;j++)render(t+(j+.5)*.0144/n)
  u.weight.value=1
 }
 return {render,expose,resize,beats,renderer}
}

