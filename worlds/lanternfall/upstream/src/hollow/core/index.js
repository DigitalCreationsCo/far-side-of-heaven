// The gallery is an open steel bridge between two pressurised citadels.
// d is the fore/aft sign, s is port/starboard, and v is below/above.
const sides = [-1, 1];
const halfPi = Math.PI / 2;
const tone = b => 0.69 + b.rand() * 0.59;

function exposed(b,d,s,n,r) {
  if (b.sister) return d<0 ? n===4 && r===-s : n===0 && r===s;
  return d<0 ? n===0 && r===s : n===4 && r===-s;
}

function shield(b, d, s) {
  const z0 = 215 * d;
  const edge = d < 0 ? 97 : 119;
  const cuts = d < 0 ? [-79,-43,-18,18,54,edge] : [-79,-50,-14,14,42,70,edge];
  // Sockets sit proud of a recessed belt. Plates are pinned to each other
  // with short pillars so the gap between skins is visible even at grazing angles.
  b.block('black',[s*123,0,z0+d*(edge-79)/2],[6,107,edge+79]);
  for(const v of sides) {
    b.rod('steel',[s*130,v*52,z0-d*77],[s*130,v*52,z0+d*edge],2.15,.6);
    b.rod('bronze',[s*133,v*49,z0-d*74],[s*133,v*49,z0+d*(edge-2)],1.4);
  }
  for(let n=0;n<cuts.length-1;n++) {
    const a = cuts[n], c = cuts[n+1], mid=(a+c)*.5;
    const z=z0+d*mid, span=c-a;
    for(let r=-1;r<=1;r++) {
      const y=r*33;
      const broken = exposed(b,d,s,n,r);
      const worn = broken || (s===-d && n===3 && r===1);
      const plate = n===2 || (n===4 && r===0) ? 'copper' : ((n+r+s)%3===0 ? 'armor':'iron');
      b.block('slate',[s*126,y,z],[4,32.8,span-.45],undefined,tone(b));
      b.block(worn?'bronze':'iron',[s*132,y,z],[2.4,31.7,span-1.2],undefined,tone(b));
      if (broken) {
        perforation(b,s,y,z,span);
      } else {
        b.block(plate,[s*138,y,z],[4.6,31.95,span-1],undefined,worn?.42:tone(b));
        // Narrow painted margins run imperfectly across several outer panels.
        if(r===-d || (n===0 && r===0)) b.box(n===0?'bone':'bronze',[s*140.36,y+6*d,z],[.27,3.1,span*.69],undefined,tone(b));
        b.level=1;
        for (let i=0;i<3;i++) {
          const t = z+(i-1)*span*.257;
          const m = b.rand();
          b.block(m<.12?'oxide':plate,[s*140.36,y-4,t],[.46,12+5*m,span*.24],undefined,.55+m*.64);
          if(m>.55) b.box('slate',[s*140.63,y-8,t],[.14,.46,span*.16]);
        }
        if (r!==0 && n%3===0) {
          b.block('black',[s*140.38,y+9,z],[.41,4.65,span*.6]);
          for(let k=-5;k<=5;k++) b.box('steel',[s*140.7,y+9,z+k*span*.047],[.35,3.75,.37],[.28,0,0],.6);
        }
        b.level=0;
      }
      b.level=1;
      for(const v of sides) for(const u of sides) {
        const Y=y+v*12.9, Z=z+u*(span*.5-3.25);
        b.rod('steel',[s*127,Y,Z],[s*138,Y,Z],.92,.8);
        if(broken) continue;
        b.box('slate',[s*140.32,Y,Z],[.22,2.25,2.25],undefined,.7);
        b.level=2;
        b.rod('steel',[s*140.41,Y,Z],[s*140.56,Y,Z],.47,tone(b));
        b.level=1;
      }
      b.level=0;
    }
    for(const v of sides) {
      b.block('iron',[s*132,v*51,z],[9,6,span*.39]);
      b.box(n%3===0?'crimson':'amber',[s*136.6,v*51,z],[.53,1.08,span*.21],undefined,tone(b));
    }
  }
  for(const [mat,x1,x2,R] of [['slate',122,140.5,36],['bronze',140.5,142,33],['iron',142,145,31]]) {
    b.rod(mat,[s*x1,0,z0],[s*x2,0,z0],R);
  }
  b.level=1;
  for(let j=0;j<24;j++) {
    const a=Math.PI*j/12;
    b.box(j%6?'steel':'oxide',[s*142,34*Math.sin(a),z0+34*Math.cos(a)],[4,3,2],[-a,0,0],tone(b));
  }
  b.level=0;
}

