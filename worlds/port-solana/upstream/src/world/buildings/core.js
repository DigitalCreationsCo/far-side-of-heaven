import {exchange} from './concourse.js';
import {Frame,COMPUTE,CERAMIC,SMART,BRONZE,ARC,STRIP,ION,CROWN,STONE,BEACON,ink} from './geometry.js';
import {skin,part,pearl,onyx,bone,brass,sun,ice,tau,bench,garden} from './forms.js';

// The opening is real. The reflected sky is visible through the axle. The
// conduits flanking the rotating yoke meet fixed bearings at 2,310 and 2,855 m.
function aperture(f){
  const a=f.at(0,2580,0),N=f.mid?88:56;
  f.b.action=[3,f.x,f.z,0];
  const point=(t,r,z=0)=>[Math.sin(t)*r,Math.cos(t)*r*.937-z*.349,Math.cos(t)*r*.349+z*.937];
  const band=(r,d,w,z,col,kind,start=0,end=N)=>{
    for(let i=start;i<end;i++)a.beam(point(i*tau/N,r,z),point((i+1.012)*tau/N,r,z),w,d,col,kind);
  };
  band(139,27,45,0,onyx,COMPUTE);
  band(155,6,29,0,pearl,CERAMIC);
  band(119,9,42,0,sun,ARC);
  for(const s of [-1,1]){
    band(137,6,9,s*24,brass,BRONZE);
    band(124,3.5,5,s*26,ice,ARC);
  }
  for(let j=0;j<2;j++){
    const k=j*N/2;
    band(173,12,22,0,pearl,CERAMIC,k-N/8,k+N/10);
    band(168,2.8,5,9,ice,ION,k-N/7,k+N/10);
    const s=j===0?1:-1;
    for(const side of [-1,1]){
      const p=[side*14,s*293,0],q=[side*54,s*160,s*58];
      a.beam(p,q,28,23,bone,CERAMIC);
      a.beam([side*8,s*297,0],[side*32,s*135,s*48],29,34,onyx,COMPUTE);
      a.beam([side*23,s*295,0],[side*68,s*151,s*55],4.2,4.2,sun,STRIP);
    }
    if(f.mid)for(let i=k-N/8;i<=k+N/10;i+=2){
      const t=tau*i/N;
      a.beam(point(t,144,0),point(t,180,0),21,3.2,brass,BRONZE);
    }
  }
  f.b.action=null;
}

// The service streets and all four flight levels continue through the
// precinct. Select the closest wide parcel to each pier on EVERY seed.
const anchors=[
  [-210,507],[-217,658],[41,236],[164,238],[425,415],[385,754],[157,898],[79,887],
  [-61,499],[-60,666],[256,518],[259,650]
];
export function precinct(plans){
  const core=plans.find(p=>p.lot.label==='stadium');
  if(!core)return;
  core.roots=[];
  for(const [x,z] of anchors){
    let best,range=64;
    for(const p of plans){
      if(p.mega||p.root||p.w<24||p.d<24||p.lot.padId!=null)continue;
      const dist=Math.hypot(x-p.x,z-p.z);
      if(dist<range){best=p;range=dist;}
    }
    if(best){
      best.root=true;
      core.roots.push(best);
    }
  }
  for(const p of plans){
    if(p.mega||p.root||p.lot.padId!=null)continue;
    const x=Math.abs(p.x-108),z=Math.abs(p.z-583);
    if(p.lot.precinct==='spires'){
      p.courtPark=p.r(871)<.31;
    }else if(p.lot.precinct==='core'||p.lot.precinct==='holo_arts'){
      p.axis=Math.max(x,z)<330&&Math.min(x,z)<53;
      p.courtPark=p.axis||Math.hypot(x,z)<219;
      if(!p.courtPark&&Math.hypot(x,z)<362)p.limit=Math.min(p.limit,78);
    }
  }
}

