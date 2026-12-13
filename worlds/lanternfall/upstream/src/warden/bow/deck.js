import * as THREE from 'three';
import { frame, rise, section, sides, skin } from './shell.js';

const rot=(q,a,b,c)=>q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(a,b,c)));

// Routes on the upper and lower backbone are different. Metalwork remains
// below the flanking shoulders, with occasional ceramic covers over the line.
function backbone(k,up,z0,z1,n) {
  const len=(z1-z0)/n;
  for(let i=0;i<n;++i) {
    const z=z0+len*(i+.5), r=section(z).w*.104;
    const {at,q}=frame(1,up,0,z,rise(0));
    k.box(at(0,.03,0),[2.05*r,1.03,len+.14],'charcoal',q);
    k.chip(at(0,.57,0),[r*1.88,.14,len-.15],'iron',q);
    for (const s of sides) {
      const p0=frame(1,up,0,z-len*.5,rise(0));
      const p1=frame(1,up,0,z+len*.5,rise(0));
      const u0=section(z-len*.5).w*.104*s, u1=section(z+len*.5).w*.104*s;
      k.beam(p0.at(u0*.972,.46,0),p1.at(u1*.972,.46,0),.48,1.33,'navy');
      k.beam(p0.at(u0*.976,1.17,0),p1.at(u1*.976,1.17,0),.41,.22,i%7===0?'ochre':'silver');
      k.pipe(p0.at(u0*.804,.89,0),p1.at(u1*.804,.89,0),.237,s>0?'steel':'copper');
      k.pipe(p0.at(u0*.665,.88,0),p1.at(u1*.665,.88,0),.151,s<0?'silver':'steel');
      k.chip(at(s*r*.797,1.13,len*.34),[r*.46,.27,.47],'slate',q);
      if(i%3!==0) k.chip(at(s*r*.851,1.35,len*.34),[.35,.17,.17],s>0?'lamp':'ice',q,.71);
    }
    if((i+up+1)%8===2 || (i+up+1)%8===3) {
      k.box(at(0,.94,0),[r*1.78,1.62,len-.28],'slate',q);
      k.box(at(0,1.76,0),[r*1.67,.59,len-.74],i%2===0?'mist':'ivory',q);
      for (let j=0;j<4;++j) k.chip(at(-r*.44+j*.29*r,2.07,0),[.128,.08,len*.66],'iron',q);
    } else if(i%3===0) {
      for (const s of sides) {
        const a=s*r*.29;
        k.cyl(at(a,1.19,0),Math.min(.77,.22*r),len*.71,s>0?'foil':'ti',q);
        for(const t of sides) k.cyl(at(a,1.19,t*len*.247),Math.min(.84,.25*r),.28,'iron',q);
        k.chip(at(a,1.16,.408*len),[.49*r,.91,.52],'steel',q);
      }
    } else {
      const m=2+Math.floor(3*k.rand());
      for(let j=0;j<m;++j) {
        const u=((j+.5)/m-.5)*r*1.12, w=r*1.1/m-.1, h=.36+.97*k.rand();
        k.box(at(u,.6+h*.5,0),[w,h,len*.83],j===0?'steel':j===1?'ti':'slate',q);
        k.chip(at(u,.64+h,.28*len),[w*.82,.13,.63],j===3?'ochre':'navy',q);
        for(let a=0;a<3;++a) k.chip(at(u,.67+h,(a*.127-.22)*len),[w*.66,.17,.37],j===0?'cobalt':'iron',q);
      }
    }
  }
}

function exchanger(k,s,up,row,z,w,len) {
  const {at,q}=frame(s,up,row,z,rise(Math.floor(row)));
  k.box(at(0,.04,0),[w+.9,1.18,len+.93],'slate',q);
  k.box(at(0,.56,0),[w,.63,len],'charcoal',q);
  k.chip(at(0,.86,0),[w*.88,.16,len*.94],'black',q);
  for (const t of sides) {
    k.box(at(t*(w*.5-.24),.82,0),[.61,.97,len-.27],s===t?'mist':'steel',q);
    k.chip(at(t*(w*.5-.25),1.32,0),[.21,.15,len-.27],'silver',q);
    k.chip(at(.21,t*.16+1,.476*len*t),[w*.84,.53,.36],t>0?'ochre':'steel',q);
  }
  const n=Math.floor((len-1.5)/.87);
  for (let j=0;j<n;++j) {
    const u=((j+.5)/n-.5)*(len-1.7);
    k.chip(at(0,1.06,u),[w*.8,.21,.65],j%6===4?'ti':'steel',rot(q,.65,0,0));
    if(j%4===0) k.chip(at(0,.989,u-.31),[w*.61,.12,.146],j%8?'amber':'copper',q,.67);
  }
  k.beam(at(0,1.33,-len*.461),at(0,1.33,len*.461),.25,.24,'ti');
  for(let j=0;j<5;++j) {
    const a=(j-2)*len*.182;
    k.chip(at(-w*.49,1.56,a),[.32,.32,.52],j===1?'ochre':'steel',q);
  }
}

