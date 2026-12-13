import {surfacing,TAU,at,roll,sides} from './skin.js';
import {habitat} from './habitat.js';

// The stationary sleeve clears the octagonal corners of the spindle. A narrow
// clearance remains at both radial bearings, even at the widest flange.
function bearing(k,skin) {
  const {arc}=skin;
  arc('steel',[[60.2,-49],[62,-49],[65,-42],[66,-31],[66,31],[65,42],[62,49],[60.2,49]],0,TAU,96);
  arc('iron',[[65.6,-33],[68.1,-33],[71,-27],[71,27],[68.1,33],[65.6,33]],0,TAU,96);
  for(const d of sides){
    const band=(mat,profile)=>arc(mat,profile.map(([r,z])=>[r,z*d]),0,TAU,96);
    band('navy',[[61.71,47.4],[64.6,47.4],[64.6,49.72],[61.77,49.72]]);
    band('copper',[[63.6,44.1],[65.11,44.1],[65.11,46.3],[63.4,46.3]]);
    band('silver',[[64.2,39.5],[66.39,39.5],[66.39,42.15],[64.25,42.15]]);
    band('cobalt',[[64.93,34.2],[68.28,34.2],[68,37.97],[64.68,38.55]]);
    band('ti',[[67.2,29.9],[69.9,29.9],[69.9,33.21],[67.2,33.21]]);
    for(let i=0;i<60;i++){
      const a=i*TAU/60,rot=roll(a);
      k.box(at(a,69.64,d*32.91),[4.57,5.98,10.17],i%4===0?'cobalt':'mist',rot);
      k.box(at(a,70.81,d*36.02),[3.73,4.33,5.47],i%3===0?'ivory':'steel',rot);
      k.chip(at(a,72.82,d*36.55),[.49,3.71,2.64],'navy',rot);
      k.chip(at(a,73.09,d*36.33),[.32,2.41,1.31],i%6===0?'amber':'ice',rot,.55);
      for(const s of sides) {
        k.pipe(at(a,67.81,d*36.38,2.39*s),at(a,64.14,d*46.68,2.39*s),.56,'silver');
        k.box(at(a,66.46,d*42.16,2.39*s),[2.33,1.94,3.77],i%2?'iron':'ochre',rot);
        k.chip(at(a,65.8,d*45.34,2.39*s),[.72,.83,2.47],'ti',rot);
      }
    }
    for(let i=0;i<20;i++){
      const a=i*TAU/20;
      arc(i%4?'mist':'cobalt',[[70.77,d*15],[72.33,d*15],[73.21,d*18],
        [73.21,d*24],[71.17,d*27.55],[69.25,d*28.11]],a-.149,a+.149,6);
      for(const s of sides){
        const angle=a+.047*s;
        k.box(at(angle,73.25,d*20.91),[1.29,5.61,6.43],'navy',roll(angle));
        for(let j=0;j<4;j++){
          k.chip(at(angle,74.03,d*(18.59+j*1.5)),[.51,4.39,.69],j===1?'lamp':'ti',roll(angle),.5);
        }
      }
    }
  }
  // Radial transfer pods, coolant runs and compliant links around the barrel.
  for(let i=0;i<50;i++){
    const a=i*TAU/50;
    if(i%10===0||i%10===1||i%10===9)continue;
    const q=roll(a);
    k.box(at(a,71.61),[3.72,7.58,26.77],i%4?'steel':'cobalt',q);
    k.cyl(at(a,73.17),2.83,19.74,i%2?'ti':'foil');
    for(const d of sides){
      k.cyl(at(a,73.17,9.63*d),3.16,1.35,'navy');
      k.box(at(a,73.4,11.59*d),[5.67,6.34,2.8],'ivory',q);
      k.chip(at(a,76.31,11.69*d),[.34,4.25,1.71],i%3?'slate':'ochre',q);
      k.pipe(at(a,74.53,13.3,3.22*d),at(a,74.53,-13.3,3.22*d),.33,'copper');
    }
  }
}

