import { Euler, Quaternion } from 'three';

const hands=[-1,1];
const wear=(b,d=.73,w=.41)=>d+b.rand()*w;

// Unroll each vertical facet into an orthogonal frame. U runs down the hull,
// V points up, D raises the applique along the normal, even on the short cheek.
function facet(b,side,[z0,x0],[z1,x1]){
  const length=Math.hypot(x1-x0,z1-z0);
  const c=(z1-z0)/length, s=(x1-x0)/length;
  function p(u,v,d=0){return [side*(x0+s*u+c*d),v,z0+c*u-s*d]}
  const yaw=side*Math.atan2(s,c);
  function tile(m,u,v,d,w,h,t,angle=0,tone=1){
    const q=new Quaternion().setFromEuler(new Euler(-angle,yaw,0,'YXZ'));
    b.block(m,p(u,v,d),[t,h,w],q,tone);
  }
  function strip(m,u0,v0,u1,v1,d,h,t,tone=1){
    tile(m,(u0+u1)*.5,(v0+v1)*.5,d,Math.hypot(u1-u0,v1-v0),h,t,Math.atan2(v1-v0,u1-u0),tone);
  }
  return {p,tile,strip,length,yaw};
}

function gallery(b,f,front,back,sections){
  const {tile,strip,p,length:L}=f;
  const a=Math.atan2(back-front,L),c=Math.cos(a),s=Math.sin(a);
  const X=(u,v)=>u*c-v*s, Y=(u,v)=>front+u*s+v*c;
  const t=(m,u,v,d,w,h,k,tone)=>tile(m,X(u,v),Y(u,v),d,w,h,k,a,tone);
  // The brow rises in three runs. Staggered dark glass, baffles and projectors.
  strip('iron',.1,front,L-.1,back,.46,13.1,2.8,wear(b));
  strip('black',1,front+s,L-1,back-s,1.84,8.1,1,.59);
  strip('glass',2,front+2*s,L-2,back-2*s,2.31,4.6,.42);
  const W=L/c, pitch=(W-2)/sections;
  for(let i=0;i<sections;i++){
    const mid=1+(i+.5)*pitch, oxidised=b.rand()<.13;
    t(oxidised?'oxide':'bronze',mid,-4.2,2.4,pitch-.31,1.4,2.9,wear(b));
    t(i===0?'copper':'armor',mid,4.1,2.65,pitch-.28,2.3,4.3,wear(b,.52));
    t('slate',mid-pitch*.5,0,2.32,1.1,7.97,2.4,.65);
    b.level=1;
    const count=Math.floor(pitch/1.84);
    for(let j=0;j<count;j++){
      const u=mid+(j-(count-1)*.5)*(pitch-1.63)/count;
      t('steel',u+.76,0,2.6,.21,5.97,.6,.46);
      for(const r of hands){
        const mat=b.rand()<.57?'glass':(i%3===2?'lamp':'amber');
        t(mat,u,.9*r,2.54,(pitch-1.64)/count*.74,1.07,.24,wear(b,.2,.49));
      }
    }
    t('iron',mid,.02,2.77,pitch-.6,.29,.68,.53);
    b.level=2;
    for(const r of hands)for(let j=-2;j<=2;j++){
      const u=mid+j*pitch*.165, v=r*4.11, d=r>0?4.78:3.82;
      b.rod('steel',p(X(u,v),Y(u,v),d-.19),p(X(u,v),Y(u,v),d+.11),.154,.64);
      t('black',u,v,d+.117,.17,.045,.04);
    }
    b.level=0;
  }
}

function conduit(b,f,front,back,n){
  const {length:L,tile,strip,p}=f, slope=(back-front)/L;
  const A=Math.atan(slope), Y=u=>front+u*slope;
  strip('slate',0,front,L,back,.43,11.6,3.15,.79);
  strip('black',0,front,L,back,2.03,8.45,1.26,.49);
  for(const r of hands){
    const v=2.1*r;
    b.rod(r<0?'bronze':'copper',p(0,front+v,2.9),p(L,back+v,2.9),r<0?1.08:1.7,wear(b));
  }
  const step=L/n;
  for(let i=0;i<n;i++) {
    const u=(i+.5)*step;
    tile(i===0?'bronze':'iron',u,Y(u),3,2.75,9.7,6.4,A,wear(b));
    tile('armor',u,Y(u),6.11,1.35,7.9,1.12,A,.64);
    b.level=1;
    for(const r of hands) {
      const v=r*5.18;
      tile('iron',u,Y(u)+v,2.3,step-.49,1.34,2.69,A,wear(b));
      for(const d of hands) {
        const t=u+d*step*.27;
        tile('steel',t,Y(t)+v,3.57,.78,1.14,.6,A,.58);
      }
    }
    b.level=2;
    for(const r of hands)for(let j=0;j<4;j++){
      const v=1.32+j*.62;
      b.rod('black',p(u,Y(u)+v*r,6.5),p(u,Y(u)+v*r,6.72),.23);
      b.rod('copper',p(u,Y(u)+v*r,6.65),p(u,Y(u)+v*r,6.81),.15);
    }
    b.level=0;
  }
}

