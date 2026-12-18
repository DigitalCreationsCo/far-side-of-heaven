import {surface,paint,black,shadow,trim,steel,chrome,ivory,leather,rubber,mix,clamp,PI,TAU,screen} from './geometry.js';
import {flightDeck} from './cockpit.js';
import {rescueBay} from './transport.js';
import {liftingSurfaces} from './lifting.js';
import {marking,registry} from './markings.js';
import {accent,carbon,titanium,heat,ion,signal,running,tail,flash,stencil,glassDark,propulsion} from './propulsion.js';

const sin=Math.sin,cos=Math.cos,sides=[-1,1];
const clear=[0,1,2,3].map(i=>surface(0x284552,.078,.265,0,-2-i));
const cabinTrim=surface(0x59483f,.58,.07),deep=surface(0x112129,.31,.34);
const grip=surface(0x927a59,.292,.71,0,-13);
const bed=surface(0x475059,.345,.43);
const curve=t=>t*t*(3-2*t);
const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const large=s=>s.bus||s.rail||s.type==='hauler'||s.type==='medevac';
const dart=s=>s.type==='interceptor'||s.type==='skimmer';
const livery=s=>s.type==='medevac'||s.bus||s.rail;
const wide=s=>s.groundPod||s.type==='family_pod'||s.type==='air_taxi';
const foreShape={
  skimmer:[.099,.41,.83,.329,.284],interceptor:[.024,.38,.893,.328,.235],cruiser:[.105,.36,.837,.449,.29],
  air_taxi:[.198,.585,.582,.386,.21],family_pod:[.116,.357,.644,.337,.367],
  hauler:[.538,.7,.311,.464,.23],medevac:[.166,.692,.529,.36,.192],air_bus:[.253,.732,.297,.322,.13],
  maglev:[.24,.242,.334,.3,.31],hover_pod:[.442,.412,.57,.49,.32]};