// Each lift shaft has a swept pressurised trunk, twin exposed return braces,
// an accessible cable trough and an outrigger tying it to the next sector.
function lift(k,skin,i){
  const a=TAU*i/5, beta=a+.125, {strut}=skin;
  const p=(r,y,z)=>at(a,r,z,y);
  const q=roll(a);
  strut('navy',a,[[64,0,12,29],[74,0,15,28],[85,1,10,20],[101,2,7.4,14],
    [136,13,6.7,12.6],[151,16,9,17],[165,20,15.96,23]]);
  strut('ivory',a,[[68,0,11.35,31],[76,0,13,31],[87,1,8.74,20.41],[95,1.4,6.35,17.47]]);
  strut('cobalt',a,[[95.24,1.45,6.32,17.39],[101,2,6.12,15.61],[107,3.89,6.1,15.29]]);
  strut(i===0?'cobalt':'ivory',a,[[107.33,4,6.09,15.25],[125,9.55,5.88,14.71],
    [136,13,5.82,14.48],[145,14.82,6.13,16.12]]);
  strut('mist',a,[[145.31,14.88,6.33,16.13],[152,16.98,10.92,20],[166,20,14.6,25.1]]);
  for(const d of sides){
    // Visible triangular tie structure. The second root forks away from the
    // shaft to spread the load onto a pressure-wall reinforcement.
    // Offset thrust shoes capture the three strut ferrules at the hub.
    k.box(p(75.6,-11.66,d*16.79),[9.45,10.86,8.19],'iron',q);
    k.box(p(77.43,-11.37,d*17.72),[6.12,9.66,7.44],'mist',q);
    k.box(p(77.7,-11.29,d*21.31),[5.1,7.94,1.63],'cobalt',q);
    for(const s of sides){
      k.cyl(p(77.6,-11.31+2.21*s,d*22.28),1.01,.82,'steel');
      k.cyl(p(77.6,-11.31+2.21*s,d*22.71),.58,.47,'silver');
      k.pipe(p(77.51,-11+2.91*s,d*16.1),p(83.83,-10.14+2.91*s,d*16.1),1.19,'navy');
    }
    const end=at(beta-.252,163,d*16.3);
    k.pipe(p(76,-8.3,d*16.27),end,2.42,'steel');
    k.pipe(p(76,-12.5,d*16.34),at(beta-.286,163,d*16.38),1.08,'ti');
    k.pipe(p(75,-10,d*19.38),at(beta-.27,163,d*19.37),.58,'copper');
    k.pipe(p(79,8,d*13.8),at(beta+.042,162,d*16.4),1.52,'ti');
    for(let j=0;j<8;j++){
      const r=84+9.75*j, edge=-9-(r-76)*.14;
      const t=Math.max(2,2+(r-101)*.314);
      k.pipe(p(r,edge,d*16.11),p(r+5,t-4,d*12.82),.67,'slate');
      if(j<7)k.pipe(p(r+5,t-4,d*12.82),p(r+9.75,edge-1.365,d*16.11),.64,'silver');
      k.box(p(r,edge,d*16.33),[2.37,10.3,6.79],j%4===0?'cobalt':'mist',q);
      k.chip(p(r,edge,d*19.88),[1.34,7.36,.51],j%3===0?'ochre':'iron',q);
    }
    const outer=beta-.25;
    k.box(at(outer,159.47,16.11*d),[8.71,16.23,10.44],'navy',roll(outer));
    k.box(at(outer,155.29,16.1*d),[5.82,12.11,9.32],'ivory',roll(outer));
    k.chip(at(outer,155.29,20.95*d),[4.31,8.98,.57],'cobalt',roll(outer));
    for(let j=0;j<6;j++){
      const r=109.6+j*5.69, t=2+(r-101)*.314;
      const axis=roll(a+Math.atan(.314));
      const z=d*(15.37-(r-107)*.027+Math.max(0,r-136)*.221);
      k.box(p(r,t,z),[5.45,5.22,1.16],'slate',axis);
      k.box(p(r,t,z+.48*d),[4.59,4.67,.95],j%4?'ivory':'cobalt',axis);
      for(const s of sides){
        k.chip(p(r,t+1.38*s,z+d*1.06),[3.58,.68,.32],j===1?'amber':'steel',axis,.5);
      }
    }
    // Double ferrules at each end of the lift's exposed instrument conduit.
    for(const [r,t,h] of [[100,2,16.1],[141,14.4,15.63]]){
      k.box(p(r,t,h*d),[3.79,5.21,3.35],'steel',roll(a+.288));
      k.chip(p(r,t,(h+1.71)*d),[1.71,3.87,.54],'ochre',roll(a+.288));
      k.box(p(r,t+4.52,(h-1.59)*d),[3.64,4.1,3.04],'iron',q);
    }
    k.pipe(p(99,1.41,15.64*d),p(140,15,15.4*d),.69,'copper');
    k.pipe(p(99,5.62,14.7*d),p(146,20.2,14*d),.52,'ti');
    for(let j=0;j<5;j++){
      const angle=beta+(j-2)*.036;
      k.box(at(angle,157.78,d*20.1),[7.13,5.06,10.38],j===3?'ochre':'slate',roll(angle));
      k.chip(at(angle,157.8,d*25.36),[5.77,3.91,.74],'steel',roll(angle));
      k.chip(at(angle,157.61,d*25.86),[3.14,2.69,.32],j%2?'ice':'navy',roll(angle),.53);
    }
    k.box(p(72.62,0,31.19*d),[9.32,15.26,4.49],'slate',q);
    k.box(p(72.62,0,33.44*d),[8.88,12.11,1.67],'cobalt',q);
    for(let j=-2;j<=2;j++){
      k.chip(p(72.61,2.2*j,34.51*d),[6.51,1.22,.5],j===0?'lamp':'ti',q,.72);
    }
  }
  for(let j=0;j<10;j++){
    const r=91+j*6.87, t=2+Math.max(0,r-101)*.31;
    const tilt=roll(a+(j<2?0:.299));
    k.box(p(r,t+7.23,0),[6.21,2.11,20.58],'iron',tilt);
    for(let s=-2;s<=2;s++){
      k.chip(p(r,t+8.5,4.03*s),[4.84,.64,3.26],s===1?'ice':'ti',tilt,.61);
    }
    k.pipe(p(r,-9-(r-76)*.14,-16.28),p(r,-9-(r-76)*.14,16.28),.84,'steel');
    if(j>0){
      k.pipe(p(r,-9-(r-76)*.14,14.8*(-1)**j),p(r-6.87,-9-(r-82.87)*.14,-14.8*(-1)**j),.49,'ti');
    }
  }
}