// Stack diagonal shoulder scales over a darker octagonal pressure vessel.
function shoulder(b,d,s,v) {
  const roof = v>0;
  const stops = d===-1?[-85,-51,-8,16,60,97]:[-86,-62,-16,33,58,98,127];
  const angle=-s*v*.659, rot=[0,0,angle];
  const place = (p,h,z) => [s*(99+.79*p+.612*h),v*(76.5-.612*p+.79*h),d*(215+z)];
  for(let j=0;j<stops.length-1;j++) {
    const t=(stops[j]+stops[j+1])*.5, len=stops[j+1]-stops[j]-1;
    const base=place(0,3,t);
    const skin = (j===0 || j===2 || j===5) ? (roof?'copper':'bronze') : (j===3?'iron':'armor');
    b.block('slate',base,[69,13,len+.64],rot,.85);
    b.block(skin,place(-.5,11,t),[62,6,len],rot,tone(b));
    b.block(j%2===0?'bronze':'iron',place(23,14.4,t),[8,2,len*.85],rot,tone(b));
    b.block('black',place(-22,14.35,t),[8,1.7,len*.69],rot,.76);
    if(j===0 || j===3) {
      b.block('steel',place(-21,15,t-1),[3.4,1.4,len*.47],rot,.81);
      b.rod('crimson',place(-21,16,t-len*.14),place(-21,16,t+len*.14),.64,1.25);
    }
    // Some of the slope seams carry paired outriggers. Their pitch breaks
    // the straight line from the forward plate to the after collar.
    if (j===1 || j===3) {
      b.beam('slate',place(-41,1,t-16),place(39,1,t+14),9,7);
      b.beam('bronze',place(-34,19,t-11),place(34,19,t+11),4,5);
      b.rod('steel',place(-34,21,t-11),place(34,21,t+11),.67,.77);
      for(const e of sides)b.block('steel',place(e*31,18,t+10*e),[9,5,7],rot,.8);
      for(const k of sides) b.block('iron',place(31*k,11,t+10*k),[10,15,9],rot);
    }
    b.level=1;
    for(let k=0;k<8;k++) b.box(k===2?'oxide':'steel',place(-22,15.3,t+(k-3.5)*len*.072),[6.3,.5,.54],rot,.6);
    for(let k=0;k<4;k++) {
      const X=place((k-1.5)*8+1,14.2,t);
      b.block(skin,X,[7.78,.69,len*(.6+b.rand()*.22)],rot,tone(b));
      const p=(k-1.5)*8+1;
      b.box('slate',place(p,14.61,t+len*.19),[4.8,.18,.64],rot);
      const mod=(j+2*k+d+s+v+22)%5;
      if(mod===0||mod===2){
        b.block('slate',place(p,14.56,t-len*.14),[4,.32,len*.18],rot,.41);
        for(let i=-2;i<=2;i++)
          b.box(i===-1&&mod===0?'amber':'steel',place(p,14.73,t-len*(.14+i*.029)),[3.44,.3,.31],rot,.65);
      }else{
        b.block(mod===4?'bronze':'slate',place(p+1.81,14.52,t-len*.02),[.73,.24,len*.42],rot,.69);
      }
      b.level=2;
      for(const sg of sides)for(const g of sides) {
        const X=p+sg*2.81,T=t+g*.225*len;
        b.box('slate',place(X,14.58,T),[.83,.14,.83],rot,.68);
        b.rod('steel',place(X,14.58,T),place(X,14.79,T),.235,.84);
      }
      b.level=1;
    }
    b.level=0;
  }
}

