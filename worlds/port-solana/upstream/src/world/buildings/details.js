import {WALL,METAL,ROOF,GLASS,OFFICE,DARK,NEON,SHUTTER,CANVAS,white,ink,chalk,silver,tar} from './geometry.js';
import {stores} from './graphics.js';

export const shades=[0x28736e,0xa64644,0x364a6b,0xd2804e,0x2e6877,0x61586d,0x396254,0x803e42];
export const tints=[0xb8d6c9,0xe5b5a0,0xead6a6,0x90c8ca,0xe7ddcf,0xcac5d6,0xe3aea9,0xacc4d6,0xd0cdac,0xe2c5b3];
export const lights=[0x5ae3df,0xff6090,0xf7a768,0x6bcafa,0xfb749f,0x88e0c9];
export const at=(array,r)=>array[Math.min(array.length-1,Math.floor(r*array.length))];

export function parapet(f,w,d,y,col=white){
  if(!f.mid)return;
  const runoff=f.b.api.game.materials?.runoff;
  for(const s of [-1,1]){
    if(f.near&&runoff){
      const end=f.at(0,0,s*d/2,s===1?0:Math.PI),flank=f.at(s*w/2,0,0,s*Math.PI/2);
      runoff.add(end,0,y,w,'parapet');
      runoff.add(flank,0,y,d,'parapet');
      runoff.add(end,s*w*.39,y-.09,.265,'scupper');
      end.box(s*w*.39,y-.107,.108,.274,.118,.31,tar,METAL);
    }
    f.box(0,y,s*(d-.22)/2,w,.52,.22,col,WALL,31);
    f.box(s*(w-.22)/2,y,0,.22,.52,d-.44,col,WALL,31);
    if(f.mid){
      f.box(0,y+.5,s*(d-.22)/2,w+.08,.06,.31,silver,METAL,31);
      f.box(s*(w-.22)/2,y+.5,0,.31,.06,d-.23,silver,METAL,31);
    }
  }
}
export function air(f,x,y,z,w=1.1){
  if(f.near)f.b.api.game.materials?.runoff?.add(f,x,y,w,'ac');
  f.box(x,y,z,w,.67,.68,0xbcbab0,METAL,31);
  if(!f.near)return;
  if(y>8){
    f.wall(x-w*.09,y+.08,z+.347,w*.69,.49,ink,DARK);
    return;
  }
  f.wall(x-w*.09,y+.08,z+.347,w*.69,.49,ink,DARK);
  for(let i=0;i<6;i++)f.wall(x-w*.09,y+.11+i*.076,z+.36,w*.68,.018,silver);
  f.box(x,y+.66,z,w+.05,.04,.75,0xd4cfc4,METAL,31);
  f.wall(x+w*.37,y+.46,z+.36,w*.13,.065,0x546a80);
}
export function plantRoom(f,w,d,y,r,terrace=false){
  const W=Math.min(11,w*(.23+r(78)*.17)),D=Math.min(10,d*(.21+r(79)*.15)),h=w>30?3.65:2.65;
  const m=f.at((r(44)-.5)*w*.47,y,-d*(.11+.104*r(70)));
  const jacket=r(64)>.62?0x868b88:0xb9b5a9;
  m.box(0,0,0,W,h,D,jacket,WALL,31);
  m.rect(0,0,0,W,h,D);m.surface(0,h,0,W,D);
  if(w>21&&d>19&&r(36)>.59){
    // Galvanized rooftop cistern with crimped seams and pipework.
    const x=(r(44)>.5?-1:1)*w*.326,z=-d*.15,R=1.22,T=2.57;
    const a=f.at(x,y,z);
    a.box(0,0,0,2.58,.28,2.58,tar,WALL,31);
    a.rod([0,.28,0],[0,T,0],R,0xb8b9ac,METAL,f.near?16:10);
    a.rod([0,T,0],[0,T+.32,0],R+.045,silver,METAL,f.near?16:10,.38);
    a.rect(0,0,0,2.38,T+.24,2.38);
    if(f.near){
      for(const h of [.33,.93,1.65,2.47])a.rod([0,h,0],[0,h+.056,0],R+.028,tar,METAL,16);
      a.rod([0,.38,1.4],[0,T+.15,1.4],.063,ink);
      a.rod([0,T+.15,1.4],[0,T+.15,.46],.063,ink);
      a.rod([0,.38,1.4],[0,.38,.98],.063,ink);
    }
  }
  // A service run goes from the riser to a bank of packaged chillers. Keep
  // large equipment readable even on distant roofs in the skyline.
  const nc=Math.min(4,Math.max(1,Math.floor(w/9))),cZ=terrace?.087*d:d*(.17+r(46)*.102);
  const bx=(r(61)-.5)*w*.32,span=Math.min(3.26,w*.54/nc),len=Math.min(4.3,d*.19);
  const run=f.at(bx,y,cZ),tone=r(67)>.55?0xbdbfb5:0x828785;
  if(d>10&&w>11){
    run.box(0,0,0,span*nc+.19,.21,len+.31,0x635e57,METAL,31);
    for(let i=0;i<nc;i++){
      const c=run.at((i+.5-nc*.5)*span,.21,0),t=1.05+r(56)*.94;
      c.box(0,0,0,span-.16,t,len,tone,METAL,31);
      c.deck(0,t+.023,0,span*.78,len*.76,0x404748,METAL);
      if(!f.mid)continue;
      c.wall(0,.12,len*.5+.013,span-.52,t-.3,0x494f50,DARK);
      for(let j=0;j<(len>3.2?2:1);j++){
        const z=len>3.2?(j-.5)*len*.45:0,rad=Math.min(span*.334,len*.22);
        c.rod([0,t+.016,z],[0,t+.23,z],rad,0xc3c4b8,METAL,10,rad*.91);
        c.rod([0,t+.232,z],[0,t+.25,z],rad*.81,ink,METAL,10);
        if(f.near){
          c.rod([0,t+.25,z],[0,t+.34,z],.135,silver,METAL);
          for(let u=0;u<3;u++)c.at(0,t+.27,z,u*Math.PI/3).box(0,0,0,rad*1.54,.035,.09,tar,METAL);
        }
      }
    }
    const dz=cZ+d*.14,W0=(r(44)-.5)*w*.47;
    run.box(0,.06,-dz/2,.78,.69,dz,0x939998,METAL,31);
    run.box((W0-bx)/2,.06,-dz,Math.abs(W0-bx)+.79,.72,.79,0x939998,METAL,31);
    if(f.mid){
      for(let t=len*.5+.23;t<dz;t+=1.52)run.box(0,.04,-t,.84,.74,.066,0x656966,METAL);
      const hatch=f.at(w*.34,y,-d*.012);
      hatch.box(0,.01,0,1.93,.37,1.21,tar,METAL,31);
      hatch.box(0,.38,0,2.03,.088,1.32,0xc0bfb4,METAL,31);
      hatch.box(0,.48,.46,.33,.075,.084,ink,METAL);
    }
  }
  if(!f.mid)return;
  m.box(0,h,0,W+.22,.18,D+.22,silver,METAL,31);
  m.wall(0,.38,D/2+.03,W*.79,h*.66,tar,DARK);
  if(w>19&&d>15){
    m.box(-W*.19,h+.18,0,W*.34,.52,D*.59,0x7e827f,METAL);
    m.box(-W*.19,h+.7,0,W*.36,.1,D*.61,chalk,METAL);
    for(const s of [-1,1])m.box(W*.37+s*.267,.02,D*.5+.176,.042,h+.91,.065,ink,METAL);
    for(let j=.2;j<h+.72;j+=.34)m.box(W*.37,j,D*.5+.18,.545,.046,.062,silver,METAL);
  }
  if(r(48)>.4){
    const x=W*.38;
    m.rod([x,h,0],[x,h+4.5,0],.055,ink);
    for(let i=0;i<4;i++)m.rod([x-.56,h+3.1+.32*i,0],[x+.56,h+3.1+.32*i,0],.026,silver,METAL,4);
  }else{
    m.rod([0,h,0],[0,h+1.1,0],.065,ink);
    m.rod([0,h+1,0],[.22,h+1.25,.26],.17,chalk,METAL,12,.82);
  }

}

