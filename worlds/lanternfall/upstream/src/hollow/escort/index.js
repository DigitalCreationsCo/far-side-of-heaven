import * as THREE from 'three';

const V = THREE.Vector3;
const signs = [-1, 1];
const pi = Math.PI;
const wear = (b, n = 1) => n * (.67 + .56 * b.rand());

// One detachable service pallet. The broad decals are physical inlays here,
// with a finer second skin of inspection covers, scuffs and captured bolts.
function pallet(b, side, s, u, z, width, len, skin, shade, damage) {
  const p = (h, a = 0, t = 0) => side ? [s*(42+h), u+a, z+t] : [u+a, s*(31+h), z+t];
  const size = (h, a, t) => side ? [h,a,t] : [a,h,t];
  b.block(skin, p(.81), size(2.25, width, len), null, shade);
  const recess = b.rand();
  b.level=1;
  if (damage) {
    b.block('black', p(1.97), size(.25,.81*width,.84*len), null, .68);
    for(let j=-2;j<=2;j++) {
      const a = j*.15*width;
      b.box(j===1?'copper':'bronze',p(2.22,a),size(.4,.45,len*.79),null,wear(b));
      b.rod('steel',p(2.22,a,-.4*len),p(2.22,a+.22,.4*len),.13);
    }
    b.block('slate',p(2.54,-.19*width,-.12*len),size(.36,.31*width,.79*len),side?[.24,.15*s,0]:[.15*s,.24,0],.6);
    b.block('iron',p(2.18,.28*width,.08*len),size(.4,.23*width,.64*len),side?[-.28,0,-.28*s]:[0,-.28,.28*s],.5);
    b.level=0;
    return;
  }
  const dark = recess < .105;
  if(dark) {
    b.box('slate',p(2),size(.24,width*.79,len*.8),null,.43);
    for(let j=-3;j<=3;j++) {
      b.box(j===1?'bronze':'iron',p(2.18,0,j*len*.10),size(.4,width*.63,.35),side?[0,.34*s,0]:[.34*s,0,0],wear(b));
    }
    b.level=2;
    for(let j=-3;j<=3;j++)for(const k of signs) {
      const a = k*width*.296, t = len*j*.1;
      b.box('black',p(2.35,a,t),size(.104,.34,.32));
      b.rod('steel',p(2.38,a,t),p(2.47,a,t),.095,.77);
    }
    b.level=0;
    return;
  }
  // The number of panels per row is constant, but their joints are staggered.
  const n = side ? 4 : 5, dx = width*.8/n;
  for(let j=0;j<n;j++) {
    const a = dx*(j+.5-n/2);
    const split = (b.rand()-.5)*len*.22;
    for(const v of signs) {
      const dz = len*.397 - split*v, t = split + v*dz*.5;
      const col = b.rand();
      const mat = col<.025?'oxide':col<.06?'bronze':skin;
      b.level=1;
      const h = 2.014;
      b.box(mat,p(h-.045,a,t),size(.107,dx-.055,dz-.07),null,wear(b,shade));
      b.level=2;
      for(const A of signs) for(const T of signs) {
        const x = a + A*(dx*.5-.19), y = t + T*(dz*.5-.20);
        b.box('slate',p(h+.017,x,y),size(.024,.225,.235),null,.7);
        b.rod(col<.13?'bronze':'steel',p(h+.024,x,y),p(h+.074,x,y),.078,wear(b));
      }
      // Inset lifting points and the latch plate below each one.
      const bias = v*(dz*.5-.32);
      b.box('black',p(h+.021,a,t+bias),size(.034,.54,.17),null,.64);
      b.box(mat==='bronze'?'oxide':'steel',p(h+.052,a,t+bias-.021),size(.042,.44,.081),null,.65);
      if(col>.69) {
        b.box('iron',p(h+.059,a,t-.23*v),size(.10,.52,.95),null,wear(b));
        b.box('black',p(h+.117,a,t-.23*v),size(.03,.32,.64));
        for(const sign of signs)b.box('steel',p(h+.134,a,t-.23*v+sign*.154),size(.046,.27,.066));
      }
      if(col<.26) {
        for(let k=0;k<3;k++)b.box(mat==='bone'?'red':'bone',p(h+.019,a+k*.147-.21,t+.46*v),size(.023,.064,.58),side?[.24,0,0]:[0,.24,0],.58);
      }
    }
  }
  b.level=0;
}

// Pressure vessel ends taper asymmetrically into the external frame.
function shells(b, index, h) {
  b.loft('slate',[
    [-193,h*4,-6,8,12,.55],[-189,h*3,-7,17,15,.61],[-179,h*3,-5,23,20,.59],
    [-158,0,-1,36,26,.45],[-143,0,0,42,31,.44],[-53,0,0,42,31,.44],
    [-45,0,0,35,29,.42],[-37,0,1,26,19,.35],[-34,0,2,16,14,.52]
  ]);
  b.loft('slate',[
    [42,0,1,16,14,.5],[47,0,1,27,19,.48],[57,0,0,36,27,.45],
    [65,0,0,42,31,.44],[145,0,0,42,31,.44],[157,0,0,39,28,.43],[165,0,0,33,19,.42]
  ]);
  const scars = [.052,.023,.017,.047,.034,.061][index];
  for(const [start,num] of [[-143,9],[65,8]]) {
    for(let i=0;i<num;i++) {
      const z = start+10*i+5;
      const belt=i===2+index%3 || i===num-1;
      for(const s of signs) {
        for(const side of [true,false]) for(let a=-1;a<=1;a++) {
          const w = side ? 10.58 : 14.55;
          const col = b.rand();
          let skin = (!side&&s>0&&a===0) ? (belt?'bronze':'copper') :
            (belt ? (col<.22?'iron':'bronze') : col<.09?'slate':col<.26?'armor':'iron');
          const damage=b.rand()<scars;
          pallet(b,side,s,w*a,z,w-.12,9.83,skin,wear(b,.7+.11*(index%3)),damage);
        }
      }
    }
    // Corner crash rails with varying-length overlapping louvres.
    for(const s of signs)for(const v of signs) {
      const rot = [0,0,-s*v*.635];
      b.rod('bronze',[s*34,v*25,start-4],[s*34,v*25,start+num*10+4],2);
      for(let i=0;i<num;i++) {
        const z = start+i*10+5;
        b.block((i+index)%4===1?'copper':'armor',[s*33.9,v*25.5,z],[21,3.7,9.5],rot,wear(b,.75));
        b.level=1;
        b.box('black',[s*36,v*26.8,z],[8.2,1.55,5.8],rot,.6);
        for(let j=-1;j<=1;j++)b.box(j===0&&i%3===0?'crimson':'steel',[s*36.26,v*27.29,z+1.57*j],[6,1.25,.61],rot,.59);
        b.level=0;
      }
    }
  }
}


