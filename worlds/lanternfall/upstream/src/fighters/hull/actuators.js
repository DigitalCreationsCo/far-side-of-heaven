import {v,normal,sides} from '../shape.js';
import {Mill,colours,brass,carbon,silver,ti,oxide,well,zAxis} from './mill.js';
import {ceramic,blue,gold} from './surface.js';
// Hardware is built in the moving panel's coordinate system. Keep the hinge tube
// tangent to the curved foil even where sweep and chord taper rapidly.
export function actuators(fn,s,tail,mats){
 const m=new Mill(mats);
 const span=tail?2.82:5.13;
 const up=(u,a)=>normal(fn,u,a).multiplyScalar(-s);
 const place=(u,a,offset=0)=>fn(u,a).addScaledVector(up(u,a),offset);
 const station=(u,a)=>m.at(place(u,a,.014),up(u,a));
 const trace=(a,start,stop,d,r,c,n=7)=>{
   m.at(v());
   m.hose(Array.from({length:n},(_,i)=>place((start+(stop-start)*i/(n-1))*span,a,d)),r,c,'alloy',6);
 };
 // The two rows of interlocking hinges distinguish a separate trailing flap.
 for(const side of sides){
   const flap=side*2.377;
   trace(flap,.239,.932,.013,tail?.018:.026,carbon);
   trace(flap,.236,.934,.021,.009,ti);
   const stations=tail?[.32,.54,.78]:[.282,.394,.566,.702,.816,.889];
   for(const t of stations){
     const r=span*t;
     station(r,flap);
     const w=tail?.109:.152,l=tail?.296:.448;
     m.plate(v(0,-.003,0),w,.051,l,.011,oxide,'alloy',.29);
     m.plate(v(0,.018,-.023),w*.71,.051,l*.58,.011,(t>.66?blue:ceramic),'enamel',.32);
     m.line(v(0,.036,-.08),v(0,.035,l*.43),.021,ti);
     m.disk(v(0,.054,.015),.026,.017,brass,8);
   }
   // A second refractory strip wraps over both sides of the leading edge.
   trace(side*.31,.105,.985,.016,.016,oxide,16);
   for(let j=0;j<8;j++){
     const t=.13+j*.106;
     trace(side*.278,t,t+.083,.015,.011,j===5?brass:silver,4);
   }
 }
 // Carved outboard lamp cradle and a pair of swept back static dischargers.
 m.at(v());
 const r=span*.961;
 const pos=fn(r,1.58);
 const center=v(r*s,0,pos.z-.12);
 m.bubble(center,[.117,.151,tail?.39:.64],oxide,'alloy',18);
 m.bubble(center.clone().add(v(0,.066,-.027)),[.107,.123,tail?.242:.436],ti,'alloy',18);
 const optic=center.clone().add(v(s*.024,.042,tail?-.317:-.525));
 m.bubble(optic,[.107,.113,.154],carbon,'alloy',24);
 const cap=optic.clone().add(v(s*.006,.009,-.063));
 m.ring(cap,.102,.012,silver,'alloy',zAxis,22);
 m.bubble(cap,[.093,.092,.132],s===1?0x267e8e:0xb13427,'glass',24);
 m.ring(cap.clone().add(v(0,0,-.072)),.076,.007,brass,'alloy',zAxis,18);
 m.bubble(cap.clone().add(v(0,.007,-.111)),[.043,.04,.033],s===1?0x35dcff:0xfe2019,'glow',18);
 m.ring(center.clone().add(v(0,0,.134)),.128,.017,brass,'alloy',zAxis,16);
 const edge=fn(r,Math.PI);
 for(const side of sides){
    const a=edge.clone().add(v(s*.032,.043*side,-.23));
    const b=a.clone().add(v(s*.094,side*.058,tail?.497:.86));
    m.line(a,b,.018,ti);m.line(a,a.clone().lerp(b,.436),.032,carbon);
 }
 if(!tail)for(const side of sides){
   // Flush mechanical access wells over the root linkage.
   const a=side*1.047;
   station(2.24,a);
   m.plate(v(0,-.014,0),.646,.081,1.092,.022,oxide,'alloy',.21);
   m.plate(v(0,.029,0),.598,.027,1.023,.011,well,'alloy',.213);
   for(const d of sides){
     m.line(v(d*.201,.046,-.339),v(d*.201,.046,.339),.034,ti);
     m.line(v(d*.201,.046,-.204),v(d*.201,.046,-.085),.044,brass);
     for(const j of sides)m.disk(v(d*.206,.049,.359*j),.039,.028,silver,6);
   }
   for(let j=0;j<6;j++)m.plate(v(0,.056,-.36+j*.143),.29,.037,.098,.009,j===0?gold:ti,'alloy',.18,.44);
   for(const [u,b,radius] of [[2.731,1.21,.132],[2.742,1.894,.096],[3.719,1.516,.085]]){
     station(u,b*side);m.disk(v(),radius,.041,carbon,16);
     m.disk(v(0,.023,0),radius*.881,.029,ti,16);
     m.disk(v(0,.041,0),radius*.579,.016,ceramic,12,'enamel');
     m.plate(v(0,.051,0),.062,.011,.023,.004,carbon);
   }
 }
 return m.compile('Control rod fairings, edge slats and formation lamp');
}
export {colours};
