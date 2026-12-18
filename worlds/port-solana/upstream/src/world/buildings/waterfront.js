import {WALL,METAL,CLAD,NEON,GLASS,OFFICE,white,ink,chalk,tar,silver,sides} from './geometry.js';
import {shopfront,umbrella,plantRoom,solar,parapet} from './details.js';

const navy=0x1b3852,teal=0x2b777b,ivory=0xe3e1d7;

export function club(p,f){
  const marina=p.zone==='marina',w=marina?31:37,d=marina?16:8,H=marina?7.41:5.14;
  if(f.plan)p.actual=H+.44;
  f.box(0,.015,0,w,H,d,marina?0xe5d8ba:0x98cbbd);
  f.surface(0,H,0,w,d);f.rect(0,0,0,w,H,d);
  sides(f,w,d,(s,len)=>{
    shopfront(s,len-.42,3.29);
    if(marina)s.wall(0,4.03,.065,len-.94,2.45,ink,OFFICE,Math.round(len/2.18),1);
    s.box(0,3.38,.26,len+.69,.25,2.23,white);
  });
  f.box(0,H-.04,0,w+1.57,.48,d+1.41,white);
  f.box(0,H-.14,0,w+1.66,.18,d+1.5,teal,METAL);
  parapet(f,w,d,H+.44);
  plantRoom(f,w,d,H+.44,p.r);
  if(f.mid&&marina)solar(f.at(9,0,0),6,d,H+.44);
  const g=f.at(0,0,d/2);
  g.box(0,3.16,1.45,14.27,1.36,.32,navy);
  g.sign(marina?'MARINA OFFICE':'SANDPIPER CLUB',0,3.19,1.64,13.61,1.26);
  for(const s of [-1,1]){
    const cab=f.at(s*(w/2+7.4),0,-.6);
    cab.box(0,0,0,9.71,4.12,d-2,white);
    cab.rect(0,0,0,9.71,4.12,d-2);
    cab.box(0,4,0,10.53,.51,d,teal);
    shopfront(cab.at(0,0,d/2-1),9.16);
    cab.sign(marina?'BERTH  04':s<0?'LIFEGUARD  HQ':'ICE',0,3.13,d/2-.94,7.12,.91,ink,false);
    if(f.mid)for(let j=0;j<3;j++)umbrella(g,s*(5.33+j*4.11),.017,2.18,teal);
    g.plant(s*(w/2+1.5),0,1.22,'street_palm');
    g.lamp(4*s,3,1,0xffc078,19,7);
  }
}