export function forum(p,f){
  if(p.lot.precinct==='spires')return exchange(p,f);
  const {w,d,r}=p;
  p.actual=1.4;
  f.box(0,0,0,w,.047,d,0xaba79d,STONE);
  const turn=Math.abs(p.x-108)>Math.abs(p.z-583)?Math.PI*.5:0;
  const a=new Frame(f.b,p.x,f.y,p.z,turn);
  const W=Math.abs(f.c-a.c)<.36||Math.abs(f.c+a.c)<.36?w:d;
  const D=W===w?d:w;
  if(p.axis){
    // Axial sightlines continue across the plaza. Thin inlaid conductors
    // converge on the central stair.
    for(const s of [-1,1]){
      a.box(s*W*.38,.051,0,.52,.045,D,onyx,COMPUTE);
      a.box(s*W*.38,.098,0,.086,.026,D,ice,STRIP);
      if(f.mid)for(let i=-2;i<=2;i++)a.box(s*W*.39,.06,D*.181*i,W*.12,.037,.13,brass,BRONZE);
    }
    return;
  }
  const h=1+Math.floor(r(105)*4);
  for(let j=0;j<h;j++){
    part(f,'pod',0,j*.43,0,w*(.91-.105*j),.48,d*(.91-.108*j),bone,STONE);
  }
  f.surface(0,h*.43,0,w*.54,d*.54,'terrace');
  const g=f.at(0,h*.43,0);
  for(const s of [-1,1]){
    const a=g.at(0,0,d*.187*s,s<0?Math.PI:0);
    garden(a,p,0,.74,0,w*.45,Math.min(d*.19,4.5));
    if(g.mid)bench(a,0,.03,-1.72);
  }
  if(w>18&&d>18){
    part(g,'dish',0,0,0,5.31,.81,5.31,onyx,COMPUTE);
    part(g,'dish',0,.81,0,4.12,.122,4.12,ice,STRIP);
    for(let i=0;i<5;i++){
      const a=g.at(0,0,0,i*Math.PI*.4);
      a.beam([0,.91,1.42],[0,7.1+2.21*i,2.73],1.36,.78,i%2?brass:pearl,i%2?BRONZE:CERAMIC);
    }
    p.actual=17;
  }
}

function foundation(p,b){
  const f=new Frame(b,p.x,p.baseY,p.z,p.rotY);
  const w=p.w,d=p.d,run=Math.hypot(p.x-108,p.z-583),span=Math.min(w,d)*.56;
  const a=new Frame(b,p.x,f.y,p.z,Math.atan2(108-p.x,583-p.z));
  const reach=run-58;
  p.actual=273;
  for(let j=0;j<8;j++){
    f.box(0,j*1.05,0,w-j*.94,1.064,d-j*.99,j===4?brass:bone,j===4?BRONZE:STONE);
  }
  f.rect(0,.03,0,w*.92,8.33,d*.93);
  const lift=run>240?0:-39;
  // The root is an inverted catenary. Vertical at the shoe, the forks
  // accelerate inward between 150 and 300 m, then enter the transfer ring.
  const path=[[5,0,1.11],[28,0,.91],[116,0,.81],[164,0,.79],[182,.05,.77],
    [206+lift*.22,.174,.78],[229+lift*.33,.36,.84],[248+lift*.54,.57,.93],
    [262+lift*.72,.79,1.06],[271+lift,1,1.21]];
  const rings=path.map(([y,t,s])=>[y,span*s*.43,span*s*.41,0,t*reach,0,.39]);
  skin(a,rings,12,0x182835,COMPUTE,{cap:false});
  a.rect(0,7,0,span*.79,158,span*.76);
  const point=(i,x,z=0)=>{
    const [y,t,s]=path[i],bend=tau*.25*Math.sqrt(t);
    return [x*s*span,y+z*span*Math.sin(bend),t*reach-z*span*Math.cos(bend)];
  };
  for(let i=1;i<path.length;i++){
    for(const side of [-1,1]){
      const beam=(x,z,w,d,c,k)=>a.beam(point(i-1,x*side,z),point(i,x*side,z),w*span,d*span,c,k);
      beam(.47,0,.48,.81,pearl,CERAMIC);
      beam(.619,.137,.16,.38,brass,BRONZE);
      beam(.71,.137,.033,.137,ice,STRIP);
      beam(.31,.429,.127,.162,0x694f39,BRONZE);
      beam(.31,.51,.034,.04,sun,STRIP);
      if(f.mid&&i>3)beam(.11,.43,.032,.11,brass,BRONZE);
    }
  }
  // A second, flatter compression arc splits out of the pier shoulder.
  // Its bronze struts close the triangular web above the 150 m airway.
  const fork=[[140,0],[164,.023],[177,.098],[186,.219],[193,.39],
    [201,.62],[209,.805],[216,1]];
  const end=q=>[0,q[0],reach*q[1]];
  for(let i=1;i<fork.length;i++){
    const A=end(fork[i-1]),B=end(fork[i]),C=point(i+1,0);
    a.beam(A,B,span*.829,span*.493,0x323e43,COMPUTE);
    for(const sign of [-1,1]){
      const x=sign*span*.42;
      const edge=(p,y)=>[x,p[1]+y,p[2]];
      a.beam(edge(A,0),edge(B,0),span*.204,span*.46,pearl,CERAMIC);
      a.beam(edge(A,-span*.219),edge(B,-span*.219),span*.124,.92,sun,STRIP);
      if(i<3)continue;
      a.beam(edge(B,0),edge(C,0),2.23,2.04,brass,BRONZE);
      if(i>3)a.beam(edge(A,0),edge(C,0),1.51,1.72,0x847969,BRONZE);
    }
  }
  for(let i=0;i<9;i++){
    const y=15+i*15.56;
    a.box(0,y,0,span*1.09,1.22,span*.869,brass,BRONZE);
    if(f.mid)a.box(0,y+.98,0,span*1.1,.42,span*.875,0xa8beb4,CERAMIC);
  }
}

