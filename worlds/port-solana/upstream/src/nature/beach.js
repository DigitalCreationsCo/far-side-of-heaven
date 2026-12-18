import * as T from 'three';
import { flotsam,weedCluster } from './wrack.js';
import { beachPaths } from './traces.js';
import { dunes,sandHeight } from './strand.js';
import { V,dir,TAU,Form,C,atlas,stroke } from './mesh.js';
import { surface } from './grove.js';

const white=0xe8e0cf,steel=0xb7c1bf,wood=0xbaa282,coral=0xf5573b,teal=0x309589;
const canvasColors=[0xda5541,0x209ead,0xeeb149,0x487590,0xd77968];
const side=[-1,1];
export function coastPrint(game) {
  const r=game.rng('beach:weathering');
  return atlas(4,(c,t)=>{
    if(t===3){
      for(let i=0;i<25;i++){
        stroke(c,'#d5d8cc',2,0,i*22,512,i*22);
        stroke(c,'#d5d8cc',2,i*22,0,i*22,512);
      }
      c.fillStyle='#fdf0ca';c.fillRect(0,0,512,17);c.fillRect(0,495,512,17);return;
    }
    if(t===7) {
      for(let i=0;i<175;i++) {
        const x=r()*512,y=r()*162+172;
        stroke(c,i%2?'#90734c':'#585531',1+r()*8,x,y,x+32*r(),y+51*r(),x+15*r(),y+22*r());
        if(i%3===0) {c.fillStyle='#69552f';c.beginPath();c.ellipse(x,y,8,16,r()*5,0,TAU);c.fill();}
      }
      return;
    }
    c.fillStyle=t===1?'#ddc5a3':t===2?'#f2ecde':'#f3eee5';c.fillRect(0,0,512,512);
    if(t===1) {
      for(let i=0;i<22;i++){
        const y=i*512/22;
        c.fillStyle=r()>.5?'#58432628':'#fffdeb2c';c.fillRect(0,y,512,23);
        stroke(c,'#695743',1.65,0,y,512,y);
        stroke(c,'#fae5bd',1.4,0,y+2,512,y+2);
        for(let j=0;j<58;j++){
          const yy=y+23*r(),x=r()*510;
          stroke(c,'#583d211c',.43+r()*1.2,x,yy,x+64*r(),yy+1);
        }
        for(const x of [14,494]) {
          c.fillStyle='#59462d';c.beginPath();c.arc(x,y+13,1.65,0,TAU);c.fill();
        }
      }
    }else if(t===2) {
      for(let j=0;j<512;j+=42) {
        c.fillStyle='#5e685f';c.fillRect(j,0,14,512);c.fillRect(j+17,0,4,512);
      }
    }else if(t===4||t===5) {
      c.fillStyle=t===4?'#cf4736':'#1b6979';c.fillRect(0,0,512,512);
      c.fillStyle='#ffefd9';c.textAlign='center';
      c.font='bold 60px Arial';c.fillText('PORT SOLANA',256,95);
      c.font='bold 268px Arial';c.fillText(t===4?'07':'12',256,346);
      c.font='bold 58px Arial';c.fillText('OCEAN RESCUE',256,429);
      c.strokeStyle='#fdf3e8';c.lineWidth=9;c.strokeRect(20,20,472,472);
    }else if(t===6){
      c.fillStyle='#106b77';c.fillRect(18,18,476,476);
      c.fillStyle='#ffefd4';c.textAlign='center';c.font='bold 64px Arial';
      c.fillText('STARLING',256,108);c.fillText('BEACH',256,177);
      c.fillStyle='#f5b452';c.beginPath();c.arc(256,287,81,Math.PI,TAU);c.fill();
      for(let i=0;i<3;i++)stroke(c,'#ffffec',10,89,294+i*19,238,271+i*19,423,294+i*19);
      c.fillStyle='#f5f0e1';c.font='bold 37px Arial';c.fillText('KEEP DUNES WILD',256,422);
    }else if(t===9){
      c.fillStyle='#1e3e4b';c.fillRect(0,0,512,512);
      for(let i=0;i<512;i+=43)stroke(c,'#3e5966',2,0,i,512,i);
      for(let i=0;i<512;i+=105)stroke(c,'#758588',3,i,0,i,512);
    }else if(t===10) {
      c.fillStyle='#c93f36';c.fillRect(0,0,512,512);
      c.fillStyle='#ffefca';c.fillRect(204,64,104,384);c.fillRect(63,204,386,104);
    }else if(t===11) {
      const grad=c.createLinearGradient(0,0,0,512);
      grad.addColorStop(0,'#3d5960');grad.addColorStop(.48,'#7f999a');grad.addColorStop(.55,'#5b7277');grad.addColorStop(1,'#34515a');
      c.fillStyle=grad;c.fillRect(0,0,512,512);
      for(let j=0;j<11;j++)stroke(c,'#b9ccce27',4+16*r(),j*61,0,j*61-226,512);
    }
    for(let i=0;i<15500;i++){
      c.fillStyle=i%2?'#5c472329':'#fff8d925';c.fillRect(r()*512,r()*512,1+2*r(),1+5*r());
    }
  });
}

