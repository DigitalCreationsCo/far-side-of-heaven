import {WALL,METAL,PAVING,ROOF,MEMBRANE,GRAVEL,CLAD,NEON,GLASS,BLOCK,BLEED,SOFFIT,white,ink,chalk,silver,tar,round,sides} from './geometry.js';
import {hotels} from './graphics.js';
import {at,tints,lights,shades,plantRoom,pane,parapet,balcony,shopfront,retail,umbrella,menuBoard,pergola,solar} from './details.js';

function rooms(f,w,start,n,step,r,style,balconies,side=0,paint){
  const bays=Math.max(1,Math.round(w/(balconies?4.4:3.65))),bay=w/bays;
  const W=bay*(balconies?.75:.59),H=balconies?2.29:1.73;
  for(let j=0;j<n;j++){
    const base=start+j*step;
    if(!f.mid){
      f.wall(0,base+.76,.05,w-.33,1.87,ink,GLASS,bays,1);
      continue;
    }
    for(let i=0;i<bays;i++){
      const x=(i+.5)*bay-w/2,k=j*14+i+side*31;
      pane(f,x,base+(balconies?.18:.82),W,H,white,!balconies&&r(83+k)>.83,style===2&&r(k+31)>.6);
      if(f.near&&paint&&!balconies&&!f.b.api.game.materials?.runoff)f.wall(x,base+.04,.011,W+.11,.72,paint,BLEED,1,1);
      if(balconies){
        balcony(f,x,base,bay-.25,white,1.32,style===1);
        if(f.near&&r(k+11)>.64){
          f.box(x+.59,base+.17,.76,.47,.49,.49,0x9c5644);
          f.rod([x+.59,base+.6,.76],[x+.56,base+1.15,.79],.14,0x526434,WALL,6,.31);
          f.box(x-.68,base+.69,1.35,.71,.54,.04,at(tints,r(k+19)));
        }
      }
    }
  }
}

function porthole(f,x,y,r){
  f.rod([x,y,.008],[x,y,.166],r,white,METAL,18);
  f.rod([x,y,.16],[x,y,.182],r-.09,ink,METAL,18);
  f.rod([x,y,.18],[x,y,.201],r-.145,0x487381,METAL,18);
}

