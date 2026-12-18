import { botanicalCrown,fronds } from './leaflets.js';
import { Form, V, dir, TAU, C, atlas, stroke } from './mesh.js';
import { surface } from './grove.js';

const palms=[
  // trunk height, bend, radius, frond radius, count, frond stamp
  [8.6,1.85,.174,4.6,24,1], // Coconut
  [12.4,.36,.261,4.3,23,1], // Royal
  [7.1,.23,.232,2.42,34,3], // Sabal
  [15.6,.54,.213,2.82,29,3], // Washingtonia
  [8.9,.52,.145,3.19,15,4], // Foxtail
];

function feather(ctx,r,kind) {
  const fox=kind===4;
  for(const sign of [-1,1]) {
    const count=fox?85:72;
    for(let i=count;i>=0;i--) {
      const t=(i+r()*.85)/count;
      if(r()<.077 || t>.97)continue;
      const y=453-442*t;
      const len=sign*224*Math.pow(Math.sin(Math.PI*(.04+.96*t)),.61)*(fox?.45+r()*.65:.74+r()*.25);
      const tip=y-Math.min(y-5,Math.abs(len)*(.18+r()*.43));
      const x=256+len, mid=256+len*.47;
      const light=Math.floor(125+117*r()), width=1.28+r()*2.32;
      ctx.fillStyle=`rgb(${light},${light+10},${light-24})`;
      ctx.beginPath();ctx.moveTo(256,y);
      const flex=.34*tip+.66*y+Math.sin(t*32)*4.2;
      ctx.quadraticCurveTo(mid,flex-width*1.13,x,tip);
      ctx.quadraticCurveTo(mid,flex+width*.78,256,y+width);
      ctx.fill();
      stroke(ctx,'#fff7cc88',.87,256,y,mid,flex-width*.53,x,tip);
    }
  }
  ctx.fillStyle='#dac889';ctx.beginPath();ctx.moveTo(245,512);ctx.lineTo(256,5);ctx.lineTo(267,512);ctx.fill();
  stroke(ctx,'#ffffb9',2,255,512,255,30);
}

function fan(ctx,r) {
  stroke(ctx,'#ddd194',13,256,510,256,293);
  for(let i=-25;i<=25;i++){
    const a=i*.064, x=256+Math.sin(a)*218*(.8+.2*r()), y=315-Math.cos(a)*298*(.86+.14*r());
    const l=127+r()*98;
    ctx.fillStyle=`rgb(${l},${l+12},${l-20})`;
    ctx.beginPath();ctx.moveTo(256,347);ctx.lineTo(x-10*Math.cos(a),y+36);ctx.lineTo(x,y);
    ctx.lineTo(x+10*Math.cos(a),y+34);ctx.closePath();ctx.fill();
    stroke(ctx,'#faffd572',2,256,345,x,y);
  }
}
function bark(ctx,r) {
  ctx.fillStyle='#b9ad9f';ctx.fillRect(0,0,512,512);
  for(let i=0;i<13000;i++) {
    ctx.fillStyle=r()>.5?'#37281025':'#fff5dd33';
    ctx.fillRect(r()*512,r()*512,1+r()*7,r()*14);
  }
  for(let i=0;i<2200;i++) {
    const x=r()*512,y=r()*512;
    stroke(ctx,i%2?'#f6e2bc4d':'#38271530',.42+r()*1.57,x,y,x+16*r()-8,y+9,x+r()*7,y+32*r());
  }
  for(let i=-2;i<17;i++) {
    const y=i*34+20*r();
    stroke(ctx,'#44311f3b',9,-3,y,245,y-21,516,y+6);
    stroke(ctx,'#24140166',1.94,-3,y,245,y-21,516,y+6);
    stroke(ctx,'#ffeace75',2.14,-3,y+4,245,y-17,516,y+10);
  }
}
export function canopyAtlas(r,other) {
  return atlas(4,(ctx,k)=>{
    if(k===0)bark(ctx,r);
    else if(k===2) {
      ctx.fillStyle='#c2b9a5';ctx.fillRect(0,0,512,512);
      for(let j=0;j<7800;j++) {
        const x=r()*512,y=r()*572-60;
        stroke(ctx,j%2?'#4d381f3d':'#f6eace4a',1+r()*6,x,y,x+r()*12,y+32,x+.8-r()*7,y+r()*91);
      }
      for(let j=0;j<160;j++){
        const x=r()*512,y=r()*512;
        stroke(ctx,'#291c166e',.9+r()*2.7,x,y,x-11,y+26,x+8,y+65);
      }
    }
    else if(k===3)fan(ctx,r);
    else if(k<=4)feather(ctx,r,k);
    else if(k===5) {
      ctx.fillStyle='#e3e3d8';ctx.fillRect(0,0,512,512);
      for(let i=0;i<8500;i++){
        ctx.fillStyle=r()>.5?'#47301e0e':'#ffffec12';ctx.fillRect(r()*512,r()*512,1+r()*4,3+r()*23);
      }
    }else other?.(ctx,k,r);
  });
}