function parasol(k,lod) {
  const f=new Form(),col=canvasColors[k];
  const n=10,m=lod?1:4;
  f.tube(V(0,-.14,0),V(0,2.57,0),.033,.026,wood,0,lod?5:10);
  for(let j=0;j<n;j++){
    const a=j*TAU/n,b=(j+1)*TAU/n;
    const color=j%2?0xe6dfc7:col;
    function point(u,v){
      const d=v*(1.35-.083*Math.sin(u*Math.PI));
      return dir(a+(b-a)*u,d,2.5-.53*v*v+.034*Math.sin(Math.PI*u));
    }
    for(let t=0;t<m;t++) {
      const u=t/m,s=(t+1)/m;
      for(let i=0;i<m;i++) {
        const v=i/m,w=(i+1)/m;
        f.quad(point(u,v),point(s,v),point(s,w),point(u,w),color);
      }
      const p=point(u,1),q=point(s,1);
      const hem=t=>V(0,-.097-.072*Math.sin(t*Math.PI),0);
      f.quad(p,q,q.clone().add(hem(s)),p.clone().add(hem(u)),color);
    }
    if(!lod){
      f.tube(V(0,1.85,0),point(0,.69),.014,.012,wood,0,4);
      f.tube(point(0,.64),point(0,1),.014,.015,wood,0,4);
    }
  }
  if(!lod)f.ball(V(0,2.54,0),.074,.055,.074,col);
  if(k===0||k===3)f.lamp(V(0,1.872,0),.11,.19,.11,0xffc275,5);
  for(const x of side) {
    const u=x*.79,z=.6;
    f.box(V(u,.328,z+.25),.64,.07,1.38,white);
    if(!lod && k%3!==1 && x===1) {
      f.box(V(u,.442,z+.284),.42,.061,.73,k?0xe7ac52:0x65bcb2,2);
      f.box(V(u,.486,z+.11),.418,.061,.36,k?0xffda8a:0x6bc7c1);
    }
    f.box(V(u,.59,z-.72),.64,.071,.87,white,0,0,.74);
    if(!lod){
      f.box(V(u,.39,z+.24),.56,.06,1.27,k%2?0xf7dfce:0x8fb7bd,2);
      f.box(V(u,.656,z-.665),.567,.066,.807,k%2?0xf7dfce:0x8fb7bd,2,0,.74);
      f.box(V(u,.91,z-.84),.49,.11,.21,white,0,0,.74);
    }
    for(const d of side){
      if(lod) f.box(V(u,.131,z+d*.51),.57,.31,.059,white);
      else for(const s of side) {
        const base=V(u+s*.266,-.043,z+d*.547);
        f.tube(base,V(u+s*.266,.315,z+d*.37),.025,.029,white,0,5);
        if(s===1)f.tube(base,V(u-.266,-.043,z+d*.547),.025,.025,white,0,5);
      }
      if(!lod)f.box(V(u+d*.312,.391,z-.11),.049,.052,.53,wood);
    }
  }
  if(!lod) {
    f.tube(V(0,.22,0),V(0,.26,0),.287,.286,white,0,14,true);
    f.tube(V(.156,.25,.076),V(.156,.43,.076),.043,.054,k%2?teal:coral,0,9,true);
    f.tube(V(.156,.41,.076),V(.195,.517,.088),.005,.005,white,0,5);
    if(k===0||k===3) {
      f.box(V(-1.24,.158,-.16),.35,.345,.51,k===0?0x4f97a6:0xd05542);
      f.box(V(-1.24,.341,-.16),.366,.061,.526,white);
      f.box(V(-1.24,.38,-.16),.041,.046,.255,wood);
    }
  }
  return f.geometry();
}

