import { Euler, Quaternion } from 'three';

// Aft foundry. The two pressure bands and the six bells share a radial frame:
// local y points outwards, local x is tangential. Keep details on their parents
// when changing circumferences or scaling the two smaller drives.
const TAU = Math.PI * 2;
const sides = [-1, 1];
const fade = b => .68 + b.rand() * .56;
const polar = (a, r, z, d = 0) => [
  d * Math.cos(a) - r * Math.sin(a), d * Math.sin(a) + r * Math.cos(a), z
];

export function build(b) {
  b.level = 0;
  yokes(b);
  pressureVessel(b);
  for (const s of sides) {
    for (const h of sides) {
      bell(b, s * 78, h * 51, 1100, 1);
    }
    bell(b, 0, s * 45, 1072, .52);
  }
  b.level = 0;
}

function yokes(b) {
  // Airlock at the cut, followed by a visibly narrowed bundle of pipes.
  b.loft('slate', [
    [380, 0, 0, 114, 86, .34], [390, 0, 0, 114, 86, .34],
    [412, 0, 0, 130, 99, .44], [428, 0, 0, 126, 96, .44],
    [452, 0, 0, 85, 71, .40], [520, 0, 0, 76, 67, .42]
  ]);
  b.loft('armor', [
    [398, 0, 0, 121, 93, .34], [405, 0, 0, 132, 102, .38],
    [418, 0, 0, 132, 102, .44], [431, 0, 0, 123, 95, .45]
  ]);
  b.loft('iron', [
    [705, 0, 0, 80, 74, .35], [762, 0, 0, 90, 79, .29],
    [799, 0, 0, 123, 106, .23], [825, 0, 0, 134, 108, .24],
    [856, 0, 0, 123, 90, .3], [869, 0, 0, 109, 79, .29]
  ]);
  // Two structural pylons, with many adjacent diameter steps at each hardpoint.
  for (const s of sides) {
    for (const [z, skew] of [[500, -1], [773, 1]]) {
      const strip = (dz, x, w, h) => [z + dz, x * s, 0, w, h, .44];
      b.loft('iron', [
        strip(-58, 107, 18, 29), strip(-28, 125, 27, 46),
        strip(22, 122, 30, 44), strip(60, 104, 20, 29)
      ], fade(b));
      b.rod('slate', [140*s,0,z], [155*s,0,z], 35);
      b.rod('bronze', [151*s,0,z], [156*s,0,z], 31);
      for (const h of sides) {
        b.beam('steel', [96*s,h*62,z+skew*65], [141*s,h*26,z], 8, 11);
        b.block('armor', [133*s,h*52,z+skew*23], [36,28,61], [0,0,s*h*.21], fade(b));
        b.block('bronze', [147*s,h*56,z+skew*23], [12,19,45], [0,0,s*h*.21]);
        b.block('black', [152*s,h*56,z+skew*23], [5,10,35], [0,0,s*h*.21]);
        b.block('crimson', [155*s,h*56,z+skew*22], [2.3,2.4,17]);
        b.level = 1;
        for (let j = -4; j <= 4; j++) {
          b.box('iron', [156*s,h*56,z+skew*23+j*3.55], [3,14,1.4], [.27,0,.21*s*h], fade(b));
        }
        b.level = 0;
      }
    }

    // The centre of the vessel stays open between the roots.
    for (const h of sides) {
      for (const [z, dz, r] of [[469, 1, 25], [755, -1, 20]]) {
        const tank = [89*s, 67*h, z];
        b.sphere('foil', tank, [2*r,2*r,2*r], [0,s*.18,0], fade(b));
        b.ring('iron', tank, r, 1.55, [0,Math.PI/2,0]);
        b.ring('steel', tank, r, 1.12, [0,0,0]);
        b.rod('bronze', [89*s, 67*h, z + dz*(r-2)], [89*s, 67*h, z + dz*(r+5)], 8);
        b.rod('copper', [89*s, 67*h, z + dz*r], [89*s, 67*h, z + dz*(r+17)], 5);
        b.beam('armor', [63*s, 85*h, z-dz*36], [106*s, 73*h, z+dz*43], 5, 5);
        b.level=1;
        for (const u of sides) {
          b.rod('bronze', [90*s, (67+u*20)*h, z-dz*30], [98*s, (66+u*15)*h, z+dz*39], 1.3);
          b.rod('steel', [90*s, (67+u*22)*h, z-dz*30], [98*s, (66+u*17)*h, z+dz*39], .75);
        }
        b.level=0;
      }
      b.beam('bronze', [125*s, 56*h, 430], [141*s, 43*h, 535], 9, 11);
      b.beam('slate', [141*s, 43*h, 535], [141*s, 43*h, 714], 8, 7);
      b.beam('bronze', [141*s, 43*h, 714], [125*s, 56*h, 821], 9, 11);
      for (let j = 0; j < 3; j++) {
        const y=h*(34+j*6);
        const x=s*(144-j*1.7);
        const p0=[130*s,y,499], p1=[x,y,547], p2=[x,y,704], p3=[130*s,y,765];
        const mat=['copper','steel','iron'][j];
        b.rod(mat, p0, p1, 2.45);
        b.rod(mat, p1, p2, 2.45);
        b.rod(mat, p2, p3, 2.45);
      }
      for (let i = 0; i < 6; i++) {
        const z=545+i*27;
        b.block('iron',[143*s,40*h,z],[14,24,5], [0,0,.24*s*h]);
        b.beam('armor',[142*s,40*h,z], [116*s,53*h,z+11],4,6);
        b.level=1;
        b.block('bronze',[149*s,41*h,z],[4,19,2.7],[0,0,.24*s*h]);
        b.level=0;
      }
    }
  }

  for (let i=0; i<16; i++) {
    const a = TAU * i/16;
    for (const [z0,z1] of [[420,530],[714,808]]) {
      b.rod(i%3 ? 'bronze' : 'steel', polar(a,85,z0), polar(a,85,z1), 8, fade(b));
      b.beam('iron',polar(a,88,z0),polar(a-.37,96,z1),7,9);
      b.level=1;
      for (let j=1;j<6;j++) {
        const z=z0+j*(z1-z0)/6;
        b.rod(j===3?'copper':'slate',polar(a,85,z-1),polar(a,85,z+1),9.4);
      }
      b.level=0;
    }
  }
  // Splintered shoulder caps, access ladders and broad longitudinal copper inlays.
  for (const h of sides) {
    for (const [z, rise, tilt] of [[445,101,-.19],[788,107,.18]]) {
      b.loft('slate',[
        [z-43, 0, (rise+43*tilt-16)*h, 38, 12, .34],
        [z-29, 0, (rise+29*tilt-9)*h, 53, 18, .41],
        [z+31, 0, (rise-31*tilt-9)*h, 53, 18, .37],
        [z+49, 0, (rise-49*tilt-14)*h, 32, 11, .28]
      ]);
      b.block('copper',[0,h*(rise+10),z],[25,6,67],[h*tilt,0,0], fade(b));
      for (const s of sides) {
        b.block('armor',[s*37, h*(rise+9),z],[34,10,73],[h*tilt,0,0],fade(b));
        b.block('black',[s*34, h*(rise+14),z],[19,1.7,48],[h*tilt,0,0]);
        b.level=1;
        for(let j=-5; j<=5; j++) {
          b.box('steel',[s*34,h*(rise+15-tilt*j*4),z+j*4],[17,1.4,1.8],[h*(tilt+.28),0,0],fade(b));
        }
        b.level=0;
      }
    }
  }
}