// The chamfered cheeks change pitch at the main pressure flange. Hoops,
// access panels and cable bridges follow each facet of that transition.
function shoulders(b,s,h) {
  for(const [z0,z1,z2,x1,x2] of [[-53,-45,-37,35,26],[65,57,47,36,27]]) {
    const d=Math.sign(z1-z0), pitch=s*d*(42-x1)/8;
    const q=[0,Math.atan(pitch),0];
    const a=(w,t,y)=>[s*(42+(x1-42)*t+w),y,z0+(z1-z0)*t];
    const e=(w,t,y)=>[s*(x1+(x2-x1)*t+w),y,z1+(z2-z1)*t];
    b.block('slate',a(.41,.52,0),[1.35,25.3,9.78],q,.67);
    for(const k of signs){
      b.block(k>0?'bronze':'iron',a(1.17,.51,k*7.96),[1.08,7.74,8.69],q,.96);
      b.rod('iron',a(.43,0,k*13.85),a(.88,1,k*12.86),1.28);
      b.rod('steel',a(.88,1,k*12.86),e(.65,1,k*10.52),1.23,.67);
      b.rod('bronze',a(1.66,.83,k*10),e(1.51,.92,k*7.8),.74);
      b.level=1;
      b.block('slate',a(1.94,.52,k*7.4),[.53,4.96,5.93],q,.68);
      for(let j=-2;j<=2;j++) b.box('steel',a(2.34,.51+.09*j,k*7.4),[.59,4.16,.39],q,.63);
      for(let j=1;j<=3;j++) b.block('iron',e(1.51,.22*j,k*(10-.45*j)),[2.2,2.1,.66],q,.84);
      b.level=0;
    }
    b.block('copper',a(1.16,.54,0),[1.7,3.11,8.78],q,.84);
    b.block(s===h?'amber':'crimson',a(2.37,.51,0),[.56,1.04,5.48],q,.78);
    b.rod('slate',e(1.1,.12,-10),e(1.13,.12,10),1.82);
    b.rod('armor',e(2.39,.12,-8),e(2.39,.12,8),.94,.71);
    b.block('bronze',e(2.56,.12,0),[2.51,4.36,3.14],q,.73);
  }
  const shift=s===h?0:8;
  const side=(u,t,y)=>[s*(34+t*10.5+u),y,-179+shift+t*(27-shift)];
  const q=[0,s*Math.atan(10.5/(27-shift)),0];
  const len=Math.hypot(27-shift,10.5);
  b.block('slate',side(.37,.5,.1),[1.32,11.63,len*.89],q,.72);
  b.rod('steel',side(.31,.02,-4.96),side(.83,.97,-7.14),.86,.69);
  b.rod('copper',side(.21,.04,-3.83),side(.65,.98,-5.82),.62);
  for(let j=0;j<4;j++) {
    const t=.166+.222*j;
    b.block(j===3?'bronze':'iron',side(1.22,t,.95),[1.26,7.35,len*.199],q,.64+.19*j);
    b.level=1;
    b.box('black',side(1.86,t,1.91),[.48,3.72,len*.14],q);
    for(let k=-1;k<=1;k++)b.box(j===0&&k===0?'crimson':'steel',side(2.1,t+.041*k,1.93),[.49,2.98,.43],q,.59);
    b.level=0;
  }
  b.rod('slate',[s*26,15,-179+shift],[s*33,22,-152],1.41);
  b.rod('bronze',[s*26,16,-179+shift],[s*33,23,-152],.82);
  for(let i=0;i<5;i++) {
    const t=.09+i*.189;
    b.block(i===2?'armor':'iron',[s*(26+t*7),15.74+t*7,-179+shift+t*(27-shift)],[4.14,3.44,1.4],[-.29,s*.27,0],.69);
  }
}

function foretrim(b,h) {
  b.loft('iron',[[-190,3*h,6,5,2.1],[-180,3*h,14.1,9,3.1],[-159,0,24.2,11,3.1],[-152,0,24.5,7,2]]);
  b.loft('bronze',[[-190,3*h,8,2.96,.91],[-180,3*h,16.8,3.57,1.14],[-158,0,27.3,4.28,1.14]]);
  for(let j=0;j<5;j++){
    const t=.108+j*.195;
    b.block(j===2?'red':'iron',[h*(3-3*t),17.8+10.3*t,-180+21*t],[6.58,1.18,3.35],[-.46,-.117*h,0],.78);
    b.level=1;
    b.box(j===1?'amber':'steel',[h*(3-3*t),18.48+10.3*t,-180+21*t],[3.83,.38,.73],[-.46,-.117*h,0],.67);
    b.level=0;
  }
  for(const s of signs) {
    shoulders(b,s,h);
    b.rod('slate',[h*3+s*6,16,-180],[s*8,26.59,-159],1.05);
    b.rod('steel',[h*3+s*6,16.7,-180],[s*8,27.22,-159],.56,.65);
    b.rod('iron',[h*3+s*4.7,7.93,-189],[h*3+s*6,15.71,-180],1.22);
    b.rod('bronze',[h*3+s*4.7,8.61,-189],[h*3+s*6,16.46,-180],.67);
    b.block('slate',[h*4+s*4,-2,-193],[5,6,2.4]);
    b.block(s===h?'crimson':'glass',[h*4+s*4,-2,-194.24],[3.41,1.7,.54],null,.69);
    b.block('bronze',[h*4+s*4,-4.49,-194.27],[4.1,.94,.87]);
    for(let j=0;j<4;j++){
      b.level=1;
      b.block('steel',[h*4+s*4+(j-1.5)*.91,.37,-194.26],[.39,1.53,.72],null,.71);
      b.level=0;
    }
  }
}