export function pane(f,x,y,w,h,trim=white,ac=false,shutter=false){
  f.wall(x,y,.024,w,h,0x45575c,GLASS,w>3?2:1,1);
  if(!f.near)return;
  f.b.api.game.materials?.runoff?.add(f,x,y-.105,w+.25,'sill');
  if(y>9){
    // At upper stories keep the visible reveal and deep sill, omit the
    // concealed faces of window hardware.
    for(const s of [-1,1]){
      const a=x+s*w/2;
      f.wall(a+.051*s,y,.132,.103,h,trim);
      f.quad([a,y,s>0?.13:.021],[a,y,s>0?.021:.13],[a,y+h,s>0?.021:.13],[a,y+h,s>0?.13:.021],chalk);
    }
    f.box(x,y-.104,.101,w+.32,.114,.249,trim,WALL,49);
    f.wall(x,y+h,.121,w+.23,.105,trim);
    f.wall(x,y,.067,.058,h,ink,METAL);
    if(ac)air(f,x+w*.2,y-.15,.348,.82);
    return;
  }
  for(const s of [-1,1]){
    f.box(x+s*(w+.09)/2,y-.03,.088,.115,h+.11,.19,trim,WALL,59);
    f.wall(x+s*(w-.06)/2,y,.05,.065,h,ink,METAL);
    if(shutter){
      f.box(x+s*(w/2+.32),y,.068,.37,h,.125,0x698583,DARK,27);
    }
  }
  f.box(x,y-.105,.12,w+.38,.12,.28,trim,WALL,59);
  f.box(x,y+h,.08,w+.23,.12,.21,trim,WALL,59);
  f.box(x,y,.062,.047,h,.055,silver,METAL,11);
  f.wall(x,y+h*.72,.06,w,.041,ink,METAL);
  if(ac)air(f,x+w*.2,y-.19,.38,.83);
}
export function balcony(f,x,y,w,col=white,z=1.36,glass=false){
  if(f.near)f.b.api.game.materials?.runoff?.add(f,x,y,w,'balcony');
  f.box(x,y, z*.5,w,.18,z,col);
  if(!f.mid)return;
  f.box(x,y+1.18,z-.1,w,.055,.062,ink,METAL);
  if(glass)f.wall(x,y+.25,z-.14,w,.89,0x75a2a7,METAL);
  if(!f.near)return;
  const n=Math.ceil(w/(glass?1.42:y>10?.38:.25));
  for(let i=0;i<=n;i++){
    const X=x+(i/n-.5)*(w-.08);
    f.wall(X,y+.18,z-.09,.037,1.02,ink,METAL);
  }
  for(const s of [-1,1]){
    if(y>10){
      const a=x+s*(w-.08)/2;
      f.wall(a,y+.18,z-.087,.067,1.02,ink,METAL);
      continue;
    }
    f.box(x+s*(w-.08)/2,y+1.18,z*.5,.05,.056,z,ink,METAL,31);
    f.box(x+s*(w-.08)/2,y+.18,z-.1,.065,1,.063,ink,METAL,15);
  }
}
export function shopfront(f,w,height=3,trim=ink,door=true){
  const n=Math.max(2,Math.round(w/1.65));
  const bay=w/n;
  f.wall(0,.08,.04,w,height-.08,ink,OFFICE,n,1);
  if(!f.mid)return;
  f.box(0,.015,.078,w,.11,.17,trim,METAL,27);
  for(let j=0;j<=n;j++)f.box(-w*.5+j*bay,0,.09,.085,height,.18,trim,METAL,11);
  f.box(0,2.19,.112,w,.082,.16,trim,METAL,59);
  if(!door||!f.near)return;
  const x=n%2===0?0:bay*.5;
  f.box(x,0,.13,2.14,.13,.12,trim,METAL,27);
  for(const s of [-1,1]){
    f.box(x+s*1.02,0,.121,.086,2.2,.135,trim,METAL,11);
    f.box(x+s*.03,.05,.126,.06,2.13,.1,trim,METAL,11);
    f.rod([x+s*.135,.83,.249],[x+s*.135,1.36,.249],.019,white);
    for(const y of [.86,1.33])f.rod([x+s*.135,y,.166],[x+s*.135,y,.25],.02,white);
  }
  f.deck(x,.025,.77,2.08,1.05,0x514643,ROOF);
  f.sign('OPEN',x+.47,1.59,.215,.58,.21,0xff9260);
}
export function awning(f,y,w,col,reach=1.45){
  const n=f.near?Math.ceil(w/.31)|1:1;
  const h=y-.56;
  for(let i=0;i<n;i++){
    const a=w*(i/n-.5),b=w*((i+1)/n-.5),shade=i%2?0xe9dfc9:col;
    const parts=f.near?3:1;
    const point=(x,t)=>[x,h+.56*t-.087*Math.sin(t*Math.PI),reach*(1-t)];
    for(let j=0;j<parts;j++){
      const v=j/parts,V=(j+1)/parts;
      const A=point(a,v),B=point(b,v),C=point(b,V),D=point(a,V);
      f.quad(A,B,C,D,shade,CANVAS,1,1/parts,0,v);
      f.quad(B,A,D,C,shade,CANVAS,1,1/parts,0,v);
    }
    f.wall((a+b)/2,h-.22,reach,b-a,.225,shade,CANVAS,1,1);
  }
  for(const s of [-1,1]){
    const x=w*.5*s;
    f.rod([x,h-.25,0],[x,h,reach],.029,ink,METAL,4);
    f.rod([x,y,0],[x,h,reach],.027,ink,METAL,4);
  }
}
export function retail(f,w,r,index=0){
  const color=at(shades,r(121+index)),store=(Math.floor(r(173)*stores.length)+index*7)%stores.length;
  const name=stores[store][0];
  shopfront(f,w-.51,3.13,ink);
  f.box(0,3.14,.134,w-.23,.97,.28,color,METAL,59);
  f.sign(name,0,3.15,.285,Math.min(w-.44,6.85),.94,0xffebc2);
  f.lamp(0,2.66,1.27,0xffcf91,24,6.5);
  const trim=(r(39)+.411*index)%1;
  if(f.mid&&trim>.44)awning(f,3.17,w-.32,color,1.12+r(177+index)*.57);
  else if(f.mid&&trim>.16){
    f.box(0,2.78,.75,w-.27,.24,1.71,color,METAL);
    f.box(0,2.82,1.618,w-.32,.051,.092,0xffdfa7,NEON);
    f.box(0,2.74,.88,w-.81,.041,.28,0xffd78b,NEON);
  }
  if(f.mid&&r(95+index)>.73)f.wall(0,.038,.305,w-.4,2.77,0x7c847e,SHUTTER,1,1);
  if(f.near){
    f.box(0,4.06,.23,w-.17,.065,.39,chalk,METAL);
    const x=(r(53+index)>.5?1:-1)*(w/2-1.16);
    f.sign('flyer'+(store+3*index)%7,x,.88,.233,.74,.96,white,false);
    f.sign('flyer'+(store+3*index+2)%7,x+.52,1.09,.242,.38,.54,white,false);
    if(trim<.4){
      f.box(-x,.13,.19,1.47,.88,.47,0x7c5444);
      for(let j=0;j<3;j++)f.box(-x,.33+j*.22,.451,1.4,.126,.086,chalk);
    }else{
      f.wall(-x,1.31,.187,1.12,.55,0x23323a);
      f.sign(store%2?'24 HRS':'OPEN',-x,1.36,.199,1.01,.39,0xff7752);
    }
    if(store%3===0){
      f.box(-w*.43,2.87,1.08,.086,.091,2.13,ink,METAL);
      const side=f.at(-w*.43,2.16,1.65,Math.PI/2);
      side.box(0,0,0,.92,.67,.13,color,METAL);
      for(const s of [-1,1])side.at(0,0,s*.083,s>0?0:Math.PI).sign('OPEN',0,.11,0,.84,.38,white);
    }
    f.box(0,3.145,.19,w-.17,.056,.39,chalk,METAL);
    for(const side of [-1,1]){
      f.box(side*(w-.18)/2,0,.14,.19,4.15,.32,chalk);
      f.box(side*(w-.34)/2,0,.12,.09,3.13,.19,tar,METAL,11);
    }
  }
}
export function umbrella(f,x,y,z,col,cafe=false){
  f.rod([x,y,z],[x,y+2.67,z],.042,silver);
  const n=10;
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
    const A=[x+Math.sin(a)*1.34,y+2.04,z+Math.cos(a)*1.34],B=[x+Math.sin(b)*1.34,y+2.04,z+Math.cos(b)*1.34],
      C=[x,y+2.68,z],color=i%2?col:0xebe3c9;
    f.quad(A,B,C,C,color,CANVAS);f.quad(B,A,C,C,color,CANVAS);
    if(f.near)f.quad([A[0],y+1.94,A[2]],[B[0],y+1.94,B[2]],B,A,color,CANVAS);
  }
  if(!f.near)return;
  f.rod([x,y+.72,z],[x,y+.76,z],.54,0xc2ae8a,WALL,12);
  f.rod([x+.18,y+.76,z],[x+.18,y+.95,z],.047,0x91b9b9,METAL);
  f.rod([x+.19,y+.93,z],[x+.23,y+1.04,z],.007,0xcd6137,METAL,4);
  f.rod([x,y,z],[x,y+.08,z],.3,ink);
  for(let j=0;j<3;j++){
    const a=j*Math.PI*2/3+.72,c=f.at(x+.84*Math.sin(a),y,z+.84*Math.cos(a),a);
    if(cafe&&!f.b.api.sealed)f.b.api.cafeSeats?.push({x:c.x,y:c.y,z:c.z,heading:Math.atan2(-c.s,-c.c)});
    c.box(0,.42,0,.46,.048,.45,col);
    c.box(0,.61,.21,.46,.24,.04,col);
    for(const s of [-1,1]){
      c.rod([.245*s,0,-.22],[.197*s,.423,-.168],.021,ink,METAL,4);
      c.rod([.245*s,0,.2],[.197*s,.865,.2],.021,ink,METAL,4);
    }
  }
}

