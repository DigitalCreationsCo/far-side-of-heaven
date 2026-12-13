import * as THREE from 'three';

const V=THREE.Vector3, Q=THREE.Quaternion;
const pi=Math.PI, sides=[-1,1], ringsUp=[pi/2,0,0];
const rotation=([x,y,z])=>new Q().setFromEuler(new THREE.Euler(x,y,z,'YXZ'));
const wear=b=>.54+b.rand()*.54;

// Components live in a local frame. Bake the transforms once into the shared dock.
function frame(b,origin,q) {
  const p=a=>new V(...a).applyQuaternion(q).add(origin);
  const point=a=>p(a).toArray();
  const turn=r=>r?q.clone().multiply(r.isQuaternion?r:rotation(r)):q;
  function solid(type){
    return (m,a,size,r,c)=>b[type](m,point(a),size,turn(r),c);
  }
  const rod=(m,a,e,r,c)=>b.rod(m,point(a),point(e),r,c);
  function line(m,points,r,n=14,c=1){
    const arc=new THREE.CatmullRomCurve3(points.map(a=>new V(...a)));
    const path=arc.getPoints(n);
    for(let i=0;i<n;i++)rod(m,path[i].toArray(),path[i+1].toArray(),r,c);
  }
  return {
    b,point,rod,line,box:solid('box'),plate:solid('block'),ball:solid('sphere'),
    tube:(m,a,r,u,len,rot,c)=>b.tube(m,point(a),r,u,len,turn(rot),c),
    ring:(m,a,r,t,rot,c)=>b.ring(m,point(a),r,t,turn(rot),c),
    
    local:(a,r)=>frame(b,p(a),turn(r))
  };
}

