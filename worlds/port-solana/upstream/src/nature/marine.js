import * as T from 'three';
import { V,Form,TAU,C } from './mesh.js';
import { surface } from './grove.js';

const white=0xe8e6dd,rail=0x9ca7ac,navy=0x213449,glass=0x3e565f,wood=0x936b48;
const sides=[-1,1];
const hullColor=[0xdedfd7,0x234562,0x5bb4ad,0xf2f2ea,0xddd6c8,0x93b7ca];

// Each section gives the waterline beam and the sheer of a station along
// the hull. Four chines run from keel to deck, rising at the bow.
function boat(k,mid) {
  const f=new Form(),type=k%3,yacht=type===0,sail=type===1;
  const W=yacht?2.09:sail?1.69:1.34,L=yacht?6.81:sail?5.49:3.98;
  const D=yacht?1.32:sail?1.08:.89;
  const tint=hullColor[k],stripe=k===1?white:k===2?0x217f88:navy;
  const n=mid?6:14;
  function station(t,s) {
    const half=W*(1-Math.pow(t,3.76)*.98-(sail?.34:.115)*Math.pow(1-t,3));
    const deck=D+.39*t**4, z=(2*t-1)*L;
    return [[.36,-.77],[.81,-.16],[.92,.14],[.946,.23],[.99,deck-.13],[1,deck-.062],[1,deck]]
      .map(([w,y])=>V(half*w*s,y,z-(deck-y)*.56*t*t));
  }
  for(let j=0;j<n;j++){
    const a=station(j/n,1),b=station((j+1)/n,1);
    const A=station(j/n,-1),B=station((j+1)/n,-1);
    for(let i=1;i<a.length;i++){
      const col=[0,0x192028,tint,stripe,tint,stripe,white][i];
      f.quad(a[i-1],a[i],b[i],b[i-1],col);
      f.quad(B[i-1],B[i],A[i],A[i-1],col);
      if(j===0)f.quad(A[i-1],A[i],a[i],a[i-1],col);
      if(j===n-1)f.quad(b[i-1],b[i],B[i],B[i-1],col);
    }
    f.quad(a[6],A[6],B[6],b[6],j<n*.45?0xc8a579:white,j<n*.45?1:0);
    if(!mid)for(const [s,e] of [[a,b],[A,B]]) {
      const h=yacht?.65:.47;
      const p=s[6].clone().add(V(0,h,0)),q=e[6].clone().add(V(0,h,0));
      if(j%2===0)f.tube(s[6],p,.021,.018,rail,0,4);
      f.tube(p,q,.019,.019,rail,0,4);
      f.tube(s[6],e[6],.028,.028,white,0,5);
      if(j>3&&j<10&&j%2===0) {
        const z=s[6].z;
        f.ball(V(s[6].x*.988,D-.39,z),.037,.133,.264,navy,0,8,4);
      }
    }
  }
  function cabin(w,d,y,h,z) {
    // Raked wheelhouse with wraparound tinted glass.
    const ring=(scale,rise,back)=>[[.79,1],[1,.71],[1,-.78],[.8,-1],[-.8,-1],[-1,-.78],[-1,.71],[-.79,1]]
      .map(([x,q])=>V(x*w*scale,y+h*rise,z+q*d*scale-back));
    const levels=[ring(1,0,0),ring(1,.33,0),ring(.83,.89,d*.12),ring(.9,1,d*.12)];
    for(let j=0;j<8;j++) {
      const q=(j+1)%8;
      for(let i=0;i<3;i++){
        const a=levels[i],b=levels[i+1];
        f.quad(a[j],a[q],b[q],b[j],i===1?glass:white,i===1?11:0);
      }
      const p=levels[3][j],b=levels[3][q];
      f.quad(p,b,V(b.x*.23,b.y+.08,z),V(p.x*.23,p.y+.08,z),white);
      if(!mid)f.tube(levels[1][j],levels[2][j],.041,.035,white,0,5);
    }
    f.box(V(0,y+h+.026,z),w*.61,.11,d*.62,white);
  }
  if(yacht) {
    cabin(1.74,3.58,D,1.77,-.33);
    cabin(1.31,1.88,D+1.81,1.1,-.63);
    f.box(V(0,D+2.12,-2.58),2.93,.21,2.13,white);
    f.box(V(0,D+.29,4.06),1.93,.18,1.59,white,2);
    f.lamp(V(0,D+3.968,-.86),.157,.088,.157,0xffc687,14);
    f.lamp(V(0,D+1.63,-3.67),2.43,.062,.16,0xffad58,6);
    f.tube(V(0,D+2.93,-.86),V(0,D+3.75,-.86),.097,.062,rail);
    f.tube(V(0,D+3.61,-.86),V(0,D+3.93,-.86),.31,.27,white,0,10,true);
    f.box(V(0,.48,-L-.37),3.43,.18,.91,white,1);
    if(!mid)for(const s of sides) {
      f.tube(V(s*.75,D+2.91,-.52),V(s*.89,D+4.49,-.62),.021,.009,white,0,4);
      f.box(V(s*.92,D+.28,-5.4),1.44,.48,.66,white);
      for(let i=0;i<5;i++)f.box(V(s*1.38,.58+.17*i,-L+.15*i),.73,.12,.21,wood);
    }
  } else if(sail) {
    cabin(1.04,1.93,D,.96,.11);
    const head=V(0,14.26,.78);
    f.lamp(head,.154,.155,.153,k===1?0xf25e49:0xffd89d,20);
    f.lamp(V(0,D+.53,-1.568),1.41,.181,.126,0xffc075,1.36);
    f.tube(V(0,D,.78),head,.092,.057,rail,0,7);
    f.tube(V(0,3.43,.77),V(0,3.43,-4.42),.074,.077,rail);
    f.tube(V(0,3.59,.72),V(0,3.59,-4.28),.216,.119,k===1?0x244865:0x475765,0,8,true);
    f.tube(head,V(0,D+.32,L-.27),.045,.083,white,0,5);
    f.tube(head,V(0,D,-L),.014,.014,rail,0,4);
    f.box(V(0,8.8,.78),2.97,.072,.116,white);
    if(!mid)for(const s of sides) {
      const b=V(s*1.46,8.8,.78);
      f.tube(head,b,.014,.014,rail,0,4);
      f.tube(b,V(s*1.58,D+.16,.61),.014,.014,rail,0,4);
      f.tube(b,V(s*1.63,D+.16,-.69),.014,.014,rail,0,4);
    }
    if(!mid){
      f.box(V(0,D+.28,-3.07),.5,.56,.43,white);
      // Wooden wheel and recessed teak cockpit.
      f.box(V(0,D+.049,-3.44),2.31,.11,2.32,0x846447,1);
      for(let j=0;j<20;j++){
        const at=a=>V(Math.cos(a)*.38,D+.68+Math.sin(a)*.38,-3.34);
        f.tube(at(j*TAU/20),at((j+1)*TAU/20),.018,.018,wood,0,4);
        if(j%4===0)f.tube(at(j*TAU/20),V(0,D+.68,-3.34),.012,.012,rail,0,4);
      }
      for(const s of sides) {
        f.box(V(s*.93,D+.21,-3.57),.43,.39,2.05,white);
        f.box(V(s*.93,D+.44,-3.57),.423,.079,2.04,0xccb49a,2);
        f.tube(V(s*.64,D+.13,-L+.09),V(s*.64,D+.56,-L+.09),.019,.019,rail);
        f.tube(V(s*.64,D+.52,-L+.09),V(-s*.64,D+.52,-L+.09),.016,.016,rail);
      }
    }
    f.box(V(0,D+1.51,-3.31),2.34,.13,1.92,k===1?navy:0x447769);
    for(const s of sides)f.tube(V(s*1.09,D,-3.55),V(s*1.09,D+1.5,-3.31),.03,.03,rail,0,4);
  } else {
    cabin(.616,.64,D,1.48,-.37);
    f.lamp(V(0,D+1.72,-1.53),1.091,.07,.099,0xbdeeff,5);
    f.box(V(0,D+1.82,-.63),1.81,.121,2.18,k===2?white:navy);
    f.box(V(0,D+.42,-1.76),1.41,.55,.69,white);
    for(const s of sides){
      f.tube(V(s*.68,D,-1.26),V(s*.77,D+1.84,-1.09),.035,.036,rail);
      f.tube(V(s*.68,D,.12),V(s*.77,D+1.84,.16),.035,.036,rail);
      f.ball(V(s*.32,.72,-L-.32),.29,.46,.43,0x253141);
      f.box(V(s*.32,.1,-L-.42),.26,.96,.29,0x334051);
    }
  }
  for(const s of sides){
    const pt=station(.63,s)[6];
    f.lamp(pt,.085,.086,.211,s>0?0xff4f37:0x5dffc9,7);
    if(!mid) {
      const a=station(.034,s)[6],b=station(.83,s)[6];
      f.tube(a,a.clone().add(V(0,.17,0)),.043,.051,rail,0,5,true);
      f.tube(b,b.clone().add(V(0,.16,0)),.046,.052,rail,0,5,true);
    }
  }
  if(!mid)for(const s of sides)for(let i=0;i<3;i++) {
    const p=station(.17+i*.145,s)[6];
    f.tube(p,V(p.x+s*.12,.5,p.z),.036,.036,wood,0,4);
    f.ball(V(p.x+s*.134,.57,p.z),.117,.31,.119,white,0,5,4);
  }
  return f.geometry();
}

