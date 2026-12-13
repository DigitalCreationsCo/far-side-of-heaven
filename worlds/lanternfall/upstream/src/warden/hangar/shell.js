import * as THREE from 'three';

// A continuous lifting ogive, split into irregular stand-off ceramic scales.
// Dimensions are half width, half height, centre offset and vertical offset.
const sections = [
  [-254, 34.8, 24,  0, 1.8], [-248, 37, 27, 0, 2],
  [-218, 41, 33, 0, 1], [-166, 46, 39, 0, .8],
  [-116, 49, 42, -1, 0], [-80, 50, 44, -2, 0],
  [-44, 50, 44, -2, 0], [-12, 46, 39, -6, 1],
  [20, 38, 31, -12, 2], [49, 27, 20, -21, 2],
  [58, 22, 16, -25, 2]
];
// Counter-clockwise in outboard/u, up/y. Keep an equatorial trench.
const ribs = [
  [.52,-1],[.9,-.56],[1,-.28],[1,.2],[.91,.55],[.56,.95],[.38,1],
  [-.42,1],[-.74,.76],[-1,.28],[-1,-.31],[-.73,-.8],[-.48,-1]
];
const at = (i,z,v,offset=0) => {
  let j = 1;
  while (j < sections.length-1 && z>sections[j][0]) ++j;
  const a=sections[j-1],b=sections[j],t=(z-a[0])/(b[0]-a[0]);
  const rx=a[1]+(b[1]-a[1])*t, ry=a[2]+(b[2]-a[2])*t;
  const u=a[3]+(b[3]-a[3])*t,y=a[4]+(b[4]-a[4])*t;
  const c=ribs[i],d=ribs[(i+1)%ribs.length], du=rx*(d[0]-c[0]),dy=ry*(d[1]-c[1]);
  const r=Math.hypot(du,dy);
  return [u+c[0]*rx+v*du+offset*dy/r, y+c[1]*ry+v*dy-offset*du/r, z];
};