function vents(b,f,u,v,w,h,bank){
  const {tile,p,yaw}=f;
  // A raised doubled lip leaves a visible channel between the gills and skin.
  tile('iron',u,v,.43,w,h,3.42,0,wear(b));
  tile(bank?'bronze':'armor',u,v,2.08,w-1.4,h-1.1,1.68,0,wear(b,.5));
  tile('black',u,v,3.05,w-2.8,h-2.87,1.15,0,.5);
  const n=Math.floor((h-3)/2.28), pitch=(h-3)/n;
  for(let j=0;j<n;j++){
    const y=v+(j-(n-1)*.5)*pitch;
    const q=new Quaternion().setFromEuler(new Euler(0,yaw,.46,'YXZ'));
    b.block(bank&&j===2?'bronze':'armor',p(u,y,4.05),[2.33,1.09,w-4.2],q,wear(b,.43,.3));
    b.level=1;
    for(const d of hands)tile('iron',u+(w*.5-2.11)*d,y,3.89,1.25,pitch*.89,2.49,0,wear(b,.6));
    b.level=0;
  }
  for(const r of hands) {
    b.level=1;
    for(let i=-2;i<=2;i++){
      const t=v+i*h*.174;
      tile('slate',u+(w*.5-1.01)*r,t,2.93,1.12,2.3,.63);
      b.level=2;
      for(const d of hands){
        const x=u+(w*.5-1.01)*r,y=t+d*.72;
        b.rod('steel',p(x,y,3.06),p(x,y,3.37),.31,.89);
        tile('black',x,y,3.37,.29,.073,.05,.55);
      }
      b.level=1;
    }
    b.level=0;
  }
}

// Tapered survey booms share no axes with the optical well or its couplers.
// A bent cradle underneath meets the outer plate at the two aft hardpoints.
function survey(b,f,side,long){
  const {p,tile,length:L}=f, u=L*.45;
  const [x, ,z]=p(u,0,10);
  const P=(t,v,d=0)=>[x+side*d,v,z+t];
  const span=long?89:58;
  const sec=(t,v,d,w,h)=>[z+t,x+side*d,v,w,h,.48];
  tile('slate',u,0,2.9,26,23,8.7,.065,.58);
  tile('bronze',u,0,7.31,20,21,4.4,.065,wear(b,.62));
  tile('iron',u,0,10.1,17,15,7.51,.065,wear(b));
  b.loft('iron',[sec(-span+22,6,-8,3,3.7),sec(-span+28,5,-7,5,6),
    sec(-16,2,-1,7.7,9.2),sec(-2,0,1,10,11),sec(17,0,7,7.4,9),sec(24,1,10,2,5)]);
  b.loft('bronze',[sec(-span+21,3,-7,3,1.35),sec(-span+31,1,-7,5.5,2.4),
    sec(-17,-4,-1,8,3),sec(2,-6,3,10.4,2.7)]);
  b.loft('slate',[sec(-span+17,6,-8,4,5),sec(-span+24,6,-8,6.4,7),sec(-span+29,5,-7,5.6,6.7)]);
  // Interrupted ceramic shells drape the spar. Two widely spaced receiver
  // blades and a shielded ruby lens cap its outboard end.
  const panels=long?5:3;
  for(let i=0;i<panels;i++){
    const v=(i+.5)/panels, len=(span-30)/panels;
    const t=-span+30+(i+.5)*len;
    b.block(i===1?'copper':'armor',P(t,10.4+v,-7+8*v),[10+4*v,3,len-.47],[0,.12*side,0],wear(b,.53));
    b.level=1;
    b.block('slate',P(t,11.77+v,-7+8*v),[7,1,len*.55],[0,.12*side,0],.7);
    for(let k=-2;k<=2;k++)b.box('steel',P(t+k*.93,12.35+v,-7+8*v),[6.21,.55,.34],[0,.12*side,0],.68);
    b.level=0;
  }
  for(const r of hands){
    const A=P(-span+24,6+r*3,-8), B=P(-span+(r>0?0:7),6+r*4,-9);
    b.rod('steel',A,B,.86,.82);
    b.rod('iron',A,P(-span+11,6+r*3.58,-8.44),1.65);
    b.rod(r>0?'crimson':'bronze',B,P(B[2]-z-1.86,6+r*4,-9),1);
    b.beam('iron',p(u+L*.26,r*6,1.51),P(-22,r*5,2.71),3.55,2.55);
    b.rod('copper',p(u+L*.26,r*6,2.38),P(-18,r*5,4.87),.91);
  }
  b.rod('black',P(-span+23,6,-7),P(-span+23,6,1),4.45);
  b.rod('glass',P(-span+23,6,.91),P(-span+23,6,1.65),3.78);
  b.ring('bronze',P(-span+23,6,1.81),3.94,.78,[0,Math.PI/2,0]);
  b.sphere('crimson',P(-span+23,6,1.67),[1.05,2.14,2.14],undefined,.68);
  b.level=1;
  for(let j=0;j<12;j++){
    const phi=Math.PI*j/6;
    b.rod('steel',P(-span+23+Math.sin(phi)*4.26,6+Math.cos(phi)*4.26,1.17),
      P(-span+23+Math.sin(phi)*4.26,6+Math.cos(phi)*4.26,2.49),.32,.71);
  }
  b.level=0;
}

