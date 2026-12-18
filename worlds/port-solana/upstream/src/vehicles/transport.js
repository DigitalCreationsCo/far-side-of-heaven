import {surface,paint,black,trim,steel,chrome,ivory,rubber,mix,clamp,PI,TAU,screen} from './geometry.js';
import {accent,carbon,titanium,heat,ion,signal,running,tail,flash,stencil,glassDark,nav} from './propulsion.js';
import {marking,rescueSeal} from './markings.js';

const {cos,sin,sqrt,abs,hypot}=Math,sides=[-1,1];
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const list=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const hiVis=surface(0xdafa35,.27,.185,0,20);
const lamp=surface(0xffe4bc,.21,.13,0,19),lining=surface(0xe3e6df,.43,.21);
const bay=surface(0x8d9f9f,.46,.244),bronze=surface(0xb67838,.281,.716);

// Annular loft from the exact pressure and suction edges of the inlet to
// the lifting-body planform. Adjacent cells share the same foil section.
function inlet(b,s,k,fan,outline,section,edge,medical=false){
  const [z,x,r,y]=fan,offset=medical?.128:0;
  if(b.high){
    // A long leading edge can subtend only a few degrees of the bore.
    // Subdivide high-curvature sectors to keep the circular inlet round.
    const expanded=[],ids=[];
    for(let i=0;i<outline.length-1;i++){
      ids.push(expanded.length);
      const [a,c]=outline[i],[d,f]=outline[i+1];
      const angle=Math.acos(clamp(((a-x)*(d-x)+(c-z)*(f-z))/(hypot(a-x,c-z)*hypot(d-x,f-z)),-1,1));
      const count=Math.max(1,Math.ceil(angle/.078));
      for(let j=0;j<count;j++)expanded.push([mix(a,d,j/count),mix(c,f,j/count)]);
    }
    ids.push(expanded.length);expanded.push(outline.at(-1));
    edge=edge.map(([a,d,m])=>[ids[a],ids[d],m]);outline=expanded;
  }
  const n=outline.length-1;
  const rays=outline.map(([X,Z])=>{
    const length=hypot(X-x,Z-z);
    return [(X-x)/length,(Z-z)/length,length];
  });
  const skin=(i,v,sign,off=0)=>{
    const [dx,dz,length]=rays[i];
    const bore=(sign>0?.878:.961)*r;
    // Keep the metal reveal narrow even on the bus's long inner chord.
    const spacing=Math.min(1,.68/Math.max(.01,length-bore));
    const radius=mix(bore,length,v*mix(spacing,1,ease((v-.05)/.47)));
    const X=x+dx*radius,Z=z+dz*radius;
    const lip=y+r*(sign>0?.204+offset:-.227-offset);
    let outer=section(X,Z,sign);
    if(medical){
      const roll=ease((length-radius)/.426);
      const centre=(section(X,Z,1)+section(X,Z,-1))*.5;
      outer=mix(centre+sign*.036,outer,roll);
    }
    const h=mix(lip,outer,ease((radius-bore)/Math.max(.034,Math.min(.438,length-bore))));
    return [k*X,h+off,Z];
  };
  for(const side of sides){
    const rows=b.high?[[0,.027,titanium,1],[.027,.044,trim,1],[.044,.523,paint,6],[.523,.527,carbon,1],...(medical?[[.527,.721,paint,3],[.721,.742,hiVis,1],[.742,.811,paint,2],[.811,.906,accent(s),3],[.906,.953,hiVis,2],[.953,1,paint,2]]:[[.527,.904,paint,6],[.904,.941,accent(s),1],[.941,1,paint,3]])]:
        b.mid?[[0,.12,carbon,1],[.12,.91,paint,4],[.91,1,medical?hiVis:accent(s),1]]:[[0,1,paint,1]];
    for(const [a,d,mat,res] of rows){
      const u=(i,v)=>skin(i,mix(a,d,v),side);
      b.loft(n,side===1?res:Math.min(res,2),side===1?mat:carbon,(t,v,i)=>u(i,v),k*side>0,
        (t,v,i)=>[u((i+1)%n,v),u((i+n-1)%n,v),u(i,v+.001),u(i,v-.001)]);
    }
  }
  // Only perimeter faces get a closing edge. Internal pitch boundaries
  // remain tangent where consecutive fans share the same load-bearing spar.
  if(medical)b.panel(n,1,carbon,(u,v,i)=>skin(i,1,v?1:-1));
  for(const [a,d,mat] of edge){
    if(!medical)b.grid(d-a,1,carbon,(u,v,i)=>skin(i+a,1,v?1:-1));
    if(b.mid)b.grid(d-a,1,mat,(u,v,i)=>skin(i+a,.991+.007*v,1,.005));
  }
  if(!b.high)return;
  for(let i=3;i<n;i+=Math.max(7,Math.floor(n/8))){
    b.line(list(9,t=>skin(i,t,1,.003)),.0027,trim,4);
    for(const v of [.122,.818]){
      const p=skin(i+1,v,1,.003);
      b.rod(p,[p[0],p[1]+.005,p[2]],.009,steel,6);
    }
  }
}
export function arc(b,s,k){
  const beam=[.893,2.891,4.331,5.88],n=b.high?23:b.mid?9:3;
  const leading=x=>6.295-7.916*clamp((x-.893)/4.987)**1.31;
  const trailing=x=>-6.357+.794*((x-.893)/4.987);
  const section=(x,z,d)=>{
    const u=clamp((z-trailing(x))/(leading(x)-trailing(x)));
    const span=clamp((x-.893)/4.987);
    const fin=ease((x-5.23)/.652);
    const chord=sqrt(Math.max(0,1-u))*(.109+.938*u);
    const keel=.311*(1-span)**2;
    return 1.51+.067*sin(u*PI)+.246*fin*fin-.204*u*u+
      d*(.038+(.4*chord+.367*keel)*ease((5.88-x)/.361)*ease(u*6.9));
  };
  for(let i=0;i<3;i++){
    const A=beam[i],B=beam[i+1];
    const outline=list(n*4,t=>{
      const q=t*4,p=Math.floor(q),f=q-p;
      const x=p===0?mix(A,B,f):p===1?B:p===2?mix(B,A,f):A;
      return [x,p===1?mix(leading(B),trailing(B),f):p===2?trailing(x):p===3?mix(trailing(A),leading(A),f):leading(x)];
    });
    const edge=[[0,n,running],[2*n,3*n,tail]];
    if(i===2)edge.push([n,2*n,ion]);
    inlet(b,s,k,s.fans[i],outline,section,edge);
  }
  if(!b.mid)return;
  const top=(x,z,h=0)=>[k*x,section(x,z,1)+h,z];
  for(const d of [.11,.153]){
    b.line(list(41,t=>{const x=1.296+t*4.52;return top(x,leading(x)-d,.01)}),.012,d>.13?titanium:ion,6);
  }
  if(b.high){
    for(const x of [2.11,2.87,3.71,4.28]){
      const z=leading(x)-.247;
      b.line(list(19,t=>top(x,mix(-3.07,z,t),.007)),.0039,carbon,5);
    }
    b.grid(12,2,stencil,(u,v)=>top(2.654-.304*v,-1.437-k*(u-.5)*1.532,.022),false,marking('air_bus'));
    // Two navigation beacons recessed into each upturned winglet.
    for(const z of [-2.31,-5.043]){
      const h=section(5.832,z,1);
      b.blob(5.828*k,h,z,.049,.073,.237,carbon);
      b.blob(5.868*k,h+.018,z,.039,.047,.168,z< -3?flash:nav[+(k>0)]);
    }
  }
}
export function vigil(b,s,k){
  const n=b.high?120:b.mid?42:15;
  const points=[[.813,3.071],[1.787,2.623],[3.041,1.847],[3.675,1.162],[3.86,.35],[3.774,-.754],
    [3.423,-1.669],[2.733,-2.28],[1.536,-3.447],[.805,-3.566],[.765,-1.47],[.649,1.29]];
  const outline=list(n,t=>{
    const u=t*points.length,p=Math.floor(u)%points.length,f=u-Math.floor(u);
    const a=points[p],c=points[(p+1)%points.length],d=points[(p+2)%points.length];
    return a.map((x,i)=>.5*((1-f)**2*x+(1+2*f*(1-f))*c[i]+f*f*d[i]));
  });
  const section=(x,z,d)=>{
    const root=ease((2.287-x)/1.481),end=ease((abs(z)-1.43)/2.1);
    const thickness=.406+.587*root-.312*ease((x-3.37)/.49)-.207*end;
    return 1.339+root*(.104-.083*z)-.233*end+d*thickness;
  };
  inlet(b,s,k,s.fans[0],outline,section,[[0,Math.round(n*.201),running],[Math.round(n*.36),Math.round(n*.605),tail]],true);
  if(!b.mid)return;
  const top=(x,z,h=0)=>[k*x,section(x,z,1)+h,z];
  // A swept transfer follows the port and starboard shoulders. Clip its
  // corners in the patch geometry to keep the edges off the fan throat.
  const badge=(u,v,h)=>{
    const inset=.071*clamp(1-Math.min(v,1-v)*8);
    const x=1.437+.581*(1-v),z=2.037-.269*(1-v)+.64*k*(.5-u)*(1-inset*2);
    return top(x,z,h);
  };
  b.grid(12,16,stencil,(u,v)=>badge(u,v,.012),false,rescueSeal);
  for(let i=0;i<3;i++)b.grid(7,2,hiVis,(u,v)=>top(1.38+.654*u,-2.355+.318*u-.125*i+.07*v,.014));
  b.blob(3.824*k,1.348,.156,.049,.075,.21,carbon);
  b.blob(3.852*k,1.36,.172,.041,.045,.117,nav[+(k>0)]);
  b.grid(12,2,stencil,(u,v)=>top(1.716-v*.167,-1.978-k*(u-.5)*.902,.02),false,marking('medevac'));
}