function tower(k,lod) {
  const f=new Form(), primary=k?teal:coral,accent=k?0xffb149:0x46a9a2;
  for(const s of side)for(const t of side) {
    f.box(V(s*1.58,1,t*1.26),.24,2.62,.24,0x947854);
    f.tube(V(s*1.58,.33,t*1.26),V(s*1.58,2.02,-t*1.26),.071,.071,wood,0,5);
    f.tube(V(s*1.58,.36,t*1.26),V(-s*1.58,2.02,t*1.26),.068,.068,wood,0,5);
  }
  f.box(V(0,2.25,0),4.84,.31,3.84,white,1);
  f.box(V(0,2.15,0),4.87,.12,3.88,accent);
  f.box(V(0,2.94,-.55),3.24,1.24,2.36,primary);
  f.box(V(0,3.49,-.55),3.39,.17,2.46,white);
  f.box(V(0,4.06,-.55),3.11,1.08,2.27,0xaab8ba,11);
  for(const s of side) {
    for(const t of [-1,0,1]) {
      f.box(V(s*1.56,4.09,-.55+t*1.15),.104,1.12,.08,white);
      f.box(V(t*1.56,4.09,-.55+s*1.15),.086,1.12,.11,white);
    }
    f.box(V(s*1.5,3.04,.646),.12,1.13,.07,accent);
    f.box(V(s*1.656,3.035,-.55),.054,.87,1.26,white,k?5:4);
    f.box(V(s*2.32,3.29,0),.098,.102,3.76,white);
    f.box(V(0,3.29,s*1.84),4.69,.102,.098,white);
    for(let i=-2;i<=2;i++) {
      f.box(V(i*1.15,2.83,s*1.82),.07,.93,.075,primary);
      f.box(V(s*2.31,2.83,i*.91),.07,.93,.075,primary);
    }
    if(!lod)for(let i=0;i<3;i++) {
      f.box(V(s*2.31,2.61+i*.22,0),.024,.024,3.66,steel);
      f.box(V(0,2.61+i*.22,s*1.82),4.6,.024,.024,steel);
    }
    f.box(V(s*1.12,4.8,-.39),2.36,.24,3.52,primary,0,0,0,s*.12);
    f.box(V(s*1.15,4.95,-.39),2.38,.1,3.58,white,0,0,0,s*.12);
    f.box(V(s*1.19,5.05,-.74),1.37,.046,1.78,steel,9,0,0,s*.12);
    f.tube(V(-.6+s*.69,2.28,-1.82),V(-.6+s*.69,-.12,-5.26),.108,.108,wood,0,5);
    f.tube(V(-.6+s*.68,3.32,-1.82),V(-.6+s*.68,1.01,-5.26),.04,.04,primary,0,6);
    for(const z of [-1.86,-3.52,-5.24]) {
      const p=V(-.6+s*.68,2.25+(z+1.82)*.68,z);
      f.tube(p,p.clone().add(V(0,1.06,0)),.045,.045,white,0,5);
    }
  }
  for(let i=0;i<13;i++)f.box(V(-.6,.11+i*.184,-5.09+.26*i),1.38,.076,.3,white,1);
  f.box(V(0,2.904,1.88),1.38,1.07,.079,white,k?5:4);
  f.tube(V(1.76,2.33,1.4),V(1.76,7,1.4),.046,.033,steel);
  for(let j=0;j<10;j++){
    const a=1.77+.12*j, b=a+.12;
    const i=f.point(V(a,6.12,1.4),white,10,j/10,0,j*.1);
    f.point(V(b,6.12,1.4),white,10,(j+1)/10,0,.1+j*.1);
    f.point(V(b,6.86,1.4),white,10,(j+1)/10,1,.1+j*.1);
    f.point(V(a,6.86,1.4),white,10,j/10,1,j*.1);f.face(i,i+1,i+2,i+3);
  }
  f.lamp(V(1.76,7.04,1.4),.116,.112,.116,0xfc4821,13);
  f.lamp(V(0,4.58,1.17),1.48,.053,.079,0xffb975,7);
  if(!lod) {
    for(let i=0;i<24;i++) {
      const ring=a=>V(-1.71+.33*Math.cos(a),2.94+.33*Math.sin(a),1.918);
      f.tube(ring(TAU*i/24),ring(TAU*(i+1)/24),.069,.069,i%6<2?white:0xec5223,0,6);
    }
    f.tube(V(.9,4.94,0),V(.9,6.39,0),.017,.009,steel);
    for(let j=0;j<6;j++)f.box(V(.9,6.37-j*.057,0),.03,.03,.29,steel);
    for(let j=0;j<8;j++)f.box(V(0,2.51+j*.123,.647),2.92,.022,.025,C(primary,.58));
  }
  return f.geometry();
}