export function build(b){
  b.level=0;
  for(const side of hands){
    const long=side===(b.sister?-1:1);
    const cuts=[[long?-986:-964,82],[-934,122],[-903,150],[-887,150+160/21]];
    const [a,c,e]=cuts.slice(1).map((point,i)=>facet(b,side,cuts[i],point));
    gallery(b,a,15,30,long?6:5);
    gallery(b,c,30,32,4);
    gallery(b,e,32,32,2);
    conduit(b,a,-17,-24,5);
    conduit(b,c,-24,-30,4);
    conduit(b,e,-30,-31,2);
    survey(b,a,side,long);
    vents(b,a,a.length*.83,0,a.length*.277,26,false);
    vents(b,c,10,3,17,33,true);
    // The darker stern access hatch has a recessed round seal and broken tabs.
    const {p,tile,strip}=c;
    tile('slate',29,3,.75,18,34,2.84,0,.77);
    tile('iron',29,3,2.14,16.5,32,1.57,0,wear(b));
    tile('black',29,8,2.96,13.2,14.15,.67,0,.71);
    for(const [mat,d,r] of [['bronze',3.83,6.23],['slate',4.23,5.73],['iron',4.48,4.93]]){
      b.rod(mat,p(29,8,3.11),p(29,8,d),r,wear(b));
    }
    for(const j of [-1,0,1])tile(j?'bronze':'red',29,-6+j*2.6,3.08,11,1.76,1.3,0,.65);
    strip('bronze',39,-24,40,25,2.6,4.3,6.9,.74);
    strip('copper',39,-23,40,24,6,1.73,1.61,.78);
    e.tile('iron',8,1,.36,14,45,3.66,.01,wear(b));
    e.tile('slate',8,1,2.31,11,41,.84,.01);
    for(let j=-2;j<=2;j++){
      e.tile(j===1?'bronze':'armor',8,j*7,3.36,10,6.36,2.1,.07,wear(b,.5));
      e.tile(j===-1?'crimson':'black',8,j*7,4.45,6.8,1.47,.65,.07,.78);
    }
    b.level=1;
    for(let j=0;j<20;j++){
      const t=j*Math.PI*.1;
      b.rod(j%4?'steel':'copper',p(29+5.28*Math.cos(t),8+5.28*Math.sin(t),4.02),
        p(29+5.28*Math.cos(t),8+5.28*Math.sin(t),4.64),.42,.7);
    }
    for(const h of hands){
      tile('armor',29+2*h,8,4.57,1.34,6.12,.66,.17,.71);
      tile('steel',29,8+h*2.08,4.87,6,1,.85,-.16,.63);
    }
    b.level=0;
  }
}