function stream(a,index){
  const count=a.near?56:22;
  for(let j=0;j<count;j++){
    const s=j%2===0?1:-1;
    const b=a.at(s*(32+4.5*Math.cos(j*4.26)),28+11.69*(j%11)+1.9*s,11);
    const D=1.28+(j%4)*.291;
    // All faces of one inspection drone share the GPU flight phase.
    a.b.action=[s>0?4:5,b.s,b.c,index*.43+j*1.71];
    b.box(0,-.22,0,D,.47,D*1.61,0x44565b,BRONZE);
    for(const k of [-1,1]){
      b.box(k*D*.56,-.12,0,.53,.31,D*1.17,bone,CERAMIC);
      b.box(k*D*.51,-.11,.66*s*D,.34,.19,.14,s>0?ice:sun,ION);
    }
    b.box(0,-.28,0,.54,.11,D,ice,STRIP);
  }
  a.b.action=null;
}
function gate(f,index){
  // A 178 m nave. Its full-width clear opening stays unobstructed to the
  // lintel. Smaller docks are recessed into the sides of the two abutments.
  const a=f.at(0,0,34);
  a.box(0,3,0,134,193,4,0x0e1d27,COMPUTE);
  a.rect(0,3,0,134,193,4);
  a.rect(0,176.45,10,139,25,46);
  a.rect(0,4.4,16,47.6,111,5.5);
  for(const s of [-1,1]){
    a.rect(s*55,2,13,22,176,33);
    for(let j=0;j<4;j++)a.rect(s*(61-4.75*j),j*44,29-j*4.75,19,44,23);
  }
  a.box(0,179,8,142,23,47,onyx,COMPUTE);
  a.box(0,177,32,148,7.69,9.6,pearl,CERAMIC);
  a.box(0,176.47,33,112,.86,3.9,ice,ION);
  a.box(0,5.14,10,86,2.71,25,0x474b4e,BRONZE);
  a.box(0,7.83,11,72,.21,21.3,0x423f39,SMART);
  const seal=a.at(0,0,16.31);
  seal.box(0,4.4,0,47.6,111.6,5.72,0x0a1722,COMPUTE);
  seal.sign('sigil',0,53.6,2.953,44.34,44.34,0xffcf86);
  // The atlas is a close detail. A geometric emitter remains visible at a
  // kilometre without duplicating the sigil or substituting a wordmark.
  if(!a.mid){
    const mark=seal.at(0,75.77,3.42);
    for(let i=0;i<4;i++){
      const t=i*tau*.25,pt=(x,y)=>[x*Math.cos(t)-y*Math.sin(t),y*Math.cos(t)+x*Math.sin(t),0];
      mark.beam(pt(0,3),pt(0,21),3.91,1.32,sun,ION);
      mark.beam(pt(5.36,15.39),pt(13.73,6.79),3.27,1.23,sun,ION);
    }
  }
  for(const s of [-1,1]){
    seal.beam([s*22,6.4,0],[s*24,113.5,0],4.13,5.21,brass,BRONZE);
    seal.beam([s*23,6.4,2.85],[s*25.1,114,2.87],.61,.69,sun,STRIP);
    seal.beam([s*22,113,0],[s*43,177,1],1.51,3.1,bone,CERAMIC);
    seal.beam([s*22.17,113,1.81],[s*43.17,177,2.81],.43,.61,ice,STRIP);
    a.box(s*56,2,8,25,179,27,onyx,COMPUTE);
    a.beam([s*63,0,31],[s*44,195,12],22,26,pearl,CERAMIC);
    a.beam([s*53,4,39],[s*34,189,21],5.98,8.36,brass,BRONZE);
    a.beam([s*50,6,40],[s*31,188,21],.67,1.17,ice,STRIP);
    for(let i=0;i<8;i++){
      const z=3.5+i*3.54;
      a.box(s*44.71,7,z,.83,164,.96,0x435369,BRONZE);
      a.box(s*44.22,9+i*1.18,z,.31,158-i*1.32,.43,i%2?ice:sun,STRIP);
      if(a.mid)a.box(0,174.7,z,93,1.15,1.36,0x63523d,BRONZE);
    }
    // Transfer decks are bundled in threes, separated by mechanical floors.
    for(let j=0;j<13;j++){
      const y=15.6+j*11.43+(j/3|0)*1.94;
      const bay=a.at(s*34.62,y,6.22);
      bay.box(0,0,0,18.4,.92,11.74,0x715847,BRONZE);
      bay.box(0,.34,5.92,18,.17,.22,ice,STRIP);
      bay.box(0,.82,-1.09,17.43,8.66,5.91,onyx,COMPUTE);
      if(j%3===2)bay.box(0,-1.14,0,19.11,1.21,12.57,bone,CERAMIC);
      if(!a.mid)continue;
      for(let k=-2;k<=2;k++){
        bay.box(k*3.34,1,2.01,.49,7.73,.56,k%2?brass:pearl,CERAMIC);
        bay.box(k*3.34,2.13,2.345,.197,5.44,.147,k%2?sun:ice,STRIP);
      }
      for(const k of [-1,1])bay.beam([k*8,1.11,5.21],[k*8,9.36,.51],.46,.62,brass,BRONZE);
    }
    const v=a.at(s*33.19,0,38.6);
    v.box(0,.03,0,9.81,1.36,22,ink,BRONZE);
    v.box(0,1.4,0,9,.12,21,0xf89c58,ION);
    v.rect(0,0,0,9.81,1.67,22);
    if(v.plan){
      const position=v.point(0,2.04,0);
      f.b.api.game.render?.heat?.add({position,direction:[0,1,0],radius:4.35,length:26,strength:1.21});
      f.b.api.vents.push(position);
    }
    for(let j=-9;j<=9;j++)v.box(0,1.57,j*1.13,9.23,.77,.86,0x6b5149,BRONZE);
    v.box(s*4.87,1.31,0,.52,.77,22,bone,CERAMIC);
    v.lamp(0,3.4,0,0xff7831,132,14);
    if(a.mid)for(let j=0;j<5;j++){
      const z=27.79+j*5.49;
      a.box(s*27.35,0,z,1.06,10.3-j*1.84,1.33,onyx,BRONZE);
      a.box(s*27.35,10.3-j*1.84,z,.91,.23,1.23,ice,ION);
    }
    a.lamp(s*16.7,8,30,0xffb862,187,21);
  }
  // Recessed transfer bays between the two lift stacks. Individual
  // threshold lights and loading fingers give the monolith a human scale.
  if(a.mid)for(const s of [-1,1]){
    const bay=a.at(s*15.8,8.04,6.5);
    bay.box(0,0,.39,7.8,5.29,1.31,onyx,COMPUTE);
    bay.box(0,4.61,1.7,8.61,.71,3.84,brass,BRONZE);
    bay.box(0,4.52,3.37,7.91,.093,.36,ice,STRIP);
    for(const e of [-1,1]){
      bay.box(e*3.58,0,1.75,.43,4.9,1.7,pearl,CERAMIC);
      bay.box(e*3.62,.14,2.63,.087,3.99,.087,sun,STRIP);
    }
    for(let i=0;i<7;i++){
      const q=a.at(s*(18.71+(i%2)*4.91),13.72+i*7.32,7);
      q.box(0,.17,.01,8.4,3.92,1.94,onyx,COMPUTE);
      q.box(0,0,1.19,9.3,.47,5.37,0x726357,BRONZE);
      q.box(0,3.67,1.32,8.7,.38,3.23,brass,BRONZE);
      for(const r of [-1,1]){
        q.box(r*3.89,.13,1.61,.38,3.78,2.59,pearl,CERAMIC);
        q.box(r*2.29,.45,2.35,.132,.049,2.81,sun,STRIP);
        q.box(r*3.88,i%3?3.11:.63,2.93,.35,.38,.192,i%3?ice:sun,ION);
      }
    }
    for(const x of [11.72,18.64]){
      const post=a.at(s*x,0,0);
      post.beam([0,.33,51.3],[0,7.97,22.67],.33,.41,brass,BRONZE);
      post.beam([0,1.19,51.3],[0,8.83,22.67],.112,.149,brass,BRONZE);
      post.beam([s*.079,1.14,51.28],[s*.079,8.78,22.67],.035,.041,sun,STRIP);
      for(let k=0;k<10;k++)post.box(0,k*.215*3.88+.24,51.14-k*3.14,.115,.98,.13,0x655844,BRONZE);
    }
  }
  const count=36;
  for(let k=0;k<count;k++){
    const y=.215*k,z=51-k*.808,w=56.1-k*.39;
    a.box(0,0,z,w,y+.218,.812,k%6===5?0xb0a894:0xc4bbaa,STONE);
    a.surface(0,y+.218,z,w,.812,'terrace');
    if(k%6===5){
      a.box(0,y+.095,z+.424,w,.064,.06,brass,BRONZE);
      for(const s of [-1,1])a.box(s*(w*.5-4.5),y+.095,z+.461,5.74,.078,.082,sun,STRIP);
    }
  }
  a.rect(0,0,10,84,7.89,24);
  a.box(0,191,31.66,102,.34,.52,ice,STRIP);
  if(a.mid)stream(a,index);
}
export function core(p,local){
  const f=new Frame(local.b,108,local.y,583,0);
  p.actual=3200-f.y;
  f.b.core=true;
  for(const pier of p.roots??[])foundation(pier,f.b);
  const rings=[[0,29],[148,33],[177,35],[196,83],[262,81],[415,68],[806,88],[1120,87],[1520,72],[1870,61],[2155,48],[2324,21]];
  const shell=rings.map(([y,r])=>[y,r,r,0,0,.10*Math.sin(y*.0023),.57]);
  skin(f,shell,32,0x192d3b,COMPUTE,{rib:3.1,step:4,ribCol:brass});
  // Two interleaving sets of flying ceramic fins. Their tips stand proud of
  // the shaft, with visible daylight under the returns and inset pulse guides.
  for(let i=0;i<8;i++){
    const diagonal=i%2===1,a=f.at(0,0,0,i*tau/8);
    const path=diagonal?
      [[0,98,26],[115,91,21],[310,81,13],[562,114,12],[940,137,13],[1374,121,12],[1840,85,10],[2025,69,3]]:
      [[184,77,9],[311,76,10],[726,94,11],[952,106,15],[1365,100,13],[1770,83,9],[2110,66,9],[2358,22,5]];
    for(let j=1;j<path.length;j++){
      const [y,z,w]=path[j-1],[Y,Z]=path[j];
      const slip=k=>Math.sin(k*.0026)*(diagonal?16:-12);
      const beam=(x,d,t,r,c,m)=>a.beam([slip(y)+x,y,z+d],[slip(Y)+x,Y,Z+d],t,r,c,m);
      beam(0,-8,w*1.46,19,onyx,COMPUTE);
      beam(0,6,w,12,pearl,CERAMIC);
      beam(0,12.5,w*.24,1.41,0x4d4940,BRONZE);
      beam(0,13.3,1.02,.83,diagonal?ice:sun,STRIP);
      if(a.mid)for(const s of [-1,1])beam(s*w*.72,3,.82,10,brass,BRONZE);
    }
  }
  for(const y of [196,219,259,271]){
    part(f,'pod',0,y,0,168,6.12,168,0xc3baa3,CERAMIC);
    part(f,'pod',0,y-.43,0,169,.71,169,y===259?ice:sun,STRIP);
  }
  for(let t=0;t<4;t++)gate(f.at(0,0,0,t*Math.PI*.5),t);
  for(let k=0;k<4;k++){
    const a=f.at(0,0,0,tau*k/4);
    for(const s of [-1,1]){
      a.box(s*9,.018,87,2.25,.057,4,onyx,SMART);
      a.box(s*8.08,.082,87,.14,.032,4,sun,STRIP);
      a.box(s*38,.019,86,19,.052,1.2,brass,BRONZE);
    }
  }
  for(let i=1;i<rings.length;i++){
    const [y,r]=rings[i-1],[Y,R]=rings[i],span=(r+R)*.88;
    f.rect(0,y,0,span,Y-y,span);
  }
  f.rect(0,2831,0,39,228,39);
  f.rect(0,3059,0,11,139,11);
  aperture(f);
  skin(f,[[2832,19],[2890,36],[2940,27],[3090,7],[3198,.42]],16,onyx,COMPUTE,{rib:2.26,ribCol:pearl});
  for(let k=0;k<4;k++){
    const a=f.at(0,0,0,k*tau/4);
    a.beam([0,2890,38],[0,3165,2.72],3.8,3.1,pearl,CERAMIC);
    a.beam([0,2890,40],[0,3165,4.53],1.6,1.6,ice,CROWN);
  }
  f.box(0,3189,0,1.24,8.85-f.y,1.24,sun,CROWN);
  f.box(0,3197.8-f.y,0,2.87,2.2,2.87,0xff3620,BEACON);
  f.b.core=false;
}
