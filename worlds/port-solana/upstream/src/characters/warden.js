import {tau,sides,smooth,mix} from './rig.js';
import {shell,alloy,glass,rib,light,seal} from './finishes.js';
const {sin,cos,abs,pow,PI}=Math;
const rubber=0x101418,iron=0x526269,ink=0x1e2c32,ceramic=0x4c5b62,edge=0x93a6a5,foil=0xaf8455;
const curve=(a,p)=>Math.sign(a)*pow(abs(a),p);
const stroke=(fn,n)=>Array.from({length:n+1},(_,j)=>fn(j/n));
const film=0x081117;

// A single polarized convex lens. Its axial light guide continues around
// the back of the crown. There are no eye sockets or facial landmarks.
export function mask(g,b){
 const {patch,tube,detail,loft}=g,{signal}=b,n=detail?78:22;
 const plane=(t,q,r=0)=>{
   const a=(q-.5)*PI,c=cos(a),h=sin(a),f=cos(t);
   const w=.0705*(1+.184*h-.186*h*h)*pow(Math.max(0,c),.73);
   const d=.088*(1+.127*h)*pow(Math.max(0,c),.71);
   return [(w+r)*curve(sin(t),.86),1.67+.122*h+.014*(1-f)*(1-q)**3,
     .001-.018*h+(d+r)*curve(f,.856)+.013*(1-q)*Math.max(0,f)*c];
 };
 patch(n,detail?47:16,(u,v)=>[...plane((u-.5)*tau,v),film,'head','head',0,glass,.86+.14*v,u,v],true);
 for(const s of sides){
   // The inner lip of each raised side plate rolls down into a black gasket.
   const shellPoint=(u,v,off=0)=>{
     const t=s*mix(1.005+.245*sin(v*PI*1.4)+.18*(1-v),PI-.042,u);
     const q=mix(.153-.092*u,.904+.064*u,v);
     const camber=.002+.004*sin(v*PI)+.0034*sin(PI*u);
     return plane(t,q,off+camber);
   };
   patch(detail?44:10,detail?34:9,(u,v)=>{
     const k=smooth(Math.min(u,v,1-u,1-v),0,.04);
     return [...shellPoint(u,v,-.005*(1-k)),ceramic,'head','head',0,shell,.59+.41*k,u,v];
   },false,s<0);
   for(const j of [0,1]){
     const at=j?.14:.036;
     tube(stroke(v=>shellPoint(at,.033+.935*v,.00017),detail?39:10),j?.00069:.00119,j?edge:foil,'head',alloy,detail?6:3);
   }
   tube(stroke(v=>shellPoint(.078,.197+.529*v,.00061),detail?32:8),.0008,signal,'head',light,detail?6:3);
   const seam=(v,off)=>plane(s*(.876-.65*(1-v)**3),.093+.718*v,off);
   tube(stroke(v=>seam(v,.0002),detail?40:12),.00109,iron,'head',alloy,5);
   if(detail){
     for(let j=0;j<17;j++){
       const t=.263+j*.016;
       tube(stroke(v=>shellPoint(.23+v*(.135+.105*sin(j*.19)),t+.026*v,.00021),6),
         .00061,j%4===0?edge:ink,'head',alloy,4);
     }
     tube(stroke(v=>seam(.053+.43*v,.0011),23),.00029,signal,'head',light,4);
   }
 }
 const guide=(v,off)=>plane(0,v,off);
 for(const [a,z] of [[.063,.427],[.571,.994]]){
   tube(stroke(v=>guide(mix(a,z,v),24e-5),detail?24:9),.00231,foil,'head',alloy,5);
   tube(stroke(v=>guide(mix(a,z,v),.00248),detail?24:9),.00098,signal,'head',light,5);
 }
 patch(detail?22:9,detail?22:9,(u,v)=>{
   const t=.676*(u-.5),q=.5+.141*(v-.5);
   return [...plane(Math.sign(t)*abs(t)**1.161,q,.00132),signal,'head','head',0,seal,1,u,v];
 });
 // Precision seals under the lower mandible and at the occipital bearing.
 loft([[1.493,.044,.041],[1.527,.038,.034],[1.572,.039,.038],[1.619,.047,.046]],detail?32:10,rubber,'neck',rib);
 for(const s of sides){
   tube([[.042*s,1.477,-.032],[.03*s,1.546,-.028],[.042*s,1.604,-.037]],.0093,iron,'neck',alloy,9);
   tube([[.034*s,1.49,.031],[.024*s,1.546,.027],[.035*s,1.592,.026]],.0041,foil,'neck',alloy,7);
 }
}