function bow(b,h,variant) {
  // The lower bright lip and high off-axis pilot house leave a central notch.
  b.loft('iron',[[-200,0,-18,5,2.9,.47],[-192,0,-19,10,6,.52],[-178,0,-21,16,9,.47],[-148,0,-21,23,10],[-128,0,-25,14,7]]);
  for(const s of signs) {
    const shift = s===h ? 0 : 8;
    b.loft('iron',[
      [-193+shift,s*15,-4,4.7,7,.57],[-179+shift,s*24,0,10,13,.53],
      [-152,s*34,1,10.5,19,.5],[-137,s*35,0,7,15,.35]
    ],wear(b));
    b.loft(s===h?'copper':'bronze',[
      [-194+shift,s*16,1,3,5],[-180+shift,s*26,9,8,6],[-152,s*33,17,9,5],[-139,s*34,19,6,3]
    ],wear(b));
    b.rod('steel',[s*4,-18,-199.8],[s*7,-20,-176],1.05);
    b.rod('crimson',[s*19,4,-190+shift],[s*27,10,-177+shift],.78);
    b.level=1;
    for(let i=0;i<7;i++){
      const t=i/6;
      b.block('armor',[s*(30+t*13),-.5,-180+shift+t*(28-shift)],[3,11+t*9,2],[-.3,s*.42,.12],wear(b));
    }
    b.level=0;
  }
  b.block('black',[0,-18,-199.8],[6,3.2,.4]);
  b.block('amber',[0,-18,-199.996],[3,.38,.008]);
  b.loft('iron',[
    [-158,6*h,21,8,3],[-139,11*h,32,14,8],[-112,12*h,37,13,8],
    [-98,12*h,38,12,9],[-87,10*h,32,9,5]
  ]);
  b.loft('bronze',[[-137,h*10,39,7,2],[-118,h*11,44,15,3],[-95,h*11,44,14,4],[-90,h*11,41,8,2]]);
  for(const s of signs) {
    b.block('glass',[11*h+s*12.5,40,-106],[3,3.7,21]);
    b.level=1;
    for(let j=-6;j<=6;j++) {
      b.box(b.rand()<.56?'amber':'glass',[h*11+s*14.03,40,-106+j*1.39],[.27,1.74,1.02],null,.54);
      b.box('steel',[h*11+s*14.13,39.85,-105.32+j*1.39],[.27,2.85,.11],null,.52);
    }
    b.level=0;
  }
  const z=-101, height = variant===2 ? 69 : 61;
  b.rod('slate',[h*14,46,z],[h*14,height-4,z],1.49);
  b.rod('armor',[h*14,height-5,z],[h*14,height,z],.52);
  b.rod('crimson',[h*14,height-1,z],[h*14,height,z],.58);
  b.beam('steel',[h*14,46,z-9],[h*14,height-6,z],1.1,1.3);
  b.block('iron',[h*14,height-5.8,z],[12,1.6,3]);
  b.tube('bronze',[h*14,height-4.4,z-1],5.1,1.5,2,[.48,0,0]);
  b.rod('steel',[h*14,height-4.4,z-1],[h*14,height-2,z-5],.34);
}


// The open waist comprises four compression chords, narrower return pipes
// and a triangulated bridge around a chain of insulated spheres.
function waist(b) {
  b.loft('black',[[-40,0,0,14,16,.48],[-28,0,0,11,10,.5],[40,0,0,11,10,.5],[48,0,0,17,16,.48]]);
  for(const s of signs) {
    for(const v of signs) {
      const p=(z,k=0)=>[s*(27+k),v*19,z];
      b.rod('iron',p(-49),p(56),3.2);
      b.rod('bronze',p(-47,3),p(57,3),1.31);
      for(let j=0;j<5;j++) {
        const z=-46+20*j;
        b.beam('armor',p(z),[-s*27,v*19,z+20],2.7,2.4,.76);
        if(((s*v>0?0:1)+j)%2===0)b.beam('steel',p(z),[s*27,-v*19,z+20],2.45,3.9,.61);
        b.block('copper',p(z),[9,8,4],null,wear(b));
        b.level=1;
        b.rod('steel',p(z,5),p(z+20,5),.45,.87);
        b.rod('iron',p(z+1,5),p(z+1.68,5),.76,.93);
        b.rod('iron',p(z+14,5),p(z+14.68,5),.76,.86);
        b.level=0;
      }
    }
    for(let j=-1;j<=1;j++) {
      const z=4+26*j,x=s*21;
      b.sphere(j===-1?'bronze':'foil',[x,0,z],[23,25,24],null,wear(b));
      b.rod('slate',[x,0,z-1.7],[x,0,z+1.7],12.69);
      b.rod('steel',[x,0,z-.8],[x,0,z+.8],12.82);
      b.rod('iron',[x,-18,z],[x,18,z],3.35);
      b.level=1;
      for(const v of signs) {
        b.rod('steel',[x,0,z+v*6],[x,0,z+v*6.56],11.25,.67);
        b.block('iron',[s*33.3,0,z+v*1.1],[1.9,2.16,1]);
      }
      b.level=0;
    }
    b.block('slate',[0,s*21,4],[14,5,108]);
    for(let j=0;j<6;j++){
      const z=-40+j*17;
      b.block(j===2?'oxide':'copper',[0,s*24,z],[13.2,3.7,16],null,wear(b));
      b.box('iron',[0,s*25.9,z],[9,.5,12]);
      b.box(j%3===1?'crimson':'bronze',[0,s*26.3,z],[1.3,.44,8]);
    }
  }
}

