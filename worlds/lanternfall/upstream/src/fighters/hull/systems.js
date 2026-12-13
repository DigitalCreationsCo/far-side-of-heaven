import {v,shell,sides,normal} from '../shape.js';
import {Mill,colours,silver,brass,copper,ti,oxide,carbon,well,xAxis,yAxis,zAxis} from './mill.js';
import {ceramic,blue,deep,gold} from './surface.js';
import {nacelle} from './index.js';
const pi=Math.PI;
function jets(m,anchors){
 anchors.rcs.forEach((pos,i)=>{
   const n=anchors.rcsDirs[i];
   m.at(pos,n);
   m.plate(v(0,-.097,0),.412,.105,.746,.024,0x766a60,'alloy',.32);
   m.plate(v(0,-.074,0),.349,.091,.675,.013,carbon,'alloy',.29);
   m.plate(v(0,-.042,0),.319,.043,.648,.009,ti,'alloy',.32);
   m.plate(v(0,-.023,0),.292,.019,.611,.006,0x27201f,'alloy',.24);
   for(const s of [-1,0,1]){
     const r=s===0?.111:.075, center=v(0,-.013,.195*s);
     m.turned(center,[[.031,-.012],[r*.91,-.012],[r,.002],[r*.96,.011],[r*.7,.019],[r*.68,.016],[r*.56,.003],[r*.33,-.003]],s?0x634732:0x816766,16);
     m.disk(v(0,-.009,.195*s),r*.73,.007,well,18);
     m.ring(v(0,.002,s*.195),r*.78,.006,s?0x99795c:silver,'alloy',yAxis,16);
     m.disk(v(0,-.004,.195*s),r*.36,.005,0x23181b,10);
     if(!s)m.ring(v(0,-.001,0),r*.33,.005,0xb96527,'alloy',yAxis,12);
   }
   for(const s of sides)for(const u of sides){
     m.disk(v(s*.114,-.011,u*.115),.014,.009,silver,6);
     m.disk(v(s*.112,-.011,u*.2),.012,.008,brass,6);
   }
 });
}
function head(m){
 // Closing plate at the two ends of the loft, optics flanked by ceramic eyebrows.
 m.at(v(0,-.19,-9.11),v(0,0,-1));
 m.bubble(v(),[.323,.25,.252],carbon);
 m.turned(v(),[[.023,.164],[.219,.164],[.219,.265],[.195,.288],[.194,.391],[.179,.423],[.167,.499],[.155,.539],[.109,.54],[.086,.505],[.077,.267],[.045,.19]],oxide,24);
 for(const [i,c] of [silver,brass,carbon,ti].entries())m.ring(v(0,.284+.049*i,0),.199-.006*i,.012,c);
 m.disk(v(0,.494,0),.113,.01,well,20);
 m.disk(v(0,.503,0),.054,.012,0x3a211b,12);
 m.ring(v(0,.533,0),.114,.012,silver);
 for(const s of sides){
   m.plate(v(s*.203,.286,0),.061,.354,.149,.018,ti);
   m.plate(v(s*.235,.288,0),.021,.245,.102,.009,brass);
   m.line(v(s*.24,.165,-.07),v(s*.198,.414,-.07),.012,carbon);
 }
 m.at(shell(-7.19,0),normal(shell,-7.19,0));
 m.plate(v(0,.016,0),.54,.104,.91,.023,0x232931,'alloy',.32);
 m.plate(v(0,.066,.015),.483,.092,.819,.021,ceramic,'enamel',.44);
 m.bubble(v(0,.098,-.017),[.202,.182,.339],0x1b2e3c,'glass',32);
 for(const s of sides){
   m.line(v(s*.194,.116,-.11),v(s*.194,.119,.18),.024,brass);
   m.hose([v(s*.128,.094,-.305),v(s*.185,.143,-.096),v(s*.185,.142,.07),v(s*.132,.109,.29)],.012,ti);
 }
 m.at(v(0,.707,-7.506),v(0,.498,-1));
 for(const s of sides){
   m.disk(v(s*.069,-.026,0),.069,.137,oxide,18);
   m.ring(v(s*.069,.033,0),.057,.007,silver);
   m.disk(v(s*.069,.047,0),.048,.017,0x2a8ba5,16,'glass');
   m.disk(v(s*.069,.057,0),.024,.014,0x74f5ff,14,'glow');
 }
 m.at(v(0,0,7.485),zAxis);
 m.bubble(v(),[.478,.166,.221],carbon);
 for(const s of [-1,0,1]){
   m.disk(v(s*.197,.122,0),.089,.064,ti,18);
   m.disk(v(s*.197,.151,0),.065,.03,well,16);
   m.disk(v(s*.197,.166,0),.032,.014,s?0xff6319:0x90edff,12,'glow');
 }
}
function turret(m){
 m.at(v(0,1.044,.6));
 m.disk(v(0,.01,0),.465,.074,carbon,40);
 m.disk(v(0,.072,0),.418,.075,ti,40);
 m.ring(v(0,.104,0),.403,.011,brass);
 m.bubble(v(0,.123,0),[.383,.298,.382],deep,'enamel',32);
 for(let i=0;i<18;i++){
   const a=i*pi/9;
   m.disk(v(.433*Math.sin(a),.052,.433*Math.cos(a)),.017,.017,silver,6);
 }
 for(const s of sides){
   m.disk(v(s*.312,.247,0),.121,.089,oxide,18,'alloy',xAxis);
   m.disk(v(s*.348,.247,0),.092,.042,silver,20,'alloy',xAxis);
   m.disk(v(s*.374,.247,0),.059,.018,0xb36323,8,'alloy',xAxis);
 }
 m.at(v(0,1.37,.35),v(0,.33,-1));
 m.disk(v(0,-.041,0),.144,.139,carbon,28);
 m.ring(v(0,.027,0),.12,.018,ti);
 m.disk(v(0,.028,0),.099,.022,0x192941,28,'glass');
 m.ring(v(0,.039,0),.085,.008,brass);
 m.disk(v(0,.046,0),.052,.009,0x27bcca,22,'glow');
}
function vent(m,p,n,w,d,rows=6,h=.044){
 m.at(p,n);
 m.plate(v(0,-.021,0),w+.147,h+.112,d+.157,.037,0x85867f,'alloy',.25);
 m.plate(v(0,.012,0),w+.048,h+.04,d+.062,.012,oxide,'alloy',.21);
 m.plate(v(0,.036,0),w,h,d,.01,well,'alloy',.16);
 for(let i=0;i<rows;i++){
   const z=d*((i+.5)/rows-.5);
   m.plate(v(0,.053+h*.5,z),w*(i===0||i===rows-1?.72:.865),.028,d/rows*.7,.006,ti,'alloy',.22,.47);
 }
 for(const s of sides)for(const u of sides)m.disk(v(s*w*.449,.052+h*.5,u*d*.309),.013,.01,brass,6);
}
function cap(m,p,n,r,tint){
 m.at(p,n);
 m.disk(v(0,-.012,0),r*1.143,.077,0x7d8079,22);
 m.disk(v(0,.006,0),r,.069,carbon,22);
 m.disk(v(0,.041,0),r*.92,.021,ti,18);
 m.disk(v(0,.056,0),r*.72,.021,tint,18,'enamel');
 m.disk(v(0,.067,0),r*.4,.025,oxide,8);
 m.plate(v(0,.081,0),r*.54,.022,.033,.005,brass);
 for(let j=0;j<8;j++)m.disk(v(r*.82*Math.sin(pi*j/4),.055,r*.82*Math.cos(pi*j/4)),.009,.011,silver,6);
}
function spine(m){
 const z0=.99;
 m.at(v(0,1.023,0));
 // Split banks of refractory vanes. Staggered service bridges and trunk lines.
 m.plate(v(0,-.033,2.93),1.48,.16,4.24,.037,carbon,'alloy',.24);
 m.plate(v(0,.039,2.93),1.37,.102,4.08,.032,ti,'alloy',.24);
 m.plate(v(0,.094,2.975),1.266,.056,3.98,.018,well,'alloy',.24);
 for(const s of sides){
   for(let j=0;j<3;j++){
     const r=.705+.096*j;
     m.hose([v(s*(r-.37),.025,-.13+j*.19),v(s*(r-.11),.034,.35),v(s*r,.056,1.38),
      v(s*(r+.043),.071,3.39),v(s*r,.035,4.73),v(s*(r-.34),-.135,5.46)],.042-j*.004,[ti,copper,oxide][j]);
     for(let i=0;i<4;i++){
       const z=1.4+i*1.03;
       m.disk(v(s*(r+.041*Math.sin((z-1.39)*.93)),.055,z),.053-j*.004,.083,i===1?brass:carbon,10,'alloy',zAxis);
     }
   }
   for(let j=0;j<3;j++){
     const z=1.7+j*1.224;
     m.plate(v(s*.524,.135,z),.136,.16,1.124,.019,j===1?blue:ceramic,'enamel');
     m.plate(v(s*.36,.159,z),.081,.072,1.14,.011,copper);
     for(const front of sides)m.disk(v(s*.524,.217,z+front*.418),.028,.014,oxide,6);
   }
   for(let j=0;j<28;j++){
     const p=j/27,z=z0+.27+3.475*p;
     const peak=.19+.22*Math.sin(p*pi)**.65;
     m.plate(v(s*.19,.16+peak*.4,z),.291,peak,.068,.012,oxide,'alloy',.28,-.27);
     m.plate(v(s*.19,.176+peak*.4,z-.036),.253,peak*.881,.035,.008,0xe3782d,'heat',.24,-.27);
     m.plate(v(s*.19,.16+peak*.899,z-.02),.281,.033,.075,.007,brass,'alloy',.12,-.27);
   }
 }
 m.line(v(0,.215,1.17),v(0,.215,4.68),.062,silver);
 for(const z of [1.17,2.31,3.56,4.76]){
   m.plate(v(0,.188,z),1.225,.113,.139,.022,oxide);
   for(const s of sides)m.disk(v(s*.374,.245,z),.036,.02,silver,8);
 }
 for(const z of [-1.27,-.83,-.39]){
   const w=.72+.27*z;
   m.plate(v(0,.034,z),w,.105,.392,.024,ti,'alloy',.28);
   m.plate(v(0,.082,z),w*.861,.042,.312,.012,deep,'enamel',.24);
   for(const s of sides){
     m.disk(v(s*w*.291,.104,z),.03,.016,silver,8);
     m.line(v(s*(w*.57+.044),.026,z-.17),v(s*(w*.57+.102),.045,z+.165),.032,brass);
   }
 }
 m.at(v(0,.87,5.592),v(0,1,.114));
 m.plate(v(0,.003,0),1.21,.149,1.39,.039,ti,'alloy',.28);
 for(const s of sides)vent(m,v(.263*s,.926,5.532),v(0,1,.114),.383,1.04,9);
}
function servicing(m){
 for(const s of sides){
   const pod=nacelle(s);
   for(const [z,a,r,tint] of [[-6.41,.797,.109,deep],[-4.17,.923,.141,ceramic],[-2.985,.755,.179,ti],[-.396,.364,.175,gold],[2.19,2.35,.193,deep],[4.23,2.891,.174,oxide]]){
     cap(m,shell(z,s*a),normal(shell,z,s*a),r,tint);
   }
   for(const [z,a,w,d,rows] of [[-5.63,1.34,.242,.573,5],[-3.53,1.19,.266,.81,7],[-1.24,.325,.344,.839,6],[-6.044,2.216,.314,.766,8]]){
     vent(m,shell(z,s*a),normal(shell,z,s*a),w,d,rows);
   }
   for(const [z,a,w,d] of [[.675,.615,.418,1.275],[2.14,.89,.372,.704],[4.599,.915,.573,1.569],[4.625,-.628,.493,1.148]]){
     vent(m,pod(z,s*a),normal(pod,z,s*a),w,d,Math.ceil(d*7));
   }
   for(const [z,a,r,tint] of [[1.41,-.135,.256,deep],[2.184,-.18,.146,gold],[5.546,.558,.162,ceramic],[3.862,-.925,.221,oxide]]){
     cap(m,pod(z,s*a),normal(pod,z,s*a),r,tint);
   }
   m.at(v(2.447*s,1.089,3.58));
   m.plate(v(),.491,.472,2.366,.093,carbon,'alloy',.31);
   m.plate(v(0,.089,0),.449,.345,2.184,.078,ti,'alloy',.31);
   for(const u of sides)m.disk(v(0,.23,u*.84),.167,.174,oxide,16,'alloy',zAxis);
   m.line(v(0,.22,-.87),v(0,.22,.85),.108,brass);
 }
}
export function systems(anchors){
 const mats=colours(),m=new Mill(mats);
 jets(m,anchors);head(m);turret(m);spine(m);servicing(m);
 const group=m.compile('Service wells, verniers, heat exchanger and turret');
 group.userData.throttle=p=>{mats.heat.emissiveIntensity=.016+1.48*p*p*p};
 return group;
}