export function menuBoard(f,x,y,z){
  const a=f.at(x,y,z,-.39);
  for(const s of [-1,1]){
    for(const q of [-1,1])a.rod([s*.38,0,q*.317],[s*.38,1.295,q*.021],.043,0x926542,WALL,4);
    a.box(0,.18,s*.18,.85,.093,.067,0xb5855e);
  }
  a.box(0,.199,.16,.78,1.04,.075,0xbd8e69);
  a.sign('menu',0,.24,.21,.72,.97,white,false);
}
export function pergola(f,w,z,y){
  const b=f.at(0,y,z);
  b.box(0,0,0,w,.13,4.5,0xaf8765);
  b.box(0,.13,-1.46,w*.74,1.06,.93,0x5f6355);
  b.box(0,1.18,-1.46,w*.78,.16,1.21,chalk,METAL);
  for(const q of [-1,1]){
    for(const s of [-1,1])b.box(q*w*.485,.12,s*2,.14,2.97,.14,0x745841);
    b.box(0,3,q*2,w,.23,.18,0x795e49);
  }
  if(f.near){
    for(let j=0;j<=18;j++)b.box(w*(j/18-.5),3.22,0,.105,.128,4.74,0xab8e6c);
    for(let i=0;i<8;i++){
      const x=w*.87*((i+.5)/8-.5);
      b.rod([x,.119,.21],[x,.82,.21],.042,ink);
      b.rod([x,.82,.21],[x,.94,.21],.24,0x966444,WALL,8);
    }
  }
  for(let i=0;i<22;i++){
    const u=i/21,x=w*(u-.5),Y=2.98-Math.sin(u*Math.PI)*.51;
    b.box(x,Y,2.1,.093,.125,.09,0xffbc79,NEON);
    if(i>0)b.rod([x-w/21,2.98-Math.sin((i-1)*Math.PI/21)*.51,2.1],[x,Y,2.1],.018,ink,METAL,3);
  }
}