export function skin({k,P,S,box,chip,pipe,beam}) {
  // Batch the hand-shaped plates into one geometry per finish.
  const bins = new Map(), R=()=>k.rand();
  function quad(key,a,b,c,d) {
    if (!bins.has(key)) bins.set(key,[]);
    const out=bins.get(key);
    for (const p of S>0 ? [a,b,c,c,d,a] : [a,d,c,c,b,a]) out.push(...P(...p));
  }
  function panel(i,z0,z1,v0,v1,h,colour,shear=0) {
    const a=at(i,z0,v0), b=at(i,z0+shear,v1), c=at(i,z1+shear,v1), d=at(i,z1,v0);
    const gap=Math.min(.16,(z1-z0)*.09), inset=.14/Math.hypot(a[0]-b[0],a[1]-b[1]);
    const A=at(i,z0+gap,v0+inset,h), B=at(i,z0+shear+gap,v1-inset,h);
    const C=at(i,z1+shear-gap,v1-inset,h), D=at(i,z1-gap,v0+inset,h);
    quad(colour,A,B,C,D);
    quad(colour,a,b,B,A); quad(colour,b,c,C,B);
    quad(colour,c,d,D,C); quad(colour,d,a,A,D);
  }
  for(let i=0;i<ribs.length;++i) {
    // The fore and aft bulkheads are annular, so there is no cap in the launch path.
    const count=[3,1,1,1,3,1,4,2,1,1,1,1,4][i];
    const left=at(i,-254,0),right=at(i,-254,1);
    const aperture = ([x,y])=>[x*.68,2+(y-1.8)*.55,-254];
    quad('steel',right,left,aperture(left),aperture(right));
    quad('iron',at(i,58,0),at(i,58,1),[-25,2,58],[-25,2,58]);
    for (let n=0;n<sections.length-1;++n) {
      const a=sections[n][0],b=sections[n+1][0], length=b-a;
      quad(i===2?'black':'charcoal',at(i,a,0),at(i,a,1),at(i,b,1),at(i,b,0));
      if(i===2) continue;
      for (let v=0;v<count;++v) {
        const v0=v/count+.004, v1=(v+1)/count-.004;
        const m=Math.max(1,Math.round(length/(10+R()*9)));
        // Stagger joints and shift the cobalt stripe around the shoulder.
        let prev=a+.145;
        const shade= i===0 || i>=10 ? ['mist','slate','mist','ivory'] : ['ivory','ivory','mist','frost'];
        const livery=(i===5 && n<6) || (i===1 && n>2 && n<8) ||
                     (i===4 && v===2 && n>0 && n<4) || (i===6 && v===0 && (n===3 || n===4)) ||
                     (i===0 && v===0 && n<=2) || n===8;
        for(let m0=0;m0<m;m0++) {
          const next=m0===m-1 ? b-.145 : a+length*(m0+1+(R()-.5)*.32)/m;
          const h=.52+R()*.47;
          let key=livery ? 'cobalt' : shade[Math.floor(R()*4)];
          if(n===9) key=R()<.62?'iron':'ti';
          if((n===0 && i!==6) || (n===6&&i===4&&v===0)) key='navy';
          if(i===3&&n===1) key='ochre';
          panel(i,prev,next,v0,v1,h,key);
          if(n>=2 && n<=7 && i<=6 && next-prev>7) {
            const seam=at(i,prev+.54,v0+.024,h+.015);
            const seamEnd=at(i,prev+.54,v1-.024,h+.015);
            if(R()>.52) {
              beam(seam,seamEnd,.11,.14,key==='cobalt'?'mist':'steel');
              const latch=at(i,prev+1,v0+.048,h+.065);
              const latchEnd=at(i,prev+1.7,v0+.048,h+.065);
              beam(latch,latchEnd,.24,.19,R()<.16?'ochre':'slate');
            }
            if(R()>.78) {
              for(let q=0;q<5;q++) {
                const z=next-3+q*.52;
                beam(at(i,z,v0+.053,h),at(i,z,v1-.053,h),.18,.27,'iron');
              }
            }
          }
          prev=next+.095;
        }
      }
    }
  }
  // Nested outer fairing blades with an undercut between each segment.
  for(const i of [1,3]) {
    for(const [from,to] of [[-252,-219],[-217,-167],[-165,-117],[-115,-81],[-79,-45],[-43,-13],[-11,19]]) {
      for(const [v,col,r] of [[i===1?.99:.01,'steel',.57],[i===1?.92:.08,'silver',.19]]) {
        pipe(at(i,from,v,.64),at(i,to,v,.64),r,col);
      }
    }
  }
  // Cooling service runs and breakaway access panels on the exposed belly.
  // Use the same contour evaluator as the plating to keep every clasp seated.
  for(let n=1;n<8;n++){
    const a=sections[n][0], b=sections[n+1][0], len=b-a;
    const point=(v,z,h=1.16)=>at(0,z,v,h);
    for(const [v,col,r] of [[.146,'iron',.55],[.229,'ti',.41],[.292,'copper',.25]]){
      pipe(point(v,a),point(v,b),r,col);
      for(let m=0;m<4;m++){
        const z=a+(m+.37)*len/4;
        pipe(point(v,z-.88),point(v,z+.88),r*1.37,m===1?'ochre':'steel');
      }
    }
    for(let m=0;m<4;m++){
      const z=a+(m+.37)*len/4;
      beam(point(.097,z,1.57),point(.345,z,1.57),.56,1.18,'slate');
    }
    if(n===1||n===4||n===6){
      const z=a+len*.19, h=a+len*.73;
      panel(0,z,h,.38,.934,1.55,'iron');
      panel(0,z+.64,h-.64,.41,.895,1.78,n===4?'cobalt':'mist');
      for(let j=0;j<10;j++){
        const u=z+1.62+(h-z-3.3)*j/9;
        beam(point(.48,u,1.99),point(.82,u,1.99),.48,.69,j===2?'lamp':'steel');
      }
    }
    if(n===3||n===5||n===7)for(let j=0;j<3;j++){
      const z=a+len*.35+j*2.11;
      beam(point(.47,z,1.16),point(.89,z+2.68,1.16),1.04,.78,j===0?'ochre':'navy');
    }
  }
  // A continuous view gallery with occasional unlit blocks, optical cover
  // plates, bearer ribs and vacuum service trunks interrupting the glazing.
  for(let n=0;n<sections.length-1;++n) {
    const a=sections[n][0], b=sections[n+1][0], span=b-a;
    const p=at(2,a,0), q=at(2,b,0), slope=Math.atan2(q[0]-p[0],span);
    for(const [v,r,key] of [[.075,.34,'copper'],[.125,.23,'steel'],[.87,.25,'ti'],[.92,.43,'iron']]) {
      pipe(at(2,a,v,.4),at(2,b,v,.4),r,key);
    }
    const count=Math.max(1,Math.round(span/9));
    for(let j=0;j<count;++j) {
      const start=a+j*span/count,end=a+(j+1)*span/count, l=end-start;
      const service=n===9||j===2&&n%2===1||j===0&&n%3===2;
      const pnt=(f,v,o)=>at(2,start+f*l,v,o);
      beam(pnt(.025,.035,.66),pnt(.025,.965,.66),.64,.61,'steel');
      if(service) {
        box(pnt(.5,.5,.27),[1.2,8,l*.81],R()>.5?'navy':'ti',[0,slope,0]);
        for(let t=0;t<4;t++) {
          const u=.2+t*.18;
          pipe(pnt(u,.32,.93),pnt(u,.68,.93),.28,t===0?'gold':'silver');
          chip(pnt(u,.5,1.3),[.22,1.7,.27],t===2?'amber':'iron',[0,slope,0]);
        }
        continue;
      }
      for (const v of [.285,.5,.715]) {
        box(pnt(.52,v,.2),[.78,1.84,l*.89],'glass',[0,slope,0]);
        const colour=R()<.53?'lamp':'ice';
        const random=R();
        for(let j0=0;j0<6;++j0) {
          const pos=pnt(.136+j0*.154,v,.63);
          const c=R()>.86?'black':R()<.08?'aqua':colour;
          chip(pos,[.16,.71+random*.32,l*.097],c,[0,slope,0],.34+R()*.56);
        }
        beam(pnt(.06,v+.065,.74),pnt(.97,v+.065,.74),.28,.23,'ti');
      }
    }
  }

  // Root knuckles taper back into the central spindle.
  for (const [front,back,height] of [[-234,-190,17],[-165,-97,24],[-76,18,20]]) {
    k.hull([[front,14,height*.57,S*80],[front+11,24,height,S*81],
      [back-10,27,height*.94,S*79],[back,18,height*.48,S*78]],'navy');
    for(const y of [-1,1]) {
      for(let q=0;q<4;q++) {
        const z=front+9+q*(back-front-17)/3;
        beam([-62,y*height,z],[-30,y*(height+4),z+5],2.6,2.2,q%2?'mist':'ti');
      }
    }
  }
  k.hull([[-93,42,35,S*126],[-40,47,38,S*126],[-10,41,36,S*122],
    [20,33,28,S*116],[58,21,14,S*103]],'steel');
  for (let j=0;j<3;++j) {
    const u=-33+j*8;
    k.cyl(P(u,2,58.55),3.4,1.7,'charcoal');
    k.cyl(P(u,2,59.08),2.9,1.1,'ti');
    k.cyl(P(u,2,59.42),2.48,.58,'glass');
    k.ring(P(u,2,59.75),1.88,.113,'ice');
  }
  for (const [key,pos] of bins) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(pos.length/3*2),2));
    g.computeVertexNormals();
    k.mesh(g,key);
  }
}

