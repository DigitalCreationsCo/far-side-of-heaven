import {PI,clamp,mix,paint,trim,black,chrome,glass,rubber,steel,brake,red,surface} from './geometry.js';
const frit=surface(0x10171b,.185,.32),metal=surface(0xc2c7cd,.23,.73);
const glazing=[-2,-3,-4,-5].map(lamp=>({...glass,lamp}));
const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
export function greenhouse(b,g,s,shape){
  const {w,l,height:H,hip,front,rear,cabin:[tail,back,top,cowl],van,bus,truck,suv,coupe,door,seatZ,
    sport,gt,inset,type}=s;
  const {side,deckPt,wide,x0,rearGap,hinge}=shape;
  const square=van||bus,utility=truck||suv||square,hatch=type==='compact'||suv;
  const crown=bus ? .035:square||truck ? .045:gt ? .051:sport ? .079:.066;
  const roof=(u,z)=>{
    const t=2*(z-back)/(top-back)-1,a=Math.abs(u);
    return [u*(w-inset-(utility ? .016:.031)*t*t),
      H-crown*(.44*a*a+.56*a**11)-(utility ? .018:gt ? .039:.052)*t*t,z];
  };
  const baseWidth=bus ? .966:square ? .954:truck ? .94:.927;
  const sill=(k,z)=>deckPt(k*baseWidth,z);
  function pane(k,u,v,out=0){
    const a=sill(k,mix(tail,cowl,u)),d=roof(k,mix(back,top,u));
    const bow=(square ? .011:.019)*Math.sin(PI*v);
    return [mix(a[0],d[0],v)+k*(bow+out),mix(a[1],d[1],v),mix(a[2],d[2],v)];
  }
  Object.assign(shape,{pane,roof,sill,baseWidth});
  b.grid(b.high?28:10,b.high?14:5,paint,(u,v)=>roof(2*u-1,mix(back,top,v)),true);
  for(const k of [-1,1]){
    const wind=k>0,end=wind?top:back,base=wind?cowl:tail;
    const shield=(u,v,out=0)=>{
      const t=u*2-1,p=deckPt(baseWidth*t,base),q=roof(t,end);
      const perimeter=Math.sin(v*PI);
      return [mix(p[0],q[0],v)+t*(square ? .011:.019)*perimeter,
        mix(p[1],q[1],v)+.031*(1-t*t)*perimeter+out*.48,
        mix(p[2],q[2],v)+k*((square ? .034:.046)*(1-t*t)*perimeter+out)];
    };
    if(!wind&&square){
      b.grid(18,8,paint,(u,v)=>shield(u,v),true);
    }else{
      // Fired black ceramic band is part of the glass perimeter. The
      // narrow reveal against the painted roof carries a separate seal.
      const lo=bus ? .074:wind ? .078:.058,hi=bus ? .871:.953;
      const band=(obj,mat,a,d,y,h,n,m,out=0)=>obj.grid(n,m,mat,(u,v)=>shield(mix(a,d,u),mix(y,h,v),out),!wind);
      const nc=b.high?28:b.mid?12:6,m=b.high?10:b.mid?5:2;
      band(g,glazing[wind?0:1],.027,.973,lo,hi,nc,m);
      band(b,frit,0,1,0,lo,nc,2);
      band(b,frit,0,1,hi,1,nc,2);
      for(const edge of [0,1]){
        const x=edge ? .973:0;
        band(b,frit,x,x+.027,lo,hi,2,m);
        if(b.mid)b.line(samples(20,u=>shield(u,edge,.001)),.006,rubber);
      }
      if(b.high&&wind){
        for(const j of [0,1]){
          b.line([shield(.135+j*.363,.032,.013),shield(.242+j*.363,.069,.014),shield(.451+j*.363,.082,.014)],.008,black);
          b.line(samples(11,u=>shield(.049+.462*j+.432*u,.072+.015*u,.016)),.006,trim);
        }
      }
      if(b.mid&&!wind){
        if(hatch||truck){
          b.box(0,H-.039,back-.043,(w-inset)*1.94,.053,.173,paint,-.082,0,0,.021);
          b.box(0,H-.051,back-.134,.414,.019,.012,red);
        }else{
          band(b,black,.35,.65,.028,.123,12,2,.002);
          band(b,red,.371,.629,.069,.103,12,1,.006);
        }
      }
    }
    // Pillars meet the glass along measured longitudinal stations. The
    // division at the door latch remains vertical through the full travel.
    const length=v=>mix(cowl-tail,top-back,v);
    const cut=(z,v)=>clamp((z-mix(tail,back,v))/length(v));
    const split=v=>cut(x0,v);
    const right=v=>1-(bus ? .071:van ? .074:sport ? .081:.096)/length(v);
    const left=v=>(hatch ? .189:bus ? .098:truck ? .107:.285)/length(v);
    const col=(obj,mat,a,d,y,h,n,m,depth=0)=>{
      obj.grid(n,m,mat,(u,t)=>{
        const v=mix(y,h,t);
        return pane(k,mix(a(v),d(v),u),v,depth);
      },k>0);
    };
    const A=()=>0,D=()=>1;
    const paintBack=van||coupe;
    const res=b.high?12:b.mid?6:3;
    if(van&&k<0){
      const track=v=>cut(shape.slider,v);
      col(b,paint,A,track,0,1,7,res);
      b.move(17);
      col(b,paint,track,split,0,1,7,res);
      for(const line of [track,split])col(b,shape.groove,line,v=>line(v)+.004/length(v),0,1,1,res,.002);
      b.move();
    }else col(b,paint,A,paintBack?split:left,0,1,paintBack?10:3,res);
    col(b,paint,right,D,0,1,3,res);
    const offset=(a,d)=>v=>a(v)+d/length(v);
    const window=(a,d,open)=>{
      const first=bus ? .109:.052,last=bus ? .848:.912;
      const rounding=v=>.036*(Math.max(0,1-v*7)**2+Math.max(0,(v-.71)*4.8)**2);
      const aa=v=>a(v)+(.022+rounding(v))/length(v);
      const dd=v=>d(v)-(.022+rounding(v))/length(v);
      const n=b.high?14:b.mid?6:3;
      hinge(b,k,open);hinge(g,k,open);
      col(g,glazing[k>0?2:3],aa,dd,first,last,n,res);
      col(b,frit,a,aa,first,last,1,res,.001);
      col(b,frit,dd,d,first,last,1,res,.001);
      col(b,frit,a,d,0,first,n,2);
      col(b,frit,a,d,last,1,n,2);
      if(b.mid){
        const rail=utility||coupe?frit:metal;
        col(b,rail,a,d,.005,bus ? .035:.03,n,1,.006);
        col(b,rail,a,d,.944,.965,n,1,.004);
      }
      b.move();g.move();
    };
    const post=bus ? .034:.054;
    if(!paintBack){
      const count=bus?9:suv?2:1;
      const edge=offset(split,-post);
      for(let i=0;i<count;i++){
        const begin=v=>mix(left(v),edge(v),i/count),end=v=>mix(left(v),edge(v),(i+1)/count);
        if(i)col(b,frit,begin,offset(begin,.046),0,1,1,res,.003);
        window(i?offset(begin,.046):begin,end,false);
      }
      col(b,frit,edge,split,0,1,2,res,.002);
    }
    hinge(b,k,true);
    col(b,frit,split,offset(split,post),0,1,2,res,.002);
    window(offset(split,post),right,true);
    if(b.mid){
      // Gutter on top and a small wedge at each foot close the pillar
      // to the quarter panel without a tubular exoskeleton.
      b.line(samples(20,u=>roof(k*.92,mix(back,top,u))),.004,trim);
      for(const end of [0,1]){
        const path=samples(11,t=>pane(k,end,t,.001));
        b.line(path,utility ? .012:.009,paint,6);
      }
      const handle=z=>{
        const y=hip-(utility ? .162:.127);
        b.blob(...side(k,z,y,.001),.008,.026,.103,trim,28,10);
        if(b.high){
          b.grid(18,10,utility?trim:paint,(u,v)=>{
            const t=2*u-1,a=2*PI*v;
            return side(k,z+.096*t,y+.007+.013*Math.cos(a),.006+.019*(1-t**4)+.012*Math.sin(a));
          });
        }else b.box(...side(k,z,y+.005,.016),.028,.028,.177,utility?trim:paint);
        if(b.high&&!sport)b.line(samples(14,t=>side(k,z+.16*(t-.5),y+.014,.035-.008*(2*t-1)**4)),.0029,metal,5);
      };
      hinge(b,k,true);if(!bus)handle(x0+.162);
      const stalk=bus?1.104:van ? .273:truck ? .162:.066;
      const pivot=[k*(w+(utility ? .124:.102)),hip+stalk,door-.123];
      if(bus)b.line([[k*(w-.093),H-.174,door-.15],[k*(w+.15),H-.18,door+.275],[k*(w+.159),hip+stalk+.106,door+.292]],.024,trim,8);
      else b.rod(side(k,door-.087,hip-.012),pivot,.036,trim,8,.026);
      const mirror=(u,v,z=0)=>{
        const t=2*u*PI,q=Math.cos(t);
        return [k*(w+(bus ? .169:.142)+.135*q*v),
          hip+stalk+.039+(bus ? .217:van ? .139:utility ? .093:.066)*Math.sin(t)*v+.014*q*v,
          door+(bus ? .282:-.17)+z-.035*q*v];
      };
      b.grid(20,6,utility?trim:paint,(u,v)=>mirror(u,Math.cos(v*PI*.5),.114*Math.sin(v*PI*.5)),k<0);
      b.grid(20,1,rubber,(u,v)=>mirror(u,.916+.084*v,-.009*(1-v)),k<0);
      b.grid(20,3,chrome,(u,v)=>mirror(u,.912*v,-.009-.005*(1-v*v)),k<0);
      b.move();
      if(!(van||coupe||bus))handle(rearGap+.152);
    }
  }
}