// The rescue compartment is hollow. Rear upper hatch and lower ramp split
// across the loading sill, powered independently of the two flight hatches.
export function rescueBay(b,s){
  const Z=-3.587,Y=.594;
  const cap=(t,u)=>{
    const z=mix(Z,-.422,u);
    const w=1.148+.124*sin(PI*u)-.094*(1-u)**4;
    const section=v=>Math.sign(v)*abs(v)**.716;
    return [w*section(sin(t)),1.533+(.997+.152*sin(PI*u)-.061*(1-u)**4)*section(cos(t)),z];
  };
  const n=b.high?62:b.mid?24:9;
  b.panel(n,b.high?17:5,paint,(t,u)=>cap(t*TAU,u));
  b.grid(n,1,carbon,(t,v)=>{const p=cap(t*TAU,1);return [v*p[0],mix(1.531,p[1],v),p[2]]});
  for(const side of sides){
    const path=(v,q=0)=>{const p=cap(v*TAU,q);return [.964*p[0],1.533+.96*(p[1]-1.533),p[2]]};
    if(side<0)b.panel(n,b.mid?7:2,bay,(u,v)=>path(u,v),true);
    b.box(side*.907,1.52,-2.02,.146,1.317,2.84,lining,0,0,0,.066);
    b.box(side*.805,1.897,-2.115,.077,.049,2.62,lamp);
    b.box(side*.826,1.235,-1.562,.117,.834,1.81,bay,0,0,0,.054);
    b.box(side*.737,1.41,-1.641,.063,.369,.616,carbon);
    if(b.high)for(let i=0;i<5;i++){
      b.box(side*.7,1.282+.041*i,-1.64,.011,.014,.51-i*.036,i===1?signal:ion);
      b.box(side*.727,.917,-1.06-i*.316,.062,.253,.294,lining,0,0,0,.032);
    }
    b.box(side*.956,1.575,Z-.038,.124,1.046,.08,rubber,0,0,0,.034);
    b.box(side*.955,1.663,Z-.086,.051,.641,.023,tail);
    b.box(side*.947,1.081,Z-.086,.052,.146,.026,running);
    if(b.mid){
      b.line(list(27,t=>path(t*.5+(side>0?0:.5))),.043,carbon,7);
      b.grid(26,1,accent(s),(u,v)=>{const p=cap((u*.5+(side>0?0:.5))*TAU,.032+.121*v);p[0]*=1.004;p[1]+=.012;return p});
      b.grid(26,1,hiVis,(u,v)=>{const p=cap((u*.5+(side>0?0:.5))*TAU,.156+.041*v);p[0]*=1.004;p[1]+=.01;return p});
      b.box(side*.497,2.362,-2.09,.133,.033,2.545,lamp);
    }
  }
  b.box(0,.689,-2.036,1.58,.142,3.19,carbon);
  b.box(0,.611,Z-.079,1.46,.219,.278,titanium,0,0,0,.047);
  for(const k of sides){
    b.rod([k*.403,.641,Z-.081],[k*.749,.641,Z-.081],.069,bronze,12);
    b.rod([k*.551,2.382,Z-.145],[k*.731,2.382,Z-.145],.074,titanium,12);
    b.box(k*.722,.732,Z-.034,.118,.082,.191,signal,0,0,0,.03);
    b.box(k*.756,1.449,-2.777,.096,.908,.094,heat,0,0,0,.045);
  }
  b.box(0,1.597,-.533,1.661,1.699,.106,lining);
  b.box(0,1.762,-.632,.785,.497,.066,trim);
  b.box(0,1.762,-.671,.736,.445,.019,screen);
  if(b.mid){
    b.box(0,.936,-2.331,.752,.083,2.229,heat,0,0,0,.039);
    b.box(0,1.036,-2.291,.665,.167,2.077,ivory,0,0,0,.082);
    b.box(0,1.143,-1.52,.534,.143,.371,lining,-.129,0,0,.071);
    for(const z of [-2.87,-2.162])b.box(0,1.118,z,.673,.024,.088,carbon);
    for(const k of sides){
      b.rod([k*.35,.875,-3.331],[k*.35,.875,-1.246],.029,titanium);
      b.rod([k*.376,1.171,-3.297],[k*.376,1.171,-1.82],.017,steel);
      for(const z of [-3.27,-1.91])b.rod([k*.376,.77,z],[k*.376,1.17,z],.022,heat);
    }
  }
  for(const q of [0,1]){
    const h=q?2.472:Y;
    b.move(q?41:40,0,h,Z);
    const lid=(u,v,off=0)=>{
      const a=2*u-1;
      const p=a*(.563+.415*sqrt(v));
      return [p,mix(h,1.43,v)+(q?-1:1)*a*a*.17*(1-v),Z-.061-.126*(1-a*a)*sin(v*1.587)-off];
    };
    b.grid(16,6,paint,(u,v)=>lid(u,v));
    b.grid(16,6,carbon,(u,v)=>lid(u,v,-.078));
    b.grid(16,1,trim,(u,v)=>lid(u,1,-v*.077));
    if(b.mid){
      b.grid(17,1,accent(s),(u,v)=>lid(u,.59+v*.232,.006));
      b.grid(17,1,hiVis,(u,v)=>lid(u,.826+v*.055,.007));
      for(const k of sides){
        b.line(list(13,t=>lid(k>0?1:0,t,.008)),.022,trim,6);
        b.line(list(12,t=>lid(.5+k*.402,t,-.081)),.015,q?lamp:signal,5);
      }
      if(q){
        b.grid(16,2,glassDark,(u,v)=>lid(.164+.672*u,.232+.279*v,.012));
        b.grid(12,1,stencil,(u,v)=>lid(.763-.526*u,.761-.146*v,.017),false,marking('medevac'));
      }else for(let i=0;i<7;i++)b.grid(12,1,steel,(u,v)=>lid(.123+.754*u,.15+i*.119+.014*v,-.086));
    }
    b.move();
  }
}


