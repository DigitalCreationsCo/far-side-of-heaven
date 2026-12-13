import { V, basis, sides } from './shell.js';

// Flight control sits on the starboard shoulder. Both decks have a continuous
// view past the port and starboard catapults and around the leading edge.
const plan = [
  [0,-1], [.33,-.976], [.57,-.903], [.72,-.77], [.86,-.55],
  [1,.07], [.983,.31], [.81,.69], [.61,.935], [.35,1], [0,1],
];

function perimeter([y, rx, rz, cz, cx], side) {
  return plan.map(([u,v]) => V(cx+u*rx*side,y,cz+v*rz));
}
function deck(g, profiles, colors) {
  for (const s of sides) {
    const strips = profiles.map(p => perimeter(p,s));
    for (let i=0; i<strips.length-1; ++i) {
      const a=strips[i], b=strips[i+1];
      for (let j=1; j<a.length; ++j) g.quad(colors[i],a[j-1],b[j-1],b[j],a[j],s<0);
    }
    for (const cap of [0, strips.length-1]) {
      const [y,,,z,x]=profiles[cap], a=strips[cap];
      for (let j=1; j<a.length; ++j) {
        const front = (s>0)===(cap===0);
        g.triangle(colors[cap===0 ? 0 : cap-1],V(x,y,z),front?a[j-1]:a[j],front?a[j]:a[j-1]);
      }
    }
  }
}

function gallery(k,p,high) {
  const height = high?4.4:3.2;
  for (const s of sides) {
    const path = perimeter(p,s);
    for (let i=1; i<path.length; ++i) {
      const u=path[i-1], v=path[i];
      const along = v.clone().sub(u).normalize().multiplyScalar(-s);
      const out = along.clone().cross(V(0,1,0));
      const len = u.distanceTo(v);
      const count = Math.max(1, Math.round(len/(high?2.43:2.14)));
      const pitch = len/count;
      const wall = basis(u.clone().lerp(v,.5),along,V(0,1,0),out);
      for (const h of [-1,1]) {
        k.chip(wall.at(0,h*(height*.5-.21),.235),[len,.32,.56],'steel',wall.q);
        k.chip(wall.at(0,h*(height*.5-.036),.46),[len,.072,.11],'silver',wall.q);
      }
      const rear=i>7;
      for (let j=0;j<count;++j) {
        const loc=basis(u.clone().lerp(v,(j+.5)/count),along,V(0,1,0),out);
        const {at,q} = loc;
        const bulk=j%5===4 || i===7&&j%3===0 || i===10;
        const block = (Math.floor(j/3)+i+(s<0?1:0))%9;
        const tint=rear?'lamp':(['ice','blue','ice','lamp','amber','ice','aqua','lamp','ice'][block]);
        const light=bulk || k.rand()<.28 ? 'glass':tint;
        const h=height-.91;
        k.chip(at(0,0,.071),[pitch-.16,h,.11],light,q,light==='glass'?.79:.16+k.rand()*.36);
        k.box(at(s*pitch*.5,0,.25),[j===0?.27:.14,height-.48,.59],j===0?'mist':'ti',q);
        if (bulk) {
          k.box(at(0,0,.18),[pitch-.3,h,.31],i===10?'cobalt':'navy',q);
          for (let r=-1;r<=1;++r)
            k.chip(at(0,r*.27,.38),[pitch*.61,.105,.15],'steel',q);
        } else {
          // Silhouetted internal safety rail and console, behind the outer frame.
          k.chip(at(0,-h*.24,.14),[pitch-.06,.074,.085],'steel',q);
          if (high || k.rand()<.48) {
            k.chip(at(.08,-h*.378,.166),[pitch*.69,h*.246,.103],'charcoal',q);
            k.chip(at(.08,-h*.272,.227),[pitch*.46,.052,.053],k.rand()<.6?'aqua':'amber',q,.68);
          }
          k.chip(at(0,h*.38,.137),[pitch-.06,.067,.077],'navy',q);
          k.chip(at(0,h*.435,.138),[pitch-.12,.12,.08],'glass',q);
          if (high || i<5) {
            const offset=.61-k.rand()*1.22;
            const ch=.19+k.rand()*.61;
            k.chip(at(offset,-h*.247+ch*.5,.159),[.104,ch+.25,.048],'iron',q);
            k.chip(at(offset,-h*.247+ch,.159),[.32+k.rand()*.23,.24,.046],'charcoal',q);
            if (k.rand()<.42) {
              k.chip(at(-.39,-h*.13,.161),[.46,.73,.046],'slate',q);
              k.ball(at(-.36,.037,.165),[.354,.428,.11],'iron',q);
            }
            k.chip(at(.71,.05,.14),[.043,h,.071],'glass',q);
          }
        }
      }
    }
  }
}