export function hotel(p,f){
  const {w,d,r,h,colour:paint}=p;
  const n=Math.max(2,Math.round((h-4.7)/3.21)),H=4.65+n*3.21;
  const R=p.brand%4===1?.35:1.25+r(8)*2.05,band=at(shades,r(9)),light=at(lights,r(6));
  const style=p.brand%4,x=style===1?-w*.26:style===2?w*.26:0;
  const name=hotels[p.brand%hotels.length], W=3.42;
  // Continuous curved slab edges wrap the eyebrow around both street corners.
  const loop=round(w,d,R,f.near?9:f.mid?5:2);
  f.prism(loop,-.07,H+.12,paint,WALL,0x8b8880);
  f.rect(0,0,0,w-.72,H,d-.72);f.surface(0,H+.05,0,w-1,d-1);
  const front=f.at(0,0,d/2),wing=front.at(x,0,0);
  for(let j=0;j<=n;j++){
    const y=4.16+j*3.21;
    const out=j===0?1.02:j===n?.69:style===3?.68:style===1?.19:.43;
    if(style===1&&j>0&&j<n)continue;
    if(f.mid||j===0||j===n){
      const e=round(w+2*out,d+2*out,R+out,f.near?8:3);
      f.prism(e,y,.205,white,WALL,white,true);
      if(f.mid){
        const edge=round(w+2*out+.024,d+2*out+.024,R+out+.012,f.near?8:3);
        f.prism(edge,y+.041,.052,j===n||style!==0?light:band,j===n||style!==0?NEON:METAL,null);
      }
    }
  }
  if(f.mid){
    f.prism(round(w+.2,d+.2,R+.1,6),H-.4,.55,white,WALL,white);
    f.prism(round(w+.24,d+.24,R+.12,6),H-.27,.082,band,METAL,null);
  }
  sides(f,w,d,(a,width,side)=>{
    const len=width-R*2-.66;
    if(side!==0){
      rooms(a,len,side===2?.3:4.65,side===2?n+1:n,3.21,r,0,false,side);
      if(side!==2)shopfront(a,len,3.48);
      if(f.near)a.rod([len/2,.06,.12],[len/2,H-.3,.12],.07,white);
      return;
    }
    for(const s of [-1,1]){
      const span=len/2-s*x-W/2;
      if(span<1.5)continue;
      const c=a.at(x+s*(W/2+span/2),0,0);
      rooms(c,span-.28,4.65,n,3.21,r,style,style===1||style===2&&s<0,s<0?1:3,paint);
      if(style===0||style===3){
        for(let k=1,count=Math.max(1,Math.round((span-.28)/3.65));k<count;k++){
          const dx=(k/count-.5)*(span-.28);
          if(style===0)c.box(dx,4.53,.058,.26,H-4.42,.22,white);
          if(style===3&&f.mid){
            for(let line=-1;line<=1;line++)c.box(dx+line*.135,4.47,.055,.057,H-4.33,.13,white);
          }
        }
      }
      shopfront(c.at(0,.29,0),span-.26,3.09,band,false);
      if(f.near){
        for(let k=0;k<3;k++)c.box(0,3.58+k*.165,.095,span,.069,.22,white,WALL,59);
        c.box(0,.29,.04,span,.25,.19,white);
      }
    }
  });
  // Central stepped stair tower and its blade sign.
  const top=H+1.79+r(22)*2.35;
  if(style===0||style===1){
    for(let step=0;step<3;step++){
      const len=11-step*2.38;
      wing.box(0,H+step*.59,-1.73,len,.69,3.81,step%2?paint:white);
      if(f.mid)wing.box(0,H+step*.59+.54,.19,len,.075,.092,light,NEON);
    }
  }
  wing.box(0,3.64,.19,W,top-3.64,.93,white);
  wing.box(0,3.94,.69,W-.71,top-3.56,.36,paint);
  if(f.mid)wing.wall(0,4.35,.884,1.74,top-4.33,0x7ba9ab,BLOCK);
  for(const s of [-1,1]){
    wing.box(s*1.41,4.05,.76,.18,top-4.4,.37,white);
    if(f.mid)wing.box(s*1.42,4.26,.958,.056,top-4.79,.045,light,NEON);
  }
  const bh=Math.min(top-4.7,name.length*1.52+1.31),by=top-bh+.54;
  const forward=style===0||style===1;
  const blade=wing.at(0,0,forward?1.41:1.94,forward?Math.PI/2:0);
  for(let j=0;j<3;j++)wing.box(0,by+.42+j*(bh-.92)/2,1,.18,.154,1.34,tar,METAL);
  blade.box(0,by,0,.59,bh,1.75,band,METAL);
  for(const s of [-1,1]){
    const face=blade.at(.31*s,by,0,s*Math.PI/2);
    if(f.mid){
      face.box(0,.13,.01,1.58,bh-.26,.049,ink,METAL,31);
      for(let k=0;k<name.length;k++){
        const pitch=(bh-.78)/name.length;
        face.sign(name[k],0,bh-.39-(k+1)*pitch,.055,1.16,pitch,light);
      }
      for(const side of [-1,1])face.box(.794*side,.16,.056,.06,bh-.32,.058,light,NEON);
    }
  }
  blade.box(0,by,.894,.097,bh,.047,light,NEON);
  if(style!==2){
    wing.rod([0,top,.66],[0,top+2.89,.66],.076,silver);
    wing.rod([0,top+2.7,.66],[0,top+3.12,.66],.103,light,NEON);
  }
  // Porte-cochère, terrazzo terrace and street cafe.
  const porch=Math.min(p.front-.35,5.48);
  front.box(0,-.03,porch/2,w-.42,.33,porch,0xd6c7b4,PAVING,31);
  front.surface(0,.3,porch/2,w-.42,porch,'terrace');
  front.box(0,.01,porch+.16,w-.43,.141,.34,0xcdbea6,PAVING,31);
  front.surface(0,.151,porch+.16,w-.43,.34,'terrace');
  shopfront(wing.at(0,.3,0),3.42,3.06,ink);
  const cap=wing.at(0,0,1.61);
  cap.prism(round(6.32,4.35,.92,6),3.18,.58,band,METAL,white,true);
  cap.sign(name,0,3.235,2.209,4.32,.465,0xffe3bd);
  const terraceSide=x>0?-1:1;
  if(f.near){
    menuBoard(wing,terraceSide*3.83,.3,4.72);
    for(const s of [-1,1]){
      wing.rod([s*2.55,.3,2.92],[s*2.55,.57,2.92],.231,0xb5976c,METAL,12);
      wing.rod([s*2.55,2.94,2.92],[s*2.55,3.18,2.92],.211,0xb5976c,METAL,12);
      wing.box(s*1.36,.3,.58,.52,.73,.56,0xbdad94);

    }
    for(let i=0;i<11;i++)wing.box((i-5)*.37,3.139,3.53,.101,.07,.11,0xffd599,SOFFIT);
  }
  for(const s of [-1,1])wing.plant(s*1.36,1.03,.58,'hedge');
  if(style===3||style===1){
    if(f.mid)pergola(f,Math.min(15,w*.55),d*.325,H+.18);
    f.lamp(0,H+2.53,d*.325,0xffb87f,17,8.3);
  }
  for(const s of [-1,1]){
    wing.rod([s*2.55,.3,2.92],[s*2.55,3.23,2.92],.152,white,WALL,10);
    wing.lamp(s*2.03,2.95,2.32,0xffc791,29,7);
    if(f.mid)wing.box(1.52*s,3.12,2.11,.37,.07,.19,0xffdda5,SOFFIT);
    wing.rect(s*2.55,.3,2.92,.3,2.85,.3,'column');
    if(f.mid){
      wing.box(0,3.457+s*.27,3.804,4.53,.026,.046,light,NEON);
      porthole(front,s*(w/2-R-.27),3.54,.34);
    }
    const span=w/2-s*x-4;
    const count=Math.floor(span/3.14);
    for(let i=0;i<count;i++){
      const X=x+s*(4.1+(i+.5)*span/count);
      const Z=porch*(.52+.13*r(i+93));
      if(f.mid)umbrella(front,X,.3,Z,style===1?0xe9d3ae:band,true);
      front.rect(X,.3,Z,.94,.8,.94,'cafe');
      if(i%2===0)front.lamp(X,2.1,Z,0xffc686,5.5,4.2);
    }
    front.plant(s*(w*.5-.87),.3,.83,'hedge');
    wing.lamp(1.58*s,5.9,1.37,light,7.7,5.5);
    for(let level=0;level<n;level++){
      if(style!==0||level===n-1)front.lamp(s*w*.29,4.65+(level+.73)*3.21,1.72,light,5.3,5.9);
    }
  }
  f.deck(0,H+.16,0,w-2.2,d-2.2,at([0xc3bdb0,0x898886,0xbfb6a2],r(52)),r(43)>.6?MEMBRANE:GRAVEL);
  plantRoom(f,w,d,H+.16,r,style===3||style===1);
  if(f.mid&&style===1){
    for(const s of [-1,1])front.box(s*(w/2-R-.3),4.43,.25,.55,H-3.4,.58,white);
  }
  if(f.plan)p.actual=top;
}