function hull(b,g,s){
  const {B,l,hip:H,floor:Y,type:t,rail}=s;
  const [nose,stern,rake,dip,tailRake]=foreShape[t],high=b.high,mid=b.mid;
  const interceptor=t==='interceptor',sport=dart(s),cargo=t==='hauler',express=s.bus||rail;
  const stripe=accent(s);
  const shell=z=>{
    const u=clamp((z/l-1+rake)/rake),a=clamp((-z/l-1+tailRake)/tailRake);
    const spread=t==='skimmer'?.869:sport?.925:t==='cruiser'?.818:t==='family_pod'?.548:rail?1:.642;
    const wf=nose+(1-nose)*(1-u**(express?2.47:1.883))**spread-(1-stern)*a**2;
    const h=H-(H-Y)*(dip*u**2+.126*a*a);
    const upsweep=rail?.246:sport?.485:t==='cruiser'?.408:.594;
    return [B*wf,h,Y+(H-Y)*(upsweep*u**(sport?2:3.78)+.237*a*a)];
  };
  const skin=(k,z,u,v)=>{
    const [w,h,y]=shell(z);return [w*k*u,mix(y,h,v),z];
  };
  // A Hermite section through keel, chine and rolled shoulder. Adjacent
  // sections share longitudinal and transverse tangents except on the chine.
  const lines=[[0,0,carbon],[.581,.027,carbon],[.812,.116,trim],[.951,.314,carbon],[.984,.363,titanium],
    [1,.473,paint],[.995,.726,paint],[.989,.766,livery(s)?stripe:paint],[.959,.892,paint],[.908,.961,paint],[.826,1,paint]];
  const section=(q,v,j)=>{
    const a=lines[q][j],d=lines[q+1][j];
    const U=q===0||q===4||q===7?d-a:.5*(d-lines[q-1][j]);
    const V=q===9||q===3||q===6?d-a:.5*(lines[q+2][j]-a);
    return mix(a,d,curve(v))+v*(1-v)*((1-v)*U-v*V);
  };
  const startZ=cargo?1.419:s.rescue?s.aft:-l;
  const stations=high?[ -1,-.767,-.3,.198,.682,1 ]:[-1,1];
  const cut=(z,i)=>mix(startZ,l,.5*(1+z))+(z===-1||z===1?0:((lines[i][1]-.55)*.19));
  for(const k of sides){
    const start=[0,2,4,7,10];
    const edges=mid?lines.map((_,i)=>i):start;
    for(let j=1;j<edges.length;j++){
      const i=edges[j],q=edges[j-1],[x,y,mat]=lines[i],[a,h]=lines[q];
      for(let part=1;part<stations.length;part++){
        const za=stations[part-1],zb=stations[part];
        const fn=(f,v,r=0)=>{
          const z0=mix(cut(za,q),cut(za,i),v),z1=mix(cut(zb,q),cut(zb,i),v);
          const z=mix(z0+(za===-1?0:.002),z1-(zb===1?0:.002),zb===1?f*(1.76-.76*f):f);
          const w=high?section(q,v,0):mix(a,x,v),h0=high?section(q,v,1):mix(h,y,v);
          return skin(k,z,w-r,h0-r*(y>.75?1:-1));
        };
        b.loft(high?12:mid?21:7,high?3:1,mat,(u,v)=>fn(u,v),k>0,
          (u,v)=>[fn(u+.0002,v),fn(u-.0002,v),fn(u,v+.0002),fn(u,v-.0002)]);
        if(zb!==1)b.grid(3,high?3:1,shadow,(u,v,i)=>{const p=fn(1,v,i===1||i===2?.004:0);p[2]+=.004*u;return p},k>0);
      }
    }
    // Close the keel fore & aft, including inlet surrounds.
    for(const sign of sides)for(let j=1;j<edges.length;j++){
      const i=edges[j],q=edges[j-1];
      b.grid(1,1,sign<0?carbon:lines[i][2],(u,v)=>skin(k,sign<0?startZ:l,lines[v?i:q][0]*u,lines[v?i:q][1]));
    }
    if(mid){
      const sidePanel=(u,v)=>{
        const z=s.seatZ+B*(.027-.594*u);
        return skin(k,z,1.007-.007*v,.497+.109*v);
      };
      b.grid(14,1,stencil,(u,v)=>sidePanel(k>0?u:1-u,v),false,marking(t));
    }
  }
  // Only deck over the parts outside the pressure cabin. The transparent
  // canopy meets the shoulder directly, with no opaque card behind it.
  for(const [a,d] of [[startZ,s.aft],[s.bow,l]]){
    b.grid(mid?12:4,mid?10:2,paint,(u,v)=>skin(2*v-1,mix(a,d,u),.826,1+.035*(1-(2*v-1)**2)*sin(PI*u)));
    if(high&&d-a>.39&&(a<0||cargo))for(const k of sides){
      const w=.462;
      b.line(samples(10,u=>skin(k,mix(a,d,u),w,1+.035*(1-(w/.826)**2)*sin(PI*u))),.003,trim,4);
      for(let j=0;j<6;j++){
        const z=a+(d-a)*(.14+.082*j);
        const depth=Math.min(.035,(d-a)*.053);
        const vent=(u,v,off=0)=>{
          const x=.057+.31*u,station=z+depth*v;
          const p=skin(k,station,x,1+.035*(1-(x/.826)**2)*sin(PI*(station-a)/(d-a)));
          p[1]+=.004+off;return p;
        };
        b.grid(4,1,shadow,(u,v)=>vent(u,v));
        b.grid(4,1,titanium,(u,v)=>vent(u,.47+.53*v,.008*(1-v)));
      }
    }
  }
  canopy(b,g,s,shell,stripe);
  if(mid)interior(b,g,s);
  if(s.groundPod){
    for(const [x,y,z,r] of s.fx){
      b.rod([x,.247,z],[x,.296,z],r*.914,titanium,23,r);
      b.rod([x,.287,z],[x,.309,z],r*.952,ion,23);
    }
    for(const k of sides){
      b.box(k*B*.742,.428,0,.141,.114,1.83,titanium,0,0,0,.046);
      b.box(k*B*.824,.456,0,.026,.024,1.54,ion);
      b.box(k*B*.756,H-.107,0,.101,.08,1.862,carbon,0,0,0,.033);
    }
  }
  if(!rail&&!s.groundPod){
    liftingSurfaces(b,s);
    if(interceptor)for(const k of sides)stabilizer(b,s,k);
    if(s.rescue)rescueBay(b,s);
    if(high)details(b,s,skin);
  }
  if(!mid){
    for(const k of sides){
      b.grid(3,1,running,(u,v)=>skin(k,l*(.774+.192*u),1.022,.54+.121*v));
      b.grid(3,1,tail,(u,v)=>skin(k,-l*(.833+.153*u),1.023,.67+.129*v));
    }
  }
  if(mid)for(const k of sides){
    const lamp=(u,v,extra=0)=>{
      const z=(sport?.831:express?.862:t==='cruiser'?.79:.761)+u*(sport?.132:express?.097:t==='cruiser'?.166:.196);
      return skin(k,l*z,1.015-.011*v+extra,.476+v*(.27-.079*u));
    };
    b.grid(12,2,black,(u,v)=>lamp(u,v));
    b.grid(14,1,running,(u,v)=>lamp(.032+u*.936,.758+.106*v,.008));
    b.grid(14,1,titanium,(u,v)=>lamp(.015+u*.973,.921+.079*v,.006));
    if(high){
      for(let j=0;j<5;j++){
        const a=.208+j*.137;
        b.grid(3,1,steel,(u,v)=>lamp(a+.114*u,.142+v*.479,.007));
        b.grid(3,1,running,(u,v)=>lamp(a+.009+.092*u,.227+v*.304,.012));
      }
      g.grid(14,3,surface(0xbad5db,.071,.296,0,9),(u,v)=>lamp(u,v,.018+sin(PI*v)*.014));
      b.line(samples(10,u=>lamp(u,0,.006)),.006,chrome,5);
    }
    if(!cargo&&!s.rescue)b.grid(9,1,tail,(u,v)=>skin(k,-l*(.759+.214*u),.99-.016*v,.77+.073*v));
    const [w,h,y]=shell(l);
    if(t==='skimmer'){
      b.line(samples(14,u=>skin(k,l*(.622+.248*u),.998,.686-.137*u)),.013,running,6);
      b.line(samples(14,u=>skin(k,l*(.631+.269*u),.987,.775-.131*u)),.008,carbon,6);
      b.box(k*w*.57,mix(y,h,.638),l,w*.845,.017,.012,running);
    }
    if(!sport)b.box(k*w*.522,mix(y,h,.573),l,w*.79,.024*B,.014,running);
    if(interceptor){
      for(let j=0;j<3;j++)b.grid(5,1,signal,(u,v)=>skin(k,l*(.728-.034*j+.019*u),1.011,.482+v*.107));
    }
    if(!cargo&&!s.rescue){
      const [r,h,a]=shell(-l);
      const X=k*r*.542,Y=mix(a,h,.728);
      b.box(X,Y,-l,.722*r,.113,.066,trim,0,0,0,.024);
      b.box(X,Y,-l-.036,.569*r,.048,.016,tail);
      b.box(X,Y+.034,-l-.041,.493*r,.011,.012,titanium);
    }
  }
  if(mid&&!cargo&&!s.rescue)b.box(0,H*.852,-l-.027,.122*B,.036,.028,flash);
}
function details(b,s,skin){
  const {B,seatZ:Z,l,hip:H}=s;
  for(const k of sides){
    const point=skin(k,Z-.193,1,.769);
    const tab=(u,v,off=0)=>skin(k,Z+.1+.381*(k>0?1-u:u),1.012+off,.547+v*.112);
    b.grid(8,1,stencil,(u,v)=>tab(u,v,.006),false,registry);
    for(const d of [-.018,1.018]){
      const p=tab(d,.5,.005);
      b.rod(p,[p[0]+k*.009,p[1],p[2]],.008,chrome,6);
    }
    b.box(point[0],point[1],point[2],.032,.064,.242,black,0,0,0,.027);
    b.box(point[0]+k*.013,point[1],point[2]+.019,.031,.039,.153,grip,0,0,0,.015);
    for(const dz of [-.091,.091])b.rod([point[0],point[1],point[2]+dz],[point[0]+k*.019,point[1],point[2]+dz],.006,steel,6);
    if(!dart(s)&&s.type!=='cruiser'){
      const x=k*.882*B,y=s.floor+.069;
      b.box(x,y,Z,.322,.092,.948,carbon,0,0,0,.043);
      b.box(x+k*.14,y+.014,Z,.033,.045,.823,steel);
      for(let j=0;j<8;j++)b.box(x+k*.07,y+.052,Z+(j-3.5)*.103,.139,.012,.029,rubber);
    }
    const a=skin(k,l*.756,.886,.457),end=[a[0]+k*.071,a[1]-.086,a[2]+.347];
    b.rod(a,blendHalf(a,end),.036,carbon,10,.016);
    b.rod(blendHalf(a,end),end,.014,steel,9,.007);
    const d=skin(k,l*.654,.828,.178);
    b.blob(...d,.106,.093,.148,trim,14,8);
    b.rod(d,[d[0],d[1]-.038,d[2]+.126],.083,titanium,14,.065);
    b.blob(d[0],d[1]-.041,d[2]+.128,.055,.05,.029,glassDark);
    b.blob(d[0],d[1]-.041,d[2]+.145,.024,.024,.019,ion,9,5);
  }
  if(s.type==='skimmer'){
    for(const k of sides){
      const lip=(u,v,off=0)=>{
        const p=skin(k,l*(.805+.181*u),v,.996+.024*sin(PI*u)*(1-v));
        p[1]+=.011+off;return p;
      };
      b.grid(18,3,carbon,(u,v)=>lip(u,.169+.159*v));
      b.grid(18,1,titanium,(u,v)=>lip(u,.153+.032*v,.004));
      b.grid(11,1,running,(u,v)=>lip(.376+.604*u,.214+.042*v,.009));
    }
  }
  if(!dart(s)&&s.type!=='cruiser'){
    const p=skin(1,mix(s.bow,l,.21),.154,1);
    b.rod(p,[p[0],p[1]+.072,p[2]-.076],.03,titanium,8,.013);
  }
  const ant=s.type==='hauler'?s.aft+.26:-l*.776;
  const a=skin(-1,ant,.269,1);
  b.rod(a,[a[0],a[1]+.173,ant-.105],.028,trim,7,.007);
}
const blendHalf=(a,d)=>a.map((v,j)=>(v+d[j])*.5);
function canopy(b,g,s,shell,stripe){
  const {aft:A,bow:D,B,l,type:t}=s,H=t==='hauler'?3.478:s.height;
  const sport=dart(s),express=s.bus||s.rail,utility=large(s);
  const header=t==='skimmer'?.827:s.bus?.888:sport?.718:express?.462:utility?.518:t==='cruiser'?.523:.606;
  const rise=s.bus?.268:t==='skimmer'?.397:sport?.352:express?.164:utility?.156:t==='cruiser'?.321:.219;
  const fall=s.bus?.303:t==='skimmer'?.387:sport?.41:s.rail?.204:express?.147:utility?.243:t==='cruiser'?.35:.324;
  const stern=clamp(rise+.025,.11,.46),windscreen=1-fall;
  const sharp=s.rail||t==='air_taxi'||utility||s.groundPod;
  const course=(k,u,v,off=0)=>{
    const z=mix(A,D,u),[w,h]=shell(z);
    const front=clamp((u-windscreen)/fall),aft=clamp((rise-u)/rise);
    const profile=Math.max(0,1-front**(sharp?2.15:1.86)-aft**(sharp?2.03:1.84));
    const y=(H-h)*profile*(.973+.027*sin(PI*u));
    const theta=v*PI/2,wx=cos(theta)**(t==='skimmer'?.678:sharp?.485:.832),hy=sin(theta)**(sharp?.82:.985);
    const width=.826*w*wx*(1-(sharp?.048:.107)*v);
    return [k*(width+off*cos(theta)),h+hy*y+off*sin(theta),z];
  };
  // The pressure shell pinches into a full width cowl. Independent panes
  // are sealed on all four edges and swing around an offset crown hinge.
  const divisions=s.bus?5:express?13:t==='hauler'||t==='medevac'?1:sport?1:2;
  const stations=[0,stern];
  for(let i=1;i<=divisions;i++)stations.push(mix(stern,windscreen,i/divisions));
  stations.push(1);
  for(const k of sides){
    const path=(u,v,h=0)=>course(k,u,v,h);
    const end=stations.length-1;
    for(let j=1;j<=end;j++){
      const a=stations[j-1],d=stations[j],wind=j===end,back=j===1;
      const metal=back&&(t==='hauler'||t==='medevac'||sport||t==='cruiser');
      const corridor=s.rail&&(j===3||j===end-3);
      const service=corridor||(!wind&&!back&&j===2&&t==='air_taxi');
      const hinge=b.mid&&j===end-1&&!express&&!s.groundPod;
      if(hinge){
        const [x,y,z]=path((a+d)*.5,header);
        b.move(k>0?24:25,x,y,z);g.move(k>0?24:25,x,y,z);
      }
      const sideEnd=wind||back?1:header,top=metal?paint:clear[wind?0:back?1:k>0?2:3];
      const n=b.high?(wind||back?16:8):b.mid?6:2,m=b.high?11:b.mid?5:2;
      const solid=metal||!b.mid;
      (solid?b:g).grid(n,m,solid?(metal?paint:glassDark):top,(u,v)=>path(mix(a,d,u),v*sideEnd),k>0);
      if(sideEnd<1)(s.bus&&b.mid?g:b).grid(n,m,s.bus?(b.mid?clear[0]:glassDark):paint,(u,v)=>path(mix(a,d,u),mix(header,1,v)),k>0);
      if(b.mid){
        const gasket=s.bus?.027:t==='skimmer'?.013:express?.041:.019;
        const edge=(u,v)=>path(mix(a,d,u),sideEnd*v,.005);
        b.line(samples(n,u=>edge(u,0)),gasket*1.35,carbon,6);
        b.line(samples(n,u=>edge(u,1)),gasket,carbon,6);
        b.line(samples(m,v=>edge(0,v)),gasket*1.74,deep,7);
        if(b.high){
          b.grid(n,1,black,(u,v)=>path(mix(a,d,u),.006+v*.048,.004));
          if(!wind&&!back){
            b.grid(n,1,black,(u,v)=>path(mix(a,d,u),sideEnd-v*.032,.004));
            b.line(samples(n,u=>path(mix(a,d,u),sideEnd+.016,.007)),.012,t==='cruiser'?chrome:paint,6);
          }
        }
      }
      if(b.mid){
        // Opaque structural ribs support the canopy. Side glass is inset
        // between the painted shoulder return and its narrow gasket.
        if(!metal){
          const edge0=(u)=>wind?.024+.127*u*u:back?.031+.096*(1-u)**2:express?.073:.041;
          b.grid(n,2,paint,(u,v)=>path(mix(a,d,u),edge0(u)*v,.008),k>0);
          b.line(samples(n,u=>path(mix(a,d,u),edge0(u),.012)),.008,trim,5);
        }
        if(service){
          b.grid(2,4,paint,(u,v)=>path(mix(a,d,.3+.7*u),header*v,.012));
          b.grid(1,4,carbon,(u,v)=>path(mix(a,d,.301+.334*u),header*(.238+.653*v),.024));
          b.line(samples(9,v=>path(mix(a,d,.95),header*v,.023)),.011,trim,5);
          b.line(samples(4,v=>path(mix(a,d,.736),.139+.082*v,.027)),.024,titanium,6);
          b.grid(3,1,stripe,(u,v)=>path(mix(a,d,.32+.616*u),header*(.026+v*.047),.024));
        }
        if(metal&&b.high){
          const color=t==='interceptor'?ivory:t==='cruiser'?titanium:carbon;
          b.grid(16,4,color,(u,v)=>path(mix(a,d,.058+.822*u),.295+.418*v-.135*u,.014));
          for(let i=0;i<8;i++){
            const u=mix(a,d,.139+.084*i);
            b.grid(1,6,black,(q,v)=>path(u+q*.007,.345+v*.263-.096*i/8,.021));
          }
          b.grid(11,1,stripe,(u,v)=>path(mix(a,d,.13+.736*u),.683+v*.047-.125*u,.02));
        }
      }
      if(hinge){b.move();g.move()}
    }
    if(b.high){
      const border=express?.052:.025;
      const rim=t==='cruiser'?chrome:sport?paint:carbon;
      b.grid(72,2,deep,(u,v)=>{
        const p=path(u,0,.021);
        p[0]+=k*(.055-v*.05);p[1]+=(v-.5)*.107;return p;
      });
      b.line(samples(72,u=>path(u,.019,.034)),border*.672,rim,7);
      if(t==='cruiser')b.line(samples(48,u=>path(u,.006,.063)),.013,stripe,6);
      for(const u of [stern,windscreen])b.line(samples(12,v=>path(u,v,.012)),border,paint,6);
      if(livery(s)&&!s.bus)b.grid(30,1,stripe,(u,v)=>path(mix(stern,windscreen,u),.601+v*.119,.007));
      if(t==='air_taxi'||t==='medevac'||s.rail){
        const x=k*B*.458,y=H-.033,z=(A+D)/2;
        b.box(x,y,z,.139,.138,(D-A)*.519,carbon,0,0,0,.046);
        b.box(x,y+.069,z,.081,.025,(D-A)*.489,t==='medevac'?signal:running);
      }
    }
  }
}

