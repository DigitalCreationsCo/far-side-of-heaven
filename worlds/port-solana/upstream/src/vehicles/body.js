import {PI,clamp,mix,paint,trim,black,chrome,shadow,rubber,surface} from './geometry.js';
import {greenhouse} from './greenhouse.js';
import {fascia} from './fascia.js';

// Cubic Hermite sections with monotonic tangents. A shallow panel crown
// survives interpolation without overshooting at a level wheel station.
function spline(stations){
  const diff=stations.slice(1).map(([x,y],i)=>(y-stations[i][1])/(x-stations[i][0]));
  const tangent=stations.map((p,i)=>{
    if(!i)return diff[0];
    if(i===diff.length)return diff[i-1];
    const a=diff[i-1],d=diff[i]; return a*d<=0?0:2*a*d/(a+d);
  });
  return x=>{
    let i=0;
    while(i<stations.length-2&&stations[i+1][0]<x)i++;
    const [a,b]=stations[i],[c,d]=stations[i+1];
    const t=clamp((x-a)/(c-a)),q=1-t;
    return mix(b,d,t*t*(3-2*t))+t*q*(c-a)*(q*tangent[i]-t*tangent[i+1]);
  };
}

const groove=surface(0x24272b,.83,0),lip=surface(0x383e43,.54,.06);
const smooth=x=>{const a=clamp(x);return a*a*(3-2*a)};
const span=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const ascending=(a,b)=>a-b;
export function body(b,g,s){
  const {w,l,r,hip,front,rear,cabin:[tail,back,top,cowl],van,bus,truck,suv,coupe,door,seatZ,
    sport,exotic,gt,floor,noseY,tailY}=s;
  const utility=van||bus||truck||suv,square=bus||van;
  const arch=r+s.gap;
  const wheelDist=z=>Math.min(Math.abs(z-rear),Math.abs(z-front));
  const x0=bus?4.18:van ? .578:seatZ-(coupe ? .666:.468);
  const rearGap=truck?tail+.054:Math.min(x0-.438,rear+.137);
  const taper=square ? .013:truck ? .019:suv ? .03:gt ? .036:sport ? .073:.052;
  const haunch=square ? .005:truck ? .028:gt ? .033:exotic ? .055:sport ? .047:.021;
  const shoulder=spline([[-l,tailY],[-l+.23,tailY+(square ? .003:.018)],
    [rear,truck?tailY:hip+(sport ? .071:gt ? .036:.037)],[0,hip+.004],
    [front,Math.max(arch+r+.086,sport?hip-.035:truck?hip-.023:hip-.052)],
    [l-.32,Math.max(noseY+.016,noseY+(sport ? .071:gt||truck ? .024:.052))],[l,noseY]]);
  const plan=spline([[-l,w-taper*1.48],[-l+.245,w-taper*.65],[rear,w-.011],
    [0,w-haunch],[front,w-(sport ? .021:.011)],[l-.26,w-taper*.78],[l,w-taper*1.62]]);
  const corner=square ? .083:truck ? .123:gt ? .114:sport ? .187:.156;
  // Maximum longitudinal setback stays below the available station
  // spacing, even on the outer edge of the swept sports hood.
  const runout=z=>{
    const reach=Math.max(.472,2.047*(.034+corner+setback(z)));
    return smooth(1-(l-Math.abs(z))/reach);
  };
  const setback=z=>z<0?(truck||square ? .012:.035):sport ? .119:gt ? .051:utility ? .062:.077;
  const edge=(z,u)=>z-Math.sign(z)*runout(z)*(.034+setback(z)+corner*(.27*u*u+.73*Math.abs(u)**7));
  const apron=(z,t)=>Math.sign(z)*runout(z)*(setback(z)*(1-t**6)-.042*(1-t)**5);
  const bulge=z=>1-smooth((wheelDist(z)-arch-.021)/.282);
  // Opposite edges of each feature band have their own normal rings.
  // Offsets in metres define rocker, waist, shoulder and upper return.
  const levels=[0,.068,.118,.148,.189,.285,.52,.698,.786,.827,.856,.889,.938,.98,1];
  const sections=square?[-.06,-.033,-.02,-.017,-.02,-.018,-.012,-.007,-.004,.002,.002,-.001,-.002,-.006,-.016]:
    truck||gt?[-.055,-.022,-.012,-.007,-.023,-.022,-.018,-.011,-.009,.001,.006,.005,.002,-.004,-.017]:
    sport?[-.066,-.024,-.01,-.004,-.043,-.035,-.014,-.002,.003,.007,.006,.004,-.002,-.012,-.025]:
    [-.061,-.026,-.009,-.006,-.026,-.021,-.009,-.003,-.002,.002,.009,.008,.002,-.005,-.021];
  function widthAt(z,t){
    let i=0;while(i<levels.length-2&&t>levels[i+1])i++;
    const x=mix(sections[i],sections[i+1],clamp((t-levels[i])/(levels[i+1]-levels[i])));
    const radius=Math.hypot(wheelDist(z),Math.max(0,mix(floor,shoulder(z),t)-r));
    const flare=1-smooth((radius-arch-.012)/(utility ? .124:.119));
    return plan(z)+x+flare*(.014+.52*Math.max(0,-x))*(1-smooth((t-.854)/.14));
  }
  const side=(k,z,y,out=0)=>{
    const t=clamp((y-floor)/(shoulder(z)-floor));
    return [k*(widthAt(z,t)+out),y,edge(z,1)+apron(z,t)];
  };
  const seam=sport ? .686:truck ? .807:gt ? .776:.755;
  const ridge=sport ? .504:truck ? .574:gt ? .421:.563;
  function deckPt(u,z,dy=0){
    const t=Math.abs(u),nose=z>=cowl-.001;
    const crown=square ? .013:truck ? .022:gt ? .026:.029;
    const valley=sport&&nose ? .023+.011*bulge(z):0;
    const height=shoulder(z);
    // Piecewise crowns meet at the hood press, wing peak and outer shoulder.
    const crownAt=a=>crown*(1-.62*a*a)-valley;
    const raised=(gt ? .047:truck ? .033:sport ? .009:.012)*(nose?1:.45);
    const peak=(sport ? .021:utility ? .018:.017)+.008*bulge(z);
    let y;
    if(t<=ridge)y=crownAt(t)+raised*(1-.4*(t/ridge)**2);
    else if(t<ridge+.042)y=mix(crownAt(ridge)+raised*.6,crownAt(ridge+.042),(t-ridge)/.042);
    else if(t<=seam)y=crownAt(t);
    else if(t<=.9)y=mix(crownAt(seam),peak,(t-seam)/(.9-seam));
    else y=peak*(1-((t-.9)*10)**1.63);
    return [u*widthAt(z,1),height+y+dy,edge(z,t)];
  }
  const bottom=z=>{
    const d=wheelDist(z);
    if(d<=arch+1e-7)return r+Math.sqrt(Math.max(0,arch*arch-d*d));
    return mix(r,floor,clamp((d-arch)/.009));
  };
  const hinge=(obj,k,open)=>obj.move(open?(k>0?5:6):0,k*plan(door),0,door);
  const cuts=[x0,door];
  if(!coupe&&!bus&&!van)cuts.unshift(rearGap);
  const slider=-1.045;
  if(van)cuts.unshift(slider);
  const stations=new Set([-l,l,tail,cowl,back,top,0,...cuts]);
  const n=b.high?52:b.mid?14:5;
  for(let j=1;j<n;j++)stations.add(l*(2*j/n-1));
  for(const z of [front,rear]){
    for(const sign of [-1,1]){
      stations.add(z+(arch+.009)*sign);
      if(b.high)stations.add(z+(arch+.082)*sign);
    }
    const m=b.high?34:b.mid?10:6;
    for(let j=0;j<=m;j++)stations.add(z+arch*Math.cos(j*PI/m));
  }
  for(const k of [-1,1])for(const d of (b.high?[.018,.06,.12,.175,.24,.31,.395,.475]:[.168,.347]))stations.add(k*(l-d));
  const zs=[...stations].sort(ascending);
  const rows=b.high?[[0,1,2,3],[3,4],[4,5,6,7,8,9],[9,10],[10,11,12,13,14]]:
    b.mid?[[0,3,4,7,10],[10,14]]:[[0,6,10,14]];
  const boundaries=[-l,...cuts,l];
  for(const k of [-1,1]){
    for(let j=1;j<boundaries.length;j++){
      const a=boundaries[j-1],d=boundaries[j],open=a===x0;
      const za=a+(b.high&&a!==-l ? .002:0),zd=d-(b.high&&d!==l ? .002:0);
      const points=[za,...zs.filter(z=>z>za+.0001&&z<zd-.0001),zd];
      hinge(b,k,open);
      if(van&&k<0&&a===slider)b.move(17);
      for(const row of rows){
        const section=(z,t)=>side(k,z,mix(floor,shoulder(z),t));
        b.loft(points.length-1,row.length-1,paint,(_,v,i,h)=>{
          const z=points[i],y=Math.max(bottom(z),mix(floor,shoulder(z),levels[row[h]]));
          return side(k,z,y);
        },k>0,(_,v,i,h)=>{
          const z=points[i],t=Math.max(levels[row[h]],(bottom(z)-floor)/(shoulder(z)-floor));
          const lo=h===0?t:t-.001,hi=h+1===row.length?t:t+.001;
          return [section(Math.min(l,z+.001),t),section(Math.max(-l,z-.001),t),section(z,hi),section(z,lo)];
        });
      }
      if(b.high){
        // Fold each face back into a 4 mm opening. Recessed rubber at the
        // bottom supplies occlusion while the two painted edges catch the sun.
        for(const end of [-1,1]){
          const cut=end<0?a:d;
          if(Math.abs(cut)===l)continue;
          b.grid(1,14,paint,(u,v,_,h)=>{
            const z=cut-end*(.002-.0006*u);
            return side(k,z,mix(bottom(z),shoulder(z),levels[h]),-.0055*u);
          });
        }
      }
      if(open&&b.mid)b.box(k*(w-(sport ? .168:.119)),hip-.36,(a+d)*.5,.085,.555,d-a-.014,trim,0,0,0,.018);
    }
    b.move();
    if(b.high)for(const z of cuts)b.grid(1,14,groove,(u,v,_,h)=>
      side(k,z+.004*(u-.5),mix(bottom(z),shoulder(z),levels[h]),-.005));
    for(const z of [rear,front]){
      const m=b.high?34:b.mid?12:7;
      const ring=(u,offset=0,push=0)=>{
        const a=u*PI,rad=arch+offset;
        return side(k,z-rad*Math.cos(a),r+rad*Math.sin(a),push);
      };
      const rim=span(m,t=>ring(t));
      rim.unshift(side(k,z-arch-.009,floor));rim.push(side(k,z+arch+.009,floor));
      b.grid(rim.length-1,1,rubber,(u,v,i)=>[rim[i][0]-k*(.33*v+.002),rim[i][1],rim[i][2]]);
      b.grid(rim.length-1,1,shadow,(u,v,i)=>[rim[i][0]-k*.33,mix(rim[i][1],floor,v),rim[i][2]]);
      if(b.mid){
        const rad=utility ? .051:sport ? .029:.027;
        for(const [a,d,h,e] of [[0,.14,-.004,.008],[.14,.82,.008,.006],[.82,1,.006,.001]]){
          b.grid(m,1,utility?lip:paint,(u,v)=>ring(u,rad*mix(a,d,v),mix(h,e,v)),k<0);
        }
        for(const sign of [-1,1]){
          b.grid(2,4,utility?lip:paint,(u,v)=>side(k,z+sign*(arch+.009*(1-v)+u*rad),mix(floor,r,v),.005*Math.sin(u*PI)));
        }
        if(truck||suv||van)b.box(k*s.track,r-.059,z-arch-.015,s.tyre[0]*.001,.293,.024,rubber,-.089);
      }
    }
    const dz=front-rear-2*arch-.039;
    b.box(k*(w-haunch-.048),floor+.028,(front+rear)/2,.105,.079,dz,utility?trim:paint,0,0,0,.016);
    if(b.high)b.box(k*(w-haunch+.004),floor+.014,(front+rear)/2,.009,.017,dz-.04,utility||coupe?black:lip);
  }
  b.box(0,floor+.086,0,(s.track-.145)*2,.168,l*1.884,shadow);
  for(const k of [-1,1]){
    for(const [a,d] of (truck?[[cowl,l]]:[[-l,tail],[cowl,l]])){
      const points=zs.filter(z=>z>=a&&z<=d);
      const path=(t,i,dy=0)=>deckPt(k*t,points[i],dy);
      const h=b.high ? .002/w:0;
      const bands=b.high?[[0,ridge,6],[ridge,ridge+.042,1],[ridge+.042,seam-h,3],[seam+h,.9,4],[.9,1,5]]:
        [[0,seam,4],[seam,1,3]];
      for(const [from,to,n] of bands)b.loft(n,points.length-1,paint,(u,v,i,j)=>path(mix(from,to,u),j),k>0,(u,v,i,j)=>{
        const t=mix(from,to,u),z=points[j];
        return [path(Math.min(to,t+.001),j),path(Math.max(from,t-.001),j),
          deckPt(k*t,Math.min(l,z+.001)),deckPt(k*t,Math.max(-l,z-.001))];
      });
      if(b.high){
        for(const sign of [-1,1])b.grid(1,points.length-1,paint,(u,v,i,j)=>path(seam+sign*h*(1-.25*u),j,-u*.005));
        b.grid(1,points.length-1,groove,(u,v,i,j)=>path(seam+(u-.5)*2*h,j,-.0049));
      }
    }
    for(const [a,d] of van&&k<0?[[tail,slider],[slider,x0],[x0,cowl]]:[[tail,cowl]]){
      const points=zs.filter(z=>z>=a&&z<=d);
      if(a===slider)b.move(17);
      b.grid(b.high?6:2,points.length-1,paint,(u,v,i,j)=>deckPt(k*(.885+u*.115),points[j]),k>0);
      b.move();
    }
  }
  const shape={side,deckPt,wide:plan,belt:shoulder,edge,apron,levels,seam,ridge,floor,x0,slider,rearGap,hinge,groove,arch};
  fascia(b,g,s,shape);
  greenhouse(b,g,s,shape);
  return shape;
}
