import {slip,marina,fenders} from './marina.js';
import {Frame,GLASS,RAIL,FIELD,HOLO,CERAMIC,SMART,STONE,BRONZE,STRIP,ION,COMPUTE,ink} from './geometry.js';
import {part,pearl,bone,brass,ice,sun,tau,onyx,garden,bench} from './forms.js';

// Restoration skiff. Three covered field rotors, an inspection lamp, two
// contact booms and a ceramic deposition head share a single GPU trajectory.
function restorer(a,seed){
  a.b.action=[2,a.c*.67,-a.s*.67,seed%71];
  part(a,'bud',0,-.21,0,1.27,.56,.81,pearl);
  a.box(0,-.099,.372,.71,.199,.149,ink,COMPUTE);
  a.box(0,-.026,.457,.42,.056,.045,ice,ION);
  for(const s of [-1,1]){
    part(a,'dish',s*.74,.016,-.03,.62,.17,.62,onyx,BRONZE);
    part(a,'dish',s*.74,-.018,-.03,.51,.065,.51,ice,ION);
    part(a,'dish',s*.74,-.035,-.03,.35,.087,.35,ink,BRONZE);
    a.beam([s*.4,.093,.01],[s*.772,.04,0],.14,.14,bone,CERAMIC);
    a.beam([s*.28,-.11,0],[s*.51,-.62,-.32],.071,.087,brass,BRONZE);
    a.beam([s*.51,-.62,-.32],[s*.14,-.57,-.84],.078,.078,pearl,CERAMIC);
  }
  a.box(0,-.63,-.88,.37,.17,.24,ice,ION);
  a.b.action=null;
}
export function preserve(p,f){
  if(!f.mid)return;
  const {w,d,h,r}=p,n=Math.max(2,Math.round((h-4.7)/3.21));
  const a=f.at(0,0,d/2),H=n*3.21;
  const side=p.brand%4===2?-1:1;
  const stamp=a.at(side*w*.27,.315,Math.min(5.01,p.front-.95));
  stamp.box(0,0,0,1.1,.129,.64,onyx,SMART);
  stamp.box(0,.12,0,.22,.69,.32,brass,BRONZE);
  stamp.box(0,.81,0,1.14,.084,.336,ice,STRIP);
  stamp.wall(0,.91,0,1.63,.95,0x47a8bd,HOLO);
  stamp.sign('sigil',0,1.46,.021,.32,.32,ice);
  stamp.sign('ARCHIVE 1928',0,1.06,.024,1.47,.31,ice);
  for(const s of [-1,1])stamp.wall(s*.714,.91,-.04,.023,.95,ice,HOLO);
  if(r(313)<.43&&p.lot.id!==137)return;
  // The film hugs only one wing, leaving both the lettering and entrance free.
  const span=Math.min(10.7,w*.318),g=a.at(side*w*.279,4.62,1.34);
  g.wall(0,0,0,span,H,0x58cce9,FIELD);
  for(const s of [-1,1]){
    g.box(s*span*.5,0,0,.084,H,.084,onyx,BRONZE);
    g.box(s*span*.5,0,.048,.038,H,.046,ice,STRIP);
    for(let i=0;i<=n;i++){
      g.box(s*span*.5,i*3.21,-.58,.112,.09,1.28,brass,BRONZE);
      g.box(s*span*.5,i*3.21,0,.183,.185,.21,ice,ION);
    }
  }
  for(let j=0;j<=n;j++){
    const x=(j%2?1:-1)*span*.332,y=j*3.21-.46;
    if(r(j+587)>.63)continue;
    g.box(x,y,-.629,1.78,.191,1.42,0xebe5cb,CERAMIC);
    g.box(x,y+.036,.111,1.53,.031,.082,brass,BRONZE);
  }
  if(!f.near)return;
  const q=g.at(0,Math.floor(n*.45)*3.21,1.14);
  for(let j=0;j<4;j++){
    const b=q.at(0,0,.22*j);
    b.box(0,0,0,span*.73,.035,.038,ice,STRIP);
  }
  for(let i=0;i<6;i++){
    const t=q.at((i-2.5)*span*.145,0,0);
    t.box(0,0,.3,.034,.046,1.26,ice,STRIP);
    if(i===0||i===5)t.beam([0,0,.6],[0,1.35,-1.12],.039,.043,ice,STRIP);
  }
  restorer(q.at(-span*.139,1.76,-.13),p.lot.seed);
  restorer(q.at(span*.206,3.66,-.17),p.lot.seed+17);
}