function citadel(b,d) {
  const end=d<0 ? 330 : 380;
  const z=d*215;
  const profile=[
    [d*102,0,0,58,57,.42],
    [d*116,0,0,94,73,.38],
    [d*140,0,0,123,95,.385],
    [d*(end-34),0,0,123,95,.385],
    [d*(end-12),0,0,114,86,.34],
    [d*end,0,0,114,86,.34]
  ];
  b.loft('iron',d<0?profile.reverse():profile,tone(b));
  // Dark seams at the bulkheads and a second inset oxidised lip.
  for(const [j,width,height,skin] of [[0,116,88,'slate'],[1,119,90,'bronze']]) {
    const a=d*(end-9-6*j);
    b.loft(skin,[[a-2,0,0,width,height,.34],[a+2,0,0,width,height,.34]],tone(b));
  }
  for(const s of sides) {
    shield(b,d,s);
    inspection(b,d,s);
    weathering(b,d,s);
    for(const v of sides) shoulder(b,d,s,v);
    for(let k=0;k<3;k++) {
      const x=s*(39+14*k);
      b.rod(k===0?'copper':'slate',[x,93,136*d],[x,93,d*(end-26)],5.75);
      b.rod('steel',[x,-89,131*d],[x,-89,d*(end-26)],7.5,.65);
    }
    const start=135, pitch=(end-start-27)/5;
    for(let j=0;j<5;j++) {
      const a=d*(start+pitch*(j+.5));
      b.block(j===1?'copper':'iron',[56*s,99,a],[39,6,pitch-1],undefined,tone(b));
      b.block('bronze',[39*s,102,a],[5,3,pitch-3],undefined,tone(b));
      b.block('armor',[56*s,-97,a],[38,7,pitch-.85],undefined,tone(b));
      b.block('black',[57*s,-100.6,a],[27,1.2,pitch*.6]);
      b.level=1;
      for(let m=-4;m<=4;m++) {
        b.box(m===-2?'copper':'iron',[57*s,-101.4,a+pitch*.058*m],[25,1.2,.89],[.2,0,0],tone(b));
      }
      b.level=0;
    }
  }
  b.block('slate',[0,96,d*(end+99)/2],[71,9,end-146]);
  for(let j=0;j<4;j++) {
    const a=d*(140+23*j);
    b.block(j===1?'bronze':'iron',[0,100,a],[64,5,22],undefined,tone(b));
  }
  for (const [m,a,c,r] of [['black',88,102,36],['copper',102,104,33],['iron',104,106,30]]) {
    b.rod(m,[0,a,z],[0,c,z],r);
  }
  b.block('iron',[0,94,d*277],[72,19,60]);
  b.block('bronze',[0,103,d*277],[46,5,56]);
}

function capsule(b,s,z,r) {
  const x=69*s;
  b.sphere('foil',[x,0,z],[r*2,r*2,r*2],undefined,tone(b));
  b.rod('black',[x,-r-3,z],[x,r+3,z],r*.19);
  for(const v of sides) {
    b.rod('iron',[x,v*(r-1.6),z],[x,v*(r+2.2),z],r*.35);
    b.rod('bronze',[x,v*r,z],[x,v*44,z],r*.14);
    b.rod('steel',[x,v*(r+3),z],[x,v*(r+5),z],r*.24,.8);
    b.ring('slate',[x,0,z+v*r*.46],.886*r,1.08);
  }
  b.ring('bronze',[x,0,z],r,.86,[halfPi,0,0]);
  b.level=1;
  // Meridian cinches and two exposed ribs share a pair of ring frames.
  for(let j=0;j<4;j++) {
    const a=j*Math.PI/4+.22;
    b.ring('iron',[x,0,z],r,.46,[0,a,0],.8);
  }
  for(let j=0;j<12;j++) {
    const a=j*Math.PI/6;
    b.block('steel',[x+(r+.2)*Math.cos(a),0,z+(r+.2)*Math.sin(a)],[1.55,3.2,1.63],[0,-a,0],tone(b));
  }
  b.level=0;
}