function deck(d){
  const {b,plate,box,rod}=d;
  b.level=1;
  for(const x of [-9,-3,3,9]){
    plate('slate',[x,-.6,290],[.65,.62,32]);
    rod('bronze',[x+.39,-.6,274],[x+.39,-.6,306],.14);
    for(let i=0;i<5;i++){
      const z=275+i*7.4;
      plate('iron',[x,-1.7,z],[1.25,2.44,1.99]);
      plate('bronze',[x,-1.25,z],[1.58,.34,2.3]);
      rod('steel',[x,-2,z],[x+1.28,-.55,z],.127);
    }
  }
  for(let i=0;i<8;i++){
    const z=276+i*4;
    plate('black',[0,-.28,z],[20.8,.37,4.03]);
    for(let k=0;k<5;k++){
      const x=-8+k*4;
      const m=k===2?'iron':k===0?'slate':(i+k)%5?'iron':'bronze';
      plate(m,[x,-.09,z],[3.96,.177,3.95],null,wear(b));
      b.level=2;
      for(const s of sides)for(const u of sides){
        const X=x+s*1.54,Z=z+u*1.48;
        plate('black',[X,.005,Z],[.17,.016,.29]);
        plate('iron',[X,.015,Z],[.141,.017,.237],null,.55);
        rod('black',[X,.018,Z],[X,.03,Z],.054);
        rod('steel',[X,.026,Z],[X,.039,Z],.042,.39);
        rod('slate',[X,.036,Z],[X,.04,Z],.021,.31);
        for(const k of sides)box('black',[X,.025,Z+k*.084],[.073,.007,.017],null,.39);
      }
      if((k+i)%3!==1){
        box('slate',[x,.004,z-1.21],[1.45,.012,.125]);
        for(let j=-3;j<=3;j++)box('steel',[x+.18*j,.017,z-1.21],[.042,.021,.11],null,.5);
      }
      b.level=1;
    }
  }
  // Three pressure-rated service trunks and a run of cable trays.
  for(const x of [-5.48,4.62,7.92]){
    const t=x<0;
    rod('black',[x,.35,275],[x,.35,305],.334);
    d.tube(t?'copper':'steel',[x,.395,290],.305,.305,29.2,null,.58);
    for(let i=0;i<=8;i++) {
      const z=275+i*3.75;
      plate('slate',[x,.19,z],[.95,.43,.25]);
      rod('iron',[x,.37,z-.11],[x,.37,z+.11],.409);
      b.level=2;
      rod('bronze',[x,.37,z-.045],[x,.37,z+.045],.425);
      for(const s of sides)rod('steel',[x+s*.4,.36,z],[x+s*.4,.46,z],.05);
      b.level=1;
    }
    for(let j=0;j<7;j++){
      const z=276.5+4.11*j;
      b.level=2;
      d.tube('iron',[x,.395,z],.319,.319,.43,null,.58);
      d.tube(j%2?'bronze':'oxide',[x,.395,z],.325,.325,.27,null,.56);
      for(const s of sides) d.tube('black',[x,.395,z+s*.25],.326,.326,.031);
      b.level=1;
    }
    for(const z of [275,305]){
      plate('iron',[x,.354,z],[1.1,.96,1.37]);
      plate('copper',[x,.79,z],[.66,.14,.98],null,.57);
      b.level=2;
      plate('slate',[x,.861,z],[.49,.048,.78],null,.67);
      for(let j=-4;j<=4;j++)plate(j===1?'copper':'armor',[x,.893,z+j*.074],[.41,.039,.031],[.28,0,0],.48);
      for(const s of sides)for(const u of sides)rod('steel',[x+s*.426,.8,z+u*.457],[x+s*.426,.866,z+u*.457],.047,.48);
      b.level=1;
    }
  }
  for(const [x,z,len] of [[-8.22,282,14],[.72,289,22],[-7.2,300,9]]) {
    plate('black',[x,.05,z],[2.49,.16,len]);
    for(const s of sides) {
      box('iron',[x+s*1.19,.14,z],[.16,.093,len]);
      box('copper',[x+s*1.235,.193,z],[.049,.017,len]);
    }
    b.level=2;
    for(let i=-11;i<=11;i++)box('slate',[x+.093*i,.124,z],[.017,.075,len-.08],null,wear(b));
    for(let i=.08;i<len;i+=.108) {
      const Z=z-len*.5+i;
      const m=b.rand()<.18?'slate':'iron';
      box(m,[x,.16,Z],[2.23,.048,.028],null,.3+.48*b.rand());
      // Broken patches of worn coating where the boots and cargo sleds cross.
      if(b.rand()<.68) {
        const X=x+(b.rand()-.5)*1.75;
        const coat=b.rand()<.16?'oxide':'bronze';
        for(let j=0;j<5;j++) box(j===0?'steel':coat,[X+.24*b.rand()-.12,.1843,Z+(b.rand()-.5)*.017],[.01+b.rand()*.13,.001+b.rand()*.0011,.002+b.rand()*.005],null,.23+b.rand()*.51);
      }
    }
    for(let i=0;i<len;i+=2){
      const Z=z-len*.5+i;
      box('slate',[x,.16,Z],[2.29,.093,.118],null,.63);
      for(const s of sides) {
        const X=x+s*1.16;
        box('bone',[X,.198,Z],[.069,.016,.61],null,.31);
        for(let k=0;k<17;k++) {
          const mat=b.rand()<.31?'iron':'bronze';
          box(mat,[X+(b.rand()-.5)*.054,.2063,Z+(b.rand()-.5)*.54],[.003+b.rand()*.009,.001+b.rand()*.001,.018+b.rand()*.041],[0,.32,0],.48);
        }
        rod('slate',[X,.202,Z],[X,.218,Z],.058);
        rod('steel',[X,.218,Z],[X,.231,Z],.036,.53);
        rod('black',[X,.229,Z],[X,.233,Z],.016);
        const clip=X-s*.174;
        plate('bronze',[clip,.206,Z],[.223,.033,.27],null,.51);
        box('black',[clip,.225,Z],[.142,.013,.151]);
        for(const t of sides) {
          rod('iron',[clip,.23,Z+t*.047],[clip,.259,Z+t*.047],.026);
          rod('steel',[clip,.254,Z+t*.047],[clip,.263,Z+t*.047],.017);
        }
        for(let k=0;k<7;k++)box(k%2?'iron':'copper',[x+s*(.865-k*.076),.209,Z],[.039,.012,.095],[0,-s*.46,0],.6);
      }
    }
    b.level=1;
  }

  // A discontinuous rail. Open sections service free-floating workers.
  for(const [x,z,n] of [[-9.93,275,5],[-9.93,293,6],[2.15,280,5],[9.71,284,10]]){
    for(let i=0;i<=n;i++){
      const Z=z+1.95*i;
      plate('iron',[x,.13,Z],[.24,.32,.28]);
      rod('steel',[x,.24,Z],[x,1.14,Z],.049);
      b.level=2;
      for(const y of [.32,.56,1.11])rod(y<1?'bronze':'copper',[x,y-.044,Z],[x,y+.045,Z],.073);
      if(i%3===0){
        plate('slate',[x,1.23,Z],[.165,.19,.205]);
        plate(i%2?'crimson':'amber',[x,1.31,Z],[.132,.102,.18],null,.62);
      }
      b.level=1;
    }
    rod('iron',[x,.57,z],[x,.57,z+n*1.95],.036);
    rod('copper',[x,1.11,z],[x,1.11,z+n*1.95],.046);
  }
}

