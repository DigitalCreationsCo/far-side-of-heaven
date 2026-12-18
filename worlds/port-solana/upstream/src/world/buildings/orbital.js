import {Frame,CERAMIC,SMART,COMPUTE,STONE,STRIP,ION,BRONZE,BEACON,ink} from './geometry.js';
import {part,skin,bridge,pearl,onyx,bone,brass,sun,ice,tau} from './forms.js';

const oxide=0xa96040,keel=0x283942,salt=0xc5cec9;
// Pressure shell, independent graphite heat shield, command gallery and paired
// pods all use surveyed transverse stations [z, half-beam, half-height, lift].
const hull=[
  [-500,18,11,6],[-491,26,17,6],[-440,32,20,5],[-360,42,26,3],
  [-278,45,29,1],[-216,48,32,0],[-124,49,34,0],[82,48,34,0],[163,46,32,0],
  [249,42,28,1],[328,35,23,3],[402,27,16,7],[463,16,9,10],[492,7,4,12],[500,.12,.1,13]
];
const pod=[[-403,5,5,0],[-381,10,9,0],[-352,11,11,0],[-302,11,10,0],[-230,7,7,0],[-145,.1,.12,0]];
const crown=[[-221,1,.4,21],[-147,15,9,30],[-35,20,12,35],[83,20,14,32],[170,16,12,28],[256,8,5,26],[313,.15,.16,20]];
const point=([z,w,h,y],t,b=0)=>[Math.sin(t)*(w+b),y+Math.cos(t)*(h+b),z];
function profile(f,stations,style){
  const n=style===0?48:24;
  for(let j=1;j<stations.length;j++){
    const u=stations[j-1],v=stations[j];
    for(let i=0;i<n;i++){
      const k=Math.min(i,n-1-i),t=i*tau/n,T=(i+1)*tau/n;
      const A=point(u,t),B=point(v,t),C=point(v,T),D=point(u,T);
      let [color,kind]=[j%3===1?salt:pearl,CERAMIC];
      if(style===0){
        if(k>=15)[color,kind]=[keel,SMART];
        if(k===14||k===8)[color,kind]=[brass,BRONZE];
        if(k>=9&&k<=12)[color,kind]=[onyx,k===9||k===12?COMPUTE:54];
        if(j>10&&k>=3&&k<9)[color,kind]=[0x202f3b,COMPUTE];
        if(k===13)[color,kind]=[oxide,BRONZE];
      }else if(style===1){
        if(k>=4&&k<8)[color,kind]=[0x315365,47];
      }else if(j===2||k>6)[color,kind]=[keel,BRONZE];
      f.quad(A,B,C,D,color,kind,v[0]-u[0],Math.hypot(D[0]-A[0],D[1]-A[1]),u[0],i);
      if(j===1)f.quad(D,[0,u[3],u[0]],[0,u[3],u[0]],A,onyx,COMPUTE);
      if(style===0&&j<13&&(k===7||k===14||k===17||k===1)){
        f.beam(A,B,1.08,1.34,k===14?sun:bone,k===14?STRIP:CERAMIC);
      }
      if(style===0&&j>1&&j<13&&i%3!==2&&f.mid)f.beam(A,D,.37,.82,brass,BRONZE);
    }
    if(f.plan){
      const w=Math.max(1,(u[1]+v[1])*.91),h=Math.max(1,(u[2]+v[2])*.91);
      f.rect(0,(u[3]+v[3]-h)*.5,(u[0]+v[0])*.5,w,h,v[0]-u[0]);
    }
  }
}
function skyliner(b){
  const a=new Frame(b,661,225,-1200,0);
  profile(a,hull,0);profile(a,crown,1);
  for(const s of [-1,1]){
    // Swept truss carries each field pod. Control vanes split over the dorsal
    // air channels. The field bearings hold the liner in the berth.
    const podFrame=a.at(s*53,-6,0);
    profile(podFrame,pod,2);
    a.beam([s*26,3,-390],[s*54,-6,-335],12,38,keel,SMART);
    a.beam([s*34,3,-168],[s*56,-6,-300],18,24,pearl,CERAMIC);
    a.beam([s*26,10,-207],[s*55,72,-444],28,6,pearl,CERAMIC);
    a.beam([s*26,16,-227],[s*55,73,-451],7,7,oxide,BRONZE);
    a.beam([s*28,14,-240],[s*55,72,-456],2,3,ice,STRIP);
    a.box(s*55,72,-456,2.1,2.1,2.1,0xff5943,BEACON);
    for(const [z,r] of [[-495,8],[-401,7]]){
      const x=s*(z===-401?53:11),y=z===-401?-6:6;
      a.rod([x,y,z-7],[x,y,z+5],r,onyx,BRONZE,10);
      a.rod([x,y,z-8],[x,y,z-6],r*.81,ice,ION,10);
      a.rod([x,y,z-9],[x,y,z-5],r*.61,ink,COMPUTE,10);
    }
    for(let j=2;j<12;j++){
      const A=hull[j],B=hull[j+1];
      const P=point(A,s*1.22,.86),Q=point(B,s*1.22,.86);
      a.beam(P,Q,.95,.72,j%4===2?sun:ice,STRIP);
      if(j>3&&j<10){
        const t=a.at(s*(A[1]-.44),1,A[0],s*Math.PI*.5);
        t.box(0,-9,0,6,18,2.2,onyx,SMART);
        t.box(0,-6,1.21,3.62,11,.8,brass,BRONZE);
        t.box(0,4.9,1.76,3.7,.51,.31,ice,ION);
      }
    }
    for(let j=-4;j<=4;j++){
      const z=j*67,end=Math.abs(j)===4,x=s*(end?26:29),y=end?-24:-29;
      part(a,'dish',x,y-6,z,21,10,25,keel,BRONZE);
      part(a,'dish',x,y-6.5,z,18,.8,22,ice,ION);
      part(a,'dish',x,y-7,z,14,2,18,onyx,COMPUTE);
      if(a.plan&&j%2===0)b.api.game.render?.heat?.add({position:a.point(x,y-7,z),direction:[0,-1,0],radius:6,length:24,strength:.48});
    }
    const banner=a.at(s*49.36,0,-46,s*Math.PI*.5);
    banner.sign('NACRE',0,-5,.061,71,12,pearl);
    banner.sign('sigil',42,-6,.064,12,12,ice);
  }
}
export function skyDock(p,f){
  const t=new Frame(f.b,488,f.y,-1274,0);
  p.actual=278;
  part(t,'pod',0,0,0,82,23,278,keel,47);
  part(t,'bud',0,21,0,94,11,296,salt);
  t.rect(0,.01,0,77,30,268);
  for(let i=-1;i<=1;i++){
    const a=t.at(15,0,i*104);
    const top=i===0?262:239;
    skin(a,[[25,25,28],[72,16,18],[184,12,13,9],[209,22,24,14],[top,8,9,19]],16,
      0x324550,COMPUTE,{rib:2.74,step:4,ribCol:salt});
    a.beam([-25,22,-8],[16,207,-8],4,5,brass,BRONZE);
    a.beam([-25,22,8],[16,207,8],4,5,pearl,CERAMIC);
    a.rect(4,28,0,25,top-28,27);
    const y=220-f.y;
    part(a,'bud',16,y-13,0,64,16,58,bone);
    part(a,'pod',16,y-2,0,57,13,53,onyx,46);
    bridge(a.at(23,y,0,Math.PI*.5),94,10.75);
    a.beam([11,141,0],[99,y-3,0],6,9,pearl,CERAMIC);
    a.beam([16,y-13,0],[118,y-13,0],17,6,onyx,BRONZE);
    a.box(20,top,0,1.62,2,1.62,sun,ION);
    for(const s of [-1,1]){
      a.beam([32,215,s*21],[118,215,s*6],2.21,3.63,oxide,BRONZE);
      a.beam([16,104,s*13],[65,199,s*6],2.31,3.3,salt,CERAMIC);
    }
  }
  const face=t.at(-41.6,0,0,-Math.PI/2);
  face.sign('SKYPORT',0,10,.29,66,9.2,ice);
  skyliner(f.b);
}
function crane(a,h,reach,phase){
  a.box(0,0,0,8,h,7,onyx,SMART);
  a.rect(0,.02,0,8,h,7);
  for(const s of [-1,1]){
    a.beam([s*6,0,0],[s*2.9,h+6,0],2.35,3.7,pearl,CERAMIC);
    a.beam([s*2,h+4,0],[s*2,h-4,reach],1.59,1.54,brass,BRONZE);
  }
  a.box(0,h-4,reach*.36,7,2.6,reach*1.35,salt,CERAMIC);
  a.box(0,h-4.71,reach*.36,1.05,.86,reach*1.36,ice,STRIP);
  a.box(0,h+6,0,.9,1.18,.98,sun,ION);
}
export function launch(p,f){
  const {lot,width,depth}=p,pad=f.b.api.game.city.pads?.[lot.padId];
  const r=pad?.radius??32;
  const a=new Frame(f.b,pad?.x??f.x,f.y,pad?.z??f.z,f.angle);
  const heavy=width>110,H=heavy?124+p.r(23)*119:46+p.r(19)*41;
  p.actual=H;
  // The central disc belongs to City. Splayed refractory deflectors are
  // outside the marked perimeter. Beyond them the launch umbilicals fold.
  part(a,'dish',0,.018,0,2*r+5,.18,2*r+5,keel,SMART);
  for(let i=0;i<18;i++){
    if(i%6===0)continue;
    const b=a.at(0,0,0,tau*i/18);
    const span=r*.31;
    b.beam([0,.21,r+.82],[0,4.6,r+5],span,.81,0x715e51,BRONZE);
    b.box(0,4.27,r+4.99,span,.72,.62,bone,CERAMIC);
    if(f.mid)for(const s of [-1,1])b.box(span*s*.42,0,r+4.8,.44,4.34,.49,keel,BRONZE);
  }
  for(const s of [-1,1]){
    const t=a.at(s*(width*.5-(heavy?23:5.5)),0,-depth*.215,s>0?-1.57:1.57);
    if(s<0||!heavy){
      crane(t,heavy?69:38,heavy?55:31,lot.id%27+s*6);continue;
    }
    const b=a.at(r+23,0,0,Math.PI*.5);
    skin(b,[[0,14,15],[28,10,11],[H-22,6,7],[H,3,4]],12,keel,SMART,{rib:2.48,ribCol:pearl});
    b.rect(0,.02,0,16,H,17);
    for(let j=0;j<5;j++){
      const y=(.25+j*.158)*H,len=14+j*1.32;
      b.box(0,y,-len*.5,11,3.95,len,oxide,BRONZE);
      b.box(0,y-.67,-len*.5,10,.72,len,bone,CERAMIC);
      b.beam([0,y-12,0],[0,y,-len],2.1,2.25,pearl,CERAMIC);
      b.box(0,y,-len,7,1.43,1.42,ice,STRIP);
    }
    b.rod([0,H,0],[0,H+19,0],.45,brass,BRONZE);
    b.box(0,H+19,0,1.34,1.3,1.34,0xff372c,BEACON);
  }
}
export function hangar(p,f){
  const {w,d,r}=p,H=p.actual=7+Math.min(w,d)*(.24+.31*r(51));
  part(f,'pod',0,0,0,w*.94,H,d*.94,onyx,SMART);
  part(f,f.mid?'bud':'plinth',0,H*.66,0,w,H*.38,d,bone);
  f.rect(0,.07,0,w*.94,H,d*.93);
  f.surface(0,H,0,w*.82,d*.82);
  const a=f.at(0,0,d*.476),span=w*.69;
  a.box(0,.06,0,span,H*.61,1.31,0x101c26,COMPUTE);
  a.box(0,H*.611,.31,span,1.02,6.37,oxide,BRONZE);
  a.box(0,H*.603,2.13,span*.91,.13,.43,sun,STRIP);
  if(f.mid)for(let k=0;k<8;k++)a.box(0,.38+H*.069*k,.69,span,.215,.3,keel,BRONZE);
  a.sign('ORBITAL',0,H*.71,d*.037,Math.min(w*.5,31),H*.156);
  for(const s of [-1,1])a.beam([s*w*.48,0,-.72],[s*w*.39,H*.91,-.72],2.11,3.7,pearl,CERAMIC);
}