function trunk(f,kind,r,lod) {
  const [h,b,rad]=palms[kind];
  // At middle distances keep ring scars in the bark map and simplify the shaft.
  const n=lod===2?6:lod===1?9:13, bands=lod===2?4:Math.ceil(h/1.9);
  const curve=t=>V(b*(1-(1-t)**2),h*t,.17*Math.sin(4*t));
  for(let j=0;j<bands;j++) {
    const base=j/bands,top=(j+1)/bands;
    const shaft=j===bands-1&&(kind===1||kind===4);
    const sections=lod===2?1:lod===1?2:10;
    for(let k=0;k<=sections;k++) {
      const u=k/sections,t=base+(top-base)*u,p=curve(t);
      if(j===0&&k===0)p.y=-.2;
      const R=rad*(1.04+.68*Math.exp(-24*t)-.23*t+.095*Math.sin(t*6)
        +(shaft?.18:.0))*(lod?1:1+.042*Math.sin(t*167)-.028*Math.cos(t*36));
      const col=C(shaft?0x93a954:kind===1?0xa7a29a:kind===0?0xb69f84:0xbdad97,.62+.39*Math.min(1,t*6));
      for(let i=0;i<=n;i++) {
        const az=TAU*i/n;
        const q=f.point(dir(az,R*(1+.017*Math.sin(az*5+t*31)),.011*Math.sin(az*3+t*39)).add(p),
          col,shaft||kind===1?5:0,i/n,u);
        if(i&&k)f.face(q-n-2,q-1,q,q-n-1);
      }
    }
  }
  f.glow(0,-1);
  if(lod<2&&kind===2)for(let i=0;i<135;i+=lod?3:1) {
    const t=.22+i/180,a=i*2.4;
    f.tube(curve(t).add(dir(a,rad*.72)),curve(t+.045).add(dir(a+.31,rad*(1.2+r()*.56))),.118,.043,0x896541,0,4);
  }
  return curve(1);
}

function crown(f,kind,r,lod,O,r2) {
  const joint=botanicalCrown(f,kind,O,palms[kind],r,r2,lod);
  if(!lod) {
    f.ball(O,.36,.46,.36,0x778036,5);
    for(let j=0;j<12;j++){
      const a=2.4*j;
      const start=dir(a,.184,-.39+r()*.37).add(O);
      f.tube(start,start.clone().add(dir(a,.18+r()*.11,-.104+r()*.16)),.115,.038,0x857039,5,5);
    }
    if(kind===0)for(let i=0;i<17;i++) {
      const pos=dir(Math.floor(i/5)*2.3+r()*.96,.255+.22*r(),-.43+.38*r()).add(O);
      f.ball(pos,.107,.148,.103,r()>.5?0xbd9b43:0x919c38,5,6,4);
    }
  }
  return joint;
}

