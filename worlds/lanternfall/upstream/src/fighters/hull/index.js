import {actuators,colours} from './actuators.js';
import {Skin,ceramic,blue,deep,gold,shoe,under,gauss} from './surface.js';
import {coating} from './finish.js';
import {v,shell,sides,clamp,deploy} from '../shape.js';

const pi=Math.PI;
const blend=x=>x*x*(3-2*x);
const shade=(pos,z,a)=>{
 const X=Math.abs(pos.x),Y=pos.y;
 const canopy=gauss((z+3.85)/2.13)*gauss(X/1.06);
 const shoulder=gauss((X-1.9)/.97)*gauss((z-3.09)/4.04);
 const spine=gauss(X/.55)*gauss((z-1.5)/4.9);
 return 1-.5*shoulder-.33*(Y>0?canopy+spine:gauss(X/1.14)*gauss((z-.42)/3.11));
};
function body(skin){
 const Z=[-9.16,-8.92,-8.46,-8.24,-7.71,-7.18,-6.39,-5.62,-4.45,-3.37,-2.51,-2.24,-1.61,-.16,.87,2.18,2.69,3.67,4.49,5.22,5.9,6.29,6.87,7.3,7.52];
 const angles=[0,.24,.53,.83,.98,1.234,1.52,1.84,2.18,2.59,2.91,pi];
 skin.patch(shell,Z[0],Z.at(-1),-pi,pi,under,{base:true,high:.0005,subU:124,subA:112});
 for(const sign of sides)for(let j=0;j<angles.length-1;j++)for(let i=0;i<Z.length-1;i++){
   const shift=(k)=>Z[k]+((k<4||k>Z.length-4||k===10||k===11)?0:.105*Math.sin(7*k+1.04*j));
   const u0=shift(i),u1=shift(i+1);
   let c=ceramic;
   if(j>=9||j>=7&&i<6)c=shoe;
   if(j===4||j===5&&i>5&&i<13||i===2&&j<6||j<2&&i>=18)c=blue;
   if(j===5&&i>=13&&i<20||j===8&&i>5)c=deep;
   if((j===3&&i===10)||(j===4&&i===8)||i===21&&j<2)c=gold;
   if(!i)c=shoe;
   const a0=sign*angles[j],a1=sign*angles[j+1];
   skin.patch(shell,u0,u1,Math.min(a0,a1),Math.max(a0,a1),c,{ao:shade,heat:(p,z,a)=>.73*gauss((z+9.21)/.91)+.32*Math.max(0,-Math.cos(a))**2+.13*gauss((z-6)/2)});
 }
}
export function nacelle(side){
 return (z,a)=>{
   const t=clamp((z+3.55)/6.13),s=blend(t);
   const r=.159+1.155*Math.pow(Math.sin(t*Math.PI/2),.99) - .055*gauss((z-4.55)/.71);
   const y=.02+.20*(1-s);
   return v(side*(1.34+.71*s)+r*Math.sin(a),y+r*Math.cos(a),z);
 };
}
function pods(skin){
 const Z=[-3.55,-3,-2.24,-1.78,-1.03,-.4,.68,1.56,2.51,2.75,3.68,4.38,4.58,5.27,5.44,5.91,5.98];
 for(const side of sides){
   const fn=nacelle(side);
   skin.patch(fn,Z[0],Z.at(-1),-pi,pi,under,{base:true,high:0,subU:90,subA:84});
   for(let j=-8;j<8;j++)for(let i=0;i<Z.length-1;i++){
     const station=k=>Z[k]+(k>2&&k<=7?.21*Math.cos(.6*j)*Math.sin(k+3):0);
     let c=ceramic;
     const band=Math.floor(Math.abs(j+.5));
     if([1,2].includes(band)&&i>1&&i<9||i===13&&band<5||band===6)c=blue;
     if(i===11||i===15||band>=7)c=shoe;
     if(band===0&&i===8||band===1&&i===4)c=gold;
     if(band===2&&i===2||band===5&&i>7)c=deep;
     const a0=j*pi/8,a1=(j+1)*pi/8;
     skin.patch(fn,station(i),station(i+1),a0,a1,c,{
       heat:(p,z,a)=>.5*gauss((z-6.08)/.52)+.14*gauss((z+2.64)/1.97),
       ao:p=>1-.49*gauss(p.y/.8)-.31*gauss((Math.abs(p.x)-1.17)/.5)*gauss(p.y/.91)
     });
   }
 }
}
// Airfoil sections are a rounded leading edge, a raised camber line and a sharp,
// heat-darkened trailing edge. Wing roots and tails are independent rotating spars.
export function foil(s,tail=false){
 return (r,a)=>{
   const q=(1-Math.cos(a))*.5;
   const t=r/(tail?2.82:5.13);
   const lead=tail?-.68+2.68*t+.14*t*t:-1.92+4.46*t-.39*t*t;
   const chord=(tail?3.48:6.17)*(1-.724*t)*(1-.12*t*t);
   const thick=(tail?.19:.33)*(1-.68*t);
   const y=thick*Math.sin(a)*(1.17-.6*q)+(tail?.029:.12)*Math.sin(pi*t)*(1-q*.69);
   const scallop=blend(clamp((t-.89)/.11));
   return v(s*r,y,lead+chord*q+scallop*.21*(1-2*q));
 };
}
function wing(s,tail,paint,seed,mats){
 const fn=foil(s,tail),span=tail?2.82:5.13;
 const skin=new Skin(paint,seed);
 const U=tail?[0,.16,.39,.62,.72,.83,.94,1]:[0,.12,.21,.37,.50,.66,.695,.80,.831,.93,.975,1];
 const A=[0,.235,.57,.99,1.45,1.9,2.34,2.85,pi];
 skin.patch(fn,0,span,-pi,pi,under,{flip:s>0,base:true,high:0,subU:36,subA:80});
 for(const face of sides)for(let i=0;i<U.length-1;i++)for(let j=0;j<A.length-1;j++){
   const at=k=>A[k]+((k<2||k>5)?0:.06*Math.sin(k*3+i*2));
   const a0=at(j)*face,a1=at(j+1)*face;
   let c=ceramic;
   if(j===0||j===7)c=shoe;
   if(!tail){
     if(i===6||i===7&&j>1||j===2&&i<5||j===6&&i>=2&&i<5)c=blue;
     if(i===9||j===6&&i>=7)c=deep;
     if(i===5&&j>1&&j<5||i===10&&j<3)c=gold;
   }else{
     if(i>=4&&i<=5||j===1||j===2)c=blue;
     if(i===3&&j>2)c=gold;
     if(i===6)c=deep;
   }
   skin.patch(fn,U[i]*span,U[i+1]*span,Math.min(a0,a1),Math.max(a0,a1),c,
    {flip:s>0,bevel:.007,seam:.009,scale:tail?.76:.87,high:.013,heat:(p,r,a)=>.84*gauss(a/.411)+.42*gauss((Math.abs(a)-pi)/.29),
    ao:(p,r)=>1-.52*gauss(r/.78)});
 }
 // An overhung dark metal tip, with segmented enamel strips carried around the lip.
 const edge=(u,a)=>fn(span,a).add(v(s*Math.sin(u)*.05,0,0)).lerp(fn(span,0).lerp(fn(span,pi),.5).add(v(s*.054,0,0)),1-Math.cos(u));
 skin.patch(edge,0,pi*.5,-pi,pi,shoe,{flip:s>0,base:true,high:0,subU:10,subA:56});
 const group=skin.finish((s>0?'Starboard':'Port')+(tail?' swept rudder':' telescoping foil'));
 group.add(actuators(fn,s,tail,mats));
 group.position.set((tail?2.45:2.93)*s,tail?.84:.015,tail?3.16:.08);
 return group;
}
export function hull(seed,damage){
 const paint=coating(damage),mats=colours();
 const skin=new Skin(paint,seed);body(skin);pods(skin);
 const g=skin.finish('Blended keel and drive saddles',true);
 const wings=sides.map(s=>wing(s,false,paint,seed+314+s,mats));
 const tails=sides.map(s=>wing(s,true,paint,seed+563+s,mats));g.add(...wings,...tails);
 g.userData.wings=p=>{
  sides.forEach((s,i)=>{
   deploy(wings[i],s,p);
   tails[i].rotation.order='YXZ';tails[i].rotation.y=-s*(.18+.45*(1-p));tails[i].rotation.z=s*(.62+.58*p);
  });
 };
 g.userData.wings(1);
 return g;
}