export function helipad(f,y,size){
  f.rod([0,y-.08,0],[0,y+.12,0],size*.49,0x575f60,WALL,24);
  for(let j=0;j<32;j++){
    const a=j*Math.PI/16,r=size*.394;
    const b=f.at(r*Math.sin(a),y+.136,r*Math.cos(a),a);
    b.deck(0,0,0,r*.2,.28,0xe9dbb2,ROOF);
    if(j%4===0)b.box(0,.021,size*.069,.17,.16,.17,0x38d7bd,NEON);
  }
  for(const s of [-1,1])f.deck(s*size*.117,y+.143,0,size*.054,size*.388,0xe1d8b2,ROOF);
  f.deck(0,y+.143,0,size*.231,size*.051,0xe1d8b2,ROOF);
}
export function solar(f,w,d,y){
  const n=Math.min(Math.floor(w/1.24),13);
  for(let j=0;j<2;j++){
    const a=f.at(0,y+.23,-d*.45+.91+j*1.83);
    for(let i=0;i<n;i++){
      const x=(i-n*.5)*1.18;
      a.quad([x,0,.86],[x+1.13,0,.86],[x+1.13,.38,-.86],[x,.38,-.86],0x344d67,METAL);
    }
    if(f.near)for(const s of [-1,1])a.box(0,-.21,s*.78,n*1.18,s===1?.24:.61,.05,silver,METAL);
  }
}