function hatch(d,x,z){
  const {b,plate,box,rod,ring}=d;
  b.level=1;
  for(const [m,y,r] of [['iron',.23,1.76],['black',.34,1.57],['armor',.37,1.35],['bronze',.45,1.21]]){
    rod(m,[x,.02,z],[x,y,z],r,.82);
  }
  b.level=2;
  ring('copper',[x,.375,z],1.35,.045,ringsUp);
  ring('black',[x,.45,z],.84,.025,ringsUp);
  ring('iron',[x,.47,z],.49,.068,ringsUp);
  for(let i=0;i<32;i++){
    const a=i*pi/16,X=x+Math.cos(a)*1.45,Z=z+Math.sin(a)*1.45;
    rod('slate',[X,.32,Z],[X,.372,Z],.067);
    rod('steel',[X,.365,Z],[X,.414,Z],.037,.57);
    rod('black',[X,.413,Z],[X,.416,Z],.015,.41);
    if(i%4===0){
      const R=d.local([x+Math.cos(a)*1.1,.484,z+Math.sin(a)*1.1],[0,-a,0]);
      R.plate('iron',[0,0,0],[.46,.145,.225],null,wear(b));
      R.plate('slate',[0,.072,0],[.375,.035,.148]);
      R.rod('bronze',[-.172,.115,0],[.134,.115,0],.039);
      R.rod('steel',[.101,.115,0],[.189,.115,0],.057,.65);
    }
  }
  for(const s of sides){
    plate('slate',[x+s*.33,.467,z],[.18,.08,1.68]);
    box('bone',[x+s*.33,.512,z],[.082,.018,.83],null,.46);
  }
  rod('slate',[x,.41,z],[x,.72,z],.124);
  ring('red',[x,.73,z],.353,.027,ringsUp);
  for(let k=0;k<4;k++){
    const a=pi*k/2+.42;
    rod('steel',[x,.7,z],[x+.35*Math.cos(a),.73,z+.35*Math.sin(a)],.026);
  }
}

// Disconnect panel, return lines and tie-downs on the maintenance side.
function manifold(d){
  const {b,plate,box,rod}=d;
  b.level=2;
  for(const x of [-6.5,-4.49]){
    for(let i=-1;i<=1;i++){
      const X=x+.126*i;
      rod(i===1?'bronze':i===0?'iron':'slate',[X,.11,275],[X,.11,288],.054,wear(b));
      for(const z of [275,281.5,288]){
        plate('iron',[X,.133,z],[.121,.227,.269]);
        plate('oxide',[X,.246,z],[.086,.011,.14],null,.67);
      }
      for(let k=0;k<12;k++){
        const z=275.207+k*1.137;
        rod('black',[X,.11,z-.088],[X,.11,z+.088],.064);
        rod('steel',[X,.11,z-.043],[X,.11,z+.043],.065,.51);
      }
    }
    for(let i=0;i<6;i++){
      const Z=275.56+i*2.21;
      plate('bronze',[x,.084,Z],[.53,.175,.14],null,.58);
      plate('slate',[x,.173,Z],[.49,.075,.096]);
      for(const s of sides)rod('armor',[x+s*.2,.185,Z],[x+s*.2,.239,Z],.029);
    }
  }
  for(let k=0;k<3;k++){
    const x=-5.54+.118*k;
    rod(k===1?'steel':'bronze',[x,.72,275.48],[x,.72,284.3],.039,.61);
    for(let i=0;i<11;i++){
      const z=275.57+.846*i;
      plate('iron',[x,.71,z],[.11,.161,.069]);
      rod('armor',[x,.781,z],[x,.807,z],.024,.62);
    }
    plate('iron',[x,.56,284.3],[.11,.488,.15]);
  }
  const r=d.local([-8.29,.024,274.55]);
  r.plate('slate',[0,.041,0],[2.63,.147,.72]);
  r.plate('black',[0,.103,0],[2.42,.082,.56]);
  for(let i=0;i<10;i++){
    const x=-1.01+.225*i;
    r.plate(i===7?'oxide':'iron',[x,.154,0],[.198,.102,.49],null,wear(b));
    r.plate('bronze',[x,.207,-.018],[.168,.027,.335],null,wear(b));
    r.plate('black',[x,.219,-.018],[.11,.018,.243]);
    for(let j=-3;j<=3;j++)r.box('iron',[x,.239,-.018+.031*j],[.108,.034,.016],[.24,0,0]);
    r.box(i%4===0?'amber':'glass',[x,.21,.198],[.104,.02,.053],null,.45);
  }
}

function serviceRack(f){
  const {b,plate,box,rod,line}=f;
  b.level=1;
  plate('iron',[0,.39,0],[1.44,.93,2.56]);
  plate('slate',[0,.85,0],[1.31,.22,2.38]);
  plate('black',[0,.98,0],[1.2,.1,2.23]);
  b.level=2;
  for(const s of sides){
    const x=.47*s;
    rod('steel',[x,1,-1.1],[x,1.13,-1.1],.042);
    rod('steel',[x,1,1.1],[x,1.13,1.1],.042);
    rod('copper',[x,1.13,-1.1],[x,1.13,1.1],.037);
  }
  for(let i=-4;i<=4;i++) {
    const z=.213*i;
    plate(i===1?'bronze':'iron',[0,1.07,z],[.818,.13,.19],null,wear(b));
    box('black',[0,1.14,z],[.664,.016,.11]);
    for(let k=0;k<8;k++)box('steel',[-.295+k*.067,1.151,z],[.029,.024,.078],null,wear(b));
    box(i%3?'amber':'crimson',[.277,1.154,z],[.057,.018,.027],null,.58);
  }
  for(let i=0;i<4;i++){
    const x=-.58+i*.24;
    line(i===0?'copper':'black',[[x,.7,1.11],[x,.51,1.55],[x,.22,2.08],[x,.20,2.51]],.046,9);
    plate('armor',[x,.132,2.54],[.19,.29,.26],null,.58);
  }
}