function service(k,s,up,row,z,stretch) {
  const {at,q}=frame(s,up,row,z,rise(Math.floor(row)));
  const len=stretch*7.2;
  k.box(at(0,.21,0),[6.46,1.04,len+1.01],'navy',q);
  k.box(at(0,.65,0),[6.13,.56,len+.58],'ti',q);
  k.box(at(0,.83,0),[5.72,.48,len],'iron',q);
  const n=5+Math.floor(4*stretch);
  for(let i=0;i<n;++i) {
    const z=((i+.5)/n-.5)*(len-.42);
    const m=i%4===0?1:(i%3===2?3:2);
    for(let j=0;j<m;++j) {
      const a=(j+.5)*3.5/m-2.49, w=3.26/m, h=.31+.69*k.rand(), d=(len-.72)/n;
      k.chip(at(a,1.04+.47*h,z),[w,h,d],j===2?'foil':i%2?'slate':'steel',q);
      k.chip(at(a,1.05+h,z+.13*d),[w*.66,.13,.39*d],j===1?'mist':i%6===0?'ochre':'iron',q);
    }
  }
  for(let j=0;j<3;++j) {
    const x=1.28+j*.49;
    k.pipe(at(x,1.31,-.44*len),at(x,1.31,.44*len),.186,['silver','copper','ti'][j]);
    for(const t of sides)k.pipe(at(x,1.31,t*.44*len),at(x,.36,t*.493*len),.21,'steel');
  }
  for(let j=0;j<3;++j) {
    k.chip(at(1.81,1.57,(j-1)*len*.37),[1.79,.17,.32],'mist',q);
    k.chip(at(1.19,1.72,(j-1)*len*.37),[.44,.16,.26],j===0?'blue':'iron',q);
  }
  for(const t of sides) {
    k.chip(at(t*2.91,1.09,0),[.41,.34,len+.36],'mist',q);
    for(let j=0;j<6;++j)k.chip(at(t*2.91,1.31,(j-2.5)*len*.17),[.24,.15,.28],j===0?'amber':'steel',q);
  }
}

// Raised hatches, shadow gaskets, hinge banks and individual lock heads.
// Width and cap height vary to fit the surrounding service routes.
function panel(k,s,u,row,z,w,d) {
  const {at,q}=frame(s,u,row,z,rise(Math.floor(row)));
  const h=.3+k.rand()*.34;
  k.box(at(0,.08,0),[w+.34,.69,d+.41],'slate',q);
  k.box(at(0,.34+h*.5,0),[w,h,d],u<0?'mist':k.rand()<.3?'mist':'ivory',q);
  for (const t of sides) {
    for(const e of sides) {
      k.chip(at(t*(w*.5-.37),.36+h,e*(d*.5-.39)),[.17,.13,.18],'steel',q);
    }
    k.chip(at(.5*w,.41+.7*h,t*.29*d),[.57,.19,.77],'ti',q);
    k.chip(at(-.5*w,.42+.71*h,t*.29*d),[.37,.19,.44],t>0?'ochre':'steel',q);
  }
  if(w>2.1) {
    k.chip(at(-w*.23,.38+h,0),[.53,.08,1.25],'iron',q);
    k.chip(at(-w*.23,.44+h,0),[.23,.12,.93],'silver',q);
  }
}

function utilityGroups(k,s,u) {
  // Group machinery at manifold intersections, well away from access hatches
  // and the six hardpoints. Entire outboard runs remain uninterrupted ceramic.
  const home = s>0 ? 0 : -7.7;
  const banks = u>0 ? [
    [3.47,-624,4.1,10], [2.52,-541+home,5.5,13.8],
    [3.37,-464+home,5.71,16], [2.62,-453+home,5.6,12.7],
    [4.62,-326+home,6.4,18.2], [6.44,-523,5.1,11.1]
  ]:[
    [3.52,-598,4.31,10.7], [3.41,-496+home,5.6,18.3],
    [3.31,-398,6.1,17.9], [2.5,-344,6.73,21.3]
  ];
  for (const [j,z,w,d] of banks) exchanger(k,s,u,j,z,w,d);
  const areas = u>0 ? [
    [2.46,-600+home,1.72], [2.56,-518+home,1.48],
    [3.37,-444+home,1.77], [6.37,-454,1.49],
    [4.34,-378+home,2.18], [3.51,-310+home,1.63],
  ]:[
    [2.5,-567,1.77], [3.42,-472+home,1.32],
    [4.41,-426+home,2.26], [3.42,-347+home,2.01],
  ];
  for(const [j,z,l] of areas) service(k,s,u,j,z,l);
  const runs=u>0 ? [
    [3.42,-614,3,3.1], [2.38,-585+home,3,3.45],
    [3.61,-492+home*.25,4,5.1], [3.6,-431+home,2,5.5], [6.58,-437,3,4.1],
    [4.48,-355,2,5.8], [2.42,-306+home*.5,2,7.9], [7.37,-310,2,3.71],
  ]:[
    [2.49,-610,3,4.3],[2.52,-533,3,4.4], [3.61,-456,4,5.8],
    [4.48,-408+home,3,5.4], [3.5,-322,3,7], [7.37,-310,2,3.71],
  ];
  for (const [j,z,n,w] of runs) {
    let t=z;
    for (let i=0;i<n;++i) {
      const d=3.62+k.rand()*2.4;
      panel(k,s,u,j,t,w*(.75+.25*k.rand()),d);
      t+=d+1.31;
    }
  }
}

// Chevron inlays follow the hull curvature and change direction on the
// break between the cobalt sheer and the unpainted ceramic shoulder.
function chevron(g,s,u,z,breadth,material) {
  for (let j=4;j<7;++j) {
    const h=rise(j)+.171, sign=j<6?-1:1;
    const a=z+Math.abs(j-6)*4.2, b=a+4.2*sign;
    g.quad(material,skin(s,u,j+.034,a,h),skin(s,u,j+.034,a+breadth,h),
      skin(s,u,j+.966,b+breadth,h),skin(s,u,j+.966,b,h),s*u<0);
  }
}
export function deckWork(k,g) {
  backbone(k,1,-646,-443,29);
  backbone(k,-1,-607,-292,42);
  for(const s of sides)for(const u of sides) {
    utilityGroups(k,s,u);
    chevron(g,s,u,-563,2.4,'mist');
    chevron(g,s,u,-558,.85,'frost');
    chevron(g,s,u,-556,.54,'ochre');
  }
}