export function extra(api,list){
  for(const q of api.game.city.platforms??[])list.push({lot:{id:-100-q.id,platform:q},zone:'platform',
    x:q.x,z:q.z,width:q.radius*2,depth:q.radius*2,baseY:q.y,rotY:0,w:q.radius*2,d:q.radius*2,h:34});
  // Nature owns the site's stonework, colliders and vine placement.
  api.ruins?.push({x:-1603,y:0,z:1015,heading:.26});
}
// The displacement hull rides on a short travel isolator. Its sprung
// upper deck and the city's physical landing datum remain level under load.
function displacement(a,p,r,id,berth){
  const h=p.baseY,b=a.b;
  b.action=[6,0,0,id*2.64];
  part(a,'keel',0,-h-4.5,0,r*2,h+2.9,r*2,0x94a59c,35);
  part(a,'dish',0,-2.61,0,r*1.928,.46,r*1.928,0x97704b,BRONZE);
  part(a,'dish',0,-1.94,0,r*1.96,.39,r*1.96,0x34434a,SMART);
  const n=24,span=r*.259;
  for(let i=0;i<n;i++){
    const f=a.at(0,0,0,tau*(i+.5)/n);
    // Moisture-stained lap joint, recessed maintenance port and shear rail.
    f.box(0,-2.36,r*.955,span*.872,.31,.33,onyx,BRONZE);
    if(i%2===0)f.box(0,-2.24,r*.966,span*.718,.114,.174,ice,STRIP);
    if(i===berth.side)continue;
    if(i%4===3&&f.mid)fenders(f,p,r,i,span);
    const point=(q,k,x=0)=>[x,-h-4.5+(h+2.9)*(q+.5),r*k+.113];
    if(i%4===0){
      const u=f.at(0,0,r*.88);
      const y=-h*.51;
      part(u,'dish',0,y,0,span*1.33,1.12,r*.229,onyx,BRONZE);
      part(u,'dish',0,y-.38,0,span*1.29,.46,r*.212,0x6bf4ee,ION);
      part(u,'dish',0,y-.56,0,span*.89,.33,r*.143,onyx,COMPUTE);
      for(const s of [-1,1]){
        u.beam([span*.429*s,y+.49,-.65],[span*.422*s,-2.61,r*.061],.58,.89,pearl,CERAMIC);
        u.beam([span*.424*s,y+.54,.01],[span*.422*s,-2.57,r*.078],.084,.149,ice,STRIP);
      }
      // Cast light onto the actual bay surface and its ripples.
      u.lamp(0,-h+1.49,r*.032,0x24ece5,332,10.8);
      if(f.mid)for(let j=-3;j<=3;j++)u.box(j*span*.12,y-.672,0,.136,.13,r*.116,ice,STRIP);
    }else{
      if(i%4===2){
        // Six cable pairs restrain the slowly heaving platform. The line
        // sags into a float with a submerged leg leading to a seabed anchor.
        const end=r+11.21;
        part(f,'dish',0,-h-.54,end,1.75,1.43,1.75,0xa36f46,BRONZE);
        part(f,'dish',0,-h+.66,end,1.81,.143,1.81,sun,STRIP);
        f.box(0,-h+.88,end,.45,.72,.52,brass,BRONZE);
        for(const side of [-1,1]){
          const curve=t=>[side*(1-t)*1.03,-2.43-(h-3.61)*t-h*.37*t*(1-t),r*.924+(end-r*.924)*t];
          for(let j=0;j<5;j++)f.beam(curve(j/5),curve((j+1)/5),.115,.13,onyx,BRONZE);
        }
        f.beam([0,-h,end],[0,-h-8,end+3.1],.169,.16,onyx,BRONZE);
      }
      if(f.mid){
        // Snap the bronze strakes to the actual mould, including the
        // curvature between the chord and the centre of each plate.
        for(const s of [-1,1]){
          const x=s*.389*span;
          const toe=point(.072,.746,x*.732),knee=point(.216,.831,x),cap=point(.449,.965,x);
          f.beam(toe,knee,.26,.319,0x705440,BRONZE);
          f.beam(knee,cap,.26,.319,0x705440,BRONZE);
        }
        for(let k=-2;k<=2;k++){
          const x=span*.108*k;
          f.beam(point(.216,.835,x),point(.295,.879,x),span*.086,.294,0x24343a,COMPUTE);
          f.beam(point(.253,.86,x),point(.268,.868,x),span*.054,.157,k%2?ice:sun,STRIP);
        }
      }
    }
  }
  b.action=null;
}