function blister(b,s,z0) {
  const z=z0+4;
  b.rod('black',[s*43,0,z],[s*46,0,z],12.9);
  b.rod('bronze',[s*45,0,z],[s*48,0,z],11.86);
  b.sphere('iron',[s*47,0,z],[19,20,22],null,wear(b));
  b.block('copper',[s*54,0,z-1],[5.5,14,10],null,wear(b));
  b.block('slate',[s*56,0,z0],[5,7,9]);
  b.rod('steel',[s*58,0,z0],[s*61,0,z0],3.1,.77);
  b.rod('black',[s*60,0,z0],[s*61.12,0,z0],2.4);
  b.rod('crimson',[s*61,0,z0],[s*61.16,0,z0],.77,.83);
  b.level=1;
  for(let j=0;j<18;j++){
    const a=j*pi/9;
    b.box(j%6?'armor':'red',[s*47,Math.sin(a)*11.52,z+Math.cos(a)*11.52],[3.6,1.8,1.3],[-a,0,0],wear(b));
  }
  b.level=0;
  return new V(s*61,0,z0);
}

function engine(b,s) {
  const x=s*24;
  b.loft('iron',[
    [134,x,0,14,19,.42],[147,x,0,23,25,.47],
    [151,x,0,25,25,.48],[166,x,0,22,24,.54],[173,x,0,18,18,.62]
  ]);
  b.rod('slate',[x,0,171],[x,0,183],15);
  b.rod('bronze',[x,0,175],[x,0,179],17.8);
  b.rod('drive',[x,0,179],[x,0,182],15.38,.55);
  b.tube('copper',[x,0,190],12.5,16.6,20,null,.78);
  b.tube('slate',[x,0,190],11.8,15.85,20,null,.45);
  b.tube('steel',[x,0,198.6],16.4,16.92,2.8,null,.74);
  b.rod('drive',[x,0,182.6],[x,0,183.12],12.51,1.85);
  b.rod('iron',[x,0,183],[x,0,185.5],7.22);
  b.rod('drive',[x,0,185.45],[x,0,185.7],5.9,1.57);
  for(let j=0;j<16;j++) {
    const a=j*pi/8, C=Math.cos(a),S=Math.sin(a);
    const p=(r,z)=>[x+C*r,S*r,z];
    b.block(j%4===0?'copper':'iron',p(21.7,158.5),[4.1,6.25,19], [0,0,a],wear(b));
    b.beam(j%2===0?'steel':'bronze',p(12.4,181),p(16.4,198),1.14,1.15,.75);
    b.level=1;
    b.rod('steel',p(18.2,171),p(16.6,177),.66);
    b.rod('bronze',p(16.6,177),p(13,184),.63);
    b.block('iron',p(13.8,186),[2.8,2.85,3.38],[0,0,a],wear(b));
    b.level=2;
    for(let k=0;k<5;k++){
      const t=185+2.4*k;
      b.box('slate',p(13.71+.49*k,t),[.76,1.4,.31],[0,0,a]);
      b.rod('steel',p(14+.49*k,t),p(14.3+.49*k,t),.129,.85);
    }
    b.level=0;
  }
  return new V(x,0,200);
}

// Each pair shares a job. The exposed heat exchanger is long on the first
// pair, shortened on the pod carriers and counter-swept on the pickets.
function radiator(b,s,role) {
  const pitch = [.36,-.42,.19][role]*s;
  const span = [86,46,61][role];
  const sweep = [46,16,-34][role];
  const start = [76,83,94][role];
  const n = [10,6,8][role];
  const P=(u,h,z)=>[s*(36+u*Math.cos(pitch))-h*Math.sin(pitch),(role===1?25:11)+s*u*Math.sin(pitch)+h*Math.cos(pitch),z+start+sweep*u/span];
  const rot=[0,0,pitch], step=span/n;
  const aft = u => 60-24*u/span;
  for(let i=0;i<n;i++) {
    const u = (i+.5)*step, l = aft(u);
    b.block('slate',P(u,0,l/2),[step+.28,2.55,l],rot,.65);
    for(const v of signs){
      b.box('heat',P(u,v*1.36,l/2),[step-.93,.45,l-4],rot,wear(b,.63+.31*(1-i/n)));
      b.level=1;
      for(let k=1;k<6;k++)b.box('bronze',P(u,v*1.66,k*l/6),[step,.3,.54],rot,.57);
      b.level=2;
      for(let k=1;k<22;k++){
        b.box('iron',P(u,v*1.59,2+k*(l-4)/22),[step-.89,.12,.092],rot,.39);
      }
      b.level=0;
    }
    b.beam('iron',P(u-step/2,0,0),P(u+step/2,0,0),3,3);
    b.beam('copper',P(u-step/2,0,aft(u-step/2)),P(u+step/2,0,aft(u+step/2)),2.9,3.65);
  }
  for(const u of [0,span*.5,span]){
    b.rod('iron',P(u,0,-3),P(u,0,aft(u)+3),2.5);
    b.rod('copper',P(u,0,-4),P(u,0,-2),2.7);
  }
  b.rod('crimson',P(span,0,aft(span)+2),P(span,0,aft(span)+5),1.52);
  b.beam('armor',P(0,4,-11),P(.56*span,0,0),2.67,2.6);
  b.rod('steel',P(0,-18,67),P(.49*span,-1,aft(.49*span)),1.29);
}