// Two elevations of the same crown, including the underside of the arch.
// Drawing just the projected rachises and pinnae preserves sky between them
// after mip reduction. A radial rosette reads as a solid ball at this scale.
function palmStamp(ctx,k,view,game) {
  const profile=palms[k],R=profile[3],fan=profile[5]===3;
  const r=game.rng('palm:stamp:'+k+':'+view);
  const fr=fronds(k,V(),profile,game.rng('solana:fronds:'+k));
  const a=view===2?0:view*Math.PI*.5;
  const x=v=>256+512*(Math.cos(a)*v.x+Math.sin(a)*v.z)/(2.24*R);
  const y=v=>view===2?256+512*v.z/(2.24*R):512*(1.12-v.y/R)/2.56;
  const ink=(p,q,col,width)=>stroke(ctx,'#'+col.getHexString(),width,x(p),y(p),x(q),y(q));
  const depth=f=>Math.sin(f.axis-a);
  fr.sort((l,r)=>depth(l)-depth(r));
  ctx.lineCap='round';
  for(const f of fr){
    const {axis,start,angle,bend,dead,length:L}=f;
    const shade=f.pigment.clone().multiplyScalar(.78+.26*depth(f));
    let p=start.clone();
    if(fan){
      const out=dir(axis,Math.cos(angle),Math.sin(angle));
      const hub=p.clone().addScaledVector(out,L*(dead?.43:.54));hub.y-=.082;
      ink(p,hub,shade,4.7);
      const span=(dead?.53:1.4);
      for(let i=0;i<28;i++) {
        const b=span*(i/13.5-1),s=L*(.36+.17*r());
        const t=hub.clone().addScaledVector(out,s*(.23+.77*Math.cos(b)))
          .add(dir(axis+1.57,.83*s*Math.sin(b),-s*((dead?.63:.09)+r()*.26)));
        const c=shade.clone().multiplyScalar(.72+.53*r());
        ink(hub,t,c,1.48+r()*1.7);ink(hub,t.lerp(hub,.49),c,3.7);
      }
      continue;
    }
    for(let i=0;i<22;i++){
      const t=(i+.5)/22,beta=angle-bend*(.68*t+.32*t*t);
      const q=p.clone().add(dir(axis,Math.cos(beta)*L/22,Math.sin(beta)*L/22));
      ink(p,q,shade,4.1-2.93*t);
      if(i>1)for(const sign of [-1,1])for(let j=0;j<3;j++){
        if(r()<(dead?.43:.12))continue;
        const len=L*(.084+.103*r())*Math.sin(t*3.12)**.51;
        const tip=p.clone().add(dir(axis+sign*1.16,len,-len*(.16+.92*r()+f.bank*sign)));
        const c=shade.clone().multiplyScalar(.68+.73*r());
        ink(p.clone().lerp(q,j/3),tip,c,1.7+r()*1.45);
      }
      p=q;
    }
  }
}

function distant(k) {
  const f=new Form(), [h,b,rad,radius]=palms[k];
  const p=V(b,h,0);
  f.tube(V(0,-.1,0),V(b*.74,h*.5,0),rad*1.25,rad,0xa79983,15,4);
  f.tube(V(b*.74,h*.5,0),p,rad,rad*.87,0x948875,15,4);
  for(let i=0;i<2;i++) {
    const x=dir(i*Math.PI/2,radius*1.12);
    const a=p.clone().sub(x),b=p.clone().add(x);
    a.y-=1.44*radius;b.y-=1.44*radius;
    f.quad(a,b,b.clone().add(V(0,radius*2.56,0)),a.clone().add(V(0,radius*2.56,0)),0xeeeeee,k+i*5,.64);
  }
  const span=radius*1.12;
  const tip=(x,z)=>p.clone().add(V(x*span,.21,z*span));
  f.quad(tip(-1,1),tip(1,1),tip(1,-1),tip(-1,-1),0xe1dfd3,10+k,.61);
  return f.geometry();
}

export function palmLibrary(game,grove,other) {
  const r=game.rng('flora:atlas');
  const leaves=canopyAtlas(r,other);
  const far=atlas(4,(ctx,k)=>{
    if(k<15)palmStamp(ctx,k%5,Math.floor(k/5),game);
    else if(k===15){ctx.fillStyle='#bcae97';ctx.fillRect(0,0,512,512);}
  },256);
  // The near leaflets sample an opaque tile. Their inexpensive shadow
  // silhouette uses cutout cards, so the depth pass needs an alpha test.
  const blades=surface(game,leaves,'palm',.27);
  blades.alphaToCoverage=false;
  const mat=surface(game,leaves,'plant',.27), imp=surface(game,far,'crown',.317);
  for(let k=0;k<palms.length;k++) {
    const mesh=lod=>{
      const form=new Form(), r=game.rng('solana:palm:'+k);
      const o=trunk(form,k,r,lod);
      const joint=crown(form,k,game.rng('solana:fronds:'+k),lod,o,game.rng('pinna:'+k));
      return lod?form.geometry():joint.finish();
    };
    grove.species('palm'+k,[[mesh(0),blades,18,true,19],[mesh(1),mat,54,true,60],[mesh(2),mat,181,false,330],[distant(k),imp,1140,false,4400]]);
  }
  return {mat,imp};
}