function pressureVessel(b) {
  b.tube('black', [0,0,624], 99, 99, 228);
  b.tube('iron', [0,0,489], 84, 99, 42);
  b.tube('iron', [0,0,755], 99, 84, 34);
  for(const z of [511,529,603,645,718,735]) {
    b.ring('slate',[0,0,z],104,8.7);
    b.ring('copper',[0,0,z],111,5.5);
    b.ring('steel',[0,0,z+5.8],109,1.6);
  }
  // Deep emissive cracks in a mechanical labyrinth. These appear in thin arcs,
  // interrupted at uneven intervals by the heavy locking keys and feed lines.
  for (const z of [615,624,633]) {
    b.tube('hot',[0,0,z],101,101,5.8);
    b.ring('bronze',[0,0,z-3],103,2);
  }
  const sectors = 20;
  for(let i=0; i<sectors; i++) {
    const a=TAU*i/sectors, rot=[0,0,a];
    const P=(r,z,d=0)=>polar(a,r,z,d);
    const odd=i%2===1;
    const key = (i+(b.sister ? 1 : 0))%4;
    const metal = key===1 ? 'copper' : 'iron';
    b.block('bronze', P(107,624,-14), [6.2,21,64], rot,fade(b));
    b.block('steel', P(113,624,-14), [9,7,32], rot,fade(b));
    if(odd) {
      b.block('armor',P(115,624,2),[21,12,21],rot,fade(b));
      b.block('black',P(121,624,2),[13,2,13],rot);
      b.block('hot',P(122,624,2),[10,1.7,6],rot);
    }
    for(const h of sides) {
      const z=624+56*h;
      const skew=h*(odd ? 1 : -1);
      const D=(r,dz,d=0)=>P(r,z+h*dz,d);
      const stripe=i%10===0;
      const w=35+1.9*b.rand();
      const length=60 + b.rand()*9;
      const tone=fade(b);
      const plate = stripe ? 'bronze' : (i%5===0 ? 'slate' : 'iron');
      // Broad compression cages with a separated top plate and a narrow worn rail.
      b.block('slate',D(105,0),[31,15,66],rot,tone);
      b.block(plate,D(115,0),[w,9,length],rot,tone);
      const cutaway = (i*7+ (b.sister? 2:0) + (h===1?3:0))%13===0;
      if(!cutaway) {
        b.block(stripe ? 'copper': (key===2?'armor':metal),
          D(121,-2, -4*skew),[w-9,6.3,length-7],rot,tone);
        b.block('armor',D(121.5,3,14*skew),[5.2,7,length-13],rot,fade(b));
        b.block('black',D(124,-6,-5*skew),[13,1.7,29],rot);
        b.level=1;
        for(let v=0;v<8;v++) {
          b.box(v%4===1?'bronze':'slate',D(125,-18+v*3.42,-5*skew),
            [12,1.3,1.67],rot,fade(b));
        }
        b.block('steel',D(124.15,16,-5*skew),[14,1.2,6.8],rot,tone);
        if (i%3===0) b.box('amber',D(124.91,16,-5*skew),[9,.7,1.5],rot);
        b.level=0;
      } else {
        b.block('black',D(119,0),[28,2,51],rot);
        for(let j=-2;j<=2;j++) {
          b.rod(j===1?'oxide':'copper',D(122,-23,j*5),D(122,22,j*5),1.91,fade(b));
        }
        b.beam('steel',D(124,-26,-11),D(124,26,11),3,2.55);
      }
      b.block('iron',D(115,40,-16),[12,15,39],rot,fade(b));
      b.block('bronze',D(118,46),[32,9,12],rot,fade(b));
      b.block(key===1?'bone':'armor',D(124,40,-16),[9,4.1,23],rot,tone);
      // Staggered tie bars around the circumference. A few bear freshly replaced caps.
      b.beam(i%3?'bronze':'iron',D(118,45,-9),D(99,91,12),6,7,fade(b));
      b.rod('steel',D(114,51,10),D(95,88,14),2);
      b.level=1;
      for (const side of sides) {
        b.box('black',D(123,42,8*side),[3,1.4,6],rot);
        b.box('steel',D(123.8,42,8*side),[2,1.2,4],rot);
        for(let j=0; j<5 && !cutaway; j++) {
          b.box('steel',D(125.05,side*19+(j-2)*3,14*skew),[2,1,1.55],rot,fade(b));
        }
      }
      if (i%2===0) b.block('crimson',D(126.3,40,-16),[3,1.6,6],rot,.9);
      b.level=2;
      for (let j=-2; j<=2 && !cutaway; j++) {
        b.box('black',D(125,j*9,14*skew),[1.25,.5,2.5],rot);
        b.box('steel',D(125.4,j*9,14*skew),[.82,.45,1.31],rot);
      }
      b.level=0;
    }
  }
}

