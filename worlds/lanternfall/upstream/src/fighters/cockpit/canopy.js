import { profile } from '../shape.js';
import { P, pi, TAU, span, mix, sides } from './parts.js';

const zCenter=-3.925, length=2.015, width=.84, rim=1.086;
const radius = u=>Math.pow(Math.max(0,Math.cos(u)),.91)*(1+.145*Math.sin(u));
const rise = u=>Math.pow(Math.max(0,Math.cos(u)),1.41)*(1+.25*Math.sin(u));
const glass = (u,v,d=0)=>P(
  (width+d)*radius(u)*Math.sin(v),
  rim+(1.146+d)*rise(u)*Math.cos(v),
  zCenter+(length+d*.75)*Math.sin(u)
);

// An elliptical pressure vessel grows from a stepped, conformal hull fairing.
// The outer lip follows the actual transverse roof section at each station.
function foot(t,offset) {
  const sin=Math.sin(t), cos=Math.cos(t);
  const x=(width+offset)*Math.sign(cos)*(Math.abs(cos)**.91)*(1+.145*sin);
  const z=zCenter+(length+1.16*offset)*sin;
  const [r,top,b,p]=profile(z);
  const y=(b+top)*.5+(top-b)*.5*Math.pow(Math.max(0,1-Math.abs(x/r)**(2/p)),p*.5);
  return [x,y,z];
}

function lip(t,offset,blend,dy=0) {
  const [x,y,z]=foot(t,offset);
  return P(x,mix(rim,y,blend)+dy,z);
}

