import {CERAMIC,STRIP,BRONZE,SMART,ink,RAIL} from './geometry.js';

export const pearl=0xd6dbd4,bone=0xbabdb0,onyx=0x192c35,brass=0xb18054,ice=0xabeee8,sun=0xffba6b;
export const tau=2*Math.PI;
export function part(f,name,x,y,z,w,h,d,col,kind=CERAMIC){
  f.mould(name,x,y+h*.5,z,w,h,d,col,kind);
}
const shaped=(v,n)=>Math.sign(v)*Math.pow(Math.abs(v),n);
// A station is [elevation,half-width,half-depth,centre X,Z,twist,exponent].
// Keep one topological seam and one absolute storey coordinate through every
// change of slope so the mullions and interior schedule follow the shell.
export function skin(f,rings,n,col,kind,{rib=0,ribCol=pearl,step=4,edge=1,cap=true}={}){
  let prev,total;
  for(let j=0;j<rings.length;j++){
    const [y,w,d=w,x=0,z=0,theta=0,exp=1]=rings[j];
    const c=Math.cos(theta),s=Math.sin(theta),row=[];
    for(let i=0;i<n;i++){
      const t=(i/n-.125)*tau,u=w*shaped(Math.sin(t),exp),v=d*shaped(Math.cos(t),exp);
      row.push([x+u*c+v*s,y,z+v*c-u*s]);
    }
    if(!j)total=Math.round((w+d)*Math.PI*.38/4)*4/.38;
    if(prev){
      for(let i=0;i<n;i++){
        const k=(i+1)%n,a=prev[i],b=prev[k],c=row[k],e=row[i];
        const h=Math.hypot(a[0]-e[0],a[1]-e[1],a[2]-e[2]);
        f.quad(a,b,c,e,col,kind,total/n,h,total*i/n,a[1]);
        if(rib&&i%step===0)f.beam(a,e,rib,rib*edge,ribCol,CERAMIC);
        if(j===rings.length-1&&cap)f.quad(e,c,[x,y,z],[x,y,z],col,kind,total/n,w);
      }
    }
    prev=row;
  }
}
// Angle starts at the south-facing plaza. All coordinates are world metres.
export function garden(f,p,x,y,z,w,d=1.2){
  const a=f.at(x,y,z);
  a.box(0,-.73,0,w+.36,.69,d+.31,bone,CERAMIC);
  a.box(0,-.09,0,w,.105,d,0x3f4a32,SMART);
  if(a.mid){
    a.box(0,-.61,d*.5+.172,w*.87,.047,.046,brass,BRONZE);
    a.box(0,-.75,0,w+.13,.062,d+.16,ink,BRONZE);
  }
  if(a.plan)a.b.api.skyGardens.push({x:a.x,y:a.y,z:a.z,nx:a.s,nz:a.c,width:w,depth:d,lotId:p.lot.id});
}
export function bench(f,x,y,z,w=2.2){
  f.box(x,y+.38,z,w,.113,.54,0xa16c48,BRONZE);
  f.box(x,y+.49,z-.244,w,.38,.095,0x9b7356,BRONZE);
  for(const i of [-1,1])f.box(x+i*w*.36,y,z,.113,.4,.46,bone,CERAMIC);
}
export function padSupport(p,f){
  const city=f.b.api.game.city,pad=city.pads?.[p.lot.padId];
  if(!pad||pad.kind!=='tower')return;
  const r=pad.radius,y=pad.y-f.y;
  const z=Math.max(p.d*.54,Math.max(p.w,p.d)*.48)+r*.8;
  const a=f.at(0,y,z);
  const position=a.point(0,0,0);
  if(a.plan)city.attachPad?.(pad.id,{position,heading:f.angle});
  part(a,'dish',0,-1.44,0,r*2.04,1.27,r*2.04,onyx,SMART);
  part(a,'dish',0,-.69,0,r*2.06,.19,r*2.06,ice,STRIP);
  a.box(0,-1.77,-z/2,9,1.66,z,bone,CERAMIC);
  for(const i of [-1,1]){
    a.beam([i*2,-15,-z*.68],[i*4,-1.18,1],1.78,1.25,pearl,CERAMIC);
    if(f.mid){
      a.box(i*3.9,0,-z*.58,.148,1.1,z*.55,brass,BRONZE);
      a.box(i*3.9,1.1,-z*.58,.21,.056,z*.55,ice,STRIP);
    }
  }
  a.surface(0,0,-z/2,8.92,z,'roof');
}
export function bridge(f,span,w=6.8,publicWay=true){
  const h=publicWay?4.58:3.22;
  const b=f.at(0,0,span*.5);
  b.box(0,-1.1,0,w,1.08,span,pearl,CERAMIC);
  b.surface(0,0,0,w,span);
  b.rect(0,-1.04,0,w,1.02,span);
  b.box(0,h,0,w+.22,.61,span,bone,CERAMIC);
  b.box(0,-1.64,0,w*.73,.56,span,onyx,SMART);
  const steps=Math.max(2,Math.ceil(span/(publicWay?9:6.5))),len=span/steps;
  for(const s of [-1,1]){
    const a=b.at(s*w*.5,0,0,s*Math.PI*.5);
    a.box(0,-.64,.067,span,.12,.12,ice,STRIP);
    a.box(0,h+.043,.195,span,.197,.15,ink,BRONZE);
    if(f.mid){
      a.wall(0,0,0,span,h,0x8fcad1,RAIL);
      a.wall(0,.01,-.06,span,.72,0x425968,SMART);
      a.box(0,1.22,-.15,span,.053,.085,brass,BRONZE);
      a.box(0,h-.17,-.7,span,.075,.15,sun,STRIP);
    }
    for(let j=0;j<steps;j++){
      const x=-span*.5+j*len;
      a.beam([x,j%2?0:h,.17],[x+len,j%2?h:0,.17],.39,.4,pearl,CERAMIC);
      if(!f.mid)continue;
      for(let k=0;k<3;k++)a.box(x+len*k/3,0,0,.108,h,.156,onyx,BRONZE);
      if(j%2===1&&publicWay&&f.near)bench(a,x+len*.44,0,-1.1);
    }
  }
  if(publicWay&&span>87){
    const kiosk=b.at(0,0,len*.47);
    const station={lot:{id:f.b.walkOrigin}};
    const size=11.84;
    part(kiosk,'pod',0,-1.57,0,w+5,1.48,size+3.05,bone);
    part(kiosk,'pod',0,h+.28,0,w+2.19,.84,size+1.88,pearl);
    for(const s of [-1,1]){
      const lip=kiosk.at(s*w*.5,0,0,s*Math.PI*.5);
      garden(lip,station,0,.62,1.16,size*.8,1.63);
      lip.box(0,-1.31,2.33,size*.76,.073,.082,ice,STRIP);
      if(f.mid){
        lip.box(0,3.06,.44,size*.76,1.03,.3,onyx,SMART);
        lip.sign('sigil',-3.01,3.18,.618,.71,.71,ice);
        lip.sign(f.y===112?'LIFT  +112':'MERIDIAN',0,3.18,.613,4.84,.73,ice);
        for(const j of [-1,1]){
          lip.beam([j*5.06,-.88,1.17],[j*5.49,4.97,.42],.49,.56,bone,CERAMIC);
          lip.box(j*5.1,1.8,.96,.082,1.36,.1,sun,STRIP);
        }
      }
    }
  }
  if(!f.mid)return;
  b.box(0,-.05,0,w-.19,.071,span,0x806b59,BRONZE);
  for(let j=1;j<steps;j++){
    const z=-span*.5+j*len;
    b.box(0,h-.27,z,w,.37,.45,onyx,SMART);
    b.box(0,h-.31,z,w*.66,.068,.32,sun,STRIP);
    if(f.near&&publicWay){
      b.box(0,.023,z,w*.55,.013,.056,pearl,CERAMIC);
      for(const s of [-1,1]){
        b.box(s*1.16,.029,z-len*.5,.092,.013,len-.087,brass,BRONZE);
        b.box(s*1.16,.038,z-len*.32,.034,.014,len*.21,ice,STRIP);
      }
      for(const s of [-1,1])b.box(s*(w*.5-.15),-.8,z,.48,h+1.5,.5,pearl,CERAMIC);
    }
  }
}