function jetty() {
  const f=new Form();
  f.box(V(0,-.19,0),2.26,.38,6.2,white,1);
  for(const s of sides){
    f.tube(V(s*1.08,-1.21,-2.85),V(s*1.08,.57,-2.85),.13,.12,wood,0,7);
    f.tube(V(s*1.08,.54,-2.85),V(s*1.08,.74,-2.85),.13,.015,white,0,7,true);
    f.tube(V(s*1.08,-1.24,2.91),V(s*1.08,.16,2.91),.115,.1,wood,0,7,true);
    if(s===1)f.lamp(V(s*1.08,.48,-2.85),.201,.097,.201,0xffc67b,5.7);
    f.box(V(s*1.1,-.13,0),.093,.24,6.2,0x4b565b);
    f.box(V(s*.84,.045,.39),.074,.095,.34,rail);
  }
  return f.geometry();
}

export function moorings(game,g,paint,sea) {
  if(!game.city)return;
  // Bake static hull and quay occlusion once. The depth buffer in the
  // water pass contains terrain, so it cannot supply under-hull contacts.
  const mask=document.createElement('canvas');
  mask.width=320;mask.height=1280;
  const ctx=mask.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,320,1280);
  ctx.scale(4,4);ctx.translate(-478,256);
  function occlusion(x,z,yaw,w,d){
    if(x<478)return;
    ctx.save();ctx.translate(x,z);ctx.rotate(-yaw);
    ctx.fillStyle='#626262';ctx.shadowColor='#222';ctx.shadowBlur=8;
    ctx.fillRect(-w*.5,-d*.5,w,d);ctx.restore();
  }
  const afloat=surface(game,paint,'boat',.22);
  const dock=surface(game,paint,'jetty',.27);
  g.species('pier',[[jetty(),dock,540,true,310]]);
  for(let k=0;k<6;k++)g.species('boat'+k,[[boat(k,false),afloat,89,true,46],[boat(k,true),afloat,705,false,92]]);
  const r=game.rng('harbor');
  function pier(x,z,yaw,w=2.26,d=6.2,y=.84) {
    g.add('pier',x,y,z,yaw,w/2.26,1,d/6.2);
    occlusion(x,z,yaw,w,d);
    game.physics.addSurfaceMesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),
      new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z),{tag:'dock'});
  }
  function launch(k,x,z,yaw,s) {
    g.add('boat'+k,x,.012,z,yaw,s);
    occlusion(x,z,yaw,[4.35,3.64,2.87][k%3]*s,[11.9,9.38,7.07][k%3]*s);
    game.physics.addBox({center:[x,.64,z],half:[s*[1.99,1.63,1.21][k%3],.71,s*[6.51,5.14,3.85][k%3]],rotY:yaw,tag:'boat'});
  }
  for(let i=0;i<7;i++){
    const z=-228+i*42;
    for(let j=0;j<9;j++)pier(485.2+j*6.2,z,Math.PI/2,2.26,6.2,j? .84:1.04);
    for(let j=0;j<7;j++)for(const s of sides) {
      const x=489+j*7.52;
      if(j%2===0) {
        pier(x-3.4,z+s*6.4,0,1.19,10.55);
        if(s>0)game.render.lights.addStatic({position:[x-3.38,2.4,z+.34],color:0xffc78e,intensity:18,range:7,nightOnly:true});
      }
      if(r()<.23)continue;
      const k=Math.floor(r()*6);
      const d=[6.81,5.49,3.98][k%3],scale=.84+r()*.26;
      launch(k,x,z+s*(2.24+scale*d),(r()>.23?s:-s)>0?0:Math.PI,scale);
    }
  }
  for(const channel of game.city.water.canals) {
    // Rectangular east-west canals have a straight bank for the docks.
    // The marsh pools and meandering tributaries share the same polygon list.
    if(channel.length!==4||channel[0][1]!==channel[1][1]||
       channel[2][1]!==channel[3][1]||channel[2][1]-channel[0][1]<11)continue;
    const z=channel[0][1],west=Math.max(-1470,channel[0][0]+12);
    const east=Math.min(-900,channel[1][0]-12);
    for(let x=west;x<east;x+=53+r()*52) {
      if(game.city.surfaceAt(x,z+3)==='bridge'||game.city.surfaceAt(x+7,z+3)==='bridge')continue;
      pier(x,z+2.7,0,1.64,5.4,.78);
      launch(r()<.5?5:2,x+5.5,z+4.18,Math.PI*.5,.75+.24*r());
    }
  }
  const shade=new T.CanvasTexture(mask);shade.flipY=false;shade.colorSpace=T.NoColorSpace;
  sea.setMarinaMask(shade);
  game.debug.addShot('slip',{pos:[522,2.47,-101],target:[534,2.34,-119]});
  game.debug.addShot('marina_south',{pos:[565,5,42],target:[507,4,-7]});
}
