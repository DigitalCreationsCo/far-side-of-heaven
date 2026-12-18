import {METAL,WALL,ROOF,TURF,NEON,silver,SOFFIT,white,ink,tar,chalk} from './geometry.js';
import {shopfront,parapet,plantRoom} from './details.js';

function stalls(f,w,z,y,sign,skip=0,spacing=2.86){
  const n=Math.floor(w/spacing),len=spacing*n;
  for(let i=0;i<n;i++){
    const x=(i+.5)*spacing-len/2;
    if(Math.abs(x)<skip)continue;
    if(f.mid){
      f.deck(x-spacing/2,y+.019,z,.094,5.37,0xdbd8c8,ROOF);
      if(f.near)f.box(x,y+.018,z-sign*1.92,1.69,.132,.219,0xbcb9ad,WALL,31);
    }
    if(i%2===0)f.park(x,y+.04,z,'lot',sign===1?0:Math.PI);
  }
  if(f.mid)f.deck(len/2,y+.019,z,.094,5.37,0xdbd8c8,ROOF);
}
export function parking(p,f){
  const {width,pavedDepth:depth,front,d}=p;
  const a=f.at(0,0,front+d/2-depth/2);
  const verge=p.depth-depth;
  if(verge>.05)a.deck(0,.021,-p.depth/2,width-.1,verge,0x83915a,TURF);
  a.deck(0,.014,0,width-.5,depth-.4,0x43464a,ROOF);
  const n=Math.max(1,Math.floor((depth-3)/16.76));
  for(let j=0;j<n;j++){
    const z=(j+.5-n*.5)*16.76;
    for(const s of [-1,1])stalls(a,width-2.2,z-s*5.81,.017,s,3.85);
    if(f.mid){
      a.deck(0,.027,z,.17,2.9,0xd6c185,ROOF);
      for(const s of [-1,1]){
        const b=a.at(s*.293,0,z-1,Math.PI/4*s);
        b.deck(0,.028,0,.173,.91,0xd6c185,ROOF);
      }
    }
  }
  for(const s of [-1,1]){
    const x=s*(width*.5-1.14);
    a.box(x,0,0,1.24,.19,depth-.8,0xbab7aa,WALL,31);
    a.rect(x,0,0,1.24,.21,depth-.8,'curb');
    for(let z=-depth*.45;z<depth*.5;z+=18)a.plant(x,.183,z,'street_palm');
    a.rod([x,.18,2],[x,7.6,2],.091,tar);
    a.box(x,7.54,2,1.66,.15,.46,ink,METAL);
    a.box(x,7.51,2,1.48,.042,.39,white,NEON);
    a.lamp(x,7.42,2,0xffdfa7,93,16);
  }
  if(f.plan)p.actual=.19;
}
export function garage(p,f){
  const {w,d,h}=p,step=3.28,n=Math.max(3,Math.floor(h/step)),run=Math.min(d-19,24);
  const lane=7.25,wing=(w-lane)*.5,edge=(d-run)*.5;
  f.deck(0,.014,0,w,d,0x656568,ROOF);
  function slab(x,y,z,W,D){
    f.box(x,y-.32,z,W,.32,D,0xaaa69c);
    f.surface(x,y,z,W,D,'garage');
  }
  for(let floor=0;floor<=n;floor++){
    const y=floor*step+.025;
    for(const s of [-1,1]){
      if(floor){
        slab(s*(lane+wing)*.5,y,0,wing,d);
        slab(0,y,s*(run+edge)*.5,lane,edge);
      }
      const x=s*(w/2-.48);
      if(floor<n){
        for(let j=0,bays=Math.floor(d/8.22);j<=bays;j++){
          const z=(j/bays-.5)*(d-1.04);
          f.box(x,y,z,.72,step,.72,chalk,WALL,15);
          f.rect(x,y,z,.72,step,.72,'column');
        }
        if(w>30){
          f.box(s*(lane/2+.41),y,0,.79,step,run-.31,chalk,WALL,15);
          f.rect(s*(lane/2+.41),y,0,.79,step,run-.31);
        }
      }
      f.box(x,y,0,.34,.97,d,0xc8c6c0,WALL,31);
      f.rect(x,y,0,.34,.97,d,'barrier');
      const z=s*(d/2-.21);
      if(floor||s===-1){
        f.box(0,y,z,w,.94,.36,0xc8c6c0,WALL,31);f.rect(0,y,z,w,.94,.36,'barrier');
      }else for(const q of [-1,1]){
        f.box(q*(lane+wing)/2,y,z,wing,.94,.36,0xc8c6c0,WALL,31);
        f.rect(q*(lane+wing)/2,y,z,wing,.94,.36,'barrier');
      }
      if(f.mid){
        f.box(x+s*.22,y+.72,0,.16,.18,d,0x5c7a79,METAL,15);
        if(floor||s===-1)f.box(0,y+.84,z+s*.22,w,.117,.103,0xb5a47e,METAL,15);
        else for(const q of [-1,1])f.box(q*(lane+wing)/2,y+.84,z+.22,wing,.117,.103,0xb5a47e,METAL,15);
      }
      const side=f.at(s*(w*.5-3.96),0,0,-s*Math.PI/2);
      stalls(side,d-14,0,y,1);
      if(floor<n&&f.mid)for(let j=0,bays=Math.ceil(w/9.3);j<=bays;j++){
        const X=(j/bays-.5)*(w-.79);
        if(Math.abs(X)<lane/2+.3)continue;
        f.box(X,y,z-s*.17,.61,step,.59,white,WALL,15);
      }
    }
    if(floor<n){
      const a=run/2,t=y+step,b=lane/2;
      f.quad([-b,y,a],[b,y,a],[b,t,-a],[-b,t,-a],0x928f89,WALL,lane,run);
      f.quad([-b,t-.27,-a],[b,t-.27,-a],[b,y-.27,a],[-b,y-.27,a],0x88847f,WALL,lane,run);
      f.surface(0,y,0,lane,run,'ramp',step);
      for(const s of [-1,1]){
        f.rod([b*s,y+.52,a],[b*s,t+.52,-a],.094,0xda984c);
        if(f.mid)f.box(s*w*.24,t-.41,0,1.58,.093,.216,0xfde1b1,SOFFIT);
        f.lamp(s*w*.24,t-.74,0,0xffeacf,42,11);
      }
    }
  }
  const face=f.at(0,0,d*.5);
  face.box(0,2.59,.19,lane,.65,.47,0x25454d,METAL);
  face.sign('PARK',0,2.63,.445,3.15,.59,white);
  for(const s of [-1,1]){
    face.box(s*(lane*.5+.36),0,.05,.71,n*step+1.22,1,white);
    face.rect(s*(lane*.5+.36),0,.05,.71,n*step+1.22,1,'column');
    face.rod([s*3.26,0,.84],[s*3.26,.95,.84],.098,0xe9ac4e);
  }
  const span=d-14,panels=Math.floor(span/1.34),y=n*step+.025;
  for(const side of [-1,1]){
    // Cantilever PV racks from parapet posts so every rooftop bay stays free.
    const roof=f.at(side*(w*.5-.48),y,0,-side*Math.PI/2);
    for(let i=0;i<=panels;i+=4){
      const x=(i-panels/2)*1.34;
      roof.box(x,.86,0,.221,2.48,.21,white,METAL);
      roof.rod([x,2.11,0],[x,3.71,4.97],.121,white,METAL,4);
      roof.rod([x,3.28,0],[x,3.81,5.81],.133,silver,METAL,4);
    }
    if(!f.mid){
      roof.quad([-span*.5,3.36,0],[span*.5,3.36,0],[span*.5,3.89,5.81],[-span*.5,3.89,5.81],0x2b4358,METAL);
      roof.quad([span*.5,3.36,0],[-span*.5,3.36,0],[-span*.5,3.89,5.81],[span*.5,3.89,5.81],0x2b4358,METAL);
    }else{
      for(let i=0;i<panels;i++)for(let j=0;j<3;j++){
        const x=(i-panels/2)*1.34,z=j*1.94,h=3.36+z*.0912;
        const A=[x,h,z],B=[x+1.29,h,z],C=[x+1.29,h+.172,z+1.89],D=[x,h+.172,z+1.89];
        roof.quad(D,C,B,A,i%5===1?0x264057:0x344a61,METAL);
        roof.quad(A,B,C,D,0x898e92,METAL);
      }
      for(let j=0;j<4;j++)roof.box(0,3.307+j*.177,j*1.94,panels*1.34,.081,.13,silver,METAL);
    }
  }
  if(f.plan)p.actual=n*step+3.92;
}
export function station(p,f){
  const {width,depth,front,d}=p;
  const a=f.at(0,0,front+d/2-depth/2);
  const w=Math.min(width-9,34),store=a.at(0,0,-depth*.294);
  a.deck(0,.015,0,width-.41,depth-.34,0x888780,ROOF);
  store.box(0,.016,0,w,5.6,15,0xdecfb7,WALL,31);
  store.rect(0,0,0,w,5.6,15);
  store.surface(0,5.616,0,w,15);parapet(store,w,15,5.62);plantRoom(store,w,15,5.62,p.r);
  const shop=store.at(0,0,7.5);
  shopfront(shop,w-1.3,3.24);
  shop.box(0,3.29,.32,w+.31,1.24,1.49,0x146866,METAL);
  shop.sign('WAVEWAY',0,3.38,1.09,6.31,1,white);
  shop.lamp(0,3,1.2,0xffdfa7,38,9);
  const fore=a.at(0,0,depth*.176),W=Math.min(43,width-6),D=16.8;
  fore.box(0,5.31,0,W,1.08,D,0x1e7674,METAL);
  fore.box(0,5.27,0,W+.12,.19,D+.12,0xebaa4d,METAL);
  fore.box(0,6.3,0,W+.2,.16,D+.18,white,METAL);
  fore.sign('WAVEWAY',0,5.47,D/2+.023,6.42,.91);
  const count=Math.floor(W/8.4);
  for(let j=0;j<count;j++){
    const x=((j+.5)/count-.5)*W;
    fore.box(x,.015,0,1.41,.164,10.33,0xc0bbae);
    fore.box(x,.151,0,.66,5.23,.67,white);
    fore.rect(x,0,0,1.41,1.52,10.33,'pump');
    for(const s of [-1,1]){
      const q=fore.at(x,.18,s*3,s<0?Math.PI:0);
      q.box(0,0,0,1.17,1.54,.68,white,METAL);
      q.box(0,0,0,1.24,.62,.73,0x246964,METAL);
      q.box(0,1.54,0,1.35,.35,.79,0xe8a64a,METAL);
      if(f.near){
        q.wall(0,.78,.357,.64,.64,ink,METAL);
        q.sign('4.39',0,1.08,.381,.51,.24,white);
        for(const side of [-1,1]){
          q.rod([side*.6,1.34,0],[side*.86,.4,0],.044,ink);
          q.rod([side*.86,.4,0],[side*.65,.86,.17],.044,ink);
          q.rod([side*.61,0,1.31],[side*.61,.81,1.31],.071,0xe5a64b);
        }
      }
      fore.box(x,5.19,s*4.4,1.91,.09,.56,0xe5ecde,SOFFIT);
      fore.lamp(x,4.97,s*4.4,0xffefcd,87,12);
    }
  }
  const pole=a.at(width*.395,0,depth*.438);
  pole.box(0,0,0,.41,7,.47,white);pole.rect(0,0,0,.41,7,.47,'pole');
  pole.box(0,4.49,0,4.07,3.65,.46,0x154949,METAL);
  pole.sign('WAVEWAY',0,7.12,.25,3.95,.84,white);
  pole.sign('4.39',0,4.78,.25,3.62,1.92,0xffb245);
  if(f.plan)p.actual=6.4;
}