function gallery(b) {
  // A narrow service duct through the centre with two parallel full-depth
  // open-web girders. The lower chords carry the external belly sculpture.
  b.loft('slate',[[-115,0,0,37,37,.48],[-93,0,0,21,22,.39],[93,0,0,21,22,.39],[115,0,0,37,37,.48]]);
  for(const s of sides) {
    for(const v of sides) {
      b.rod('copper',[s*23,v*14,-109],[s*23,v*14,109],4.4,.82);
      b.rod('armor',[s*17,v*22,-109],[s*17,v*22,109],1.9);
      b.block('slate',[s*48,v*68,0],[12,18,242]);
      b.block('bronze',[s*48,v*76,0],[9,4,240]);
      b.rod('iron',[s*70,v*45,-121],[s*70,v*45,121],4.6);
      b.rod('steel',[s*75,v*46,-122],[s*75,v*46,122],2.8,.68);
      b.rod('copper',[s*42,v*78,-125],[s*42,v*78,125],2.1);
      // Structural forks joined to each foil collar, and a repeating
      // slanted, double-skin belt along the upper and lower chords.
      for(let j=0;j<6;j++) {
        const t=-95+38*j, k=j%2===0?1:-1;
        b.beam('iron',[s*44,v*68,t-19],[s*91,v*39,t+19],5,5,tone(b));
        b.beam('armor',[s*48,v*68,t+19],[s*24,v*13,t-19],5,6,tone(b));
        b.beam('iron',[s*42,v*66,t+19],[0,v*71,t-19],5,6);
        b.block('iron',[s*47,v*70,t-17],[16,22,6]);
        b.block('armor',[s*45,v*75,t],[14,10,31],undefined,tone(b));
        b.block(k===1?'bronze':'slate',[s*46,v*80,t],[11,3,27],undefined,tone(b));
        b.level=1;
        for(let f=-3;f<4;f++) {
          b.box(f===1?'copper':'iron',[s*47,v*81.66,t+f*3.3],[9.9,.74,2.56],undefined,tone(b));
        }
        b.level=0;
      }
      b.beam('slate',[s*110,v*57,-146],[s*85,v*49,-78],15,10);
      b.beam('slate',[s*110,v*57,146],[s*85,v*49,78],15,10);
      b.beam('copper',[s*117,v*59,-144],[s*93,v*49,-78],6,7);
      b.beam('copper',[s*117,v*59,144],[s*93,v*49,78],6,7);
      b.beam('iron',[s*90,v*45,-87],[s*90,v*45,87],7,9);
      b.rod('bronze',[s*94,v*46,-87],[s*94,v*46,87],1.7);
    }
    for(const z of [-68,0,68]) capsule(b,s,z,z===0?32:28);
    // Oversized angled arches over the tank banks, with unoccupied windows
    // instead of a continuous side wall. Alternating points land on box nodes.
    for(let j=0;j<4;j++) {
      const z=-102+j*68, v=j%2===0?-s:s;
      const x=s*(j===1||j===2?104:112);
      b.beam('slate',[x,-46,z],[x,46,z],6,7,.84);
      for(const h of sides) {
        b.block('iron',[x,h*44,z],[16,21,13]);
        b.block('bronze',[x+s*8,h*44,z],[5,11,8]);
        b.beam('armor',[x,h*44,z],[s*46,h*72,z],7,8);
        b.beam('iron',[x,h*44,z],[s*57,h*42,z],7,6);
        b.rod('amber',[x+s*10,h*44,z-1.9],[x+s*10,h*44,z+1.9],.85,tone(b));
        b.rod('copper',[x,h*37,z],[x,h*18,z],4.7);
      }
      if(j===3) continue;
      const X=s*(j===2?112:104);
      b.beam('iron',[x,v*44,z],[X,-v*44,z+68],9,8);
      b.beam('bronze',[x+s*4,v*44,z],[X+s*4,-v*44,z+68],3,6,tone(b));
      b.level=1;
      for(let i=0;i<9;i++) {
        const p=(i+1)/10;
        b.block('steel',[x+(X-x)*p+s*5,v*44*(1-2*p),z+68*p],[2.1,7.2,3.1],[-v*.66,0,0],.54);
      }
      b.level=0;
    }
    for(let i=-2;i<=2;i++) {
      const x=s*(4+6.4*i+14);
      b.rod(i%2===0?'slate':'bronze',[x,71,-113],[x,71,113],2.85,tone(b));
      for(const z of [-86,-36,36,86]) b.rod('iron',[x,71,z-2.1],[x,71,z+2.1],4.15,tone(b));
    }
  }
  for(const z of [-91,0,91]) {
    b.block('iron',[0,72,z],[109,14,19]);
    b.block('copper',[0,79,z],[67,6,15]);
    b.block('slate',[0,-76,z],[109,11,19]);
  }
}