function mast(k,x,z,h,sign) {
  const a = 95;
  const pt = (f,dx=0,dz=0)=>[x+dx,a+h*f,z+dz+f*h*.213];
  for (const side of sides) {
    k.beam(pt(.0,side*2.38,-2),pt(.61,side*.44,0),1.16,.82,'mist');
    k.beam(pt(.0,side*2.38,2),pt(.61,side*.44,.64),.72,.76,'steel');
  }
  for (let j=0;j<6;++j) {
    const t=.1*j,w=2.3-3*t;
    k.beam(pt(t,-w),pt(t+.1,w-.3),.23,.24,j===4?'ochre':'ti');
    k.beam(pt(t+.1,-w+.3),pt(t+.1,w-.3),.32,.33,'ti');
  }
  k.pipe(pt(.43),pt(1),.20,'silver');
  k.pipe(pt(.5),pt(.76),.46,'ivory');
  k.pipe(pt(.744),pt(.821),.27,'ochre');
  k.pipe(pt(.84),pt(.91),.261,'iron');
  for (const f of [.45,.62,.71]) {
    const w=(.92-f)*h*.5;
    k.beam(pt(f,-w),pt(f,w),.24,.35,'ti');
    for (const s of sides) {
      k.pipe(pt(f,s*w),pt(f+.083,s*w),.064,'silver');
      k.ball(pt(f+.084,s*w),[.18,.21,.18],'ice',null,1.3);
    }
  }
  k.ball(pt(1),[.44,.46,.44],sign<0?'red':'aqua',null,2.4);
}

export function command(k,g) {
  // Y, half beam, half length, Z, X. Each projecting shade has a dark
  // underside, a small grazing highlight, and a second recessed return.
  deck(g,[
    [49,37,75,-370,2], [62,36,68,-372,4],
    [66.3,31,60,-372,4], [67,31.4,59,-371,4],
    [67.7,32,59,-371,4], [68.5,30,58,-371,4],
    [71.7,30,58,-371,4], [72.23,33,61,-371.8,4],
    [72.7,33.3,61.5,-371.8,4], [74.5,33,60.2,-371,4],
    [75.4,31.4,59,-371,4], [76.6,24,51,-368,6],
    [80.0,21.4,46,-367,7], [81,22.8,46.7,-367,7],
    [82,23,46.7,-367,7], [83,21,45,-367,7],
    [87.4,21,45,-367,7], [88.1,24,48.5,-368,7],
    [88.6,24.3,48.9,-368,7], [89.2,24.1,48.7,-368,7],
    [91.4,22.3,46,-367,7], [92,21.7,45.2,-367,7],
    [94,14.8,33,-361,8], [95.32,11,27,-359,8],
  ],[
    'slate','mist','navy','silver','steel','glass','iron','cobalt',
    'ivory','frost','mist','cobalt','navy','mist','ti','glass','iron',
    'steel','silver','ivory','cobalt','ivory','mist',
  ]);
  gallery(k,[70.1,30,58,-371,4],false);
  gallery(k,[85.2,21,45,-367,7],true);

  // Raked buttresses fasten the pressure compartments to the deck.
  for (const s of sides) {
    for (let j=0; j<4; ++j) {
      const z=-398+j*23, x=[33,38,37,29][j];
      const p=[3+s*(x+6),58,z+9], q=[4+s*(x-4.3),67,z];
      k.beam(p,q,5,4.2,'cobalt');
      k.beam([p[0]+s*.8,p[1],p[2]-2.7],[q[0]+s*.7,q[1],q[2]-2.7],2.7,2.7,'ivory');
      k.pipe([p[0],p[1]+.4,p[2]+3],[q[0],q[1]-.6,q[2]+3],.5,'copper');
    }
    // Perimeter rails follow the lip over the upper gallery.
    const lip=perimeter([92.08,21.5,45,-367,7],s);
    for (let j=1; j<lip.length;++j) {
      const u=lip[j-1], v=lip[j], n=Math.ceil(u.distanceTo(v)/3.4);
      k.pipe(u.toArray(),v.toArray(),.114,'ti');
      k.pipe(u.clone().setY(92.98).toArray(),v.clone().setY(92.98).toArray(),.051,'silver');
      for (let i=0;i<n;++i) {
        const p=u.clone().lerp(v,i/n);
        k.pipe(p.clone().setY(91.83).toArray(),p.clone().setY(92.98).toArray(),.05,'steel');
      }
      if (j%2===0) k.ball(v.clone().setY(92.99).toArray(),[.32,.23,.32],s<0?'red':'ice',null,1.28);
    }
  }
  k.hull([[-383,2,.8,8,95.3],[-377,5,2.7,8,95.8],[-354,5,3.8,8,96.9],[-344,3,1.4,8,95.4]],'cobalt');
  k.hull([[-373,1.6,1,8,98],[-361,3.6,1.6,8,99],[-347,3,1,8,97.25]],'ivory');
  for (let j=0;j<17;++j) {
    const z=-371+1.41*j;
    for (const s of sides) {
      k.chip([8+s*6.15,95.45,z],[1.69,.32,1.25],'charcoal');
      k.chip([8+s*6.16,95.69,z+.13],[1.77,.19,.64],j%7===0?'ochre':'silver',[.31,0,0]);
    }
  }
  mast(k,1.2,-351,41,-1);
  mast(k,14.8,-348,29,1);
  k.cyl([8,97.52,-379],2.65,5,'steel',[Math.PI/2,0,0]);
  k.dish([8,100,-379],[.23,.34,.17],1.03);
  k.cyl([-24.5,62,-409],4.1,4.65,'ti',[Math.PI/2,0,0]);
  k.dish([-24.5,64.3,-409],[0,-.91,0],.89);
  for (const s of sides) {
    k.box([8+s*9.5,95.43,-365],[2.3,.55,6.8],'steel');
    for (let j=0; j<5;++j) {
      k.pipe([8+s*9.5,95.5,-367+j],[8+s*9.5,97.9+(4-j)*.6,-366.7+j],.094,'silver');
    }
  }
}