function saddle(b,s) {
  const x=s*63;
  for(const z of [-61,49]){
    b.beam('slate',[s*22,17,z],[x,30,z],10,12);
    b.beam('bronze',[s*21,-16,z],[x,29,z],5,5);
    b.block('iron',[x,34,z],[18,18,16]);
  }
  b.loft('armor',[
    [-105,x-s*7,29,5,6],[-86,x,35,11,15,.54],[-59,x,35,15,16,.49],
    [48,x,35,15,16,.49],[61,x,35,12,13,.53],[78,x,34,8,7]
  ],wear(b,.79));
  for(let j=0;j<8;j++){
    const z=-60+j*14;
    b.block(j===1||j===6?'copper':'iron',[x,50,z],[17,5,13.73],null,wear(b));
    b.block('slate',[x+s*15,35,z],[3,15,13.63]);
    b.box('heat',[x+s*16.55,35,z],[.74,13,10.5],null,.64);
    b.level=1;
    for(let k=-3;k<=3;k++)b.box('iron',[x+s*16.98,35,z+k*1.47],[.55,13,.36]);
    b.level=0;
  }
  b.rod('black',[x,35,62],[x,35,81],7);
  b.rod('drive',[x,35,80],[x,35,81.1],5.21,.57);
  b.rod('crimson',[x-s*7,29,-105],[x-s*7,29,-107],2.84);
}

function picket(b,s,h) {
  const x=h===s?s*108:s*78,z=h===s?-111:-48;
  b.beam('slate',[s*28,20,-49],[x,3,z],8.1,8.4);
  b.beam('iron',[s*27,-17,18],[x,1,z],3.5,5.4);
  b.beam('bronze',[s*30,-22,-61],[x,5,z],3.55,3.1);
  b.beam('steel',[s*23,19,48],[x,4,z],2.41,2.33);
  b.loft('copper',[
    [z-40,x,0,2.51,4],[z-23,x,1,8.32,10,.48],[z,x,3,10,13,.45],[z+28,x,4,5,7]
  ],wear(b));
  b.rod('iron',[x,0,z-49],[x,0,z-22],3.67);
  b.tube('steel',[x,0,z-49],13.52,4.42,7);
  b.rod('slate',[x,0,z-48],[x,0,z-59],.61);
  b.rod('crimson',[x,0,z-59],[x,0,z-60],1.04);
  for(let j=0;j<6;j++) {
    const a=j*pi/3;
    b.rod('bronze',[x+Math.sin(a)*13,Math.cos(a)*13,z-52],[x,0,z-58],.28);
  }
}


// The return manifold hangs off the reactor on a small pair of split strakes.
function manifold(b,h,role) {
  const x=h*8;
  const drop=[42,57,49][role];
  b.loft('slate',[
    [49,x,-23,4,3.8,.51],[65,x,-31,12,7,.46],[84,x,-drop+1,14,8,.47],
    [116,x,-drop,12,7,.56],[139,x,-33,8,4,.5],[151,x,-23,5,4]
  ],wear(b));
  for(const v of signs) {
    const r=x+v*11;
    b.rod('bronze',[r,-33,68],[r,-drop-1,85],2.4);
    b.rod('copper',[r,-drop-1,85],[r,-drop-1,116],2.32);
    b.rod('bronze',[r,-drop-1,116],[r,-30,137],2.12);
    b.beam('armor',[27*v,-22,87],[r,-drop,91],3.7,4.5);
    b.beam('iron',[26*v,-27,115],[r,-drop,110],3.2,4.4);
    b.block('iron',[r,-drop-1,100],[7.3,8.5,11],null,wear(b));
    b.box('crimson',[x+v*14.7,-drop-1,100],[.65,.99,6.37],null,.73);
    b.rod('steel',[r,-drop-1,85],[r,-drop-1,86],2.71,.63);
    b.rod('steel',[r,-drop-1,115],[r,-drop-1,116],2.71,.63);
  }
  b.block('bronze',[x,-drop-6,100],[13,5,31],null,wear(b));
  b.block('black',[x,-drop-8,100],[8,2.33,27]);
  for(let i=0;i<6;i++){
    b.block(i===2?'crimson':'steel',[x,-drop-9,90+i*4],[7.4,1.47,1.9],[.27,0,0],.58);
  }
}

// Suit dimensions are in metres. This frame points +Z at the workpiece and
// allows the hip, chest, neck and arms to turn independently without skinning.
const vec = a=>new V(...a);
const turn = r=>r?.isQuaternion?r:new THREE.Quaternion().setFromEuler(new THREE.Euler(...r,'YXZ'));
function local(b,origin,q) {
  const point=a=>vec(a).applyQuaternion(q).add(origin).toArray();
  const orientation=r=>r?q.clone().multiply(turn(r)):q;
  const solid=key=>(m,p,size,r,c)=>b[key](m,point(p),size,orientation(r),c);
  function rod(m,a,d,r,c){b.rod(m,point(a),point(d),r,c)}
  function hose(m,path,r,n=14,c=1){
    const pts=new THREE.CatmullRomCurve3(path.map(vec)).getPoints(n);
    for(let j=0;j<n;j++)rod(m,pts[j].toArray(),pts[j+1].toArray(),r,c);
  }
  return {point,rod,hose,plate:solid('block'),box:solid('box'),oval:solid('sphere'),
    child:(p,r)=>local(b,vec(point(p)),orientation(r))};
}