// A floating inspection team. Local +Z faces out of the chest and +Y is up.
function helmet(h,shell) {
  const {plate,box,rod,ball,line,ring}=h;
  ball(shell,[0,.005,-.024],[.403,.423,.395],null,.66);
  ball('slate',[0,.006,.035],[.405,.386,.354],null,.84);
  ball('bronze',[0,.005,.059],[.388,.346,.352]);
  ball('black',[0,.005,.074],[.378,.335,.346]);
  ball('glass',[0,.005,.093],[.366,.316,.336],null,.78);
  // An exposed seal, recessed lock lugs and a segmented brow guard.
  const seal=(a,f=.93,z=.155)=>[Math.sin(a)*.183*f,.005+Math.cos(a)*.158*f,z];
  for(let i=0;i<64;i++){
    const a=i*pi/32,e=a+pi/32;
    rod('slate',seal(a),seal(e),.008,.58);
    rod('steel',seal(a,.923,.161),seal(e,.923,.161),.0022,.51);
    if(i%4===0) {
      const [x,y]=seal(a,.94);
      rod('steel',[x,y,.157],[x,y,.163],.0038,.52);
      rod('black',[x,y,.162],[x,y,.164],.0017);
    }
  }
  const rim=(a,r=.194)=>[Math.sin(a)*r,.005+Math.cos(a)*r*.889,.103-.005*Math.cos(2*a)];
  for(let i=0;i<48;i++){
    const a=i*pi/24;
    rod('iron',rim(a),rim(a+pi/24),.006);
    if(i%3===0) {
      const [x,y,z]=rim(a,.191);
      rod('steel',[x,y,z],[x,y,z+.009],.0039);
      rod('black',[x,y,z+.0085],[x,y,z+.01],.002);
    }
    if(i>43||i<4) {
      rod(shell,rim(a,.189),rim(a+pi/24,.189),.012,.69);
      rod('red',rim(a,.201),rim(a+pi/24,.201),.0035,.64);
    }
  }
  for(const s of sides){
    rod('iron',[s*.16,0,-.026],[s*.202,0,-.026],.084);
    rod('steel',[s*.198,0,-.026],[s*.208,0,-.026],.067);
    rod('slate',[s*.205,0,-.026],[s*.213,0,-.026],.06);
    rod('bronze',[s*.209,0,-.026],[s*.219,0,-.026],.036);
    ring('copper',[s*.214,0,-.026],.048,.004,[0,pi/2,0]);
    line('black',[[s*.185,-.061,-.027],[s*.198,-.109,-.07],[s*.14,-.17,-.114],[s*.127,-.21,-.06]],.009);
    // Twin three-element headlamps in separately pivoted cheek housings.
    const l=h.local([s*.181,.087,.092],[-.09,s*.24,s*-.57]);
    l.plate('slate',[0,0,-.046],[.079,.067,.124]);
    l.plate('iron',[0,0,.008],[.076,.062,.032]);
    l.plate('black',[0,0,.024],[.062,.05,.011]);
    for(const [x,y] of [[-.014,-.008],[.014,-.008],[0,.012]]){
      l.rod('steel',[x,y,.027],[x,y,.034],.012);
      l.rod('glass',[x,y,.033],[x,y,.035],.01);
      l.ball(y>0?'amber':'lamp',[x,y,.035],[.015,.015,.006],null,y>0?.21:.8);
    }
    for(let i=0;i<6;i++) l.plate('armor',[s*.037,0,-.067+i*.011],[.01,.041,.005],null,.54);
    const chin=h.local([s*.081,-.144,.099],[.36,s*.26,-.4*s]);
    chin.plate(shell,[0,0,0],[.087,.04,.074],null,.64);
    chin.plate('iron',[0,-.004,.037],[.052,.021,.008]);
    for(let i=-1;i<=1;i++)chin.box('black',[.011*i,-.004,.042],[.005,.013,.004]);
  }
  const chin=h.local([0,-.151,.129],[.38,0,0]);
  chin.plate('iron',[0,0,0],[.106,.054,.077]);
  chin.plate('black',[0,0,.038],[.086,.034,.011]);
  for(let i=-4;i<=4;i++)chin.plate('steel',[i*.008,0,.047],[.0034,.026,.009],[.07,.47,0],.65);
  for(const s of sides) chin.rod('bronze',[s*.045,0,.032],[s*.045,0,.041],.004);
}

function strap(f,points,w,tone){
  const v=points.map(p=>new V(...p));
  for(let i=0;i<v.length-1;i++){
    const along=v[i+1].clone().sub(v[i]),length=along.length();
    const tangent=along.normalize(),side=new V(tangent.y,-tangent.x,0).normalize();
    const up=side.clone().cross(tangent);
    const orient=new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side,tangent,up));
    const band=f.local(v[i].clone().lerp(v[i+1],.5).toArray(),orient);
    band.box('fabric',[0,0,0],[w,length+.005,.012],null,tone);
    for(const s of sides)band.box('fabric',[s*w*.39,0,.006],[.003,length,.002],null,tone*2);
    if(length>.07) for(let j=-2;j<=2;j++) {
      for(const s of sides)band.box('fabric',[s*w*.31,j*length*.165,.006],[.0013,.006,.002],null,.44);
    }
  }
}

