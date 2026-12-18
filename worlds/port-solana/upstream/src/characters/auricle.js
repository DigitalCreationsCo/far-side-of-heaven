import {tau,mix,smooth,clamp} from './rig.js';
const {sin,cos,exp,sqrt,abs}=Math;
const bell=(a,b=0)=>exp(-a*a-b*b);
// Closest distance to a tapered cartilage ridge in the ear's local plane.
// The antihelix forks into two crura, leaving the triangular fossa between.
function ridge(knots){
  const steps=[];
  for(let i=1;i<knots.length;i++){
    const [x,y,r,h]=knots[i-1],[u,v,R,H]=knots[i];
    const a=u-x,b=v-y;
    steps.push({x,y,r,h,a,b,c:R-r,d:H-h,k:1/(a*a+b*b)});
  }
  return (x,y)=>{
    let amount=0;
    for(const p of steps){
      const u=x-p.x,v=y-p.y,t=clamp((u*p.a+v*p.b)*p.k,0,1);
      const dx=u-p.a*t,dy=v-p.b*t,r=p.r+t*p.c;
      const d=(dx*dx+dy*dy)/(r*r);
      if(d<6)amount=Math.max(amount,(p.h+p.d*t)*exp(-d));
    }
    return amount;
  };
}
const crus=ridge([[12,8,3.5,.8],[9,8,3.2,4.4],[6,5.8,2.63,4.5],[1,4.9,2.2,3.1],[-3,5.8,1.8,.22]]);
const fork=ridge([[-1,-16,3.1,1.52],[-3.8,-13,3.72,4.42],[-6.5,-8,3.88,4.66],[-7.2,0,3.41,5.02],[-6,6,3.47,4.21],[-4.3,11,2.79,3.71],[-6.6,19,2.7,2.39],[-5.4,22,2.64,.49]]);
const branch=ridge([[-5.5,7,2.98,3.41],[-2.3,10.33,2.53,3.68],[3.16,12.4,2.59,3.24],[8,13.4,2.67,.3]]);
export function auricle(g,b,s,ear){
  const skin=g.rgb(b.skin),warm=skin.clone().multiply({r:1.052,g:.909,b:.848});
  const n=b.hero?77:53,m=b.hero?44:32;
  g.patch(n,m,(u,v)=>{
    // Split front and back along the outer furrow. The lobe continues all
    // the way into the cheek rather than ending at the lower cartilage.
    const a=tau*u,angle=3.14*v,r=sin(angle),h=sin(a)*r;
    const y=30.84*h;
    const lobule=bell((y+23.5)/8.4);
    const x=(16.24+2.16*h-1.89*lobule)*cos(a)*r+.067*y;
    const z=2.77+x-.233*y+.64*sin(h*4);
    const front=smooth(.5-v,-.04,.16);
    const edge=bell((r-.865)/.131);
    const turn=(1-smooth(x,6.2,13.4))+.96*smooth(y,3,16)*smooth(x,6.2,13.4);
    const helix=edge*(5.8+.77*h)*smooth(y,-22,-8)*turn;
    const anti=Math.max(fork(x,y),branch(x,y));
    const bowl=bell((x-2)/6.5,(y+2.65)/9.3);
    const hole=bell((x-4.94)/3.02,(y+3.01)/4.21);
    const tragus=bell((x-9.53)/3.64,(y+5.7)/5.79);
    const antiTragus=bell((x-1.6)/3.5,(y+12.01)/3.37);
    const fossa=bell((x+.92)/4.2,(y-16.68)/5.13);
    const concha=crus(x,y)+anti+helix+8.18*tragus+5.2*antiTragus-2.38*bowl-2.53*hole-1.12*fossa;
    const bend=-.34*x+.052*y;
    const base=3.09+3.89*cos(angle)+bend+lobule*2.23+front*(.65+1.83*hole);
    const lateral=ear+base+front*concha;
    const ao=.87+.022*concha-.247*bowl-.423*hole-.08*fossa+.061*lobule;
    return [s*lateral*.001,(1643+y)*.001,z*.001,skin.clone().lerp(warm,.4+.47*bowl),'head','head',0,0,mix(.66,ao,front),u,v];
  },true,s<0);
}