export function canopy({block,grid,pipe,link,ring,disk}) {
  // dz/du x dx/dv points up: front-face winding for one-pass glass.
  grid('bubble',80,42,(u,v)=>glass(pi*(u-.5),pi*(v-.5)));

  const edge = (m,r,b,y,d,steps=86)=>
    pipe(m,span(steps,t=>lip(t*TAU,r,b,y)).slice(0,-1),d,steps,8,true);
  const belt = (m,a,b,t0=0,t1=TAU,n=80)=>
    grid(m,n,1,(u,v)=>lip(mix(t0,t1,u),mix(a[0],b[0],v),
      mix(a[1],b[1],v),mix(a[2],b[2],v)));
  const stack = (m,profile,t0,t1,n)=>{
    for(let i=1;i<profile.length;i++) belt(m,profile[i-1],profile[i],t0,t1,n);
  };

  stack('seal',[[-.033,1,-.07],[-.033,0,.009],[.009,0,.012],[.065,.06,-.007],
    [.161,.53,-.01],[.266,1,.002],[.252,1,-.075]]);
  edge('seal',.009,.0,.014,.027);
  edge('copper',.006,.0,.041,.007);
  edge('steel',.038,.0,.024,.008);
  edge('graphite',.063,.07,.015,.015);
  edge('cobalt',.224,.855,.011,.022);
  edge('gunmetal',.252,.97,.011,.009);

  // Individual flared, chamfered access petals, numbered only in the model.
  const plates=24;
  for(let i=0;i<plates;i++){
    const a=(i+.021)*TAU/plates, b=(i+.979)*TAU/plates;
    const m=i%12===5||i%12===6?'cobalt':(i%7===2?'eggshell':'porcelain');
    stack(m,[[.043,.01,-.008],[.050,.01,.013],[.065,.025,.019],
       [.192,.695,.037],[.209,.78,.031],[.217,.84,.014],[.215,.87,-.022]],a,b,7);
    for(const t of [mix(a,b,.115),mix(a,b,.885)]){
      const pos=lip(t,.097,.194,.026);
      const normal=lip(t+.005,.097,.194,.026).sub(pos)
        .cross(lip(t,.105,.236,.026).sub(pos)).normalize();
      disk('graphite',pos,normal,.016,.006,10);
      disk('steel',pos.clone().addScaledVector(normal,.004),normal,.012,.005,6,.010);
      disk('seal',pos.clone().addScaledVector(normal,.007),normal,.0055,.0014,6);
    }
    // Wear plates near four latches and cold gas release points.
    if([0,11,12,23].includes(i)){
      const s=i===11||i===12?-1:1;
      const t=(a+b)/2, p=lip(t,.157,.513,.035);
      block('graphite',p,.088,.155,.184,.025,[0,-t,-s*.39]);
      block('orange',p.add(P(s*.040,.017,0)),.035,.110,.132,.013,[0,-t,-s*.39]);
      block('steel',p.add(P(s*.013,.014,0)),.023,.036,.166,.01,[0,-t,-s*.39]);
    }
  }

  // Inclined structural frames layered over the warm seal and shield wires.
  function arch(t0,sweep,thickness,main) {
    const t=(v,w)=>t0+sweep*Math.pow(Math.cos(v),2)+w/Math.max(.91,length*Math.cos(t0));
    const here=(v,w,d)=>glass(t(v,w),v,d);
    const ribbon=(m,w0,w1,d0,d1)=>{
      grid(m,3,48,(u,v)=>here(pi*(v-.5),mix(w0,w1,u),mix(d0,d1,u)));
    };
    const w=thickness*.5;
    ribbon('seal',-w-.017,w+.017,.010,.010);
    ribbon('gunmetal',-w-.006,w+.006,.014,.014);
    ribbon(main,-w,-w+.013,.012,.04);
    ribbon(main,-w+.013,w-.013,.04,.04);
    ribbon(main,w-.013,w,.04,.012);
    for(const sign of sides){
      pipe('graphite',span(42,q=>here(pi*(q-.5),sign*(w+.006),.009)),.013,42,7);
      pipe('brass',span(42,q=>here(pi*(q-.5),sign*(w+.015),.015)),.0038,42,6);
      pipe('steel',span(42,q=>here(pi*(q-.5),sign*(w-.016),.040)),.0038,42,6);
    }
    // Bolt normals are measured on the swept frame.
    for(let j=-10;j<=10;j++){
      const v=pi*j/21, p=here(v,0,.040);
      const normal=here(v,.002,.04).sub(p).cross(here(v+.002,0,.04).sub(p)).normalize();
      disk('seal',p,normal,.013,.0038,10);
      disk('steel',p.clone().addScaledVector(normal,.0035),normal,.009,.005,6,.008);
      disk('graphite',p.clone().addScaledVector(normal,.006),normal,.004,.002,6);
    }
    for(const s of sides) {
      const p=here(s*1.467,0,.023);
      const n=P(s,.08,Math.sin(t0)*.55).normalize();
      disk('graphite',p,n,.076,.038,18,.061);
      disk('steel',p.clone().addScaledVector(n,.023),n,.055,.012,18);
      disk('gunmetal',p.clone().addScaledVector(n,.032),n,.043,.007,16);
      ring('brass',p.clone().addScaledVector(n,.039),n,.035,.005,16);
      disk('seal',p.clone().addScaledVector(n,.039),n,.017,.008,6);
    }
  }
  arch(-.773,-.101,.077,'eggshell');
  arch(.451,.049,.122,'porcelain');
  arch(.759,.025,.059,'cobalt');

  const aft = (m,t0,t1,a,b,d) => grid(m,16,10,(u,v)=>
    glass(mix(t0,t1,u),mix(a,b,v),d));
  aft('graphite',.749,pi*.5,-pi*.5,pi*.5,.012);
  // Short shingled tail cap, central cobalt blade, visible rear pressure hoop.
  for (let i=0;i<7;i++) {
    const a=pi*((i+.013)/7-.5), b=pi*((i+.987)/7-.5);
    aft(i===3?'cobalt':'porcelain',.788,1.108,a,b,.03);
    aft(i===3?'cobalt':'eggshell',1.124,1.561,a,b,.029);
  }
  for(const s of sides) {
    const spine = (m,u0,u1,v,d,r)=>
      pipe(m,span(22,a=>glass(mix(u0,u1,a),s*v,d)),r,22,7);
    spine('seal',.47,.8,.42,.004,.029);
    spine('gunmetal',.47,.79,.42,.017,.021);
    spine('brass',-.8,.445,1.461,.005,.003);
    // Paired integrated canopy defogger wires near the windscreen perimeter.
    spine('copper',-1.5,-.77,.78,.004,.0028);
    spine('graphite',-1.5,-.77,.84,.005,.011);
    spine('steel',-1.49,-.77,.84,.012,.005);
  }
  // Under-canopy sill closes the cabin against the external shell.
  grid('graphite',72,8,(u,v)=>{
    const r=lip(TAU*u,-.025,.0,-.035);
    return P(v*r.x,r.y,zCenter+v*(r.z-zCenter));
  });
  edge('seal',-.065,0,-.018,.04);
  edge('gunmetal',-.079,0,.008,.012);
  for(const s of sides) {
    const rod=span(22,v=>lip((s===1?0:pi)+mix(-.62,.48,v),-.130,0,.024));
    pipe('seal',rod,.020,24);
    pipe('steel',rod.map(p=>p.clone().add(P(0,.014,0))),.008,24);
    for(let i=1;i<22;i+=4) link('brass',rod[i-1].clone().lerp(rod[i],.7),rod[i],.026,9);
  }
}