function clasp(f,s,tone){
  const {plate,box,rod}=f;
  plate('black',[0,0,0],[.067,.063,.014]);
  for(const h of sides){
    plate('steel',[h*.032,0,.012],[.008,.058,.012],null,.64);
    plate('armor',[0,h*.027,.012],[.063,.008,.012],null,.71);
    for(const k of sides) rod('black',[h*.029,k*.024,.014],[h*.029,k*.024,.021],.003);
  }
  box('fabric',[0,0,.013],[.046,.039,.012],null,tone);
  plate('bronze',[0,.004,.021],[.061,.013,.007]);
  plate('iron',[s*.022,-.008,.023],[.008,.013,.01]);
}

// A continuous sleeve with textile folds, sprung cuffs, joint seals and bands.
// The reinforcement hoops clear the smooth body radius, including at their facets.
function sleeve(f,a,e,r,lower,leg,shade) {
  const start=new V(...a),axis=new V(...e).sub(start),len=axis.length();
  const q=new Q().setFromUnitVectors(new V(0,0,1),axis.normalize());
  const local=f.local(a,q),{ball,rod,ring,tube}=local;
  const z=t=>[0,0,t*len];
  const band=(m,t1,t2,R,c)=>tube(m,z((t1+t2)*.5),R,R,(t2-t1)*len,null,c);
  const lo=leg?.09:.13,hi=lower?.814:.87;
  // A recessed fabric core closes tapered returns at the end of every wrap.
  rod('fabric',z(.05),z(.96),r*.88,shade*.56);
  band('fabric',lo,hi,r,shade);
  for(const t of [lo,hi])ring('fabric',z(t),r*.91,r*.115,null,shade*.83);
  for(let i=0;i<8;i++){
    const t=lo+.04+(hi-lo-.08)*i/7;
    const alpha=i*.82;
    const fold=local.local(z(t),[.125*Math.sin(alpha),.105*Math.cos(alpha*1.3),0]);
    fold.ring('fabric',[0,0,0],r*.963,r*(.083+.028*f.b.rand()),null,shade*(.71+.32*f.b.rand()));
  }
  for(let i=0;i<4;i++){
    const t=i<2?.215+.087*i:.666+.087*(i-2);
    const a0=1.87*i+.13,pts=[];
    for(let k=-5;k<=5;k++){
      const a=a0+k*.18;
      pts.push([Math.cos(a)*r*.995,Math.sin(a)*r*.995,len*(t+.027*Math.cos(k*.52)+k*.003)]);
    }
    local.line('fabric',pts,.0037,10,shade*.69);
  }
  const seal=lower?.83:.75;
  for(let i=0;i<4;i++)ring('black',z(seal+i*.034),r*.903,r*.085,null,.86);
  if(lower){
    band('slate',.786,.922,r*1.036);
    band('steel',.795,.835,r*1.065,.71);
    band('copper',.853,.894,r*1.071,.74);
    ring('iron',z(.918),r*.95,.007);
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      local.plate('iron',[r*1.065*Math.cos(a),r*1.065*Math.sin(a),len*.86],[.006,.009,.022],[0,0,a],.77);
    }
  } else {
    band('fabric',.476,.646,r*1.072,.105);
    band('red',.501,.585,r*1.086,.69);
    band('bone',.599,.617,r*1.086,.64);
    for(const t of [.482,.64])ring('fabric',z(t),r*1.044,r*.046,null,.164);
    for(let i=0;i<4;i++){
      const a=i*pi/2;
      local.plate('slate',[r*1.08*Math.cos(a),r*1.08*Math.sin(a),len*.56],[.01,.021,len*.135],[0,0,a]);
    }
  }
  ball('fabric',z(.97),[r*1.75,r*1.75,r*1.68],null,shade*.51);
}