// Solid stator joins the octagonal shaft to the cylindrical rolling surface.
// The rotating journal's inscribed radius is 60.168 m at 96 facets. The last
// static flange is at r = 59.9 m and the collar end is beyond the swept area.
function stator(k) {
  const shell=surfacing(k);
  shell.arc('iron',[[38,113.3],[59.56,113.3],[59.56,216.7],[38,216.7]],0,TAU,96);
  for(const d of sides){
    const atEnd=(r,z)=>[r,165+d*z];
    shell.arc('silver',[atEnd(59.12,41),atEnd(59.9,41),atEnd(59.9,51.1),atEnd(59.12,51.1)],0,TAU,96);
    shell.arc('navy',[atEnd(40,51.2),atEnd(60.2,51.2),atEnd(60.2,53.3),atEnd(40,53.3)],0,TAU,96);
    shell.arc('steel',[atEnd(41,52.9),atEnd(57.5,52.9),atEnd(57.5,62.5),atEnd(41,62.5)],0,TAU,96);
    for(let j=0;j<48;j++){
      const a=(j+.5)*TAU/48;
      const p=(r,z,t)=>at(a,r,165+d*z,t);
      k.box(p(58.47,57.13),[4.14,5.08,8.7],j%5?'ti':'cobalt',roll(a));
      k.chip(p(60.66,57.26),[.57,3.99,7.64],'iron',roll(a));
      for(let b=-1;b<=1;b++){
        k.chip(p(61.08,57.59+1.87*b),[.57,3.04,1.23],b===-1&&j%3===0?'ice':'steel',roll(a),.73);
      }
      k.pipe(p(59.15,51.72,-2.6),p(59.15,62,-2.6),.47,'copper');
    }
  }
  shell.finish();
}

export function build(k){
  const rotor=k.child('Meridian / rotating habitat',[0,0,165]);
  const skin=surfacing(rotor);
  bearing(rotor,skin);
  for(let i=0;i<5;i++)lift(rotor,skin,i);
  habitat(rotor,skin);
  skin.finish();
  stator(k);
  rotor.root.userData.deckRadius=188;
  return {spin(angle){rotor.root.rotation.z=angle}};
}