function helmet(f,shell) {
  const {oval,rod,box,plate,hose}=f;
  oval(shell,[0,0,-.012],[.382,.407,.397],null,.8);
  oval('slate',[0,-.006,.034],[.391,.375,.37]);
  oval('copper',[0,.001,.054],[.384,.337,.368]);
  oval('black',[0,.006,.068],[.372,.32,.36]);
  oval('glass',[0,.009,.084],[.362,.302,.346]);
  for(const [lo,hi,y] of [[-.117,-.044,.084],[-.034,-.009,.084],[.072,.117,.063]]) {
    const strip=[];
    for(let i=0;i<=6;i++){
      const x=lo+(hi-lo)*i/6,v=y-.44*x*x;
      strip.push([x,v,.084+.171*Math.sqrt(1-(x/.181)**2-((v-.009)/.151)**2)]);
    }
    hose('lamp',strip,.003,6,.32);
  }
  // Fluted crown, rear power lead, tilt pivots, lamp pods and collar tabs.
  plate('iron',[0,.172,.077],[.138,.063,.158],[-.36,0,0]);
  plate(shell,[0,.192,.075],[.117,.036,.153],[-.36,0,0],.75);
  for(const k of signs){
    const x=.186*k;
    rod('slate',[x*.82,-.012,0],[x*1.1,-.012,0],.105);
    rod('armor',[x*1.1,-.012,0],[x*1.154,-.012,0],.087,.64);
    rod('bronze',[x*1.154,-.012,0],[x*1.19,-.012,0],.064);
    rod('steel',[x*1.19,-.012,0],[x*1.21,-.012,0],.037,.72);
    plate('slate',[x*.88,.081,.088],[.074,.061,.146],[0,.18*k,0]);
    box('lamp',[x*.945,.081,.16],[.041,.022,.009],[0,.18*k,0],.74);
    plate(shell,[k*.101,-.124,.092],[.091,.063,.102],[.46,.19*k,.27*k],.73);
    const arc=[];
    for(let j=0;j<10;j++){
      const a=(j/9-.36)*1.68;
      arc.push([k*.078,.185*Math.sin(a),-.012-.181*Math.cos(a)]);
    }
    hose('slate',arc,.008,12);
    hose('bronze',arc.map(([a,c,d])=>[a+.012*k,c,d]),.004,12);
  }
  plate('iron',[0,-.137,.114],[.145,.059,.112],[.33,0,0]);
  for(let n=-3;n<=3;n++)box('black',[n*.014,-.139,.17],[.006,.031,.011],[.33,0,0]);
  plate('iron',[0,-.029,-.197],[.153,.091,.052],[-.14,0,0]);
  for(let n=-3;n<=3;n++)box('black',[n*.015,-.027,-.225],[.008,.048,.01]);
  box('crimson',[0,.007,-.224],[.072,.008,.008],null,.32);
}

// Bellows over a resilient liner. Each band follows the posed limb axis.
function suitLimb(f,a,d,r,fabric,shell) {
  const u=vec(a), delta=vec(d).sub(u), length=delta.length();
  const q=new THREE.Quaternion().setFromUnitVectors(new V(0,0,1),delta.clone().normalize());
  const p=t=>u.clone().addScaledVector(delta,t).toArray();
  f.rod('slate',a,d,r*.756);
  f.oval(fabric,p(.5),[2*r,1.97*r,length+.048],q,.85);
  for(const t of [.11,.19,.27,.71,.786,.87]){
    const width=r*(1.107-.78*(t-.5)**2);
    f.rod('iron',p(t-.016),p(t+.019),width,.71);
    f.rod(fabric,p(t+.013),p(t+.056),width*1.012,.74);
  }
  f.rod(shell,p(.435),p(.532),r*1.105,.74);
  f.rod('bronze',p(.529),p(.57),r*1.119,.71);
}
function lifePack(f,shell) {
  const {plate,box,rod,oval,hose}=f;
  plate('black',[0,0,0],[.403,.525,.195]);
  plate('iron',[0,.009,-.064],[.357,.491,.156],null,.76);
  plate('armor',[0,-.026,-.137],[.283,.366,.046],null,.71);
  plate('slate',[0,.112,-.149],[.299,.163,.069]);
  plate(shell,[0,.209,-.121],[.304,.073,.114],null,.76);
  plate('bronze',[0,-.182,-.146],[.301,.085,.067],null,.77);
  box('black',[0,.109,-.184],[.246,.101,.012]);
  for(let i=0;i<8;i++) {
    box('armor',[.027*(i-3.5),.109,-.193],[.011,.092,.018],[.17,0,0],.53);
    box('black',[.027*(i-3.5),-.033,-.162],[.014,.071,.009]);
  }
  box('black',[0,-.104,-.164],[.208,.043,.017]);
  for(let i=-3;i<=3;i++)box(i===2?'lamp':i===-3?'amber':'steel',[i*.027,-.106,-.176],[.017,.018,.009],null,.55);
  for(const k of signs){
    const x=.19*k;
    rod('bronze',[x,-.185,-.067],[x,.19,-.067],.055);
    for(const v of signs) {
      oval('bronze',[x,v*.187,-.067],[.11,.106,.11]);
      rod('iron',[x,v*.093,-.067],[x,v*.128,-.067],.059);
      plate('steel',[k*.127,v*.146,-.175],[.024,.031,.033],null,.53);
      rod('black',[k*.127,v*.146,-.18],[k*.127,v*.146,-.196],.006);
    }
    plate('slate',[k*.142,.004,-.151],[.023,.263,.038]);
    rod('steel',[k*.138,-.085,-.176],[k*.138,.034,-.176],.007,.76);
    hose('black',[[x,-.142,-.071],[x*1.24,-.218,-.069],[x*.87,-.277,-.092],[x*.47,-.198,-.167]],.016,12);
    hose('copper',[[x,-.142,-.071],[x*1.31,-.225,-.054],[x*.83,-.297,-.078],[x*.47,-.199,-.158]],.008,12);
  }
  rod('slate',[.128,.199,-.065],[.128,.388,-.065],.009);
  rod('amber',[.128,.367,-.065],[.128,.391,-.065],.011,.57);
}