function keel(b) {
  // Two fluted ribbons disappear under the rear collar. No firing behaviour
  // is attached to these forms.
  for(const s of sides) {
    b.loft('slate',[
      [-330,s*21,-125,13,16,.32],[-297,s*21,-125,13,16,.32],
      [-263,s*23,-121,15,21,.4],[184,s*23,-121,15,21,.4],
      [247,s*23,-119,15,21,.4],[289,s*25,-111,17,20,.4],
      [338,s*29,-82,16,14,.36]
    ]);
    b.rod('copper',[s*34,-128,-318],[s*37,-128,252],2.35);
    b.rod('bronze',[s*36,-117,-289],[s*37,-117,265],3.1);
    b.rod('iron',[s*34,-127,248],[s*35,-92,330],4.6);
    for(let i=0;i<15;i++) {
      const z=-295+38*i;
      const x=s*(i===0?21:23);
      b.block(i%4===0?'bronze':'iron',[x,-140,z],[20,6,35.3],undefined,tone(b));
      b.block('black',[x,-143,z],[13,2.3,27.7]);
      b.block(i%3===0?'armor':'bronze',[x,-144.2,z],[9.2,1,24.1],undefined,tone(b));
      b.block('iron',[x+s*12,-123,z-14],[12,26,6.6]);
      b.block('armor',[x+s*15,-124,z-14],[7,17,4],undefined,tone(b));
      if(i%3===0) {
        b.block('slate',[x+s*14,-131,z],[6,7,20]);
        b.block('crimson',[x+s*17,-131,z],[1,1.5,14],undefined,tone(b));
      }
      b.level=1;
      for(let j=0;j<6;j++) {
        const t=z+(j-2.5)*3.5;
        b.box(j===2?'black':'steel',[x,-144.75,t],[7.3,.48,1.62],[0,s*.22,0],.68);
        b.rod('steel',[x+s*7,-143,t],[x+s*7,-143.49,t],.6,tone(b));
      }
      b.level=0;
      if (i%2===0) {
        const t=z+6, top=Math.abs(t)<132?-73:-82;
        b.beam('iron',[s*44,top,t+16],[x,-117,t-4],13,17);
        b.beam('bronze',[s*52,top,t+20],[x+s*9,-117,t-2],6,8);
        b.beam('steel',[s*35,top,t-13],[x,-116,t-5],5,8,.68);
      }
    }
    b.block('bronze',[s*24,-131,267],[23,12,43],[-.28,0,0],.9);
    b.block('iron',[s*28,-108,309],[37,31,56],[-.52,0,0]);
  }
}

