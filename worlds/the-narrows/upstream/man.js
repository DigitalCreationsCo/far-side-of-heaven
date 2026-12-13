import * as T from 'three';
import {V,group,pipe,batch,orb,box,mat,surf,sample,ss,bell,mix,sin,cos,tau,PI,abs,pow,clamp,sqrt} from './craft.js';
export const down=V(0,-1,0),up=V(0,1,0)
function spline(pts,t){
 let u=t*(pts.length-1),i=Math.floor(u);u-=i
 let [a,b,c,d]=[-1,0,1,2].map(j=>pts[Math.min(Math.max(i+j,0),pts.length-1)])
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
}
// Warped folds gather near the seams, elbows and waist
function wrinkles(a,t,s){
 let k=t*30+3.2*cos(a*2.0-t*4+s)+sin(3*a+t*9)+2.2*sin(a+6*t);
 return ((.74+.26*sin(a+3*t))*sin(k+s)+.47*cos(k*1.81+2*sin(a+3*t))-.68*pow(.5+.5*sin(2*k-2*a),10)+.36*sin(9*a+7*t+sin(a*3))+.13*cos(26*a-11*t))
}
export function paddler(scene){
 let p=group(scene),torso=group(p),head=group(torso);
 let coat=mat(0xe7a42c,.39,.05,'cloth'),wax=mat(0xf4b53a,.36,.04,'cloth'),welt=mat(0x926015,.49),tape=mat(0xd2ceae,.38,.19,'cloth'),rubber=mat(0x17191b,.51,0,'cloth'),gloves=mat(0x392f27,.44,.1,'cloth'), thread=mat(0x81664a,.58),pants=mat(0x303842,.49,.05,'cloth'),snap=mat(0xa28b68,.31,.67);
 const edge=(g,m,n,f,r)=>pipe(g,m,sample(n,f),r,6)
 let chest=(u,t,d=0)=>{
  const a=u*tau;
  let w=d+wrinkles(a,t,1)*(.004+.007*bell(.34,.25,t));
  return [(spline([.13,.17,.162,.146,.155,.173,.158,.102],t)+w)*cos(a),-.066+t*.657,(spline([.19,.198,.184,.18,.194,.229,.229,.102],t)+w)*sin(a)]
 }
 surf(torso,coat,96,88,chest)
 orb(torso,pants,0,-.001,0,.14,.1,.18)
 const yoke=(u,v,d=0)=>chest(u,mix(.66+.044*cos(tau*u),1,v),.009+d+.007*(1-v)*sin(8*PI*u)**2);
 surf(torso,wax,96,36,yoke)
 edge(torso,welt,96,u=>yoke(u,0),.0032)
 edge(torso,welt,96,u=>chest(u,.04),.003)
 surf(torso,tape,64,4,(u,v)=>yoke(.247+u*.506,.14+.14*v,.0018))
 for(let side of [-1,1]){
  edge(torso,welt,64,t=>chest(side*.30,t,.0007),.0018)
  edge(torso,welt,28,t=>chest(side*(.105+.084*t),.37-.13*t,.001),.004)
  pipe(torso,rubber,[[.116,.576,side*.067],[.175,.498,side*.043],[.188,.38,side*.054]],.0028);
  orb(torso,rubber,.18,.47,side*.045,.006,.012,.006)
 }
 surf(torso,wax,8,80,(u,v)=>chest((u-.5)*.037,v,v>.7?.02:.006))
 for(let i=1;i<7;i++)orb(torso,snap,...chest(0,i/7,i>4?.022:.011),.003,.007,.007)
 head.position.y=.554
 // Deep sea hood. Its longer peak shades the fisherman's profile
 const hood=(u,t,d=0)=>{
  let a=u*tau,c=cos(a), w=sin(a);
  let r=spline([.005,.68,.92,1,.995,.962,.89,.788,.75],t),k=d+r*(.0017+.004*ss(.65,-.8,c))*wrinkles(a+.4,t*.78,7);
  return [-.159+.296*t+t*t*(.025*c+.031*ss(.1,1,c)),.103+c*(.188*r+k)-.019*(1-t),(.148*r+k)*w]
 }
 surf(head,wax,112,68,hood)
 edge(head,welt,72,u=>hood(u,1),.005);
 edge(head,coat,72,u=>hood(u,.937),.0036);
 for(let s of [1,-1]){
  edge(head,welt,64,t=>hood(s*(.057+.05*(1-t)),t,.0012),.00145)
  orb(head,snap,.117,.041,.098*s,.005,.006,.005)
 }
 const face=mat(0x492b1b,.93),hair=mat(0x241812,.88,0,'cloth');
 orb(head,rubber,.016,.096,0,.112,.144,.122)
 orb(head,face,.056,.099,0,.074,.117,.084)
 orb(head,face,.121,.092,0,.014,.029,.015)
 orb(head,hair,.098,.049,0,.047,.052,.08);
 orb(head,rubber,.062,.177,0,.087,.061,.095)
 for(let s of [-1,1]){
  pipe(head,hair,[[.126,.118,.015*s],[.117,.128,.041*s],[.108,.123,.052*s]],.004);
  orb(head,hair,.12,.108,.034*s,.004,.003,.011);
 }
 batch(torso);batch(head);
 let arms=[],legs=[]
 function limb(s,index,cloth,rs,len){
  let g=group(p);
  const form=(u,v,o=0)=>{
   let a=u*tau,k=spline(rs,v),r=k+o+Math.min(.16*k,.005+index*.0006)*wrinkles(a,v*.88,s*11+index);
   return [r*cos(a),mix(-.067,len+.055,v),r*sin(a)*.94]}
  surf(g,cloth,54,60,form)
  edge(g,index>1?rubber:welt,40,v=>form(s*.21,.08+.8*v,.0008),.0015)
  function band(m,h,w,a,b,d){surf(g,m,52,10,(u,v)=>form(mix(a,b,u),h+w*v,d))}
  if(index===0){
   band(tape,.51,.073,0,1,.0025)
   band(rubber,.298,.165,s*.19-.052,s*.19+.052,.003)
   for(let i=0;i<3;i++)band(coat,.345+i*.026,.012,s*.19-.033,s*.19+.033,.004)
  }
  if(index===1){band(rubber,.794,.106,0,1,.003);
    band(welt,.75,.07,.0,.39,.005)}
  batch(g);g.userData.L=len;return g
 }
 function hand(side,open){
   let g=group(p);
   orb(g,gloves,0,-.007,0,.034,.058,.048)
   for(let i=0;i<4;i++){
     let z=(i-1.5)*.020*side, l=[.054,.068,.077,.069][i],tip=open?[.014+(2-i)*.004,.031+l,z*1.7]:[.043,.007,z];
     let pts=open?[[0,.021,z],[-.003,.048,z*1.25],tip]:[[0,.02,z],[.013,.048,z],[.046,.037,z],tip];
     pipe(g,gloves,pts,.011,10);orb(g,gloves,...tip,.010,.011,.01,12)
     pipe(g,thread,[[-.029,-.012,z*.77],[-.025,.008,z],[-.019,.022,z]],.00085)
   }
   let pts=open?[[.018,-.028,.029*side],[.039,-.004,.049*side],[.056,.024,.066*side]]:[[.014,-.026,.035*side],[.048,.003,.041*side],[.053,.019,.024*side]]
   pipe(g,gloves,pts,.015);orb(g,gloves,...pts[2],.015,.015,.015,12)
   batch(g);return g
 }
 for(let s of [-1,1]){
  arms.push({s,a:limb(s,0,coat,[.014,.092,.094,.081,.078,.069,.004],.32),b:limb(s,1,coat,[.006,.078,.079,.068,.063,.047,.014],.303),hold:hand(s,false),free:hand(s,true)})
  let shoe=group(p);orb(shoe,rubber,.042,.0,0,.148,.067,.065)
  orb(shoe,rubber,.05,-.042,0,.149,.029,.065);orb(shoe,rubber,-.022,.056,0,.073,.11,.07)
  batch(shoe)
  legs.push({s,a:limb(s,2,pants,[.048,.107,.114,.1,.087,.081,.014],.432),b:limb(s,3,pants,[.02,.086,.08,.075,.059,.058,.019],.423),shoe})
 }
 let connect=(g,A,B)=>{
    let d=B.clone().sub(A);g.scale.y=d.length()/g.userData.L;
    g.position.copy(A);g.quaternion.setFromUnitVectors(up,d.normalize())
 }
 function chain({a,b},A,goal,dir){
    const D=goal.clone().sub(A),dist=D.length(),l=a.userData.L,r=b.userData.L;
    D.normalize();let k=.5*dist+(l*l-r*r)/(2*dist)
    let E=dir.addScaledVector(D,-D.dot(dir)).normalize().multiplyScalar(sqrt(Math.max(.0009,l*l-k*k))).add(A).addScaledVector(D,k);
    connect(a,A,E);connect(b,E,goal);return E;
 }
 function pose(t,grip,axis,drive,rec){
  let lift=ss(13.55,14.42,t)*ss(15.95,15.22,t),fall=ss(15.93,16.48,t), swim=ss(17.42,19.74,t)
  torso.rotation.order='YXZ'
  torso.rotation.set(.08*drive-.095*lift, .34*drive+.36*lift-.42*fall+.32*swim, -.254-.184*drive+.25*lift+.33*fall-.38*swim)
  head.rotation.set(.039*sin(t*3.4),-.17*drive+.12*cos(t*1.43)+.61*lift-.54*fall+.42*swim,.12+.05*sin(4.3*t)+.28*lift-.32*fall+.53*swim);
  for(const arm of arms){
   let {s,hold,free}=arm;
   let A=V(.0,.485,.198*s).applyQuaternion(torso.quaternion);
   let H=grip.clone().addScaledVector(axis,s>0?.49:0);
   let toss=s>0? V(-.19,.37,.58):V(.17,.44,-.38);
   let contact=s>0? V(.16,.037,.61):V(.34,.45,-.21)
   let scull=V(.43*cos(t*4.4+s),-.121+.044*sin(t*3.6+s),s*(.53-.17*cos(t*4.4+s)**2))
   if(s>0)scull.lerp(V(.61,.218+.12*sin(t*4.5),.047),ss(20.7,21.45,t)*ss(22.96,22.06,t)+ss(23.43,24.21,t)*ss(25.4,24.83,t))
   let go=ss(15.91,16.27,t)
   H.lerp(toss.lerp(contact,ss(16.36,16.94,t)).lerp(scull,swim).add(A),go)
   let dir=V(-.82,-.8,s*.7);
   if(s<0)dir.set(-.1,-.15,-1);
   let E=chain(arm,A,H,dir),g=go>.13?free:hold;hold.visible=g===hold;free.visible=g===free;
   g.position.copy(H);g.quaternion.setFromUnitVectors(up,H.clone().sub(E).normalize());g.rotateY(s*.68)
   if(g===hold){
     let z=s===1?axis.clone().negate():V(0,0,1), y=H.clone().sub(E);y.addScaledVector(z,-y.dot(z)).normalize()
     let x=y.clone().cross(z);
     g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));g.position.addScaledVector(x,-.021).addScaledVector(y,-.018)
   }
  }
  for(let leg of legs){
   let s=leg.s,hip=V(0,0,.102*s)
   let foot=V(.65+.054*s,-.314,.138*s)
   foot.lerp(V(.55+.16*s,-.25-.10*(1-s),.23*s),ss(16.03,16.76,t))
   foot.lerp(V(-.23+.13*cos(t*5)*s,-.729,.185*s),ss(17.23,18.4,t))
   chain(leg,hip,foot,V(.55,.94,.18*s));leg.shoe.position.copy(foot);leg.shoe.rotation.z=.2-fall+.19*swim*sin(t*4)
  }
 }
 return {p,pose,head}
}