function bell(b, x, y, end, k) {
  const aux = x===0;
  const Z = t => end+t*k;
  const C = t => [x,y,Z(t)];
  const S = (w,h,l) => [w*k,h*k,l*k];
  const ring = (mat,t,r,u,tint) => b.ring(mat,C(t),k*r,k*u,undefined,tint);
  const cone = (mat,a,e,r,q,tint) => b.tube(mat,C((a+e)*.5),r*k,q*k,k*(e-a),undefined,tint);
  const section = (z,r,f=.43) => [z,x,y,k*r,k*r,f];
  b.loft('slate', [
    section(803,37,.29),section(852,48,.38),section(Z(-192),46),
    section(Z(-158),38),section(Z(-138),31)
  ],fade(b));
  if(aux) {
    b.tube('bronze',[x,y,888],25,24,94);
    for (const z of [855,882,889,920,936,951]) b.ring('iron',[x,y,z],25,2.7);
    for (let j=0;j<8;j++) {
      const a=TAU*j/8;
      b.rod('iron',[x+26*Math.sin(a),y+26*Math.cos(a),854],
        [x+26*Math.sin(a),y+26*Math.cos(a),960],2.7);
    }
  }
  // A cool annulus, copper induction windings and a hot inner throat set well
  // back from the rim. Each layer is visible through gaps between the petals.
  cone('black',-170,-140,40,35);
  cone('bronze',-140,-105,35,23);
  cone('slate',-105,-83,23,27);
  cone('iron',-83,-36,27,36);
  cone('slate',-36,-3,36,41);
  cone('steel',-3,0,41,40);
  cone('bronze',-38,0,34,39);
  cone('iron',-92,-38,23,34);
  cone('drive',-107,-92,21,23,.56);
  b.sphere('drive',C(-107),S(44,44,14),undefined,1.7);
  for (const [z,r,thick,mat] of [
    [-170,43,4,'bronze'],[-156,39,3,'steel'],[-140,36,4,'copper'],
    [-127,33,3,'bronze'],[-118,30,3.2,'iron'],[-105,25,3.6,'copper'],
    [-89,25,2.9,'steel'],[-75,30,3.7,'bronze'],[-59,33,2.9,'copper'],
    [-36,36,3.6,'slate'],[-17,40,2.4,'copper'],[-4,41,2.3,'iron'],
    [-2,41,1.7,'steel']
  ]) ring(mat,z,r,thick);
  ring('drive',-79,24,1.25,.83);
  ring('drive',-44,31,1.01,.55);
  ring('drive',-10,37,.69,.34);
  const n = aux ? 12 : 16;
  for(let i=0;i<n;i++) {
    const a=TAU*i/n;
    const rot=[0,0,a];
    const P=(r,t,d=0)=>{
      const [dx,dy]=polar(a,r,0,d);
      return [x+k*dx,y+k*dy,Z(t)];
    };
    const v = fade(b);
    const hues = ['iron','slate','armor','iron'];
    const step = (i + (x>0 ? 2:0) + (b.sister?1:0))%4;
    if(i%2===0) {
      const half = (i%4===0) ? 45 : 43;
      // Scooped, overlapping cowl covers and a supporting strut reach out
      // nearly to the last coil, leaving the neck open around the coupling.
      b.block(step===2?'bronze':'iron',P(half,-211),S(32,8,93),rot,v);
      b.block('armor',P(half+4,-199),S(24,5,53),rot,v);
      b.block('black',P(half+6,-197),S(12,2,39),rot);
      b.beam('iron',P(half,-178),P(37,-130),8*k,6*k,v);
      b.beam('steel',P(37,-130),P(34,-75),4*k,4*k,v);
      b.rod('copper',P(35,-130,4),P(31,-73,4),1.7*k,v);
      b.level=1;
      for(let l=0;l<9;l++)
        b.box('slate',P(half+7,-213+l*4),S(11,1,2.3),rot,fade(b));
      for (const sign of sides) {
        b.rod('steel',P(44,-232,14*sign),P(42,-165,14*sign),1.4*k,v);
        b.block('bronze',P(half+5,-230,9*sign),S(4,3,8),rot,v);
      }
      if(i%4===0) b.block('amber',P(half+7,-229,9),S(2,1,4),rot);
      b.level=0;
    }
    // Closely spaced outer vanes break up the bell outline on a grazing pass.
    // Rotate in the tangential frame so every vane stays flush with the cone.
    const slope = new Quaternion().setFromEuler(new Euler(-Math.atan2(12,65),0,a,'ZXY'));
    b.block(hues[step],P(36,-38.5),S(TAU*32/n-.85,3.7,66),slope,v);
    b.block(step===3?'copper':'slate',P(37.5,-40),S(3,3.2,40.6),slope,v);
    b.block('slate',P(42,-7),S(5,5,11),rot,v);
    b.level=1;
    b.rod('bronze',P(31,-64,3),P(42,-15,4),k*1.12,v);
    b.beam('bronze',P(24,-78),P(33,-37),1.8*k,1.42*k,v);
    b.beam('steel',P(33,-37),P(38,-4),2.1*k,1.8*k,v);
    b.block('steel',P(44,-7),S(3,2,6),rot,v);
    b.block('iron',P(27,-97),S(7,5,11),rot,v);
    b.rod('steel',P(28,-99),P(35,-132),1.35*k);
    for(let j=0;j<4;j++)
      b.block('bronze',P(27.4+j*1.65,-106-j*5),S(7.1,3.1,2.9),rot,fade(b));
    b.level=2;
    for(const sign of sides) {
      b.box('black',P(45,-7+sign*1.65),S(1.8,1,1.65),rot);
      b.box('steel',P(45.5,-7+sign*1.65),S(.85,.6,.89),rot);
    }
    b.level=0;
  }
}