function watch(b) {
  const side=b.sister?1:-1;
  const x=27*side;
  // Pressurised galleries look forward. Offset the crown, and nest it into
  // two stepped octagonal terraces with a dark undercut and an overhanging lid.
  b.loft('iron',[[247,x*.5,103,31,4],[262,x*.64,107,48,13],[310,x*.64,107,45,13],[333,x*.7,103,30,10]]);
  b.loft('bronze',[[252,x,115,26,4],[269,x,116,47,6],[303,x,116,48,6],[320,x,114,29,5]]);
  b.loft('glass',[[251,x,122,26,4],[269,x,122,46,4],[303,x,122,47,4],[318,x,121,29,3]]);
  b.loft('iron',[[246,x,127,27,2],[266,x,128,49,3.7],[302,x,128,51,4.2],[322,x,127,32,2]]);
  b.block('armor',[x,131,283],[67,6,52],undefined,.89);
  b.block('bronze',[x,134,281],[22,4,50],undefined,.9);
  b.block('iron',[x,137,282],[20,4,33]);
  b.sphere('slate',[x,138,282],[17,10,17]);
  b.rod('crimson',[x,142.8,282],[x,144.2,282],1.06);
  for(const s of sides) {
    b.block('slate',[x+35*s,132,284],[10,4,28]);
    b.rod('bronze',[x+35*s,130,296],[x+35*s,140,296],1.92);
    b.rod('steel',[x+35*s,139.7,296],[x+35*s,144,296],.76);
    b.rod('amber',[x+35*s,144,296],[x+35*s,144.7,296],.74);
    for(let i=0;i<7;i++) {
      b.box('iron',[x+s*(46.1+i*.154),122,270+i*5],[1.48,6.6,.84]);
    }
    b.rod('iron',[x+32*s,133,284],[x+29*s,137,275],1.85);
    b.sphere('steel',[x+29*s,137,275],[6.5,6.5,7.5],undefined,.64);
    b.sphere('glass',[x+29*s,137,272],[4.5,4.5,3]);
    b.block('lamp',[x+29*s,137,270.49],[1,.48,.44]);
  }
  for(let i=-6;i<=6;i++) {
    b.box('steel',[x+3.94*i,122.3,250.55],[.67,5.15,1.6],undefined,.73);
  }
  // Fixed variations in the occupancy of the three viewing banks.
  b.level=1;
  for(const h of [-1,1]) {
    for(let i=-12;i<=12;i++) {
      b.box(b.rand()<.28?'glass':i%4===0?'lamp':'amber',[x+i*1.89,122+h*1.07,250.8],[1.47,1.03,.57],undefined,.26+b.rand()*.64);
    }
    for(const s of sides) {
      for(let i=0;i<19;i++) {
        const p=(i+.5)/19, t=251+18*p;
        b.box(b.rand()<.28?'glass':i%4===0?'lamp':'amber',[x+s*(26.45+20*p),122+h*1.07,t],[1,.95,.79],[0,s*.84,0],.32+b.rand()*.61);
        const k=269+34*p;
        b.box(b.rand()<.36?'glass':'amber',[x+s*(46.39+p),122+h*1.07,k],[.83,.97,1.39],undefined,.23+b.rand()*.77);
      }
    }
  }
  b.level=0;
}

export function build(b) {
  b.level=0;
  for(const d of sides) citadel(b,d);
  gallery(b);
  umbilicals(b);
  keel(b);
  watch(b);
  b.level=0;
}