function interior(b,g,s){
  if(b.high&&s.type==='skimmer')return flightDeck(b,g,s);
  const {seatX:X,seatY:Y,seatZ:Z,B,floor,hip:H,l}=s;
  const express=s.bus||s.rail;
  const rows=express?Math.min(13,Math.floor((Z-s.aft-.4)/.911)):wide(s)&&!s.groundPod||s.type==='cruiser'?2:1;
  const seat=s.type==='cruiser'?cabinTrim:s.type==='medevac'?ivory:leather;
  const depth=s.bow-s.aft;
  b.box(0,floor+.117,(s.aft+s.bow)/2,1.23*B,.16,depth*.8,black);
  const cowl=Z+(s.groundPod?.306:.58);
  const rear=Z-(rows-1)*.911-.401;
  // Moulded instrument binnacle, forward avionics deck and aft bulkhead.
  for(const k of sides){
    b.grid(9,5,carbon,(u,v)=>{
      const dz=mix(cowl-.127,s.bow,u);
      return [k*B*v*mix(.687,dart(s)?.326:.552,u),H-.052-u*(H-floor)*.24-.064*v*v,dz];
    });
    b.box(k*B*.591,H-.161,(rear+Z+.173)*.5,.094,.197,Z+.173-rear,deep,0,0,0,.038);
  }
  b.box(0,H-.194,cowl-.042,1.197*B,.449,.238,black,0,0,0,.043);
  b.box(0,H-.014,rear,1.34*B,.529,.186,carbon,0,0,0,.05);
  b.box(0,H-.039,cowl,1.25*B,.207,.353,carbon,.15,0,0,.052);
  if(b.high){
    for(const k of sides){
      b.grid(13,7,trim,(u,v)=>{
        const side=mix(.64,dart(s)?.296:.411,u);
        return [k*B*v*side,H+.038-u*.174-.063*v*v+.018*sin(PI*v),mix(cowl+.052,s.bow,u)];
      });
      for(let j=0;j<7;j++)b.box(k*B*.311,H+.039-.008*j,cowl+.191+j*.032,B*.327,.015,.016,black);
    }
  }
  for(let row=0;row<rows;row++)for(const k of sides){
    const x=X*k,z=Z-.911*row;
    b.box(x,Y+.21,z-.219,.475,.638,.133,seat,-.204,0,0,.068);
    if(!b.high&&express)continue;
    b.box(x,Y-.042,z,.496,.123,.49,seat,0,0,0,.053);
    b.box(x,Y+.586,z-.276,.273,.202,.147,seat,-.14,0,0,.052);
    if(!b.high||row>1)continue;
    for(const i of sides){
      b.box(x+i*.205,Y+.191,z-.143,.096,.558,.153,trim,-.214,0,0,.037);
      b.box(x+i*.137,Y+.223,z-.128,.022,.469,.029,carbon,-.17);
    }
  }
  if(!b.high)return;
  b.box(0,Y+.015,Z+.057,.223,.246,.853,trim,0,0,0,.043);
  b.rod([X,Y+.162,Z+.49],[X,Y+.283,Z+.379],.054,titanium,10);
  b.line([[X-.133,Y+.344,Z+.379],[X-.117,Y+.211,Z+.379],[X+.117,Y+.211,Z+.379],[X+.133,Y+.344,Z+.379]],.019,black,8);
  for(const k of sides){
    b.box(X*k,H+.012,cowl-.183,.37,.125,.092,trim,-.39,0,0,.024);
    b.box(X*k,H+.023,cowl-.227,.321,.089,.017,screen,-.39);
  }
  for(let i=0;i<4;i++)b.box(0,Y+.151,Z-.186+i*.057,.162,.02,.018,i===1?ion:steel);
  // In-cabin volumetric guidance display, with two separated depth planes.
  const y=H+.213;
  b.box(0,H+.059,cowl-.041,.368,.03,.153,black,0,0,0,.012);
  for(let i=0;i<3;i++)b.line(samples(21,u=>[.12*sin(u*4.62+i),y+.005*i+.069*cos(u*4.62+i),cowl-.017+i*.026]),.0029,i===1?screen:ion,4);
  for(const k of sides)b.line([[0,y+.044,cowl-.082],[k*.045,y-.018,cowl-.049],[0,y-.002,cowl-.025]],.004,signal,4);
}
function outrigger(b,s,[z,x,r,y],k){
  const {B,hip:H,floor:Y}=s;
  const heavy=s.type==='hauler'||s.type==='heavy_lift'||s.type==='medevac',sweep=dart(s)?.546:.188;
  const root=B*.44;
  const rootWidth=Math.min((heavy?.98:1.236)*r,.784*(s.l-Math.abs(z)));
  const nose=z>0?-.212:.371;
  const height=s.drone?y:mix(Y,H,.8);
  const path=(u,v,sign)=>{
    const width=mix(rootWidth,.521*r,u);
    const camber=(sign*mix(.183,.152,u)*(.452+.548*sin(PI*v))+.034*sin(v*PI))*r;
    return [k*mix(root,x-.763*r,u),mix(height,y,u)+camber,z+(1-u)*nose*r+width*(2*v-1)];
  };
  for(const i of sides){
    b.grid(b.mid?4:1,b.mid?8:1,i>0?paint:carbon,(u,v)=>path(u,v,i));
    b.grid(b.mid?4:1,1,i>0?titanium:trim,(u,v)=>path(u,i>0?1:0,2*v-1));
  }
  if(b.high){
    for(const u of [.61,.839])b.line(samples(10,v=>path(u,v,1)),.006,trim,5);
    b.grid(4,1,accent(s),(u,v)=>{const p=path(.46+u*.075,v,1);p[1]+=.006;return p});
    if(heavy)b.rod([k*root,Y+.219,z],[k*(x-r*.884),y-.097,z],.07*B,titanium,10,.087*B);
  }
}
function stabilizer(b,s,k){
  const {l,B,hip:H}=s,t=s.type,ext=t==='interceptor',cargo=t==='hauler',span=ext?1.11:t==='cruiser'?.276:cargo?.51:.641;
  const x=B*(ext?.69:.571),z=-l*.692;
  const p=(u,v,w)=>[k*(x+u*span*(ext?.941:.482)+(.035+.051*(1-u))*w*(.32+.68*sin(PI*v))),
    H-.139+span*u,z+.54*B*(2*v-1)*(1-.681*u)-u*l*.209];
  for(const side of sides){
    b.grid(2,b.high?8:2,paint,(u,v)=>p(u,v,side));
    b.grid(1,b.high?8:2,titanium,(u,v)=>p(side>0?1:0,v,2*u-1));
    b.grid(1,1,carbon,(u,v)=>p(u,side>0?1:0,v*2-1));
  }
  if(b.mid){
    if(b.high&&span>.57){
      b.grid(8,5,stencil,(u,v)=>p(.15+v*.28,k>0?.72-u*.61:.11+u*.61,1.084),false,marking(t));
      b.line(samples(8,u=>p(u,.243,1.03)),.004,carbon,4);
    }
    b.grid(1,5,accent(s),(u,v)=>p(.712+.124*u,v,1.06));
    b.line(samples(5,v=>p(1,.19+.619*v,0)),.013,ext?signal:tail,5);
  }
}
function drone(b,s){
  const {height:h,type:t,B,l,hip:H}=s,eye=t==='observer',cargo=t==='heavy_lift',y=eye?.484:h*.696;
  if(eye){
    b.blob(0,y,-.035,.446,.302,.415,paint,24,13);
    b.rod([0,y,.228],[0,y,.386],.246,carbon,28,.221);
    b.rod([0,y,.38],[0,y,.413],.201,titanium,28,.183);
    b.rod([0,y,.411],[0,y,.419],.169,signal,28,.167);
    b.blob(0,y,.422,.15,.15,.098,glassDark,20,12);
    b.blob(0,y,.503,.047,.047,.021,signal);
    if(b.mid){
      for(const phi of [.274,1.23,-.47])b.line(samples(39,u=>[
        .448*cos(u*TAU)*cos(phi),y+.303*sin(phi),-.035+.417*sin(u*TAU)*cos(phi)]),.005,carbon,5);
      for(const k of sides){
        b.rod([k*.115,y+.19,.127],[k*.144,y+.23,.203],.038,trim,12,.023);
        b.rod([k*.144,y+.23,.203],[k*.144,y+.23,.211],.02,signal,9);
      }
    }
    for(const k of sides){
      b.rod([.33*k,y,0],[.514*k,y,0],.172,carbon,16,.147);
      b.rod([.509*k,y,0],[.54*k,y,0],.132,steel,16,.115);
      b.rod([.538*k,y,0],[.556*k,y,0],.088,ion,16);
      b.rod([.549*k,y,0],[.563*k,y,0],.073,carbon,16);
      b.rod([.561*k,y,0],[.567*k,y,0],.028,chrome,16);
      if(b.high)for(let j=0;j<14;j++){
        const a=TAU*j/14;
        b.rod([.488*k,y+.157*cos(a),.157*sin(a)],[.53*k,y+.123*cos(a),.123*sin(a)],.007,heat,4);
      }
    }
    if(b.high)b.grid(8,4,stencil,(u,v)=>[.313*(u-.5),y+.081*(v-.5),-.455+.026*(2*u-1)**2],false,marking(t));
  }else{
    const a=cargo?.58:.238;
    b.box(0,y,0,B*1.678,.61*a,l*1.821,paint,0,0,0,.126);
    b.box(0,y-.21*a,0,B*1.73,.227*a,l*1.57,trim,0,0,0,.046);
    b.box(0,a+.039,0,B*1.41,1.77*a,l*1.294,bed,0,0,0,.06);
    for(const k of sides){
      for(const z of [-.451,.451])b.box(k*B*.732,a+.096,z*l,.055,1.94*a,.108,accent(s));
      b.box(k*B*.634,y,l*.908,.139,.037,.037,running);
      b.box(k*B*.634,y,-l*.908,.106,.034,.037,tail);
      b.grid(1,1,stencil,(u,v)=>[k*.72*B,.81*a+.45*a*v,k*(.5-u)*.779*l],false,marking(t));
      for(const pair of s.fans)outrigger(b,s,pair,k);
    }
  }
}
function bike(b,g,s){
  b.box(0,.699,-.182,.399,.191,.994,black,0,0,0,.078);
  b.box(0,.47,0,.498,.346,2.03,carbon,0,0,0,.087);
  for(const k of sides){
    b.rod([0,.578,k*.339],[0,.526,k*1.313],.322,paint,14,.181);
    b.box(k*.355,.504,0,.147,.153,1.83,paint,0,.044*k,0,.052);
    b.box(k*.35,.591,0,.093,.037,1.76,titanium);
    b.rod([k*.12,.576,-.52],[k*.549,.469,-1.32],.107,carbon,12,.074);
    b.box(k*.434,.439,.056,.178,.069,.456,trim);
    b.rod([0,.81,.49],[k*.401,1.062,.419],.029,steel);
    b.rod([k*.319,1.03,.38],[k*.49,1.053,.33],.031,black);
    b.box(k*.092,.607,1.336,.124,.047,.036,running);
    b.box(k*.092,.607,-1.336,.124,.047,.036,tail);
  }
  for(const k of sides){
    for(const [x,y,z,r] of s.fx){
      const fair=(u,v)=>[k*(r*.997*cos((u-.5)*PI)*(.9+.11*v)+.028),
        .417+v*(.298-.121*u)+.081*sin(PI*u),z+sin((u-.5)*PI)*r*1.08];
      b.grid(b.high?16:6,3,paint,fair);
      b.grid(8,1,titanium,(u,v)=>{const p=fair(u,.21+v*.077);p[0]+=k*.005;return p});
      b.grid(8,1,carbon,(u,v)=>{const p=fair(u,1);p[0]*=1-v;p[1]+=.064*v;return p});
      b.rod([x,y+.034,z],[x,y+.058,z],r*1.018,titanium,24);
      b.rod([x,y+.057,z],[x,y+.078,z],r*1.007,ion,24);
    }
    b.box(k*.371,.731,.737,.134,.189,.591,carbon,.21,k*.092,.047,.044);
    b.grid(1,1,stencil,(u,v)=>[k*.449,.704+.089*v,.742+k*(.5-u)*.47],false,marking('bike'));
    b.rod([k*.454,1.051,.359],[k*.471,1.062,.554],.012,steel);
    b.blob(k*.47,1.08,.565,.076,.029,.054,carbon);
    b.rod([k*.331,.519,-.29],[k*.447,.776,-.898],.046,steel,8,.033);
    b.box(k*.296,.847,-.934,.196,.096,.776,paint,.171,k*.112,0,.041);
    b.box(k*.306,.915,-1.246,.149,.044,.084,tail);
    b.box(k*.247,.817,.976,.141,.081,.14,black,0,0,0,.034);
    b.box(k*.247,.819,1.05,.102,.029,.031,running);
    b.line(samples(7,u=>[k*(.297-.128*u),.892+.349*u,.851-.346*u]),.014,titanium);
  }
  b.box(0,.867,.756,.363,.37,.638,paint,.293,0,0,.136);
  b.box(0,.974,.459,.276,.093,.142,carbon,-.41,0,0,.041);
  b.box(0,.995,.403,.218,.064,.025,screen,-.41);
  b.box(0,.777,-.646,.38,.119,.417,leather,.25,0,0,.055);
  g.grid(9,5,b.mid?clear[0]:glassDark,(u,v)=>[(2*u-1)*(.297-.128*v),.892+.349*v,.999-.346*v-.148*(2*u-1)**2]);
}
function distant(b,s){
  const {B,hip:H,height:h,l,type:t}=s;
  const size=s.drone?.719:1;
  const z=[-l,-.53*l,.45*l,l],w=[.32,1,.92,dart(s)?.093:.436];
  b.grid(6,3,paint,(u,v,i,j)=>[w[j]*B*sin(TAU*u),H*.703+H*.358*cos(TAU*u),z[j]]);
  b.grid(4,3,glassDark,(u,v,i,j)=>[B*.74*sin(PI*u*2),H*.84+(h-H*.84)*(.5+.5*cos(TAU*u))*[0,1,1,0][j],z[j]]);
  if(s.fans.length)for(const k of sides){
    if(dart(s)||t==='cruiser'){
      const side=t==='cruiser'?.764:t==='skimmer'?.306:.682;
      const verts=[[-.93,-side,-side*.418,.065],[-.696,-.551,.833,.913]];
      b.grid(3,2,paint,(u,v,i,j)=>[k*mix(s.w,.57*B,v),H*(.628+.312*(j%2)),l*mix(verts[0][i],verts[1][i],v)]);
    }else if(s.bus){
      b.quad([0,1.69,6.296],[s.w*k,1.829,-1.621],[s.w*k,1.811,-5.746],[0,1.37,-6.38],paint);
    }else{
      const rise=t==='air_taxi'||t==='hauler'||t==='medevac'?h*.915:H*.913;
      b.quad([.643*k*B,rise,-l*.683],[.742*k*s.w,rise,-l*.656],[.742*k*s.w,rise,l*.656],[.643*k*B,rise,l*.683],carbon);
    }
    if(s.tilt||t==='hauler'||t==='medevac'||s.drone)for(const [z,x,r,y] of s.fans){
      if(s.tilt)b.move(30,k*x,y,z);
      b.grid(6,1,paint,(u,v)=>[k*x+r*cos(TAU*u),y+r*(v-.5)*.4,z+r*sin(TAU*u)]);
      b.move();
    }
  }
  for(const k of sides)b.quad([-B*.48,H*.738,k*l],[B*.48,H*.738,k*l],[B*.48,H*.929,k*l],[-B*.48,H*.929,k*l],k>0?running:tail);
}
export function airframe(b,g,s){
  if(b.lod===3){distant(b,s);return}
  if(s.drone)drone(b,s);
  else if(s.bike)bike(b,g,s);
  else hull(b,g,s);
  if(!s.rail)propulsion(b,g,s);
  else{
    // One instanced carriage serves both cabs and the passenger coaches.
    // Sleeves bridge the tapered ends at each internal articulation. The
    // outward-facing ends of the two driving cars keep the panoramic cabs.
    for(const k of sides){
      b.move(k===1?26:27,0,1.38,k*s.l);
      const start=k>0?4.856:6.215;
      const form=[[0,.26,carbon],[1.08,.26,trim],[1.49,.47,trim],[1.68,.892,paint],
        [1.68,1.21,paint],[1.684,1.289,accent(s)],[1.573,1.527,paint],[1.43,1.614,paint],
        [1.346,2.804,glassDark],[1.204,3.205,glassDark],[.897,3.493,paint],[.535,3.586,paint],[0,3.623,paint]];
      for(const sign of sides)for(let j=1;j<form.length;j++){
        const [x,y,material]=form[j],[a,c]=form[j-1];
        b.grid(1,1,material,(u,v)=>[sign*mix(a,x,v),mix(c,y,v),k*mix(start,8.934,u)]);
        b.grid(1,1,carbon,(u,v)=>[sign*mix(a,x,v)*u,mix(c,y,v),k*8.935]);
        if(b.mid&&material===glassDark){
          const bays=k>0?4:3;
          for(let i=0;i<=bays;i++)b.grid(1,1,carbon,(u,v)=>[sign*(mix(a,x,v)+.005),mix(c,y,v),
            k*(mix(start,8.879,i/bays)+.084*u)]);
        }
      }
      b.box(0,1.906,k*s.l,2.615,2.807,.444,carbon,0,0,0,.227);
      b.box(0,.527,k*s.l,.597,.393,.453,titanium);
      if(b.mid)for(let i=0;i<4;i++)b.box(0,1.91,k*(s.l-.012+i*.059),2.687,2.889,.028,trim);
      b.move();
    }
    for(const k of sides){
      b.box(k*.721,.324,0,.317,.385,16.49,carbon,0,0,0,.097);
      b.box(k*.876,.297,0,.091,.064,15.73,ion);
      if(b.mid)for(let i=-2;i<=2;i++)b.box(k*.641,.132,3.17*i,.391,.159,1.596,titanium,0,0,0,.044);
    }
  }
}
