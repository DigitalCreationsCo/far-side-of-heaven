import {surface,paint,black,shadow,trim,steel,chrome,ivory,rubber,mix,clamp,PI,TAU} from './geometry.js';
import {arc,vigil,gantry,backbone} from './transport.js';
import {marking,registry} from './markings.js';
import {accent,carbon,titanium,heat,ion,signal,running,tail,flash,stencil,glassDark,nav} from './propulsion.js';
const cos=Math.cos,sin=Math.sin,both=[-1,1];
const anodised=surface(0x495660,.41,.71),weave=surface(0x1d272a,.534,.24);
const sequence=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const blend=(a,d,w)=>a.map((x,i)=>mix(x,d[i],w));
function screw(b,p,dir=1,r=.008){
  b.rod(p,[p[0],p[1]+.003*dir,p[2]],r,steel,6,r*.87);
}
function foil(b,root,tip,a,d,depth,mat,metal=carbon){
  // Loft the wing box using a square-root leading radius and a thin aft seam.
  const at=(u,v,q)=>{
    const p=blend(root,tip,u);
    const section=Math.sqrt(1-v)*(.036+v*(1.19-.31*v));
    p[1]+=depth*(section*q+.091*sin(PI*v))*(1.13-.382*u+.643*(1-u)**6);
    p[2]+=(v-.41)*mix(a,d,u);
    return p;
  };
  for(const sign of both){
    b.grid(b.high?9:2,b.high?16:b.mid?6:2,sign>0?mat:metal,(u,v)=>at(u,1-(1-v)**2,sign));
    b.grid(2,1,trim,(u,v)=>at(u,+(sign>0),2*v-1));
    b.grid(1,8,metal,(u,v)=>at(+(sign>0),v,2*u-1));
  }
  if(b.high){
    for(const u of [.37,.79])b.line(sequence(14,v=>at(u,v,1)),.0034,trim,4);
    b.line(sequence(10,u=>at(u,.167,1)),.004,carbon,5);
    for(const u of [.35,.39,.77,.81])for(const v of [.21,.775])screw(b,at(u,v,1));
  }
  return at;
}
function tipLight(b,k,x,y,z){
  if(!b.mid)return;
  b.blob(k*x,y,z,.052,.046,.129,carbon,12,6);
  b.blob(k*(x+.017),y+.007,z+.026,.043,.031,.069,nav[+(k>0)],10,6);
  b.blob(k*(x+.021),y+.016,z-.067,.026,.021,.04,flash,9,5);
}
function soften(poly,t){
  const result=[];
  for(let j=0;j<poly.length;j++){
    const p=poly[j],q=poly[(j+1)%poly.length];
    result.push(blend(p,q,t),blend(p,q,1-t));
  }
  return result;
}
// Lay a conforming annulus between the circular inlet and the planform. No
// wing triangles cross the bore. Heights meet the inlet and diffuser exactly.
function delta(b,s,k){
  const stealth=s.type==='interceptor', [z,x,r,y]=s.fans[0];
  const path=stealth?[[.272,2.829],[.876,1.857],[3.45,-1.925],[3.45,-2.745],[2.218,-2.402],[1.308,-3.163],[.406,-2.824]]:
    // Tuck the roots into the fuselage side frames instead of continuing
    // the wing skin through the occupants and underneath the yoke.
    [[.209,2.591],[.794,1.995],[2.804,-.299],[2.84,-1.568],[2.743,-1.955],[1.368,-1.841],
     [.405,-2.674],[.752,-1.358],[.752,1.304]];
  const points=soften(soften(path,stealth?.034:.054),.246);
  const n=b.high?160:b.mid?48:19;
  const ring=sequence(n,u=>{
    const a=TAU*u,dx=sin(a),dz=cos(a);
    let distance=Infinity;
    for(let i=0;i<points.length;i++){
      const [u0,v0]=points[i],[u1,v1]=points[(i+1)%points.length];
      const ex=u1-u0,ez=v1-v0,det=dx*ez-dz*ex;
      if(Math.abs(det)<1e-8)continue;
      const t=((u0-x)*ez-(v0-z)*ex)/det;
      const f=((u0-x)*dz-(v0-z)*dx)/det;
      if(f>=0&&f<=1&&t>0)distance=Math.min(distance,t);
    }
    return [dx,dz,distance];
  });
  function at(i,v,sign,off=0){
    const [dx,dz,d]=ring[i],radius=mix(r*(sign>0?.878:.961),d,v);
    const X=x+dx*radius,Z=z+dz*radius;
    const root=clamp((1.547-X)/.757);
    const tip=clamp((X-2.14)/(s.w-2.14));
    const fold=sign>0?.204:-.227;
    // Keep the skin independent of the radial sampling density. A smooth
    // distance-to-inlet field prevents specular ripples at planform corners.
    const x0=radius-r*(sign>0?.878:.961);
    const smooth=w=>{const t=clamp(w);return t*t*(3-2*t)};
    const taper=smooth(x0/.273);
    const leading=clamp(.81*dz+.24),chord=smooth(x0/.821);
    const fillet=sign*.026*root*root-.139*root*clamp((Z-.887)*.609);
    const crown=y+r*fold+(sign>0?.014:-.022)*taper;
    const bevel=smooth((1-v)*d/(stealth?.217+.184*leading:.146+.137*leading));
    const edge=y+sign*.027+fillet+.085*tip*tip-.049*leading;
    const mask=mix(1,bevel,smooth(v*1.57));
    const ridge=stealth?0:.031*Math.exp(-53*(X+.873*Z-2.292)**2)*taper;
    const height=mix(edge,crown+.061*tip*tip*taper-.097*chord*root+ridge,mask);
    return [k*X,height+off,Z];
  }
  for(const sign of both){
    const bands=!b.mid?[[0,1,paint,1]]:sign<0?[[0,1,carbon,5]]:
      [[0,.023,titanium,1],[.023,.037,black,1],[.037,.621,paint,14],[.621,.627,trim,1],[.627,.884,paint,10],
       [.884,.92,stealth?weave:carbon,1],[.92,1,paint,4]];
    for(const [a,d,mat,m] of bands){
      b.loft(n,b.high?m:1,mat,(u,v,i)=>at(i,mix(a,d,v),sign),sign*k<0,
        (u,v,i)=>{const w=mix(a,d,v);return [at((i+1)%n,w,sign),at((i+n-1)%n,w,sign),at(i,w+.001,sign),at(i,w-.001,sign)]});
    }
  }
  b.panel(n,1,carbon,(u,v,i)=>at(i,1,v?1:-1));
  if(!b.mid)return;
  if(stealth){
    // Each half-shell pivots about a tangent hinge, leaving the entire fan
    // aperture clear when open. The hinge, jamb and preload bolts stay fixed.
    for(const side of both){
      for(const dir of both){
        const Y=y+(dir>0?.213:-.284)*r;
        const hinge=x+side*.874*r;
        b.move(dir>0?(side*k>0?33:34):(side*k>0?34:33),k*hinge,Y,z);
        const cover=(u,v,off=0)=>{
          const a=(u-.5)*PI;
          return [k*(x+side*(.002+.872*r*cos(a)*v)),Y+dir*(off+.013*(1-v*v)*cos(a)**2),z+.873*r*sin(a)];
        };
        b.grid(b.high?24:12,4,dir>0?paint:carbon,(u,v)=>cover(u,v));
        b.grid(22,1,titanium,(u,v)=>cover(u,1,-.016*v));
        b.grid(22,1,carbon,(u,v)=>cover(u,0,-.017*v));
        b.grid(22,2,weave,(u,v)=>cover(u,v,-.017));
        if(b.high&&dir>0){
          b.grid(12,1,accent(s),(u,v)=>cover(.254+u*.492,.599+.05*v,.003));
          for(const u of [.241,.759])screw(b,cover(u,.309));
        }
        b.move();
        b.rod([k*hinge,Y,z-.183],[k*hinge,Y,z+.183],.021,steel,9);
      }
    }
  }else{
    for(let j=-2;j<=2;j++){
      const h=j*.294,L=r*Math.sqrt(.833**2-h*h),Y=y+.24*r;
      b.move(35,k*x,Y,z+r*h);
      b.grid(b.high?12:4,2,anodised,(u,v)=>[k*x+L*(u*2-1),Y+.018*sin(PI*u)+.016*sin(PI*v),z+r*h+r*(v-.5)*.151]);
      b.rod([k*x-L,Y,z+r*h],[k*x+L,Y,z+r*h],.0085,steel,8);
      b.move();
      if(b.high)for(const side of both)b.rod([k*x+side*(L-.054),Y,z+r*h],[k*x+side*(L+.073),Y,z+r*h],.021,titanium,8);
    }
  }
  if(b.high){
    for(const frac of [.018,.149,.309,.465,.625,.791,.927]){
      const i=Math.round(n*frac);
      b.line(sequence(15,v=>at(i,v,1)),.0032,carbon,4);
      for(const w of [.132,.584,.761])screw(b,at(i+1,w,1),1,.0068);
    }
    // A flush, fastened access plate on the leading spar.
    const q=(u,v,off)=>at(2+Math.round(u*9),.174+v*.306,1,off);
    b.grid(9,3,trim,(u,v)=>q(u,v,.003));
    b.grid(9,3,stealth?weave:paint,(u,v)=>q(u,.023+.954*v,.006));
    b.grid(7,1,stencil,(u,v,i)=>at(3+(k<0?7-i:i),.38-.106*v,1,.010),false,registry);
    for(const i of [3,10])for(const w of [.217,.438])screw(b,at(i,w,1,.007),1,.007);
    // Replaceable outer deflection surface, inset latch slots and hinge caps.
    const a=stealth?46:56,d=stealth?62:72;
    const flap=(i,w,h)=>at(i,.228+.598*w,1,h);
    b.grid(d-a,9,trim,(u,v,i)=>flap(a+i,v,.0031));
    b.grid(d-a,9,stealth?anodised:paint,(u,v,i)=>flap(a+i,.014+.969*v,.006));
    for(const i of [a+2,d-2]){
      b.line(sequence(11,v=>flap(i,v,.006)),.0028,carbon,4);
      for(const w of [.1,.889])screw(b,flap(i+1,w,.006),1,.009);
    }
    const brand=stealth?'interceptor':'skimmer';
    b.grid(10,2,stencil,(u,v,i)=>flap(a+3+(k>0?i:10-i),.266+.257*v,.011),false,marking(brand));
    for(let j=0;j<7;j++){
      const i=104+j*2;
      b.grid(1,6,shadow,(u,v,q)=>at(i+q,.174+.374*v,1,.004));
      b.grid(1,6,anodised,(u,v,q)=>at(i+q,.194+.328*v,1,.005+.021*u));
    }
  }
  if(!stealth){
    // Recessed 'split arrow' optic. The two white conductors converge
    // towards the outboard elbow, returning as a shorter lower streak.
    const span=Math.floor(n*.198);
    const rail=(i,u,h=0)=>at(i,.844+.105*u,1,h);
    b.grid(span,3,carbon,(u,v,i)=>rail(i,v,.004));
    for(const [first,end,lift] of [[0,span,.342],[Math.floor(span*.32),span,.67]]){
      b.grid(end-first,1,running,(u,v,i)=>rail(i+first,lift+v*.116+(1-u)*(lift>.5?.065:-.048),.008));
    }
    b.grid(1,1,running,(u,v)=>rail(span+(u?0:-1),.391+.308*v,.009));
    // A pair of lifting carbon blades unfolds from the rear spar.
    const px=k*1.838,py=.843,pz=-1.323;
    const brake=(u,v,h=0)=>[k*(1.12+u*1.508+.085*v),py+.021*sin(PI*u)+.038*u*u+.032*sin(PI*v)+h,pz-v*(.36+.116*u)];
    b.grid(17,5,carbon,(u,v)=>[k*(1.071+u*1.621+.092*v),.839+.017*sin(PI*u)+.036*u*u,pz+.052-v*(.463+.117*u)]);
    for(const f of [.152,.838]){
      const pt=brake(f,0);
      b.rod([pt[0]-.103,pt[1],pz],[pt[0]+.103,pt[1],pz],.033,titanium,13);
    }
    b.move(42,px,py,pz);
    b.grid(23,7,paint,(u,v)=>brake(u,v,.019));
    b.grid(23,7,carbon,(u,v)=>brake(u,v,-.012),true);
    b.grid(23,1,trim,(u,v)=>brake(u,1,-.012+v*.031));
    b.grid(23,1,tail,(u,v)=>brake(u,.887+v*.062,.021));
    for(const end of [0,1])b.grid(7,1,titanium,(u,v)=>brake(end,u,-.012+v*.031));
    for(const f of [.079,.929])b.grid(2,4,carbon,(u,v)=>brake(f+u*.018,v,.0216));
    b.move();
    const lo=Math.round(n*.352),hi=Math.round(n*.589);
    b.grid(hi-lo,b.high?10:2,black,(u,v,i)=>at(i+lo,.867+.111*v,1,.007));
    b.grid(hi-lo,1,tail,(u,v,i)=>at(i+lo,.916+.023*v,1,.012));
  }
  tipLight(b,k,s.w-.037,y+.095,stealth?-2.343:-1.23);
}