// Inspection walkways are skinned on the inside and open on the outboard
// face. The visible handrails, ladder pitch and interrupted work lights are
// sized to people rather than to the ship.
function inspection(b,d,s) {
  const end=d<0?308:333, start=139;
  const y=s*d*53.4;
  const deck=(u,h,t)=>[s*(133+u),y+h,d*t];
  const mid=(end+start)/2;
  const run=end-start;
  b.block('slate',deck(0,0,mid),[17,2.8,run]);
  b.block('iron',deck(7,0,mid),[4.25,3,run-1]);
  for(let j=0;j<7;j++) {
    const t=start+9+(run-18)*j/6;
    b.beam('armor',deck(7,0,t),deck(-8,-11,t),2,2,.72);
    b.block('bronze',deck(6,0,t),[7,4,3]);
    if(j!==3) {
      b.block('black',deck(9.4,0,t),[1.38,3.35,2.44]);
      b.box(j%3===0?'lamp':'amber',deck(10.15,-.6,t),[.44,.75,1.79],undefined,.68);
    }
  }
  b.level=1;
  const length=run-8, count=Math.ceil(length/5);
  for(let j=0;j<count;j++) {
    const t=start+4+(j+.5)*length/count;
    b.box(j%9===0?'bronze':'iron',deck(5,1.53,t),[5.9,.25,length/count-.09],undefined,tone(b));
    b.box(j%6===0?'oxide':'slate',deck(9.24,-.4,t),[.42,.95,length/count-.26],undefined,tone(b));
  }
  // Two pipes drop down together around the inspection riser.
  for(let k=0;k<2;k++) {
    const h=-2.2-k*1.1;
    b.rod(k?'copper':'steel',deck(7,h,start+4),deck(7,h,end-4),.43,.76);
  }
  b.level=2;
  for(let j=0;j<2;j++) {
    const h=2.31+.58*j;
    b.rod(j?'steel':'iron',deck(8.1,h,start+4),deck(8.1,h,end-4),j?.073:.052,.8);
  }
  for(let j=0;j<=count;j++) {
    const t=start+4+j*length/count;
    b.rod('steel',deck(8.1,1.43,t),deck(8.1,2.9,t),.088);
    b.box('slate',deck(8.1,1.6,t),[.39,.39,.44]);
    b.box(j%7?'iron':'bone',deck(7,1.67,t-.5),[.35,.06,.71]);
    if(j%2===0) b.block('bronze',deck(7,-2.7,t),[1.25,2.35,.35],undefined,tone(b));
  }
  b.level=0;
}

function weathering(b,d,s) {
  b.level=2;
  const centers=d<0?[-61,-30.5,0,36,75.5]:[-64.5,-32,0,28,56,94.5];
  // Scars are grouped into short directional swarms. They are held close to
  // the panel face and confined to its unchamfered extent.
  for(let j=0;j<centers.length;j++) {
    const z=d*(215+centers[j]);
    for(const row of [-1,0,1]) {
      if (exposed(b,d,s,j,row)) continue;
      const a=b.rand()*1.7-.85;
      const y=row*33+9.3;
      for(let i=0;i<7;i++) {
        const t=z+(b.rand()-.5)*13;
        const span=.26+b.rand()*1.8;
        const mat = b.rand()<.2?'oxide':(b.rand()<.31?'steel':'black');
        b.box(mat,[140.335*s,y+(b.rand()-.5)*2.6,t],[.13,.11+b.rand()*.2,span],[a+b.rand()*.26,0,0],tone(b));
      }
    }
  }
  b.level=0;
}

function umbilicals(b) {
  // Port and starboard maintenance manifolds take different paths.
  for(const s of sides) {
    const side=s*(b.sister?-1:1);
    for(const v of sides) {
      const h=side===v?1:.66;
      const a=[s*115,v*23,-127], e=[s*128,v*31,126];
      for(const p of [a,e]) {
        b.rod('slate',[s*92,p[1],p[2]],p,6.3);
        b.block('bronze',p,[12,12,12],undefined,.71);
      }
      const points=[a,[s*122,v*43,-112],[s*115,v*53,-87],[s*98,v*53,-61],[s*98,v*53,49],[s*108,v*56,68],[s*117,v*56,90],[s*125,v*40,111],e];
      for(let i=0;i<points.length-1;i++) {
        const [x,y,z]=points[i];
        const [X,Y,Z]=points[i+1];
        b.rod(side===1?'bronze':'iron',points[i],points[i+1],3.24*h,.81);
        b.block('slate',points[i],[8*h,8*h,7],undefined,tone(b));
        b.level=1;
        for(let k=0;k<3;k++) {
          const off=v*(k-1)*2.37;
          b.rod(k===1?'steel':'copper',[x+s*3.8,y+off,z],[X+s*3.8,Y+off,Z],.83,tone(b));
        }
        b.level=0;
      }
      for(const z of [-82,-58,-31,0,35,64,83]) {
        const x=s*(98+Math.max(0,Math.abs(z)-59)*.56);
        b.beam('slate',[x,v*55,z],[s*89,v*43,z],5,6);
        b.block('armor',[x+s,v*54,z],[11,11,4],undefined,tone(b));
        b.block('bronze',[x+s*6.55,v*54,z],[1.66,7,2],undefined,tone(b));
      }
    }
  }
}