function glove(g,closed){
  const {rod,ball,plate,line}=g;
  // Separated fingertips bend over the probe grip or curl in toward the chest.
  const hand=closed?1:-1;
  ball('fabric',[0,.038,.004],[.122,.14,.077],null,.48);
  ball('fabric',[0,.044,.019],[.109,.119,.056],null,.72);
  for(let i=0;i<4;i++){
    const x=(1.5-i)*.026*hand,stagger=[0,.008,.003,-.009][i];
    const knuckle=[x,.075+stagger,.018];
    const mid=[x*1.11,.111+stagger,closed?.019:.013];
    const tip=[x*1.18,.135+stagger,closed?-.004:-.005];
    const nail=[x*1.16,.132+stagger,closed?-.033:-.03];
    const r=i===3?.0113:.0123;
    rod('fabric',knuckle,mid,r,.61);
    rod('fabric',mid,tip,r,.71);
    rod('black',tip,nail,r*.96,.81);
    ball('fabric',knuckle,[.026,.036,.032],null,.43);
    ball('fabric',mid,[.024,.025,.025],null,.46);
    ball('slate',tip,[.024,.024,.026],null,.71);
    ball('black',nail,[.021,.024,.023]);
    const padY=.062+stagger*.72;
    const padZ=.041-.006*Math.abs(i-1.5);
    plate('fabric',[x*.91,padY,padZ],[.018,.03,.009],[-.25,.11*(i-1.5),-.06*(i-1.5)],.33);
    plate('fabric',[x*.91,padY+.002,padZ+.004],[.012,.017,.005],[-.25,.11*(i-1.5),-.06*(i-1.5)],.19);
    line('fabric',[[x*.5,.011,.033],[x*.78,.032,.046-.006*Math.abs(i-1.5)],[x*.9,padY,padZ]],.0024,4,.34);
    rod('fabric',[x-.009,.085+stagger,.031],[x+.009,.085+stagger,.031],.002,.24);
    for(let j=0;j<2;j++) {
      const y=.103+j*.009+stagger;
      rod('fabric',[x*1.1-.009,y,.027],[x*1.1+.009,y,.027],.002, .18);
    }
  }
  const joint=[hand*.067,.044,closed?-.018:.006],p=[hand*.075,.080,closed?-.038:.003];
  rod('fabric',[hand*.036,.016,0],joint,.017,.62);
  ball('fabric',joint,[.032,.035,.034],null,.4);
  rod('fabric',joint,p,.015,.55);
  rod('black',p,[hand*(closed?.044:.069),.096,closed?-.039:-.008],.014);
  line('fabric',[[-.047,.024,.024],[-.026,.011,.036],[.024,.011,.036],[.047,.024,.024]],.0034,9,.17);
  if(closed){
    rod('black',[-.089,.094,-.014],[.119,.094,-.014],.021);
    rod('steel',[-.087,.094,-.014],[-.072,.094,-.014],.025);
    const head=g.local([.123,.094,-.014],[0,pi/2,0]);
    head.plate('iron',[0,0,0],[.063,.061,.079]);
    head.plate('red',[-.032,0,0],[.008,.027,.039]);
    for(const s of sides)head.rod('steel',[-.037,s*.02,.02],[-.031,s*.02,.02],.003);
    head.rod('black',[0,0,.037],[0,0,.089],.019);
    for(let k=0;k<6;k++)head.ring('copper',[0,0,.04+k*.007],.018,.002);
    head.rod('lamp',[0,0,.089],[0,0,.097],.01,.58);
  }
}

function lifeSupport(f,shell){
  const {plate,box,ball,rod,ring,line}=f;
  ball('fabric',[0,.016,0],[.419,.315,.29],null,.45);
  ball('fabric',[0,.242,0],[.471,.551,.34],null,.71);
  ball('fabric',[0,.384,.004],[.491,.232,.337],null,.77);
  plate('slate',[0,.289,-.204],[.402,.564,.205]);
  plate('armor',[0,.317,-.307],[.368,.436,.066]);
  plate('copper',[0,.053,-.24],[.346,.098,.158]);
  plate('fabric',[0,.056,.021],[.439,.078,.309],null,.067);
  for(const s of sides){
    const x=s*.197;
    rod('bronze',[x,.103,-.22],[x,.477,-.22],.058);
    rod('iron',[x,.156,-.22],[x,.233,-.22],.064);
    const web=[[.14,.083,.18],[.157,.197,.167],[.16,.31,.16],[.162,.426,.145],[.186,.465,.086],[.19,.48,.008],[.163,.471,-.11]];
    strap(f,web.map(([a,y,z])=>[s*a,y,z]),.052,.080);
    clasp(f.local([s*.161,.389,.153],[-.14,s*.08,0]),s,.137);
    const buckle=f.local([s*.134,.079,.17],[0,s*.16,0]);
    buckle.plate('slate',[0,0,0],[.089,.106,.049]);
    buckle.plate('steel',[0,.025,.024],[.072,.033,.012],null,.51);
    buckle.plate('bronze',[0,-.016,.024],[.069,.024,.012]);
    buckle.plate('red',[0,-.014,.031],[.028,.016,.004]);
    const port=f.local([s*.096,.176,.166],[.07,s*.29,0]);
    port.plate('fabric',[0,0,.002],[.076,.073,.029],null,.14);
    port.rod('black',[0,0,.012],[0,0,.028],.032);
    port.ring('copper',[0,0,.027],.028,.004);
    port.rod('steel',[0,0,.024],[0,0,.04],.024,.71);
    const hose=[[s*.107,.173,.2],[s*.118,.163,.222],[s*.193,.123,.219],[s*.247,.055,.153],[s*.267,.081,-.117],[s*.198,.232,-.219]];
    line('black',hose,.017,28);
    const curve=new THREE.CatmullRomCurve3(hose.map(p=>new V(...p)));
    for(let k=0;k<34;k++){
      const t=(k+1)/35;
      rod(k%8===0?'bronze':'iron',curve.getPointAt(t-.004).toArray(),curve.getPointAt(t+.004).toArray(),.019,.72);
    }
  }
  clasp(f.local([0,.059,.18],[0,0,pi/2]),1,.15);
  line('iron',[[-.13,.142,.156],[-.063,.159,.19],[.057,.153,.189],[.132,.145,.15]],.008);
  const pack=f.local([0,.292,.179],[-.04,0,.02]);
  pack.plate('iron',[0,0,-.004],[.255,.163,.071]);
  pack.plate(shell,[0,0,.03],[.246,.152,.022],null,.64);
  pack.plate('slate',[0,0,.044],[.221,.127,.011]);
  for(const s of sides)for(const k of sides){
    const x=s*.112,y=k*.062;
    pack.rod('steel',[x,y,.039],[x,y,.047],.006);
    pack.box('black',[x,y,.048],[.007,.0018,.002],[0,0,.5*k]);
  }
  // Air supply wheel, status jewels and two recessed rows of switches.
  const wheel=pack.local([-.057,.011,.048]);
  wheel.rod('black',[0,0,0],[0,0,.018],.047);
  wheel.ring('bronze',[0,0,.017],.04,.005);
  wheel.rod('steel',[0,0,.016],[0,0,.024],.028,.62);
  wheel.plate('red',[0,0,.024],[.012,.061,.015],[0,0,-.41]);
  for(let i=0;i<15;i++){
    const a=i*pi/8;
    wheel.rod('steel',[.033*Math.cos(a),.033*Math.sin(a),.017],[.033*Math.cos(a),.033*Math.sin(a),.022],.002);
  }
  pack.plate('black',[.043,.024,.051],[.096,.056,.012]);
  for(let i=0;i<6;i++){
    const x=.008+i*.014;
    pack.rod('iron',[x,-.022,.045],[x,-.022,.059],.006);
    pack.rod('steel',[x,-.022,.057],[x,-.023+(i%3-1)*.006,.073],.0027);
    pack.box(i<3?'amber':'oxide',[x,.024,.058],[.006,.025-i*.002,.003],null,.53);
  }
  for(let i=0;i<20;i++)pack.box('black',[-.092+i*.0095,-.048,.05],[.006,.013,.005]);
  for(const t of [.444,.463,.477,.489,.504,.512]) {
    const m=t===.504?'bronze':t<.47?'iron':'black';
    ring(m,[0,t,0],.162,t<.5?.014:.009,ringsUp);
  }
  rod('slate',[0,.43,0],[0,.54,0],.159);
  for(let i=0;i<24;i++){
    const a=i*pi/12;
    plate(i%4===0?'copper':'steel',[.174*Math.sin(a),.479,.174*Math.cos(a)],[.018,.028,.011],[0,a,0],.68);
  }
}