// Pressed shells are lofted in the local frame of each joint. The edge
// returns inward before the next lamella begins, leaving a recessed reveal.
export function armour(g,b,hand){
 const {patch,loft,tube,oval,detail}=g,{arm,hip,signal}=b,N=detail?26:10;
 function plate(bone,x,z,y,h,rx,rz,angle,span,start,end,col,kind=shell,lit=false){
   const sample=(u,v,extra=0)=>{
     const t=angle+span*(u-.5),w=abs(2*u-1),peak=1-w;
     const k=Math.min(u,1-u,v,1-v),lip=smooth(k,0,.054);
     const scale=mix(start,end,v)+.063*sin(PI*v)-.113*(1-lip);
     const radius=rz*scale*(1+.113*peak*peak)+extra;
     return [x+(rx*scale+extra)*curve(sin(t),.845),y+h*v+h*(.135*(1-v)-.113*v)*w*w+.029*peak,
       z+radius*curve(cos(t),.894),col,bone,bone,0,kind,.57+.43*lip,u,v];
   };
   const uv=detail?[0,.011,.031,.055,.105,.23,.41,.59,.77,.895,.945,.969,.989,1]:[0,.078,.29,.5,.71,.922,1];
   patch(uv.length-1,detail?13:5,(u,v,i)=>sample(uv[i],v));
   for(const side of sides)patch(1,detail?12:4,(u,v)=>{
     const p=sample(side===1?1:0,v,-u*.018);p[3]=iron;p[7]=alloy;return p;
   },false,side<0);
   // Close the top and bottom all the way to the limb core. A shallow
   // radial bevel picks up edge light on the shoulder and ankle.
   for(const j of [0,1]){
     patch(uv.length-1,detail?3:1,(u,v,i)=>{
       const p=sample(uv[i],j),w=1-v;
       p[0]=mix(x,p[0],w);p[2]=mix(z,p[2],w);
       p[1]+=(j?1:-1)*(.0027*sin(v*PI)-.013*v*v);
       p[8]=.87-.62*v;
       return p;
     },false,j===0);
   }
   if(lit||detail){
     const path=stroke(u=>sample(.066+.868*u,.072,.0011).slice(0,3),detail?23:7);
     tube(path,lit?.00155:.00131,lit?signal:edge,bone,lit?light:alloy,detail?6:3);
   }
   return sample;
 }
 const core=(rows,bone,x=0,material=rib,color=rubber)=>{
   loft(rows.map(([y,w,d,z=0])=>[y,w,d,x,z]),N,color,bone,material);
 };
 // The continuous knit is the load-bearing silhouette. Only shoulder, chest,
 // forearm and lateral shin inserts sit on stand-offs over it.
 const compression=30,milled=32;
 const suit=(p,t)=>{
   const y=p[1],seam=.018*Math.cos(6*t+2.35*y);
   p[0]*=1+seam;p[2]*=1+seam;
   p[4]=y<1.135?'hips':'spine';p[5]=y<1.135?'spine':'chest';
   p[6]=y<1.135?smooth(y,.984,1.134):smooth(y,1.144,1.332);
   p[8]=.8+.19*abs(cos(3*t+2*y));
 };
 const black=0x252c31,dusk=0x303b42;
 loft([[.854,.091,.041],[.902,.134,.08],[.952,.143,.091],[1.021,.122,.079],[1.099,.105,.073],
   [1.174,.114,.078],[1.267,.144,.086],[1.324,.161,.096],[1.379,.174,.104],[1.423,.192,.084],
   [1.455,.158,.074],[1.488,.08,.058],[1.51,.042,.046]],detail?47:15,black,'chest',compression,suit);
 core([[1.451,.082,.061],[1.472,.111,.074],[1.498,.08,.067],[1.533,.064,.053],[1.543,.051,.051],[1.519,.047,.044]],'chest',0,alloy,iron);
 core([[1.008,.131,.093],[1.014,.13,.095],[1.037,.127,.09],[1.043,.118,.083]],'hips',0,alloy,ink);
 for(const s of sides){
   const x=hip*s,ax=arm*s,th='thigh'+s,calf='calf'+s,foot='foot'+s,up='arm'+s,fore='fore'+s;
   const panel=(u,v)=>{
     const a=1.17*u+.078+.36*(1-v),k=sin(a);
     const lip=smooth(Math.min(u,v,1-u,1-v),0,.062);
     const y=1.213+.21*v+.102*k*k+.019*sin(u*PI)-.078*k*k*v;
     return [s*k*(.129+.07*v+.008*lip),y,cos(a)*(.104+.012*v+.014*lip+.011*sin(v*PI)),0x66777d,'chest','chest',0,milled,.46+.54*lip,u,v];
   };
   patch(detail?26:9,detail?21:8,panel,false,s<0);
   for(const level of [.058,.927]){
     const path=stroke(u=>{
       const [x,y,z]=panel(.032+.919*u,level);return [x,y,z+.0014];
     },detail?28:10);
     tube(path,.00177,level<.5?signal:foil,'chest',level<.5?light:alloy,5);
   }
   if(detail){
     // Two flush sockets, each with an annular countersink and pin.
     for(const [u,v] of [[.205,.19],[.715,.797]]){
       const [X,Y,Z]=panel(u,v);
       oval(X,Y,Z+.0009,.0047,.0047,.0021,iron,'chest',alloy,10,5);
       oval(X,Y,Z+.0025,.0034,.0034,.0015,rubber,'chest',rib,10,4);
       oval(X,Y,Z+.0034,.0016,.0016,.0009,edge,'chest',alloy,7,3);
     }
   }
   // Height-dependent strokes reveal the weave through the dorsal opening.
   for(const line of [0,1,2]){
     tube(stroke(v=>[s*(.026+.087*v+.011*line),1.032+.287*v,.081+.017*sin(PI*v)-v*.022-line*.002],9),
       .00143,line===0?foil:iron,'spine',alloy,4,(p,j,v)=>{p[5]='chest';p[6]=smooth(v,.23,1)});
   }
   // A single shell with a thin, luminous return over each deltoid.
   patch(detail?26:9,detail?19:6,(u,v)=>{
     const a=(u-.5)*PI*1.164,h=v*1.78,r=.078*sin(h),lip=smooth(Math.min(u,1-u,1-v),0,.083);
     return [s*(arm-.021+r*cos(a))-.026*s*(1-v),1.431+.065*cos(h)-.122*v*sin(a)**2-.009*(1-lip),
       -.002+.093*sin(h)*sin(a),ink,'clavicle'+s,up,.56*v,milled,.52+.47*lip,u,v];
   },false,s<0);
   tube(stroke(v=>[s*(arm-.022+.078*cos((v-.5)*PI*1.16)),1.404-.12*sin((v-.5)*PI*1.16)**2,.092*sin((v-.5)*PI*1.16)],detail?32:11),
     .00165,signal,'clavicle'+s,light,5,p=>{p[5]=up;p[6]=.56});
   loft([[.864,.021,.028],[.913,.026,.031],[.998,.034,.039],[1.069,.039,.043],[1.121,.031,.034],[1.15,.032,.031],
     [1.19,.034,.041],[1.26,.045,.048],[1.32,.046,.051],[1.39,.054,.066],[1.433,.049,.051],[1.46,.021,.03]],
     N,black,fore,compression,(p,t)=>{
       p[0]+=ax-s*.017*smooth(p[1],1.39,1.46);
       p[2]-=.012*Math.exp(-(((p[1]-1.15)*14)**2));
       p[5]=up;p[6]=smooth(p[1],1.094,1.201);
     });
   plate(fore,ax,.002,.912,.188,.053,.054,s*.916,2.419,.623,.967,dusk,milled,true);
   core([[.865,.022,.026],[.877,.026,.032],[.889,.024,.03],[.9,.025,.03]],fore,ax,alloy,iron);
   hand(g,b,s,ax);
   loft([[.086,.028,.035],[.16,.032,.037],[.229,.039,.048],[.322,.048,.059,-.017],[.416,.047,.052,-.009],
     [.488,.038,.046,.008],[.528,.041,.05,.011],[.597,.048,.058],[.651,.058,.067],[.755,.071,.083],[.862,.079,.092],
     [.938,.073,.077],[.963,.053,.044]],N,black,calf,compression,(p,t)=>{
       p[0]+=x;
       const y=p[1];
       p[4]=y<.751?calf:th;p[5]=y<.751?th:'hips';
       p[6]=y<.751?smooth(y,.471,.581):smooth(y,.847,.97);
       p[8]=.87+.13*cos(5*t+y*7.74);
     });
   plate(calf,x,-.009,.124,.302,.063,.071,s*.76,1.946,.657,1,ceramic,milled,true);
   plate(th,x,-.014,.683,.198,.096,.103,s*1.4,1.49,.828,.961,ink,milled);
   for(const [y,z,w,bone] of [[.518,.011,.044,calf],[1.149,-.01,.034,fore]]){
     const axis=bone===calf?x:ax;
     const spindle=(r,depth,h,color,kind)=>{
       const edge=[[.04,0],[.89,0],[1,.34],[.92,.86],[.8,1],[.01,1]];
       patch(detail?28:10,5,(u,v,i,j)=>{
         const t=tau*u,[k,bias]=edge[j];
         return [axis+s*(w*.831+depth+bias*h),y+r*k*cos(t),z+r*k*sin(t),color,bone,bone,0,kind,.57+.42*v,u,v];
       },true,s<0);
     };
     spindle(.678*w,0,.009,iron,19);spindle(.413*w,.008,.003,foil,19);
     spindle(.343*w,.011,.003,film,22);spindle(.13*w,.014,.0015,signal,light);
   }
   core([[.004,.001,.002,.055],[.004,.044,.135,.058],[.013,.046,.137,.058],[.027,.044,.136,.058]],foot,x);
   core([[.024,.046,.134,.059],[.042,.049,.134,.059],[.067,.044,.114,.043],[.103,.04,.081,.014],[.157,.033,.044,0]],foot,x,alloy,ink);
   for(let j=0;j<2;j++){
     const y=.016+.013*j;
     loft([[y,.044,.071,x,-.016],[y+.003,.045,.072,x,-.016]],N,signal,foot,light);
   }
   // A split sensor veil falls behind the knees. Its ribs sample phase in
   // garment coordinates and both edges are constrained to the upper clasp.
   const sail=(u,v)=>{
     const wave=sin(u*17+v*6)+.47*cos(u*29-2*v);
     const w=.197+.132*v+.044*sin(v*PI);
     const y=1.467-v*(1.26-.352*u*u)-.04*u;
     return [s*(.008+u*w+.014*wave*v),y,-.109-.152*v-.033*wave*sin(PI*v)+.054*u*u,
       0x405661,'chest','hips',smooth(v,.056,.54),31,.82+.16*wave,u,v,null,hip];
   };
   patch(detail?22:9,detail?31:13,sail,false,s<0);
   // Tapered front stole with a flexible conductive edge.
   patch(detail?10:5,detail?22:9,(u,v)=>{
     const y=1.423-.927*v-.143*v*(1-u);
     const width=.034+.063*smooth(v,.331,.64)-.026*v*v;
     const drape=.145-.036*sin(v*PI)+.071*v*v;
     const hem=Math.min(u,1-u,1-v);
     const p=[s*(.0045+.013*v+u*width),y,drape-.012*u+.0035*sin(u*9+v*3),
       hem<.018?0x695436:0x27373d,'chest','hips',smooth(v,.082,.49),30,.87+.13*sin(8*u),u,v];
     if(y<1){p[4]='hips';p[5]=th;p[6]=.48*smooth(1-y,0,.474);p[12]=hip;}
     return p;
   },false,s===1);
 }
 patch(12,12,(u,v)=>[(u-.5)*.06,1.328+.067*(v-.5),.146,signal,'chest','chest',0,seal,1,u,v]);
}