function technician(b,s,j) {
  const shell=j?'copper':'bone', fabric=j?'suitRed':'fabric';
  // One technician works at the hatch. Their partner has turned towards them.
  const yaw=-s*pi*.5;
  const root=local(b,new V(s*46.72,-6.874,-75.33-j*1.31),turn([0,yaw+(j?1.13:-.18)*s,0]));
  const torso=root.child([0,.89,0],[j?.08:.12,(j?.19:-.14)*s,j?-.054:.043]);
  const {plate,rod,oval,box,hose}=torso;
  oval('slate',[0,.012,0],[.405,.294,.316]);
  oval(fabric,[0,.254,0],[.489,.571,.35],null,.8);
  oval(shell,[0,.363,.011],[.5,.312,.361],null,.74);
  plate('black',[0,.042,0],[.46,.076,.329]);
  plate('steel',[0,.044,.17],[.114,.059,.043],null,.84);
  plate('bronze',[0,.285,.176],[.256,.172,.06]);
  plate('slate',[0,.293,.206],[.239,.136,.045]);
  for(let i=0;i<6;i++) {
    box(i===2?'lamp':'glass',[(i-2.5)*.033,.317,.23],[.022,.036,.012],null,.54);
    box(i%3?'steel':'amber',[(i-2.5)*.033,.255,.23],[.023,.023,.016],null,.69);
  }
  lifePack(torso.child([0,.265,-.217],[.045,0,0]),shell);
  for(const [m,y,t,r] of [['slate',.47,.096,.172],['steel',.489,.028,.193],['bronze',.52,.017,.184],['black',.537,.019,.176]]) {
    rod(m,[0,y,0],[0,y+t,0],r);
  }
  helmet(torso.child([0,.698,.026],[-.095,(j?.87:-.24)*s,.059*s]),shell);
  for(const k of signs) {
    plate('iron',[k*.201,.04,.091],[.104,.143,.135],[0,.36*k,0]);
    plate(shell,[k*.215,.067,.141],[.073,.046,.071],[0,.36*k,0],.62);
    hose('black',[[k*.141,.206,.136],[k*.232,.123,.192],[k*.271,.11,.034],[k*.213,.312,-.255]],.018);
    hose('bronze',[[k*.154,.205,.136],[k*.25,.13,.192],[k*.286,.105,.043],[k*.213,.355,-.247]],.009);
    const hip=[k*.103,.873,0],knee=[k*.167,.517,k<0?.135:.014],ankle=[k*.178,.167,k<0?.009:-.123];
    suitLimb(root,hip,knee,.119,fabric,shell);
    suitLimb(root,knee,ankle,.098,fabric,shell);
    root.oval('slate',knee,[.208,.214,.217]);
    root.plate(shell,[knee[0],knee[1],knee[2]+.081],[.159,.159,.088],[.11,0,k*.137],.75);
    root.plate('iron',[k*.222,.68,.008],[.078,.176,.128],[0,0,k*.16]);
    root.plate('bronze',[k*.255,.716,.01],[.037,.041,.126],[0,0,k*.16]);
    const boot=root.child(ankle,[0,.16*k,0]);
    boot.oval('iron',[0,-.044,.028],[.199,.213,.269]);
    boot.oval('slate',[0,-.078,.099],[.202,.149,.247]);
    boot.plate('black',[0,-.127,.054],[.202,.054,.338]);
    boot.oval('armor',[0,-.078,.176],[.193,.092,.112],null,.56);
    boot.rod('fabric',[0,-.013,0],[0,.019,0],.112,.61);
    boot.rod('black',[0,-.018,0],[0,-.004,0],.116);
    boot.rod('bronze',[0,.017,0],[0,.024,0],.115);
    for(const g of signs)boot.plate('slate',[g*.086,-.088,.011],[.035,.041,.137],[.17,0,0],.77);
    boot.rod('bronze',[0,.014,0],[0,.046,0],.103,.72);
    boot.plate('steel',[0,-.075,-.085],[.161,.077,.055],null,.71);
    for(let i=0;i<7;i++)boot.box('iron',[0,-.151,-.078+i*.045],[.199,.026,.024]);
    const reach = j?k===-s:k===s;
    const shoulder=[k*.245,.373,.008], elbow=[k*.36,reach?.32:.108,reach?.24:.079];
    const wrist=[k*(reach?.277:.224),reach?.509:.216,reach?.464:.322];
    suitLimb(torso,shoulder,elbow,.087,fabric,shell);
    suitLimb(torso,elbow,wrist,.076,fabric,shell);
    oval(fabric,shoulder,[.214,.223,.201],null,.83);
    oval(shell,[k*.272,.421,.014],[.209,.121,.238],[-.16,.12*k,-.53*k],.75);
    oval('slate',[k*.282,.409,.016],[.202,.089,.231],[-.16,.12*k,-.53*k],.66);
    for(let d=-2;d<=2;d++){
      const x=k*(.354-.006*d*d);
      rod('steel',[x,.392,.011+.028*d],[x+.012*k,.382,.011+.028*d],.007,.65);
    }
    plate(j?'bone':'red',[k*.349,.388,.017],[.027,.056,.092],[0,0,-.53*k],.85);
    oval('slate',elbow,[.164,.161,.164]);
    rod('iron',vec(elbow).lerp(vec(wrist),.91).toArray(),wrist,.076);
    const hand=torso.child(wrist,[reach?-.31:.38,-k*.31,k*.05]);
    hand.oval('slate',[0,.016,.027],[.122,.135,.141]);
    hand.plate(shell,[0,.039,.043],[.108,.091,.071],null,.72);
    for(let n=-1;n<3;n++) {
      const x=(n-.5)*.024,z=.114-.008*Math.abs(n);
      hand.rod('armor',[x,.043,.066],[x,.039,z],.013);
      hand.rod('iron',[x,.039,z],[x,.005,z+.023],.013);
      hand.oval('fabric',[x,.038,z],[.024,.029,.031],null,.63);
    }
    hand.rod('armor',[k*.046,.014,.043],[k*.068,-.008,.098],.019);
    if (reach) {
      hand.plate('bronze',[0,-.029,.126],[.171,.106,.065]);
      hand.plate('glass',[0,-.028,.085],[.134,.07,.023]);
      hand.plate('black',[0,-.029,.157],[.151,.091,.022]);
      hand.plate('iron',[0,-.029,.17],[.14,.079,.009]);
      hand.plate('slate',[-.011,-.029,.176],[.098,.068,.006]);
      for(let l=-1;l<2;l++){
        hand.box(l===-1?'amber':'steel',[.047,-.029+l*.02,.179],[.017,.012,.006],null,.62);
        hand.box(l===1?'copper':'armor',[-.022,-.029+l*.017,.18],[.066,.008,.007],null,.66);
      }
      hand.box('lamp',[0,-.054,.071],[.081,.009,.008],null,.38);
    }
  }
  const a=torso.point([s*.104,.077,-.356]);
  const route=new THREE.CatmullRomCurve3([vec(a),new V(s*47.38,-6.26,a[2]-.11),
    new V(s*47.77,-6.47,a[2]+.213),new V(s*48.1,-6.25,-75-2*j)]).getPoints(21);
  for(let i=0;i<21;i++)b.rod(i%6?'bronze':'bone',route[i].toArray(),route[i+1].toArray(),.012,.75);
}

