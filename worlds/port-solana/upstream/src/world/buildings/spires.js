import {concourse} from './concourse.js';
import {Frame,COMPUTE,CERAMIC,SMART,BRONZE,STRIP,ION,CROWN,STONE,BEACON,ink} from './geometry.js';
import {skin,part,pearl,onyx,bone,brass,sun,ice,tau,bench,bridge,garden,padSupport} from './forms.js';

// Survey of the 18 separate easements, ordered from the freight end up the bay.
// Height, broad and narrow axes at the transfer truss, typology, palette,
// signed rotation, crown setback. Plots on the same side share utility links.
// Use surveyed positions, as parcel indices can shift when courts are merged.
const sites=[
  [747,42,-711],[292,160,-703],[2002,81,-611],[293,284,-596],[834,426,-547],[818,50,-540],
  [819,32,-455],[2004,73,-448],[298,171,-443],[820,35,-366],[301,258,-239],[839,384,-150],
  [840,350,-64],[306,155,-67],[831,41,86],[309,155,29],[310,170,87],[308,260,80]
];
const plan={
  // Height, width, depth, form, material family, turn, setback, crown drift X/Z
  // Only three peaks stand above a kilometre. The dark twin, twisting blade
  // and white wind frame sit on separate ridges across the bay sightline.
  747:[562,65,54,6,0,.08,.18,0,0],292:[694,79,68,2,3,.07,.21,0,0],2002:[528,59,48,3,4,-.18,.27,0,0],
  293:[1302,113,77,4,2,-.435,.24,19,-27],834:[616,64,69,3,1,.13,.26,0,0],818:[657,76,58,0,1,2.36,.23,-22,9],
  819:[508,52,31,2,5,.12,.23,0,0],2004:[572,55,31,3,3,.16,.27,0,0],298:[993,111,72,5,0,-.22,.16,-22,-42],
  820:[689,67,55,2,2,-.17,.23,0,0],301:[1492,129,100,0,5,-3.31,.36,-11,67],839:[751,103,65,4,4,-.35,.24,49,-33],
  840:[623,71,58,6,0,.11,.26,0,0],306:[863,76,77,3,4,-.11,.22,0,0],831:[657,81,68,6,1,-.18,.18,0,0],
  309:[578,58,48,2,2,.13,.27,0,0],310:[511,54,45,0,5,-1.66,.32,-11,32],308:[1208,112,77,1,3,-.43,.14,0,0]
};
// Finish IDs are shared with the material survey. The six outer families
// are titanium, bronze, pearl, graphite, planted stone and mirror chrome.
const palette=[
  [0x426273,0xaebcc2,CERAMIC,0x637782],
  [0x76543d,0xbe794d,BRONZE,0xffd8a0],
  [0x52798a,0xe6e5d8,CERAMIC,0xdec29c],
  [0x152934,0x445765,COMPUTE,0x92b8bc],
  [0x315e56,0x97a876,STONE,0xddb170],
  [0x5d818f,0xb2bfc1,BRONZE,0xe4ede6]
];
// Nearest swept traffic centre, projected on the horizontal plane. The
// transfer truss may grow out over the podium once clear of the street.
function setback(p,city){
  let clearance=72;
  for(const e of city?.airways?.edges??[]){
    if(e.kind==='queue')continue;
    const line=e.points;
    for(let i=1;i<line.length;i++){
      const [x,,z]=line[i-1],[a,,b]=line[i];
      if(p.x<Math.min(x,a)-clearance||p.x>Math.max(x,a)+clearance||
         p.z<Math.min(z,b)-clearance||p.z>Math.max(z,b)+clearance)continue;
      const dx=a-x,dz=b-z;
      const t=Math.min(1,Math.max(0,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
      clearance=Math.min(clearance,Math.hypot(p.x-x-t*dx,p.z-z-t*dz));
    }
  }
  return Math.max(15,clearance-7.5);
}
export function link(plans,city){
  const tall=plans.filter(p=>p.spire),joined=new Set();
  for(const [i,p] of tall.entries()){
    const site=sites.find(([,x,z])=>Math.hypot(x-p.x,z-p.z)<14);
    const H=505+Math.max(0,Math.min(1,(p.z+730)/845))*(541+419*p.r(312));
    const [h,w,d,shape,tone,turn,taper,dx=0,dz=0]=plan[site?.[0]]??[Math.round(H),H*.091,H*.082,H<960&&i%6>=4?0:i%6,i%6,.33,.18];
    const straight=shape===1||shape===2||shape===3||shape===6;
    const breakAt=Math.min(h-122,312+Math.floor(p.r(641)*Math.min(216,(h-400)*.41)));
    Object.assign(p,{straight,breakAt,phase:p.r(818)*tau,eye:h>1000?5:3,survey:site?.[0],flareX:0,flareZ:0,h,span:w,beam:d,shape,tone,turn,taper,dx,dz,collar:setback(p,city),mega:true});
  }
  // Alternate seeds can place an extra shaft beside a surveyed plot.
  // Resolve their easements before projecting any walkway endpoints.
  if(tall.some(p=>!p.survey))reserveSky(tall);
  for(const p of tall){
    const peers=tall.filter(q=>p!==q).map(q=>({q,d:Math.hypot(q.x-p.x,q.z-p.z)}))
      .sort((a,b)=>a.d-b.d).slice(0,6);
    for(let j=0,y=112;y<p.h-99;y+=150,j++){
      const options=peers.filter(o=>o.d<245&&o.q.h>y+91&&o.d>(y>300?(p.span+o.q.span)*.45:40));
      if(!options.length)continue;
      const {q}=options[j%4===0&&options.length>1?1:0];
      const id=[p.lot.id,q.lot.id].sort().join('/')+'/'+y;
      if(joined.has(id))continue;
      const [a,b]=interchange(p,y),[x,z]=interchange(q,y);
      if(Math.hypot(x-a,z-b)<31||Math.hypot(x-a,z-b)>297)continue;
      joined.add(id);(p.links??=[]).push([x,y,z,a,b]);
      (p.approaches??=[]).push([x,y,z,a,b]);
      (q.approaches??=[]).push([a,y,b,x,z]);
    }
  }
}
// Support distance of the superellipse used by pt(), on a world-space
// axis. Account for both halves of a split floor, including its open slot.
function extent(p,y,ux,uz){
  const j=Math.floor((y-118)/150)+1,c=Math.cos(p.rotY),s=Math.sin(p.rotY);
  const u=ux*c-uz*s,v=ux*s+uz*c;
  function edge(half){
    const [,w,d,x,z,a,n]=station(p,y,j,half);
    const X=Math.abs((u*Math.cos(a)-v*Math.sin(a))*w);
    const Z=Math.abs((u*Math.sin(a)+v*Math.cos(a))*d);
    const power=2/(2-n);
    return x*u+z*v+(X**power+Z**power)**(1/power);
  }
  return splitType(p,j)?Math.max(edge(-1),edge(1)):edge(0);
}
function reserveSky(tall){
  const neighbours=[];
  for(let i=0;i<tall.length;i++)for(let j=0;j<i;j++){
    const a=tall[i],b=tall[j],x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z);
    if(!d||d>375)continue;
    a.collar=Math.min(a.collar,d*.41);
    b.collar=Math.min(b.collar,d*.41);
    neighbours.push({a,b,d,u:x/d,v:z/d});
  }
  for(let k=0;k<8;k++){
    let peak=0;
    for(const {a,b,d,u,v} of neighbours){
      const top=Math.min(a.h,b.h)*.915;
      let gap=0;
      for(let y=331;y<top;y+=23){
        const extra=extent(a,y,u,v)+extent(b,y,-u,-v)+6-d;
        gap=Math.max(gap,extra/Math.min(1,(y-308)/142));
      }
      if(gap<.08)continue;
      peak=Math.max(peak,gap);
      const share=Boolean(a.survey)===Boolean(b.survey) ? .5 : a.survey ? .24 : .76;
      const A=Math.min(32,gap)*share,B=Math.min(32,gap)*(1-share);
      a.flareX-=u*A;a.flareZ-=v*A;
      b.flareX+=u*B;b.flareZ+=v*B;
    }
    if(peak<.08)break;
  }
}
// The podium bridges the vertical lift stack. All four flying tiers pass
// the narrow collar before the shaft splays out into its full structural bay.
function pedestal(p,f,finish){
  const {w,d}=p,[glass,skinColor,material]=palette[p.tone];
  f.b.podium=true;
  concourse(p,f,palette);
  f.b.podium=false;
  part(f,'pod',0,18,0,w*.923,17.4,d*.94,glass,finish);
  part(f,'pod',0,32.5,0,w*1.03,3.48,d*1.03,skinColor,material);
  for(const s of [-1,1])for(const k of [-1,1]){
    f.beam([s*w*.41,0,k*d*.41],[s*w*.29,53,k*d*.27],3.65,3.15,skinColor,material);
  }
  f.rect(0,19,0,w*.85,17,d*.86);
}
const pow=(x,a)=>Math.sign(x)*Math.pow(Math.abs(x),a);
function pt(q,t,b=0){
  const [y,w,d,x,z,a,n]=q,u=(w+b)*pow(Math.sin(t),n),v=(d+b)*pow(Math.cos(t),n);
  return [x+u*Math.cos(a)+v*Math.sin(a),y,z+v*Math.cos(a)-u*Math.sin(a)];
}
function ring(f,q,thick,width,color,kind,n=12,offset=0){
  for(let j=0;j<n;j++)f.beam(pt(q,tau*j/n,offset),pt(q,tau*(j+1.002)/n,offset),thick,width,color,kind);
}
const saturate=x=>Math.max(0,Math.min(1,x));
function excursion(p,y){
  // The survey fixes both the onset and the turning direction. Keep the
  // angular towers on a plumb centreline throughout their full height.
  if(p.straight)return 0;
  const left=p.turn<0;
  const t=saturate((y-p.breakAt)/Math.max(88,p.h-p.breakAt-62));
  if(p.shape===0)return left ? t*(2-t) : t*t;
  if(p.shape===4)return left ? Math.sin(t*1.94) : t;
  return t**1.33;
}
export const splitType=(p,i)=>p.shape===1&&i>=2||p.shape===4&&i>=p.eye&&i<p.eye+2||p.shape===5&&i>=2;
export function station(p,y,index,half=0){
  const {span:X,beam:D,shape,h,turn,taper,straight}=p;
  const t=saturate(y/h),rise=saturate((y-34)/(62+p.r(522)*128));
  const u=saturate((y-308)/Math.min(142,(h-308)*.47)),v=excursion(p,y);
  function size(lot,bay){
    const collar=Math.min(p.collar,lot*.69,bay*.49);
    if(straight){
      // A shallow hammered-out capital at the top of the flight corridor.
      const spread=saturate((y-309)/39);
      const base=Math.min(collar,lot*.528);
      return base+(bay*.5-base)*spread;
    }
    return (lot*.445*(1-rise)+collar*rise)*(1-u)+bay*.5*u;
  }
  let w=size(p.w,X),d=size(p.d,D),a=0,n=.47;
  const c=Math.cos(p.rotY),s=Math.sin(p.rotY);
  let x=(p.dx*c-p.dz*s)*v,z=(p.dz*c+p.dx*s)*v;
  if(p.flareX||p.flareZ){
    x+=(p.flareX*c-p.flareZ*s)*u;
    z+=(p.flareZ*c+p.flareX*s)*u;
  }
  const yaw=Math.atan2(Math.sin(2*(Math.PI*.5-p.rotY)),Math.cos(2*(Math.PI*.5-p.rotY)))*.5;
  const k=straight ? 1-taper*Math.max(0,index-2)/Math.max(1,h/150-2) : 1-u*taper*t*t;
  w*=k;d*=k;
  function move(width,depth){
    x+=Math.cos(a)*width+Math.sin(a)*depth;
    z+=Math.cos(a)*depth-Math.sin(a)*width;
  }
  if(shape===0){
    const twist=saturate((y-p.breakAt+18)/Math.max(85,h-p.breakAt));
    a=turn*(turn>0?twist*twist:twist*(1.64-.64*twist));n=.221;
    w*=1+.065*u*Math.sin(7.1*t+p.phase);d*=1-.32*u;
  }else if(shape===2){
    // Parallel-faced occupied boxes slide only at the horizontal transfers.
    const shift=index>=3?Math.sin(index*2.23+p.phase):0;
    a=turn*.55;n=.226;
    move(w*.56*shift,d*.15*shift);
  }else if(shape===3){
    // A single taper starts high on the shaft. The four planar leaves
    // narrow to a knife edge, maintaining their projected centreline.
    n=.37;a=turn;
    const f=1-.758*saturate((y-p.breakAt)/(h-p.breakAt));
    w*=f;d*=f;
  }else if(shape===6){
    n=.18;a=turn*.49;
    const cut=index<2?0:index<3?.08:.35;
    move((p.survey===747?1:-1)*w*cut,0);
    w*=1-cut;d*=1-cut*.55;
  }else{
    a=shape===1?turn*.74:(yaw+turn)*u;
    if(half&&shape===1){
      // Twins are two vertical curtain walls joined at a single transfer.
      const open=saturate((y-309)/39);
      move(half*(w*.492+X*open*.131),half*D*.117*open);
      w*=.497-open*.11;d*=1-.319*open;n=.207;
    }else if(half&&shape===4){
      const q=saturate((y-(p.eye*150-21))/276),eye=Math.sqrt(Math.max(0,1-(2*q-1)**2));
      const inner=eye*X*.292,outer=w+eye*X*.106;
      move(half*(outer+inner)*.5,0);
      w=(outer-inner)*.5;d*=1-.213*eye;n=.62;
    }else if(half&&shape===5){
      const h0=p.h-Math.min(113,p.h*.11);
      const open=saturate((y-343)/146),arch=Math.sqrt(1-saturate((y-474)/(h0-474))**1.71);
      const gap=X*.51*open*arch,shoulder=w*(.51-.17*open);
      move(half*(gap+shoulder),0);
      w=shoulder;d*=1-.33*open;n=.27;
    }
  }
  return [y,w,d,x,z,a,n];
}
// Only one wing carries the public interchange. Move the endpoint along
// with the occupied shaft, never through the void in a portal or arch.
function interchange(p,y){
  const i=Math.round((y-112)/150);
  const q=station(p,y-p.baseY-5,i,splitType(p,i)?-1:0);
  const s=Math.sin(p.rotY),c=Math.cos(p.rotY);
  return [p.x+c*q[3]+s*q[4],p.z+c*q[4]-s*q[3]];
}
function towerBay(p,f,bottom,top,i,half,finish){
  const [glass,stone,kind,trim]=palette[p.tone],lo=station(p,bottom,i,half),hi=station(p,top,i,half);
  const shape=p.shape,n=p.straight?8:f.mid?24:16;
  const K=p.straight&&bottom<304&&top>353?3:shape===0||half&&shape>=4?4:2;
  const transfer=bottom<304&&top>325;
  const joints=Array.from({length:K+1},(_,j)=>station(p,j===1&&transfer?309:transfer&&p.straight&&j===2&&K===3?348:bottom+(top-bottom)*j/K,i,half));
  if(f.plan)(p.reflectionSections??=[]).push(joints);
  // The continuous shell is the caster for this shaft segment. Keep the
  // diagrid, secondary fins and belt dressing in the colour pass only.
  skin(f,joints,n,glass,finish,{cap:false});
  f.b.shaftTrim=true;
  const size=Math.min(3.7,(lo[1]+lo[2])*.051);
  const cols=half?6:8;
  for(let j=0;j<cols;j++){
    const t=(j+.5)*tau/cols;
    for(let s=0;s<K;s++){
      const A=joints[s],B=joints[s+1];
      f.beam(pt(A,t,.42),pt(B,t,.42),size*1.33,size*.94,stone,kind);
      if(f.mid&&j%2===0)f.beam(pt(A,t,size*.55),pt(B,t,size*.55),size*.23,.45,trim,BRONZE);
    }
  }
  // The diagonal load path changes with the shaft section. On the printed
  // towers it is a continuous helical flange, on twins a Warren truss.
  if(shape===0||shape===3||half&&shape>=4){
    // Load-bearing ribbon coils on twists. On the portal its inner flange
    // traces the entire open aperture, uninterrupted by the mechanical bays.
    const ribs=half?2:4;
    for(let j=0;j<ribs;j++){
      const angle=half?(half>0?-1:1)*Math.PI*.5+(j-.5)*.73:(j+.5)*tau/4;
      const flange=shape===3?size*1.11:shape===0?size*2.18:5.8;
      for(let k=0;k<K;k++){
        const A=joints[k],B=joints[k+1];
        f.beam(pt(A,angle,1.4),pt(B,angle,1.4),flange,flange*.68,stone,kind);
        f.beam(pt(A,angle,flange*.44+1.32),pt(B,angle,flange*.44+1.32),flange*.31,flange*.31,trim,BRONZE);
        if(half)f.beam(pt(A,angle,flange*.57+1.69),pt(B,angle,flange*.57+1.69),.64,.71,shape===4?ice:sun,STRIP);
      }
    }
  }else{
    const count=shape===2?4:half?6:8;
    for(let j=0;j<count;j++){
      const t=(j+.5)*tau/count,sign=(i+j)%2?1:-1;
      for(let k=0;k<K;k++){
        const wave=l=>t+(l%2)*sign*tau/count;
        const A=joints[k],B=joints[k+1];
        // Follow the projected skin around the corner. A single chord would
        // disappear through the inhabited space on the curved towers.
        const point=u=>{
          const angle=wave(k)*(1-u)+wave(k+1)*u,L=pt(A,angle,size*.72),H=pt(B,angle,size*.72);
          return L.map((v,i)=>v+(H[i]-v)*u);
        };
        const steps=shape===2?4:2;
        const width=p.tone===2?.493:.365;
        for(let l=0;l<steps;l++)f.beam(point(l/steps),point((l+1)/steps),size*width,size*.624,trim,p.tone===1||p.tone===2?CERAMIC:BRONZE);
        if(f.mid&&j%2===0){
          const [x,y,z]=point(.5);
          const node=f.at(x,y,z,Math.atan2(x-(A[3]+B[3])*.5,z-(A[4]+B[4])*.5));
          node.box(0,-size*.69,0,size*.97,size*1.38,size*.94,stone,kind);
          node.box(0,-size*.36,size*.48,size*.65,size*.72,size*.073,trim,BRONZE);
          if(f.near){
            for(const e of [-1,1])node.box(e*size*.209,-size*.22,size*.523,size*.066,size*.43,size*.045,ink,BRONZE);
          }
        }
      }
    }
  }
  if(p.tone===5){
    for(let j=1;j<K;j++){
      const Q=joints[j];
      ring(f,Q,.94,1.61,stone,BRONZE,16,1.42);
      if(f.mid)ring(f,[Q[0]-1.19,...Q.slice(1)],.19,.47,trim,CERAMIC,16,1.47);
    }
  }else if(p.tone===1){
    for(let j=0;j<cols;j++){
      const t=tau*j/cols;
      for(let s=0;s<K;s++)f.beam(pt(joints[s],t,.77),pt(joints[s+1],t,.77),size*.34,size*.8,stone,BRONZE);
    }
  }
  // Stack the service levels tightly to keep a clear inhabited void above.
  const cap=f.at(hi[3],top,hi[4],hi[5]),W=hi[1]*2,D=hi[2]*2;
  part(cap,'pod',0,-4,0,W+1.65,6.2,D+1.65,onyx,COMPUTE);
  ring(f,hi,2.62,3.12,stone,kind,16,1.73);
  ring(f,[top-3,...hi.slice(1)],.55,.68,trim,BRONZE,16,1.92);
  if(f.mid)ring(f,[top+1,...hi.slice(1)],.34,.53,sun,STRIP,16,2.17);
  if(f.plan)for(let j=0;j<K;j++){
    const A=joints[j],B=joints[j+1],y=A[0],H=B[0]-y;
    const a=f.at((A[3]+B[3])*.5,y,(A[4]+B[4])*.5,(A[5]+B[5])*.5);
    a.rect(0,0,0,(A[1]+B[1])*.88,H,(A[2]+B[2])*.88);
  }

  f.b.shaftTrim=false;
  return hi;
}
// An exposed garden is a break in the curtain wall. Beyond the live planting
// range the low canopy remains as solid geometry under the shade structure.
function bed(f,p,x,y,z,w,d,k){
  const a=f.at(x,y,z);
  garden(a,p,0,.73,0,w,d);
  if(a.mid)return;
  const green=[0x587537,0x406d40,0x365636,0x638746,0x476735];
  const count=Math.ceil(w/6.3);
  for(let j=0;j<count;j++){
    const s=p.r(j+k*31+754),xx=w*((j+.5)/count-.5),H=1.53+3.24*s;
    const height=H*1.43;
    if((j+k)%3===0){
      const leaf=4.77+s*4.03;
      a.box(xx,.31,0,.51,leaf*.54,.49,0x635034,STONE);
      part(a,'canopy',xx,leaf*.286,-.35,5.7+s*2,leaf*.89,4.3+s*2.7,green[(j+k+2)%5],STONE);
    }
    part(a,'canopy',xx,.33,0,w/count*1.4,height,d+.92,green[(j+k)%5],STONE);
  }
}
// Project each inbound and outbound centreline onto this edge. A skew
// approach needs a wider opening than the nominal deck width.
function forestEdge(p,b,y,r,width,depth,seed){
  let beds=[[-width*.5,width*.5]];
  for(const [x,level,z,ox,oz] of p.approaches??[]){
    if(Math.abs(level-y)>.2)continue;
    const dx=x-ox,dz=z-oz,u=dx*b.c-dz*b.s,v=dx*b.s+dz*b.c;
    if(v<=.01)continue;
    const X=ox-b.x,Z=oz-b.z;
    const at=X*b.c-Z*b.s+(r-X*b.s-Z*b.c)*u/v;
    const span=(4.1+depth*.42)*Math.hypot(dx,dz)/v;
    const open=[];
    for(const [lo,hi] of beds){
      if(at-span>lo+3.6)open.push([lo,Math.min(hi,at-span)]);
      if(at+span<hi-3.6)open.push([Math.max(lo,at+span),hi]);
    }
    beds=open;
  }
  for(const [lo,hi] of beds)bed(b,p,(lo+hi)*.5,0,r,hi-lo,depth,seed);
}
function skyCourt(p,f,prev,next,i){
  const [,stone,kind,trim]=palette[p.tone],y=prev[0]+5;
  const w=Math.max(prev[1],next[1])*2,d=Math.max(prev[2],next[2])*2;
  const sx=(prev[3]+next[3])*.5,sz=(prev[4]+next[4])*.5;
  const a=f.at(sx,y,sz,prev[5]);
  const E=w+Math.abs(prev[3]-next[3])+4.6,D=d+Math.abs(prev[4]-next[4])+4.6;
  const plate=(g,y,w,h,d,col,finish)=>{
    if(p.straight)g.box(0,y,0,w,h,d,col,finish);
    else part(g,'pod',0,y,0,w,h,d,col,finish);
  };
  plate(a,-4.18,E,4.17,D,stone,kind);
  plate(a,0,w*.55,21,d*.56,onyx,COMPUTE);
  plate(a,16.85,E-2,2.16,D-2,stone,kind);
  const lintel=f.at(next[3],y,next[4],next[5]);
  plate(lintel,18.51,next[1]*2+1.54,1.47,next[2]*2+1.54,stone,kind);
  a.surface(0,0,0,E*.86,D*.84);a.rect(0,-3.62,0,E*.86,3.6,D*.84);
  a.rect(0,0,0,w*.49,20,d*.52);
  for(let j=0;j<4;j++){
    const x=j%2?D:E,z=j%2?E:D;
    const b=a.at(0,0,0,tau*j*.25);
    const r=z*.453;
    b.beam([-x*.257,0,r*.89],[-x*.329,18,r*.77],1.68,1.84,stone,kind);
    b.beam([x*.257,0,r*.89],[x*.329,18,r*.77],1.68,1.84,stone,kind);
    if(j===i%4&&prev[1]<19)continue;
    forestEdge(p,b,a.y,r,x*(p.shape===3?.49:.657),Math.min(5.6,z*.101),i*7+j);
    if(!f.mid)continue;
    b.box(0,16.43,r*.91,x*.58,.27,.68,sun,STRIP);
    if(f.near){
      for(let h=-3;h<=3;h++)b.box(x*.092*h,16.31,r*.791,.39,.52,z*.219,trim,BRONZE);
    }
    for(let l=-2;l<=2;l++){
      b.box(x*.09*l,0,z*.31,.45,16.91,.42,trim,BRONZE);
      b.box(x*.09*l,1.7,z*.31+.23,.11,4.39,.13,ice,STRIP);
    }
    if(f.near&&w>30)bench(b,x*.13,.017,z*.355,4.6);
  }
}
// A steel collar grounds each pressure lens. The GPU derives the two
// colour phases from the exact centre of the same die at every distance.
function obstruction(f,y,width){
  f.box(0,y-2.02,0,width*1.15,.46,width*1.15,onyx,BRONZE);
  f.box(0,y-1.56,0,width,1.56,width,0xea3624,BEACON);
}
// The top floors and the mast are one continuous chisel. Alternating high
// corners break the horizon without additional transparent crown materials.
function lantern(p,a,w,d,H,half,finish){
  const [glass,stone,kind,trim]=palette[p.tone];
  const cut=p.shape===3?.18:p.shape===6?.41:.64;
  const hand=half||((p.survey??p.lot.id)%2?1:-1);
  const off=hand*(1-cut)*w*.92,lip=p.shape===3?.87:p.shape===1?.75:.59;
  const high=H*lip;
  const low=[0,w,d,0,0,0,.233],step=[high*.358,w*.978,d*.976,0,0,0,.232];
  const tip=[high,w*cut,d*(cut+.07),off,0,0,.202];
  skin(a,[low,step,tip],8,glass,finish);
  a.b.shaftTrim=true;
  for(let j=0;j<8;j++){
    const theta=tau*j/8,foot=pt(step,theta,.7),P=pt(tip,theta,.7);
    a.beam(pt(low,theta,.7),foot,1.51,1.54,stone,kind);
    a.beam(foot,P,1.71,1.66,stone,kind);
    if(j%2){
      const A=pt(step,theta,1.69),B=pt(tip,theta,1.67);
      a.beam(A,B,.69,.72,p.tone===1?sun:ice,CROWN);
    }
  }
  ring(a,tip,1.1,2,trim,BRONZE,8,.88);
  ring(a,[high-2.03,...tip.slice(1)],1.71,1.86,p.tone===3?ice:sun,CROWN,8,.91);
  const post=a.at(off,high,0);
  post.box(0,0,0,1.82,H-high-1.63,1.82,stone,kind);
  obstruction(post,H-high,2.08);
  if(p.shape!==3){
    post.box(-hand*w*cut*.65,0,-d*.19,1.21,(H-high)*.41,1.22,brass,BRONZE);
    a.rect(0,0,0,w*1.77,high*.43,d*1.78);
    a.rect(off,high*.43,0,w*cut*1.75,high*.57,d*cut*1.73);
  }else a.rect(off*.5,0,0,w*.8,high*.78,d*.83);
}
function crown(p,f,q,top,half){
  const [glass,stone,kind,trim]=palette[p.tone];
  const w=q[1],d=q[2],a=f.at(q[3],q[0],q[4],q[5]),height=top-q[0];
  if(p.straight)return lantern(p,a,w,d,height,half,46+p.tone+(half>0?6:0));
  const type=p.shape,tip=height*.47;
  const head=type===4?.76:type===0?.43:type===3?.16:.55;
  if(type===2||type===4||type===5){
    const body=type===4?'bud':'pod';
    part(a,body,0,0,0,w*1.97,tip,d*1.96,glass,46+p.tone);
    a.b.shaftTrim=true;
    part(a,body,0,tip-.6,0,w*2.04,1.82,d*2,stone,kind);
    part(a,body,0,tip-1.69,0,w*2.01,1.41,d*1.98,type===4?ice:sun,CROWN);
    for(const s of [-1,1]){
      const crest=a.at(s*w*.61,tip,0);
      crest.rod([0,0,0],[0,height-tip-1.61,0],.59,trim,BRONZE);
      obstruction(crest,height-tip,1.78);
    }
    a.rect(0,0,0,w*1.81,tip,d*1.77);
    return;
  }
  skin(a,[[0,w,d],[tip,w*head,d*head,0,0,p.turn*.12,.64],[tip+4,w*head*.81,d*head*.81]],16,glass,46+p.tone);
  a.b.shaftTrim=true;
  part(a,'dish',0,tip+3.1,0,w*head*1.53,4.1,d*head*1.53,sun,CROWN);
  const sides=6;
  for(let j=0;j<sides;j++){
    const t=tau*(j+.5)/sides,g=a.at(0,0,0,t);
    const r=1/Math.hypot(Math.sin(t)/w,Math.cos(t)/d);
    const pt=[0,tip*(1.02+.59*((j+type)%3)*.5),r*head*.86];
    g.beam([0,.4,r],pt,Math.max(2.4,r*.187),2.39,stone,kind);
    g.beam([0,2,r+1.37],[0,pt[1],pt[2]+1.33],.98,.84,p.tone===3?ice:sun,CROWN);
  }
  a.rod([0,tip,0],[0,height-1.61,0],.76,trim,BRONZE);
  obstruction(a,height,2.01);
  a.rect(0,0,0,w*1.38,tip,d*1.38);
}
export function spire(p,f){
  const {h,shape}=p,finish=46+p.tone,top=h-Math.min(h*.11,113);
  pedestal(p,f,finish);
  let base=34,secondDone=false;
  for(let i=0,level=112-f.y;base<top;i++,level+=150){
    const y=level+93>top?top:level-5;
    const halves=splitType(p,i)?[-1,1]:[0];
    const pair=[];
    for(const side of halves){
      const end=shape===1&&side===1?top*.806:top;
      if(side===1&&secondDone||end<base+22)continue;
      const T=y>end-69?end:y;
      const q=towerBay(p,f,base,T,i,side,side===1?52+p.tone:finish);
      pair.push(q);
      if(T===end){
        if(side===1)secondDone=true;
        if(shape>=4&&side){
          if(side>0){
            const head=station(p,T,i,0);head[1]*=.81;head[2]*=.69;
            crown(p,f,head,h,0);
          }
        }else crown(p,f,q,side===1&&shape===1?h*.817:h,side);
        f.b.shaftTrim=false;
      }else{
        const next=station(p,level+19,i+1,side);
        skyCourt(p,f,q,next,i);
        if(side&&shape>=4)for(const du of [-.365,.365]){
          const angle=-side*Math.PI*.5+du;
          f.beam(pt(q,angle,1.36),pt(next,angle,1.36),5.82,4.18,palette[p.tone][1],palette[p.tone][2]);
          f.beam(pt(q,angle,3.6),pt(next,angle,3.6),.68,.69,palette[p.tone][3],STRIP);
        }
      }
    }
    if(pair.length===2&&shape===1&&y<top*.787&&i>=3&&i%2===1){
      const [A,B]=pair,dx=B[3]-A[3],dz=B[4]-A[4],length=Math.hypot(dx,dz);
      bridge(f.at(A[3],level,A[4],Math.atan2(dx,dz)),length,11.4);
      for(const s of [-1,1])f.beam([A[3],level-17,A[4]+s*3],[B[3],level-2,B[4]+s*3],1.9,2.1,pearl,CERAMIC);
    }
    if(y===top)break;
    base=level+19;
  }
  padSupport(p,f);
  for(const [x,y,z,X,Z] of p.links??[]){
    const g=new Frame(f.b,X,y,Z,Math.atan2(x-X,z-Z));
    f.b.walkOrigin=p.lot.id;
    bridge(g,Math.hypot(x-X,z-Z));
    f.b.walkOrigin=undefined;
    if(f.plan)f.b.api.skyBridges.push({a:[X,y,Z],b:[x,y,z],width:6.8});
  }
}