function littoral(a,p,w,d,levels,key){
  const theme=key%5,side=key%2?-1:1;
  const trim=[0xe3cfad,0x91aaa2,0xd09a71,pearl,0xc7bbae][theme];
  const glass=[0x395962,0x477a7b,0x416268,0x466479,0x638577][theme];
  const step=4.14,die=theme===1||theme===4?'bud':'pod';
  a.b.address=(key+13)%32;a.b.roomUse=0;
  a.lamp(0,2.93,d*.457,0xffba74,41,8.5);
  let roof;
  for(let j=0;j<levels;j++){
    const t=j/levels,slip=theme===2?.16*t:theme===1?Math.sin(j*1.51)*.088:.047*t;
    const w0=w*(1-t*(theme===2?.41:.185)),d0=d*(1-t*(theme===0?.49:.279));
    const angle=theme===4?.28*t:theme===1?-.16*t:.024*t;
    const b=a.at(side*w*slip,step*j,-t*d*.142,angle*side);
    const g=b.at(0,0,d0*.46);
    part(b,die,0,0,0,w0+.57,.53,d0+1.87,trim,STONE);
    part(b,'pod',0,.458,-.49,w0*.85,step-.45,d0*.788,glass,54+(key+j)%8);
    b.rect(0,.43,-.49,w0*.8,step-.39,d0*.742);
    g.surface(0,.53,-.19,w0*.73,2.18,'terrace');
    // Alternate the side of the loggia containing a louvred sun room.
    const e=(j%3===2?-1:1)*side,v=g.at(e*w0*.239,0,-d0*.071-.36);
    const n=b.mid?6:3;
    for(let k=0;k<n;k++){
      const fin=v.at((k/(n-1)-.5)*w0*.246,0,-.11,.48*e);
      fin.box(0,.49,0,b.mid?.164:.37,3.68,.99,theme===0?bone:0xb28351,BRONZE);
    }
    b.box(-e*w0*.37,.42,-d0*.066,w0*.124,3.91,d0*.723,trim,STONE);
    if(j%2===0||levels<3){
      garden(g,p,-e*w0*.175,1.23,.26,w0*.414,1.42);
      for(let k=-1;k<=1;k++){
        const x=w0*(k*.129-e*.175);
        part(g,'canopy',x,.87,.397,w0*.205,1.43+.46*Math.sin(k*32+key),1.97,k?0x527944:0x758f47,STONE);
        if(b.mid)part(g,'canopy',x,.046,1.11,w0*.084,1.31,1.02,0x436a3b,STONE);
      }
    }
    g.box(0,.21,d0*.04+.926,w0*.669,.065,.094,brass,BRONZE);
    if(b.mid){
      g.wall(0,.53,d0*.04+.91,w0*.689,.92,0x93bcb2,RAIL);
      g.box(0,1.45,d0*.04+.917,w0*.69,.061,.083,brass,BRONZE);
      // Recessed light troughs, a divided transom and private screens.
      g.box(0,3.952,.06,w0*.58,.114,.29,j%3?sun:ice,STRIP);
      const bay=g.at(-e*w0*.166,0,-d0*.066-.4);
      bay.wall(0,.56,0,w0*.378,3.41,0x718987,GLASS,Math.max(2,Math.round(w0*.128)),1);
      for(let k=-2;k<=2;k++)bay.box(w0*.094*k,.55,.04,.112,3.55,.18,brass,BRONZE);
      bay.box(0,3.605,.13,w0*.38,.098,.27,pearl,CERAMIC);
      const end=b.at(-e*w0*.432,0,-d0*.064,-e*Math.PI*.5);
      end.wall(0,.89,.038,d0*.472,2.67,0x789ca3,GLASS,3,1);
      end.box(0,.794,.23,d0*.49,.156,.65,trim,STONE);
      end.box(0,3.46,.235,d0*.49,.185,.65,pearl,CERAMIC);
      end.box(0,3.35,.332,d0*.456,.096,.13,sun,STRIP);
      for(let k=-1;k<=1;k++)end.box(k*d0*.121,.92,.061,.133,2.46,.211,brass,BRONZE);
      for(const s of [-1,1]){
        b.box(s*w0*.393,.49,d0*.308,.27,3.82,.47,trim,CERAMIC);
        b.box(s*w0*.39,.51,-d0*.317,.23,3.81,.32,brass,BRONZE);
      }
      if(b.near&&j%2===1)bench(g,-e*w0*.218,.551,-.08);
    }
    roof=b.at(0,step,0);
    if(j===levels-1){
      part(roof,die,0,-.12,0,w0+.67,.67,d0+1.75,trim,STONE);
      roof.surface(0,.55,0,w0*.81,d0*.88);
      garden(roof,p,0,1.23,d0*.338,w0*.67,1.43);
      part(roof,'canopy',w0*.22,.88,d0*.369,w0*.37,1.86,1.96,0x548142,STONE);
      if(theme===3||theme===4){
        part(roof,'pod',w0*.084,.49,-d0*.13,w0*.54,2.73,d0*.49,glass,54+key%8);
        part(roof,'bud',w0*.1,3.05,-d0*.083,w0*.81,.76,d0*.737,trim,CERAMIC);
      }else{
        for(const s of [-1,1])roof.box(s*w0*.31,.47,0,.214,2.71,.33,brass,BRONZE);
        const top=roof.at(0,3,0,-.09);
        for(let k=-3;k<=3;k++)top.box(k*w0*.11,0,-.62,w0*.082,.21,d0*.672,0xb88656,BRONZE);
      }
    }
  }
}

