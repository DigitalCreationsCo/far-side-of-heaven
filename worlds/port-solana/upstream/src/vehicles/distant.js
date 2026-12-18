import {paint,glass,black,steel,head,red,amber,trim,rubber,ivory,blueLED,redLED,mix,TAU} from './geometry.js';

// Low projected area. Keep the sill, roofline, wheelbase and separate signalling even
// when the entire car is only a dozen pixels tall.
export function distant(b,s){
  // Keep even a mixed marine/air/road scene within the reserved 286
  // triangles per far instance without losing any moving blade tips.
  if(s.air){
    b.blob(0,1.493,1.031,.817,.993,2.378,paint);
    b.blob(0,1.638,2.088,.808,.773,1.248,glass);
    b.rod([0,1.558,-.898],[0,2.174,-5.331],.469,paint,5,.118,false);
    b.box(0,2.441,-5.305,.092,1.821,.51,trim,-.315);
    b.box(0,2.163,-4.547,2.02,.062,.327,trim);
    for(const k of [-1,1])b.rod([k*.892,.095,-1.1],[k*.892,.095,2.29],.085,trim,3,.066,false);
    b.box(0,2.614,.441,.177,1.014,.198,steel);
    b.move(7,0,3.084,.447);
    for(let j=0;j<2;j++)b.box(0,3.149,.447,.272,.073,10.319,trim,0,j*TAU/4);
    b.move();return;
  }
  if(s.boat){
    const station=(t,x,h)=>[s.w*x*(1-Math.max(0,(t-.5)*2)**2),h+.22*t**4,(t-.5)*s.length];
    for(const k of [-1,1]){
      b.grid(7,1,trim,(t,v)=>station(t,k*(.81+.176*v),-.256+.77*v));
      b.grid(7,1,paint,(t,v)=>station(t,k*(.986+.014*v),.514+.182*v));
      b.grid(7,1,paint,(t,v)=>station(t,k*v,.696));
      b.box(k*.961,1,.592,.058,.61,1.094,glass);
      b.box(k*.473,.341,-3.498,.552,.761,.446,trim);
    }
    b.box(0,1.016,1.118,1.923,.634,.098,glass,-.548);
    b.box(0,.829,-.533,1.552,.453,.239,ivory);
    return;
  }
  if(s.bike){
    for(const z of [s.front,s.rear])b.rod([-.087,s.r,z],[.087,s.r,z],s.r,rubber,7);
    b.box(0,.525,.039,.389,.549,.844,trim);
    b.box(0,.819,.183,.41,.338,.703,paint);
    b.box(0,.774,-.488,.53,.234,.651,paint);
    b.box(0,.781,-.83,.266,.066,.039,red);
    b.box(0,1.041,.596,.44,.549,.128,glass,-.446);
    b.box(0,.905,.752,.416,.083,.088,head);
    b.rod([0,.34,s.front],[0,1.057,.45],.081,steel,4,.068,false);
    return;
  }
  const {w,l,hip,height,r,cabin:[tail,back,top,cowl],type,bus,van}=s;
  const floor=s.floor;
  const roof=w-s.inset;
  const glassY=height-.048;
  const stations=[[-l,.91*w,s.tailY],[tail,w,hip+.012],[cowl,w,hip-.035],[l,.898*w,s.noseY]];
  for(const k of [-1,1]){
    const belt=stations.map(([z,x,y])=>[k*x,y,z]);
    const low=stations.map(([z,x])=>[k*x,floor,z]);
    for(let i=0;i<3;i++)b.quad(low[i],low[i+1],belt[i+1],belt[i],paint);
    b.quad(belt[1],belt[2],[k*roof,glassY,top],[k*roof,glassY,back],van?paint:glass);
    for(const z of [s.front,s.rear]){
      b.grid(8,1,rubber,(u,v)=>[k*(w+.014),r+r*v*Math.cos(TAU*u),z+r*v*Math.sin(TAU*u)]);
      b.grid(8,1,steel,(u,v)=>[k*(w+.019),r+r*.6*v*Math.cos(TAU*u),z+r*.6*v*Math.sin(TAU*u)]);
    }
    const a=k<0?0:3,c=k<0?1:2;
    const shield=k<0?back:top;
    const [z,x,y]=stations[a],[zz,xx,yy]=stations[c];
    b.quad([-x,floor,z],[x,floor,z],[x,y,z],[-x,y,z],paint);
    b.quad([-x,y,z],[x,y,z],[xx,yy,zz],[-xx,yy,zz],paint);
    b.quad([-xx,yy,zz],[xx,yy,zz],[roof,glassY,shield],[-roof,glassY,shield],glass);
    for(const j of [-1,1]){
      const t=z+k*.012;
      b.quad([j*x*.44,y-.163,t],[j*x*.945,y-.163,t],[j*x*.945,y-.05,t],[j*x*.44,y-.05,t],k>0?head:red);
      b.quad([j*x*.942,y-.147,t],[j*x,y-.147,t],[j*x,y-.065,t],[j*x*.942,y-.065,t],amber);
    }
    b.quad([-x*.51,floor+.04,z+k*.018],[x*.51,floor+.04,z+k*.018],[x*.51,y-.186,z+k*.018],[-x*.51,y-.186,z+k*.018],k>0?black:trim);
  }
  b.quad([-roof,glassY,back],[roof,glassY,back],[roof,glassY,top],[-roof,glassY,top],paint);
  if(type==='police')for(const k of [-1,1])b.box(k*.34,height+.072,0,.676,.119,.239,k>0?blueLED:redLED);
  if(type==='taxi')b.box(0,height+.07,0,.618,.147,.251,ivory);
}