function worker(f,pilot){
  const {b,plate,ball,rod,line}=f;
  const shell=pilot!==b.sister?'bone':'copper';
  b.level=2;
  lifeSupport(f,shell);
  helmet(f.local([0,.686,.018],[.095,pilot?-.35:.29,-.12]),shell);
  for(const s of sides) {
    const hip=[s*.111,-.015,0];
    const knee=[s*(s<0?.214:.166),-.382,s<0?.195:.058];
    const ankle=[s*.202,-.75,s<0?.025:-.152];
    sleeve(f,hip,knee,.102,false,true,.48);
    sleeve(f,knee,ankle,.088,true,true,.36);
    ball('fabric',knee,[.195,.184,.192],null,.27);
    const pad=f.local(knee,[.1,0,s*.16]);
    pad.ball('iron',[0,0,.086],[.143,.141,.077]);
    pad.plate(shell,[0,.005,.105],[.126,.106,.04],null,.57);
    for(let i=-1;i<=1;i++)pad.plate('slate',[0,.022*i,.125],[.079,.008,.008],null,.57);
    const boot=f.local(ankle,[.18,.19*s,0]);
    boot.ball('fabric',[0,-.023,.034],[.176,.164,.286],null,.38);
    boot.plate('iron',[0,-.059,.044],[.176,.098,.283],null,.68);
    for(let j=0;j<5;j++){
      const z=.032+j*.019;
      boot.rod(j%2?'black':'fabric',[-.057,.041-j*.006,z],[.057,.041-j*.006,z],.007,.46);
    }
    for(const k of sides){
      boot.plate('bronze',[k*.079,-.014,.016],[.012,.029,.144],null,.68);
      boot.rod('steel',[k*.076,-.017,.062],[k*.089,-.017,.062],.009);
      boot.rod('black',[k*.076,-.017,-.037],[k*.088,-.017,-.037],.008);
    }
    boot.plate('slate',[0,-.11,.045],[.187,.044,.294]);
    boot.plate('steel',[0,-.05,.149],[.166,.091,.096],null,.58);
    for(let j=0;j<6;j++)boot.box('black',[0,-.136,-.061+.041*j],[.164,.021,.02]);
    const shoulder=[s*.246,.375,.001];
    const elbow=s<0?[-.393,.241,.216]:[.377,.11,.094];
    const wrist=s<0?[-.438,.449,.344]:[.254,.188,.315];
    sleeve(f,shoulder,elbow,.082,false,false,.76);
    sleeve(f,elbow,wrist,.071,true,false,.69);
    ball('fabric',shoulder,[.198,.213,.212],null,.82);
    ball('fabric',elbow,[.15,.164,.154],null,.31);
    // Embroidered shoulder flashes with curved, broken trim.
    for(let j=0;j<3;j++){
      const y=j*.018+.007;
      const points=[];
      for(let i=-6;i<=6;i++){
        const a=i*.153+.36;
        points.push([s*(.246+.1*Math.sin(a)*Math.sqrt(1-y*y/.0113)),.375+y,.002+.106*Math.cos(a)*Math.sqrt(1-y*y/.0113)]);
      }
      line(j===2?'fabric':'red',points,.0075,12,j===2?.17:.93);
    }
    const lock=f.local(wrist,s<0?[.14,-.04,.16]:[.055,-.05,.92]);
    glove(lock,s<0);
  }
  line('black',[[-.54,.53,.34],[-.546,.411,.26],[-.436,.211,.175],[-.239,.101,.132]],.0065,20);
  rod('steel',[-.546,.525,.339],[-.538,.53,.34],.013);
}