export function floating(p,b){
  b.compact=true;
  const a=new Frame(b,p.x,p.baseY,p.z,0),{radius:r,id}=p.lot.platform;
  const dia=2*r,mega=b.mega;b.mega=true;
  part(a,'dish',0,-1.31,0,dia,1.31,dia,0xb2b1a5,STONE);
  part(a,'dish',0,-2.07,0,dia*.947,.94,dia*.947,0x35474b,SMART);
  part(a,'dish',0,-1.47,0,dia*.987,.27,dia*.987,0xb98a62,BRONZE);
  const berth=slip(id,r,p.baseY);
  displacement(a,p,r,id,berth);
  marina(a,p,r,id,berth);
  const n=24,outer=r*Math.cos(Math.PI/n),half=r*Math.sin(Math.PI/n);
  for(let i=0;i<n;i++){
    const f=a.at(0,0,0,(i+.5)*tau/n);
    if(f.plan){
      const A=f.point(0,0,0),B=f.point(-half,0,outer),C=f.point(half,0,outer);
      (b.api.surfaces.platform??=[]).push(...A,...B,...C);
    }
    const bay=berth.x-.91;
    const pairs=i===berth.side?[[-half,bay-1.08],[bay+1.08,half]]:[[-half,half]];
    for(const [left,right] of pairs){
      const length=right-left-.045;
      if(length<.21)continue;
      const side=f.at((left+right)*.5,0,outer-.92);
      side.box(0,.03,0,length,.243,.36,pearl,CERAMIC);
      side.box(0,1.151,0,length,.113,.117,brass,BRONZE);
      if(f.mid){
        side.wall(0,.262,0,length,.882,0x9ac6be,RAIL);
        side.box(0,.531,0,length,.054,.061,0x67797c,BRONZE);
        const rails=Math.ceil(length/2.14);
        for(let k=0;k<=rails;k++)side.box(length*(k/rails-.5),.098,0,.086,1.067,.086,ink,BRONZE);
      }
    }
    f.box(0,-1.616,outer-.34,half*1.84,.091,.23,i%3===1?sun:ice,STRIP);
  }
  b.mega=mega;
  const wings=r<36?5:6+id%2,heading=id*1.26+.17;
  for(let i=0;i<wings;i++){
    const key=i*3+id*11,a0=a.at(0,0,0,tau*i/wings+heading);
    const radius=.659*r,depth=Math.min(.393*r,(radius-12.65)*1.76);
    const w=radius*Math.sin(Math.PI/wings)*1.51;
    const court=a0.at(0,0,radius);
    if((i+id)%4===3){
      garden(court,p,0,.74,depth*.192,w*.84,depth*.44);
      for(let k=-2;k<=2;k++){
        const tree=court.at(w*.144*k,0,depth*.19+.79*Math.cos(k*4+id));
        part(tree,'canopy',0,.45,0,4.41,2+.61*Math.sin(k*5+i),3.79,k%2?0x648341:0x377455,STONE);
      }
      court.lamp(0,1.32,0,0xffd497,68,10);
      if(a.mid){
        bench(court,0,.019,-2.46);
        for(const s of [-1,1]){
          const p=court.at(w*.426*s,0,1.62);
          p.box(0,0,0,.217,3.39,.22,brass,BRONZE);
          p.box(0,3.24,0,.181,.146,1.51,sun,ION);
          p.box(0,3.38,0,.38,.12,1.61,pearl,CERAMIC);
        }
      }
      continue;
    }
    const levels=2+((i*7+id*17)%4);
    littoral(court,p,w,depth,levels,key);
  }
}