// Twin longitudinal spars carry the static load to four exposed capstans.
// The sling and its lower connections leave with the detachable cargo pod.
export function gantry(b,s,k){
  const centre=k*.629;
  const section=(u,v,h=0)=>{
    const scale=(.842+.157*sin(PI*u))*(1-.895*ease((u-.809)/.19));
    const pad=ease((u-.637)/.302);
    return [centre+k*(.452*scale+h)*sin(TAU*v),
      3.867-1.041*pad+.119*sin(PI*u)+(.448*scale+h)*cos(TAU*v),
      -4.668+u*8.728];
  };
  b.panel(b.high?24:9,b.high?27:8,paint,(u,v)=>section(v,u));
  for(const u of [0,1]){
    b.grid(18,1,carbon,(t,v)=>{const p=section(u,t);return [mix(centre,p[0],v),mix(3.867-1.041*u,p[1],v),p[2]]});
  }
  b.rod([centre,3.467,-4.523],[centre,3.456,1.945],.091,steel,9);
  for(const [z,X,r,y] of s.fans){
    const a=[k*.603,y-.084,z],d=[k*(X-r+.067),y,z];
    const top=(u,v,h=0)=>[k*(.706+1.186*u),y-.072+.072*u+(.293-u*.107+h)*cos(TAU*v),
      z+(.676-.272*u+h)*sin(TAU*v)];
    b.panel(b.high?24:7,b.high?6:1,carbon,(u,v)=>top(v,u));
    b.grid(9,1,paint,(u,v)=>top(.608+v*.224,-.25+.5*u,.012));
    b.rod(a,d,.177,titanium,10,.184);
    if(!b.mid)continue;
    for(const t of sides)b.rod([k*.621,3.448,z+.37*t],[k*1.893,3.846,z+.264*t],.079,heat,8,.096);
    b.grid(10,1,bronze,(u,v)=>top(.681+v*.059,-.25+.5*u,.026));
    b.rod([k*1.542,y+.167,z],[k*1.542,y+.239,z],.136,titanium,12);
    b.rod([k*1.542,y+.234,z],[k*1.542,y+.262,z],.088,bronze,8);
    if(b.high)for(const t of sides){
      b.rod([k*1.321,y+.137,z+.283*t],[k*1.321,y+.181,z+.283*t],.026,chrome,6);
      b.rod([k*1.728,y+.131,z+.273*t],[k*1.728,y+.156,z+.273*t],.016,chrome,6);
    }
  }
  if(b.mid){
    for(const u of [.03,.296,.559,.769])b.grid(24,1,accent(s),(f,v)=>section(u+v*.024,f,.009));
    b.grid(13,3,stencil,(u,v)=>section(.421+k*(.5-u)*.168,.046+.108*v,.011),false,marking('hauler'));
    for(const z of [-3.844,-1.371,.914]){
      b.rod([k*.215,3.679,z],[k*.887,3.613,z],.103,titanium,10);
      for(const side of sides)b.rod([k*.847,3.569,z+side*.483],[k*.805,3.135,z],.055,bronze,8);
    }
  }
  for(const z of [-3.908,.994]){
    // Cable drums, end cheeks, keyed shaft, ratchet and roller fairlead.
    const x=k*.835;
    b.rod([x*.76,3.342,z],[x*1.483,3.342,z],.169,titanium,18);
    for(const r of [.876,1.388])b.rod([x*r,3.342,z],[x*(r+.063),3.342,z],.229,heat,17);
    if(b.mid){
      for(let i=0;i<11;i++){
        const q=.942+i*.041;
        b.rod([x*q,3.342,z],[x*(q+.032),3.342,z],.18,steel,14,.181,false);
      }
      b.rod([x*1.442,3.342,z],[x*1.513,3.342,z],.163,carbon,12);
      b.rod([x*1.507,3.342,z],[x*1.533,3.342,z],.112,bronze,9);
      b.rod([x*1.532,3.342,z],[x*1.546,3.342,z],.068,black,6);
    }
    b.move(37);
    for(const h of sides){
      b.rod([x*1.193,3.353,z+.17*h],[k*1.212,2.365,z+.061*h],.0265,steel,8);
      b.rod([k*1.198,2.518,z+.074*h],[k*1.228,2.307,z+.058*h],.042,bronze,9);
      b.rod([k*.762,3.383,z+.148*h],[k*1.164,2.368,z-.025*h],.018,trim,7);
    }
    b.box(k*1.22,2.326,z,.189,.176,.297,bronze,0,0,0,.04);
    b.move();
  }
  b.box(k*.641,3.886,-4.681,.473,.062,.046,tail);
  b.rod([k*.57,3.86,2.091],[k*.809,2.365,2.344],.093,carbon,12,.138);
  b.rod([k*.57,3.61,2.346],[k*.998,2.091,1.773],.071,heat,10,.098);
  if(b.mid){
    b.rod([k*.647,3.714,-4.623],[k*.647,3.714,-4.738],.132,glassDark,12);
    b.rod([k*.647,3.714,-4.736],[k*.647,3.714,-4.754],.059,signal,12);
  }
}
export function backbone(b){
  b.box(0,3.933,-.675,.78,.746,7.379,carbon,0,0,0,.196);
  for(const z of [-4.042,-1.645,.706,2.22]){
    b.rod([-1.174,3.763,z],[1.174,3.763,z],.169,carbon,12);
  }
  if(!b.mid)return;
  b.box(0,4.308,-1.391,.168,.11,5.752,trim,0,0,0,.041);
  b.box(0,4.366,-1.391,.086,.013,5.578,signal);
  for(let j=0;j<9;j++)b.box(0,4.391,-3.85+j*.591,.568,.039,.158,titanium,.131,0,0,.023);
}