export function block(p,f){
  const {w,d,r,zone,colour:paint,h}=p;
  const shop=zone==='shop',apartment=zone==='apartment',store=shop||!apartment||r(79)>.66;
  const row=p.lot.use==='shopfront';
  const start=store?4.24:.22,n=Math.max(0,row?Math.round((h-start-.53)/3.19):Math.floor((h-start)/3.19)),H=start+n*3.19+.55;
  f.box(0,-.06,0,w,H+.06,d,paint,WALL,15);
  f.deck(0,H,0,w,d,at([0xbeb8aa,0x808081,0xc7c4b6,0xafa594],r(53)),r(52)<.47?GRAVEL:MEMBRANE);
  f.rect(0,0,0,w,H,d);f.surface(0,H,0,w,d);
  parapet(f,w,d,H,paint);
  const color=at(shades,r(12)),style=Math.floor(r(21)*3);
  const gallery=apartment&&n>1&&d>17&&w>9.62;
  sides(f,w,d,(a,width,side)=>{
    if(row&&((side===1&&p.lot.setbacks.right<.1)||(side===3&&p.lot.setbacks.left<.1)))return;
    if(side===0&&store){
      const bays=Math.max(1,Math.round(w/(shop?8.81:11.85)));
      for(let i=0;i<bays;i++)retail(a.at(w*((i+.5)/bays-.5),0,0),w/bays,r,i);
    }else if(store){
      if(shop&&side!==2&&r(58+side)>.21){
        a.sign('mural'+Math.floor(6*r(63+side)),0,.12,.031,width-.39,3.96,white,false);
      }else if(!shop)shopfront(a,width-1.7,3.29);
      else if(f.mid&&!row)a.wall(0,.04,.04,Math.min(4,width*.62),3.08,silver,CLAD);
    }
    rooms(a,width-.97,start,n,3.19,r,style,!shop&&(side===0||side===2&&!gallery)&&r(40)>.25,side,paint);
    if(f.mid){
      a.box(0,H-.31,0,width+.31,.24,.44,color,WALL,59);
      a.box(0,H-.08,0,width+.53,.13,.59,white,WALL,59);
      if(!shop&&store)a.box(0,4.15,0,width+.26,.21,.75,white,WALL,59);
      if(f.near){
        a.rod([width/2-.13,.05,.15],[width/2-.13,H,.15],.061,white,METAL,6);
        a.box(0,0,.024,width,.17,.074,tar,WALL,27);
      }
    }
  });
  if(apartment&&!store){
    const lobby=f.at(0,0,d/2+.27);
    lobby.box(0,.033,-.14,3.7,2.83,.32,paint);
    shopfront(lobby,3.1,2.55);
    lobby.box(0,2.67,.49,3.87,.24,1.84,white);
    lobby.lamp(0,2.38,1.01,0xffbf79,14,5);
  }
  if(gallery){
    const walk=f.at(0,0,-d/2,Math.PI);
    for(let level=store?0:1;level<n;level++){
      const y=level*3.19+start-.027,climb=level===(store?0:1)?y:3.19;
      walk.box(0,y-.135,.82,w,.135,1.74,white);
      walk.surface(0,y,.82,w,1.74,'gallery');
      const side=level%2?-1:1;
      if(f.mid){
        const opening=-3.21*side;
        for(const s of [-1,1]){
          const len=w/2-opening*s-.78,edge=opening+s*.78;
          walk.box(edge+s*len/2,y+1.03,1.6,len,.07,.07,ink,METAL);
          const posts=Math.ceil(len/2.24);
          for(let i=0;i<=posts;i++)walk.box(edge+s*len*i/posts,y,1.6,.066,1.05,.067,ink,METAL,15);
        }
        const bays=Math.round((w-.97)/3.65);
        for(let i=1;i<bays;i+=2){
          const x=(i/bays-.5)*(w-.97);
          walk.wall(x,y,.129,1.18,2.29,white);
          walk.wall(x,y,.138,1.01,2.19,color,METAL);
          if(f.near){
            walk.box(x+.37,y+.91,.167,.15,.045,.053,silver,METAL,31);
            walk.wall(x,y+1.56,.152,.67,.41,ink,GLASS,1,1);
          }
        }
      }
      const step=walk.at(0,y-climb,2.51,side>0?Math.PI/2:-Math.PI/2);
      step.surface(0,0,0,1.46,5.04,'steps',climb);
      if(f.mid){
        const treads=Math.ceil(climb/.183),run=5.04/treads;
        for(let j=0;j<treads;j++)step.box(0,j*climb/treads,2.52-(j+.5)*run,1.46,climb/treads,run+.01,chalk,WALL,27);
        for(const s of [-1,1]){
          step.rod([s*.59,-.083,2.51],[s*.59,climb-.083,-2.51],.167,tar,METAL,4);
          step.rod([s*.7,.94,2.52],[s*.7,climb+.94,-2.52],.045,ink);
          for(let j=0;j<5;j++)step.box(s*.7,j*climb/4,2.51-j*1.25,.054,1.02,.05,ink,METAL);
        }
        step.box(0,climb-.14,-3.21,1.71,.14,1.4,white);
        // Landing supports are continuous from grade, never through a flight.
        if(level===(store?0:1)){
          for(const s of [-1,1]){
            const top=(n-1)*3.19+start-.027;
            const h=top-(s===((n-1)%2?1:-1)?0:3.19);
            if(h>=y-.01)walk.box(3.78*s,0,3.22,.153,h,.153,ink,METAL,15);
          }
        }
        step.box(-side*.804,climb+.99,-3.21,.067,.069,1.4,ink,METAL);
        step.box(-side*.804,climb,-3.88,.073,1,.073,ink,METAL);
      }
      step.surface(0,climb,-3.21,1.71,1.4,'gallery');
    }
  }
  const terrace=!shop&&r(71)>.6;
  plantRoom(f,w,d,H,r,terrace);
  if(f.mid&&r(66)>.68&&d>36)solar(f,w*.56,d,H);
  if(f.mid&&terrace)pergola(f,Math.min(13,w*.65),d*.31,H+.05);
  if(f.plan&&p.front>3){
    f.plant(-w*.41,0,d/2+p.front*.56,'street_palm');
    if(w>19)f.plant(w*.4,0,d/2+p.front*.56,'street_palm');
  }
  if(f.plan)p.actual=H;
}