function drone(f) {
  const {plate,box,ball,rod,line,ring}=f;
  f.b.level=2;
  plate('slate',[0,0,0],[.675,.432,.835]);
  plate('bronze',[0,.18,-.036],[.71,.154,.709]);
  plate('iron',[0,.23,-.031],[.58,.097,.536]);
  plate('red',[0,.28,.083],[.486,.019,.079]);
  ball('armor',[0,0,.391],[.477,.456,.49]);
  rod('slate',[0,0,.52],[0,0,.648],.184);
  ring('copper',[0,0,.639],.168,.017);
  ball('glass',[0,0,.629],[.295,.289,.141]);
  for(const s of sides) {
    plate('bone',[s*.299,-.006,.257],[.144,.39,.294],null,.63);
    box('lamp',[s*.295,.039,.41],[.041,.114,.025],null,.61);
    ball('foil',[s*.385,.043,-.143],[.304,.283,.424]);
    rod('slate',[s*.392,-.106,-.143],[s*.392,.189,-.143],.099);
    const a=[s*.28,-.122,.152],elbow=[s*.57,-.46,.32],hand=[s*.334,-.589,.654];
    rod('armor',a,elbow,.061);
    rod('iron',elbow,hand,.044);
    line('copper',[a,[s*.567,-.317,.162],[s*.63,-.526,.337],hand],.018);
    for(const k of [a,elbow,hand])ball('bronze',k,[.146,.154,.15]);
    for(const t of sides){
      const knuckle=[s*.331+t*.093,-.617,.778];
      rod('steel',hand,knuckle,.023);
      rod('iron',knuckle,[s*.331+t*.039,-.659,.845],.019);
    }
    rod('iron',[s*.308,.073,-.118],[s*.325,.449,-.216],.016);
    ball('crimson',[s*.325,.449,-.216],[.043,.051,.043]);
  }
}

export function build(b){
  const c=Math.cos(.659),s=Math.sin(.659);
  const d=frame(b,new V(99+16.25*s,76.5+16.25*c,0),rotation([0,0,-.659]));
  deck(d);
  manifold(d);
  hatch(d,-2.5,280.45);
  hatch(d,-2.5,298);
  serviceRack(d.local([-2.63,0,287.4]));
  serviceRack(d.local([6.21,0,289.2],[0,pi,0]));
  const pilot=d.local([b.sister?-7.774:-7.315,.88,b.sister?278.265:278.302],[-1.35,.47,b.sister?.21:-.11]);
  worker(pilot,true);
  const guest=d.local([.2,1.23,285],[-.26,-2.23,.13]);
  worker(guest,false);
  drone(d.local(b.sister?[-2.2,2.14,286.9]:[-1.85,1.91,284.31],[.08,1.23,-.14]));
  const hook=pilot.point([-.2,.123,-.23]);
  const anchor=guest.point([.204,.134,-.246]);
  // Umbilicals take a slack curve in microgravity, then disappear into a reel.
  for(const [end,x,z] of [[hook,-9.93,276.95],[anchor,2.15,285.85]]){
    const x1=x===2.15?.9:-8.69;
    const nodes=[end,d.point([x1,.76,z+.98]),d.point([x1,.64,z-.11]),d.point([x,.57,z])];
    const curve=new THREE.CatmullRomCurve3(nodes.map(p=>new V(...p))).getPoints(24);
    for(let i=0;i<24;i++){
      b.rod('fabric',curve[i].toArray(),curve[i+1].toArray(),.015,i%6===0?.61:0x9a6038);
      b.rod('iron',curve[i].toArray(),curve[i].clone().lerp(curve[i+1],.1).toArray(),.016,.56);
      if(i%3===0) b.rod('copper',curve[i].clone().lerp(curve[i+1],.12).toArray(),curve[i].clone().lerp(curve[i+1],.21).toArray(),.016,.68);
    }
    d.rod('steel',[x,.57,z-.102],[x,.57,z+.102],.128);
    d.rod('copper',[x,.57,z-.078],[x,.57,z+.078],.134);
  }
  b.level=0;
}