function perforation(b,s,y,z,span){
  const N=41;
  const point=(r,angle,x)=>[s*x,y+Math.sin(angle)*r,z+Math.cos(angle)*.032*span*r];
  const P=(x,h,t)=>[s*x,y+h,z+t];
  // Black secondary hull seen behind a damaged triple bumper. Each perimeter
  // is a continuous heaved sheet with its own tear direction and scorched lip.
  b.block('black',P(133.6,0,0),[1.4,29.8,span-2.7],null,.37);
  b.block('slate',P(134.1,0,0),[.6,26.6,span-4.2],null,.29);
  for(const u of sides)for(const v of sides) {
    const h=12.9*u,t=(span*.5-3.25)*v;
    b.rod('bronze',P(132,h,t),P(140,h,t),.73);
    b.rod('steel',P(139,h,t),P(140.7,h,t),1.09,.77);
    b.rod('slate',P(140.5,h,t),P(140.84,h,t),.52);
  }
  for(let l=0;l<3;l++) {
    const X=134.7+l*2.56;
    const nodes=Array.from({length:N},(_,j)=>{
      const a=j*2*Math.PI/N,q=1/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)));
      const r=3.4+Math.sin(a*4+l)*.78+Math.cos(3*a)*.63+b.rand()*2.2+l*1.66;
      const curl=1.4+1.42*Math.cos(a*2+l*.65)+b.rand()**2*4.89;
      const outer=point(14.59*q,a,X);
      const mid=point(10.7*q,a,X+.22+.27*Math.sin(4*a));
      const hit=point(r+.63,a,X+.55*curl);
      const inner=point(r,a+.035*Math.sin(a*6),X+curl);
      return {outer,mid,hit,inner};
    });
    for(let j=0;j<N;j++){
      const a=nodes[j],c=nodes[(j+1)%N],m=['bronze','iron','armor'][l];
      const shade=.58+.12*Math.cos(j*.53)+b.rand()*.19;
      b.patch(m,[a.outer,c.outer,c.mid,a.mid],shade);
      b.patch(l===2?'iron':'slate',[a.mid,c.mid,c.hit,a.hit],shade*.43);
      b.patch(j%5===3?'copper':'iron',[a.hit,c.hit,c.inner,a.inner],shade*(.44+b.rand()));
      b.rod(j%3?'steel':'bronze',a.inner,c.inner,.064+l*.032,.54+b.rand());
      if(j%7===0){
        b.rod('black',a.mid,a.hit,.12);
        b.rod('black',a.hit,a.inner,.08);
      }
      if(l===2 && j%2===0){
        const v=point(12.4,j*2*Math.PI/N,X);
        b.rod('slate',v,[v[0]+.55*s,v[1],v[2]],.34);
        b.rod('steel',[v[0]+.44*s,v[1],v[2]],[v[0]+.64*s,v[1],v[2]],.19,.6);
      }
    }
  }
  for(let j=0;j<11;j++){
    let u=1.93+j*.089, reach=4.6+b.rand()*7, curve=b.rand()*6-3;
    let last=point(7.1,u,135);
    for(let k=1;k<=10;k++){
      const t=k/10;
      const next=P(135+8*Math.sin(t*1.91)+t*curve,7.1*Math.sin(u)-reach*t,7.1*Math.cos(u)+2*Math.sin(t*5.7)+t*t*curve);
      b.rod(j%4?'black':'copper',last,next,j%4?.075:.114,.72);
      if(k===10)b.rod('steel',last,next,.079,.72);
      last=next;
    }
  }
}