// Recessed equipment airlock, EVA service walk and a free inspection drone.
function gangway(b,s) {
  const p=(x,y,z)=>[s*x,y,z];
  b.block('slate',p(44.3,-4.3,-78),[1.3,7.3,20]);
  b.block('black',p(44.94,-4.47,-78),[.28,5.99,17.7]);
  b.block('iron',p(46,-7.15,-78),[4.9,.49,21.6]);
  b.level=2;
  for(const v of signs){
    b.rod('bronze',p(45.15,-5.64+v*.31,-86),p(45.15,-5.64+v*.31,-70),.18);
    b.rod('steel',p(45.15,-2.64+v*.31,-86),p(45.15,-2.64+v*.31,-70),.13);
    b.rod('iron',p(48.1,-6.25+v*.28,-88),p(48.1,-6.25+v*.28,-68),.038);
    b.rod('copper',p(45.15,-4.43,-78+v*3.9),p(45.88,-4.43,-78+v*3.9),2.28);
    b.rod('slate',p(45.79,-4.43,-78+v*3.9),p(45.94,-4.43,-78+v*3.9),2.04);
    b.rod('iron',p(45.91,-4.43,-78+v*3.9),p(46.03,-4.43,-78+v*3.9),1.83);
    b.rod('glass',p(46,-4.01,-78+v*3.9),p(46.08,-4.01,-78+v*3.9),.44);
    const centre=-78+v*3.9;
    // A double dogged pressure seal. The outer cylinder hides the backing
    // flange's silhouette but leaves individual locks accessible from the walk.
    const axial=[0,pi/2,0];
    b.tube('bronze',p(45.5,-4.43,centre),2.296,2.296,.761,axial,.73);
    b.tube('slate',p(45.875,-4.43,centre),2.06,2.06,.148,axial,.69);
    b.tube('iron',p(45.991,-4.43,centre),1.833,1.833,.112,axial,.81);
    b.tube('bronze',p(46.058,-4.01,centre),.461,.461,.067,axial,.78);
    for(let j=0;j<24;j++){
      const a=j*pi/12,y=Math.sin(a)*2.12-4.43,z=centre+Math.cos(a)*2.12;
      const s1=Math.sin(a), c1=Math.cos(a);
      const dot=(x,r)=>p(x,-4.43+s1*r,centre+c1*r);
      const angle=[-a,0,0];
      b.rod('slate',dot(45.853,2.12),dot(45.915,2.12),.122,.69);
      b.rod('black',dot(45.936,2.12),dot(45.95,2.12),.041,.73);
      b.block(j%4?'iron':'bronze',dot(45.91,1.963),[.116,.464,.173],angle,.72);
      b.box('black',dot(45.949,1.963),[.064,.341,.061],angle);
      b.box('armor',dot(45.979,1.963),[.021,.242,.041],angle,.69);
      if(j%3===0) {
        b.block('slate',dot(46.016,1.643),[.104,.29,.351],angle);
        b.block('armor',dot(46.087,1.643),[.103,.17,.26],angle,.68);
        b.box('bronze',dot(46.149,1.643),[.026,.095,.217],angle,.76);
        b.rod('steel',dot(46.027,1.391),dot(46.084,1.391),.038);
      }
      b.rod(j%6===0?'amber':'steel',p(45.84,y,z),p(45.94,y,z),.088);
    }
  }
  for(let j=0;j<21;j++){
    const z=-88+j;
    b.rod('steel',p(48.1,-7,z),p(48.1,-5.9,z),.047);
    for(const v of signs) {
      b.rod('bronze',p(48.1,-6.25+v*.28-.041,z),p(48.1,-6.25+v*.28+.041,z),.072);
      b.box('iron',p(46.21+v*1.43,-6.887,z),[.12,.021,.932],null,.82);
      b.rod('steel',p(46.21+v*1.43,-6.881,z),p(46.21+v*1.43,-6.862,z),.038);
    }
    b.rod('iron',p(48.1,-5.934,z),p(48.1,-5.872,z),.058);
    b.beam('slate',p(44,-8.32,z),p(48,-7.32,z),.19,.19);
    for(let k=-1;k<2;k++)b.box('steel',p(46.31,-6.91,z+k*.3),[3.67,.04,.216],null,wear(b,.54));
  }
  technician(b,s,0);
  technician(b,s,1);
  b.block('bronze',p(47,-3.18,-79),[.46,.59,.95]);
  b.sphere('glass',p(46.8,-3.16,-79),[.42,.49,.46]);
  for(const v of signs) {
    b.rod('steel',p(47,-3.18,-79),p(47,-3.37,-79+v*.82),.064);
    b.block('slate',p(47,-3.37,-79+v*.82),[.38,.45,.32]);
    b.box('crimson',p(47.2,-3.37,-79+v*.82),[.034,.071,.142]);
  }
  b.level=0;
}

export function build(b,index) {
  b.level=0;
  const h = index%2===0 ? 1 : -1, role = Math.floor(index/2);
  const anchors = {engines:[],turrets:[],reactor:new V(0,0,99),spinal:new V(0,-18,-200),bays:[]};
  shells(b,index,h);
  bow(b,h,role);
  foretrim(b,h);
  waist(b);
  manifold(b,h,role);
  for(const z of [-117,88])for(const s of signs)anchors.turrets.push(blister(b,s,z));
  for(const s of signs){
    anchors.engines.push(engine(b,s));
    radiator(b,s,role);
    if(role===1)saddle(b,s);
    if(role===2)picket(b,s,h);
    gangway(b,s);
  }
  b.level=0;
  return anchors;
}