function beachFurniture(game,g,mat) {
  const add=(name,f,d,cap,shadow=true)=>g.species(name,[[f.geometry(),mat,d,shadow,cap]]);
  for(let i=0;i<5;i++)g.species('shade'+i,[[parasol(i,0),mat,55,true,86],[parasol(i,1),mat,333,false,250]]);
  for(let i=0;i<2;i++)g.species('rescue'+i,[[tower(i,0),mat,118,true,4],[tower(i,1),mat,760,false,12]]);
  const net=new Form();
  for(const s of side)net.tube(V(0,-.23,s*4.8),V(0,2.72,s*4.8),.069,.052,coral);
  for(let i=-2;i<2;i++){
    const a=i*2.4,b=a+2.4;
    net.quad(V(0,1.37,a),V(0,1.37,b),V(0,2.43,b),V(0,2.43,a),white,3);
  }
  net.ball(V(3.7,.106,-2.2),.105,.105,.105,0xfbcd6a,2,12,9);
  add('net',net,190,16);
  const post=new Form();
  for(const x of side)post.box(V(.39*x,1.03,0),.093,2.31,.085,wood);
  post.box(V(0,1.6,.068),1.08,1.12,.066,white,6);
  add('notice',post,162,14);
  const shower=new Form();
  shower.box(V(0,.035,0),1.7,.141,1.7,wood,1);
  shower.tube(V(0,0,0),V(0,2.48,0),.086,.064,steel);
  for(const x of side){
    shower.tube(V(0,2.44,0),V(x*.42,2.38,0),.032,.032,steel);
    shower.tube(V(x*.42,2.38,0),V(x*.42,2.29,0),.031,.094,steel,0,9,true);
    shower.ball(V(x*.089,1.14,0),.054,.054,.054,teal);
  }
  add('shower',shower,185,16);
  const lamp=new Form();
  lamp.tube(V(0,-.32,0),V(0,.81,0),.089,.071,0x355456,0,9);
  lamp.tube(V(0,.81,0),V(0,.93,0),.129,.102,0x1c3a42,0,9,true);
  lamp.lamp(V(0,.96,0),.144,.133,.144,0xffad58,10);
  lamp.tube(V(0,1.02,0),V(0,1.08,0),.161,.106,0x213b44,0,9,true);
  add('bollard',lamp,319,72);
  const bay=new Form();
  bay.box(V(0,-.149,0),4,.298,4,white,1);
  for(const x of side){
    bay.box(V(x*1.91,-.054,0),.18,.153,4.012,wood);
    bay.box(V(x*1.76,-.23,0),.118,.52,.118,wood);
  }
  add('walk',bay,570,360,false);
  const rail=new Form();
  for(let i=-1;i<=1;i++) {
    const z=i*1.98;
    rail.tube(V(0,-.31,z),V(0,.84,z),.091,.078,wood,0,7,true);
    rail.tube(V(0,.79,z),V(0,.88,z),.084,.086,white,0,7,true);
  }
  for(let i=0;i<8;i++){
    const p=t=>V(0,.74-.142*Math.sin(Math.PI*(t%4)/4),-1.98+t*.495);
    rail.tube(p(i),p(i+1),.021,.021,0xa09378,0,4);
  }
  add('rail',rail,185,130);
  const patch=new Form(),w=.62,d=1.05;
  patch.quad(V(-w,0,d),V(w,0,d),V(w,0,-d),V(-w,0,-d),white,7);
  g.species('sargassum',[[weedCluster(game.rng('bay:wrack')),mat,17,true,40],[patch.geometry(),mat,56,false,200]]);
}