// Fail-operational pivot trunnion with exposed servo ram and cable race.
function pivot(b,k,x,y,z,scale){
  const p=(X,Y,Z)=>[k*(x+scale*X),y+scale*Y,z+scale*Z];
  for(const [a,d,r,mat] of [[-.312,-.149,.169,carbon],[-.149,-.097,.148,titanium],[-.097,-.07,.152,heat],
    [-.07,.071,.132,steel],[.071,.104,.143,black],[.104,.227,.164,carbon]]){
    b.rod(p(a,0,0),p(d,0,0),scale*r,mat,b.high?22:9);
  }
  if(!b.high)return;
  b.move(30,k*x,y,z);
  b.rod(p(.09,0,0),p(.145,-.07,.215),scale*.071,anodised,10);
  b.rod(p(.148,-.07,.217),p(.193,-.064,.29),scale*.062,steel,10);
  b.move();
  const pin=p(-.131,-.044,.238),base=p(-.568,.013,.249);
  b.rod(base,blend(base,pin,.581),scale*.054,heat,12);
  b.rod(blend(base,pin,.573),blend(base,pin,.636),scale*.061,carbon,11);
  b.move(36,k*x,y,z);
  b.rod(blend(base,pin,.633),pin,scale*.033,chrome,16);
  b.move(30,k*x,y,z);
  b.rod(pin,p(.137,-.038,.241),scale*.047,titanium,16);
  b.rod(p(-.136,-.127,.238),p(-.136,.039,.238),scale*.062,anodised,14);
  b.rod(p(-.136,.039,.238),p(-.136,.049,.238),scale*.064,steel,16);
  b.rod(p(-.136,.05,.238),p(-.136,.066,.238),scale*.04,chrome,6);
  b.move();
  for(let j=0;j<5;j++)b.rod(p(-.503+j*.021,.01-j*.003,.248),p(-.497+j*.021,.01-j*.003,.248),.057*scale,carbon,14);
  // Fixed quadrant scale, swept index and flexible supply lines.
  b.grid(37,1,titanium,(u,v)=>p(-.231+.064*v,.172*cos(1.78*u-.237),.172*sin(1.78*u-.237)));
  for(let j=0;j<18;j++){
    const t=j*.099-.224;
    b.grid(1,1,j%5===0?ivory:carbon,(u,v)=>p(-.228+(j%5===0?.051:.032)*v,.173*cos(t+.019*u),.173*sin(t+.019*u)));
  }
  b.move(30,k*x,y,z);
  b.grid(3,1,signal,(u,v)=>p(-.174+.046*v,.169*cos(.037*u-.148),.169*sin(.037*u-.148)));
  b.move();
  b.grid(12,2,stencil,(u,v)=>p(-.291+.055*v,.175*cos(1.061*(u-.241)),.175*sin(1.061*(u-.241))),false,marking('service'));
  b.rod(p(-.131,-.087,.238),p(-.131,.011,.238),scale*.032,steel,7);
  for(const h of [0,.03]){
    b.line(sequence(18,t=>p(mix(-.623,.175,t),.031+h+.163*sin(PI*t),-.063-.138*sin(PI*t))),.014*scale,rubber,7);
  }
  b.rod(p(-.593,.043,-.093),p(-.483,.106,-.146),scale*.038,steel,8);
  b.rod(p(.108,.094,-.098),p(.164,.032,-.072),scale*.038,heat,9);
  for(let j=0;j<8;j++){
    const t=j*TAU/8;
    b.rod(p(-.142,.123*cos(t),.123*sin(t)),p(-.128,.123*cos(t),.123*sin(t)),.013*scale,chrome,6);
  }
}
function cala(b,s,k){
  for(const [z,x,r,y] of s.fans){
    const j=Math.sign(z);
    const root=[k*.665,.779,z-j*.642],tip=[k*(x-r-.132),y,z];
    const surf=foil(b,root,tip,.691,.161,.203,paint);
    if(b.mid){
      pivot(b,k,x-r-.09,y,z,.79);
      b.blob(k*.912,.806,z-j*.365,.221,.189,.423,paint,16,9);
      if(b.high){
        const x0=x-r-.34;
        b.rod([k*(x0-.188),y-.221,z-.041],[k*x0,y-.013,z],.076,carbon,10,.128);
        b.rod([k*(x0-.052),y-.071,z-.019],[k*(x0-.004),y-.016,z],.128,titanium,10,.138);
        b.rod([k*(x0+.104),y+.086,z],[k*(x0+.104),y+.131,z],.052,steel,9);
        b.rod([k*(x0+.104),y+.133,z],[k*(x0+.104),y+.14,z],.037,black,6);
      }
      b.grid(6,1,accent(s),(u,v)=>surf(u,.619+.067*v,1.028));
      const mount=[k*.929,.746,z-j*.389];
      b.rod(mount,tip,.076,carbon,12,.059);
      if(b.high)b.rod(mount,blend(mount,tip,.42),.092,steel,12,.081);
    }
  }
}
function relay(b,s,k){
  const [fore,mid,aft]=s.fans;
  const hub=([z,x,r,y])=>[k*x,y-.222*r,z];
  const centre=hub(mid);
  for(const a of [fore,mid,aft]){
    const [z,x,r,y]=a,pt=hub(a);
    b.rod([k*x,y-.391*r,z],[k*x,y-.166*r,z],.101*r,carbon,14,.141*r);
    if(mid!==a){
      b.rod(pt,centre,.064,carbon,12,.083);
      const root=[k*.569,s.height-.169,z*.397];
      foil(b,root,pt,.462,.144,.168,paint);
      if(b.mid){
        b.rod([k*.849,1.174,z*.679],pt,.042,titanium,9,.058);
        b.rod(blend(pt,centre,.078),blend(pt,centre,.333),.079,accent(s),11,.084);
        b.rod(blend(pt,centre,.899),blend(pt,centre,.966),.1,titanium,12,.098);
      }
    }else foil(b,[k*.427,2.206,0],pt,.598,.29,.21,carbon);
    if(b.mid){
      b.rod([k*x,y-.279*r,z],[k*x,y-.241*r,z],.163*r,accent(s),14);
      b.blob(k*x,y-.384*r,z,.114,.086,.119,steel);
      b.blob(k*x,y-.428*r,z,.093,.055,.097,glassDark);
      b.blob(k*(x+.097),y-.379*r,z,.037,.031,.046,nav[+(k>0)]);
      if(b.high)for(let i=0;i<8;i++){
        const t=i*TAU/8;
        b.rod([k*x+.12*r*cos(t),y-.254*r,z+.12*r*sin(t)],[k*x+.14*r*cos(t),y-.165*r,z+.14*r*sin(t)],.009,steel,5);
      }
    }
  }
  if(b.mid){
    b.rod([k*.852,1.567,.52],centre,.058,trim,9,.039);
    b.rod([k*.852,1.567,-.52],centre,.058,trim,9,.039);
    b.blob(k*1.781,1.81,-2.124,.039,.027,.046,tail);
  }
}
// The propulsion bay on the cruiser is unbroken from chine to chine. A
// recessed slotted grille follows the skin, with a field rail on its underside.
function sable(b,s,k){
  const at=(u,v,h=0)=>{
    const t=2*u-1;
    const span=1.446*(1-.883*t*t)*(.98-.14*t);
    const narrow=clamp((1-Math.abs(t))/.253);
    const end=narrow*(2-narrow);
    const w=(.687+(span-.076)*sin(PI*v))*(.479+.521*end);
    const height=.691+(.301-.134*t*t)*cos(PI*v)*(.273+.727*end)+.064*sin(PI*v)+.034*t*t;
    return [k*w,height+h,-3.582+6.834*u];
  };
  const n=b.high?56:b.mid?24:8;
  const panel=(a,d,mat,m)=>b.loft(n,b.mid?m:1,mat,(u,v)=>at(u,mix(a,d,v)),k<0,
    (u,w)=>{const v=mix(a,d,w);return [at(u+.001,v),at(u-.001,v),at(u,v+.001),at(u,v-.001)]});
  panel(0,.422,paint,9);panel(.422,.441,heat,1);panel(.441,.57,carbon,3);panel(.57,.884,paint,6);panel(.884,1,trim,2);
  for(const end of [0,1])b.grid(1,12,paint,(u,v)=>{const p=at(end,v);p[0]*=u;return p});
  if(!b.mid)return;
  for(const [z,x,r,y] of s.fans){
    const center=(z+3.582)/6.834,L=r*.192;
    const housing=(u,v,h)=>{
      const t=center+L*(2*u-1)+.024*v;
      const a=.082+v*.202*(.944-.098*(2*u-1)**4);
      return at(t,a,h);
    };
    b.grid(17,6,shadow,(u,v)=>housing(u,v,.009));
    const n=b.high?21:8;
    for(let i=0;i<n;i++){
      b.grid(1,6,titanium,(u,v)=>housing((i+.57*u)/n,v,.033-.019*u));
    }
    if(b.high)for(const v of [0,1])b.line(sequence(20,u=>housing(u,v,.011)),.006,heat,5);
  }
  if(b.high){
    b.grid(51,1,accent(s),(u,v)=>at(.084+.821*u,.281+v*.008,.004));
    b.grid(51,1,chrome,(u,v)=>at(.084+.821*u,.298+v*.004,.004));
    b.grid(12,1,stencil,(u,v)=>at(.479+k*(.5-u)*.091,.129+.063*v,.006),false,marking('cruiser'));
    for(const j of [0,1,2])b.grid(15,1,running,(u,v)=>{
      const p=at(.832+.111*u,.372+j*.022+v*.01,.004);
      p[0]+=.004*k;return p;
    });
  }
  for(let j=0;j<3;j++){
    b.grid(42,1,j===1?ion:steel,(u,v)=>{
      const p=at(.109+.784*u,.463+j*.032+.011*v);
      p[0]+=.003*k;
      return p;
    });
  }
  for(const u of [.24,.73]){
    b.line(sequence(21,v=>at(u,v)),.0027,trim,4);
  }
  const p=at(.39,.5);tipLight(b,k,Math.abs(p[0]),p[1],p[2]);
  b.line(sequence(12,u=>{const p=at(.032+u*.148,.411);p[0]+=.004*k;return p}),.014,tail,6);
}
export function container(b){
  const w=1.234,y=1.329,z=-1.416;
  b.box(0,y,z,w*2,1.938,5.829,anodised,0,0,0,.124);
  for(const k of both){
    const X=k*w,Z=z+2.877*k;
    for(const h of [.391,2.223])b.box(X,h,z,.125,.14,5.841,carbon,0,0,0,.033);
    for(const side of both)b.box(X,1.326,z+2.867*side,.112,1.94,.115,steel,0,0,0,.042);
    if(!b.mid)continue;
    for(let j=0;j<23;j++){
      const t=z+(j-11)*.239;
      b.box(k*1.244,y,t,.051,1.691,.083,j===1||j===21?heat:carbon);
    }
    b.box(k*1.28,1.768,z,.021,.158,5.648,heat);
    b.box(k*1.283,.914,z-.56,.023,.429,2.299,trim);
    b.grid(1,1,stencil,(u,v)=>[k*1.298,.781+.273*v,z-.56+k*(.5-u)*1.512],false,marking('hauler'));
    b.box(0,1.284,Z,2.381,1.743,.115,carbon,0,0,0,.061);
    for(const i of both){
      b.box(.58*i,1.301,Z+k*.069,1.104,1.651,.081,anodised,0,0,0,.053);
      b.rod([i*.293,.512,Z+.123*k],[i*.293,2.103,Z+.123*k],.024,steel,8);
      for(const h of [.629,1.216,1.966])b.box(i*.294,h,Z+k*.139,.131,.082,.064,heat);
    }
    for(const d of [-3.908,.994]){
      b.box(k*1.243,1.314,d,.126,1.926,.182,heat);
      b.box(k*1.274,1.329,d,.087,1.527,.094,carbon);
      b.box(k*1.254,.35,d,.196,.164,.291,titanium);
    }
  }
}
export function liftingSurfaces(b,s){
  const type=s.type;
  for(const k of both){
    if(type==='skimmer'||type==='interceptor')delta(b,s,k);
    if(type==='family_pod')cala(b,s,k);
    if(type==='air_bus')arc(b,s,k);
    if(type==='medevac')vigil(b,s,k);
    if(type==='air_taxi')relay(b,s,k);
    if(type==='cruiser')sable(b,s,k);
    if(type==='hauler')gantry(b,s,k);
  }
  if(type==='hauler'){
    backbone(b);
    b.move(37);container(b);b.move();
  }
}