export function deck(game,g,name,x,y,z,yaw,w=4,d=4) {
  g.add(name,x,y,z,yaw,w/4,1,d/4);
  const geometry=new T.PlaneGeometry(w,d).rotateX(-Math.PI*.5);
  const m=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z);
  game.physics.addSurfaceMesh(geometry,m,{tag:'boardwalk'});
}

export function starlingBeach(game,g,palm,paint,sea) {
  const {city,physics}=game;
  if(!city)return;
  const mat=surface(game,paint,'beach',.41);
  beachFurniture(game,g,mat);
  flotsam(game,g,mat);
  const r=game.rng('beach:starling'), ground=city.groundHeight;
  const walkX=z=>city.beachStart(z)+6;
  const dune=dunes(game,g.root);
  const sand=(x,z)=>sandHeight(city,x,z);
  const station=z=>Math.abs(z-Math.round((z-48)/128)*128-48)<5.7;
  for(let i=-369;i<=369;i++) {
    const z=i*4,x=walkX(z), y=1.989;
    const yaw=Math.atan2(walkX(z+2)-walkX(z-2),4);
    deck(game,g,'walk',x,y,z,yaw,4,4/Math.cos(yaw)+.004);
    if(!station(z)) {
      g.add('rail',x+1.89,y,z,yaw);
      physics.addBox({center:[x+1.89,y+.35,z],half:[.075,.42,2],rotY:yaw,tag:'railing'});
    }
    if(i%4===0) {
      g.add('bollard',x-1.84,y,z,yaw);
      game.render.lights.addStatic({position:[x-1.74,y+1,z],color:0xffb36d,intensity:7.6,range:7.6,nightOnly:true});
      physics.addCylinder({center:[x-1.84,y+.51,z],radius:.085,halfHeight:.56,tag:'lamp'});
    }
    if(i%3===0&&!station(z)) {
      const X=x-3.34-r()*1.42;
      palm({x:X,y:ground(X,z),z},i%2===0?1:0);
      g.add('mulch',X,ground(X,z),z,yaw,.96,1,1.49);
      if(i%6===0)game.render.lights.addStatic({position:[X+.39,ground(X,z)+.47,z+.23],color:0xffce8e,
        intensity:19,range:10,spot:{direction:[-.09,1,-.08],angle:.56,penumbra:.65},nightOnly:true});
      for(let j=0;j<4;j++)g.add(j%2?'croton':'paradise',X+r()*.92-.46,ground(X,z)+.024,z+j*.66-1.01,r()*TAU,.76+r()*.3);
    }
    if(!station(z))for(let j=0;j<20;j++) {
      const Z=z-2+r()*4, X=x+2.64+Math.pow(r(),1.34)*(11+3*Math.sin(.14*z)),Y=dune(X,Z);
      const kind=j%13===0?'grape':j%7===0?'vine':j%3?'oats':'saw';
      const s=.49+r()*.82;
      g.add(kind,X,Y-(kind==='vine'?-.047:.085),Z,r()*TAU,s,s,s,dune);
      if(!j&&i%2===0)palm({x:X,y:Y,z:Z},r()<.84?0:2);
    }
    const shore=city.shoreX(z);
    for(let j=0;j<3;j++){
      const X=shore-6.4-.42*Math.sin(z*.23)-r(),Z=z+r()*4;
      const s=.37+r()*.92;
      const yaw=r()*.64+1.24;
      // The cleaners remove the heavy wrack line along inhabited beaches.
      if(Math.abs(z)>1190||j===0&&Math.sin(z*.047)>.975)
        g.add('sargassum',X,sand(X,Z)+.004,Z,yaw,s,1,s,sand);
    }
  }
  beachPaths(game,g,sand,sea);
  for(let i=-11;i<=11;i++){
    const z=48+i*128,x=walkX(z);
    for(let j=0;j<5;j++)deck(game,g,'walk',x+4+4*j,1.969-j*.027,z,Math.PI/2,2.76,4);
    g.add('notice',x+3,1.871,z+2.96,-Math.PI/2);
    g.add('shower',x-3.18,1.798,z-2.46,0);
    if(i%2===0) {
      const X=x+45,Z=z-14,y=ground(X,Z);
      g.add('rescue'+(i%4===0?0:1),X,y,Z,Math.PI/2);
      game.render.lights.addStatic({position:[X+1.36,y+4.42,Z],color:0xffc78e,intensity:18,range:10,nightOnly:true});
      physics.addBox({center:[X,y+2.31,Z],half:[1.74,2.42,2.08],tag:'rescue'});
      physics.addBox({center:[X-3.34,y+.89,Z+.6],half:[1.84,1.16,.72],tag:'stairs'});
    }else {
      const X=x+40;
      g.add('net',X,ground(X,z),z);
      for(const s of side)physics.addCylinder({center:[X,ground(X,z)+1.35,z+s*4.8],radius:.065,halfHeight:1.4,tag:'post'});
    }
    for(let j=0;j<13;j++)for(let row=0;row<2;row++){
      const Z=z-89+j*5.92+(r()-.5)*1.63;
      if((row===0&&j%6===0)||r()<.18||Z<-1470)continue;
      const X=city.shoreX(Z)-28-row*8.9-3.26*Math.sin(Z*.041)+r()*1.44;
      const yaw=Math.PI*.5+(r()-.5)*.86;
      const k=(Math.abs(i*7+row*2+Math.floor(j/3))+(r()<.49?Math.floor(r()*5):0))%5;
      const scale=.9+r()*.16;
      g.add('shade'+k,X,sand(X,Z)-.01,Z,yaw,scale,scale,scale,sand);
      if(k===0||k===3)game.render.lights.addStatic({position:[X,ground(X,Z)+1.97*scale,Z],color:0xffb865,intensity:1.72,range:4.8,nightOnly:true});
      physics.addCylinder({center:[X,ground(X,Z)+1.04,Z],radius:.043,halfHeight:1.06,tag:'parasol'});
    }
  }
  game.debug.addShot('beachwalk',{pos:[walkX(0)+.6,3.63,-7],target:[walkX(40),3.65,40]});
  game.debug.addShot('rescue',{pos:[walkX(48)+54,3.21,26],target:[walkX(48)+45,4.36,34]});
  game.debug.addShot('dune_view',{pos:[walkX(48)+17,3.46,48],target:[1210,2.87,30]});
  return dune;
}
