import {sides,tau,mix,smooth} from './rig.js';
import {mask} from './warden.js';
import {shell,alloy,light,optic,glass,rib,porcelain} from './finishes.js';
const {sin,cos,abs,PI,pow,exp,sqrt}=Math;
const gap=0x0d191c,satin=0x68787c,bronze=0xb69263;
const bell=(u,v=0)=>exp(-u*u-v*v);
const path=(fn,n)=>Array.from({length:n+1},(_,i)=>fn(i/n));

// An elliptical chassis and individual fired porcelain panels. Each panel
// curves into a recessed seat. A smaller, continuous liner closes every joint.
export function cranial(g,b){
  if(b.warden)return mask(g,b);
  const {patch,tube,detail}=g,{skin,signal}=b,comp=b.variant==='companion';
  const crown=comp?0xb28777:0x879f9f,side=comp?0x543f47:0x31464b;
  
  function surface(t,h,offset=0){
    const z=cos(t),y=1666+117*h,c=sqrt(Math.max(0,1-h*h)),f=smooth(z,.05,.94);
    const w=69.7*pow(c,.79)*(1+.098*h-.13*h*h),d=88.6*pow(c,.78)*(1-.07*h);
    const x=w*sin(t),a=abs(x);
    const bridge=(comp?9.2:3.6)*bell(x/12.4,(y-1627)/16);
    const malar=5.32*bell((a-34)/25,(y-1631)/22);
    const relief=bridge+malar+4.1*bell(x/40,(y-1594)/22);
    const chin=25.3*(1-smooth(h,-1,-.24));
    return [(x+sin(t)*offset)*.001,y*.001,(chin+(d+offset)*z+f*relief)*.001];
  }
  const height=(t,j)=>{
    const f=smooth(cos(t),-.61,1);
    return [-1,-.4-.34*f-.052*cos(3*t),-.116-.17*f+.067*cos(4*t),.175+.267*f-.096*sin(t)**2,1][j];
  };
  const limits=(j,h)=>{
    const notch=.11*sin(h*4.3+.27);
    return [0,.89+notch+.122*h,1.36+.107*cos(h*4),2.11-.14*h,PI][j];
  };
  const point=(s,i,j,u,v,off)=>{
    let t=s*mix(limits(i,0),limits(i+1,0),u),h=0;
    for(let k=0;k<3;k++){
      h=mix(height(t,j),height(t,j+1),v);
      t=s*mix(limits(i,h),limits(i+1,h),u);
    }
    return surface(t,h,off);
  };
  patch(detail?62:23,detail?37:16,(u,v)=>[...surface((u-.5)*tau,sin((v-.5)*PI),-.57),gap,'head','head',0,rib],true);
  for(const s of sides){
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const center=i===0,lateral=i===1,flank=i===2;
      const extra=j===3?(flank?1.43:1.04):lateral?.81:flank?.53:1.12;
      const color=flank?side:j===3?crown:lateral&&j===0?satin:skin;
      const id=flank?alloy:j===3?shell:porcelain;
      const n=detail?(center?35:lateral?15:12):center?8:5,m=detail?(j===2?32:j===3?22:13):j===2?9:5;
      patch(n,m,(u,v)=>{
        // Non-uniform samples resolve a 0.35 mm bevel at both ends.
        const remap=q=>detail?q-.88*sin(q*tau)/tau:q;
        const a=remap(u),d=remap(v);
        const ux=(i===0||i===3?0:.0035)+a*(1-(center||i===3?.0035:.007));
        const ax=i===3?.0035+a*.9965:ux;
        const ay=j===0?d*.996:j===3?.0028+.9972*d:.004+d*.992;
        const edge=Math.min(center?1:a,i===3?1:1-a,j===0?1:d,j===3?1:1-d);
        const lip=detail?smooth(edge,0,.012):smooth(edge,0,.14);
        const p=point(s,i,j,ax,ay,extra*lip-.46*(1-lip));
        const shade=(.471+.529*lip)*(1-.54*bell((p[1]*1000-1662)/18));
        return [...p,color,'head','head',0,id,shade,a,d];
      },false,s<0);
    }
    // Translucent rim above the acoustic fins. One flush sound port with
    // tapered slots is inset behind it, tucked below the widest head section.
    for(const [start,end,color,id] of [[.15,.37,bronze,alloy],[.39,.92,signal,light]]){
      tube(path(v=>point(s,1,2,.065,mix(start,end,v),1.04),detail?23:6),.00053,color,'head',id,5);
    }
    if(detail)for(let i=0;i<16;i++){
      const t=i/15;
      tube(path(v=>point(s,2,2,.214+.34*t,.289+.091*t+v*(.39-.194*t),.81),11),
        .00068,i%4?gap:bronze,'head',alloy,5);
    }
    // Recessed service screws on the temple, cheek and upper rear plate.
    if(detail)for(const [i,j,u,v] of [[1,1,.24,.74],[1,2,.76,.882],[1,1,.78,.23],[2,3,.33,.15],[0,0,.84,.896]]){
      const rings=[[0,.34],[.025,.35],[.031,1.02],[.046,1.04],[.052,.47],[.067,.68]];
      patch(18,rings.length-1,(U,V,k,r)=>{
        const [d,h]=rings[r],a=U*tau;
        const p=point(s,i,j,u+d*cos(a),v+.634*d*sin(a),h+(i?0:.27));
        return [...p,r<2||r===4?gap:r===2?bronze:satin,'head','head',0,alloy,.59+.38*V];
      },true,s===1);
    }
  }
  // A single wraparound smoked shield over a non-symmetric rack of optics.
  // All sensor radii and offsets are in millimetres on the carrier.
  const band=(t,q,depth)=>{
    const h=(-5.6+3.61*sin(t)**2+q*(17.94-3.83*sin(t)**2))/117;
    return surface(t,h,depth);
  };
  const n=detail?108:31;
  const shield=(U,V,dist)=>{
    const t=(U-.5)*2.826;
    const q=2*V-1;
    const round=smooth(abs(t),1.27,1.417);
    return band(t,q*(1-.46*round),dist-.97*q*q-2.8*round);
  };
  patch(n,detail?13:5,(u,v)=>[...shield(u,v,3.16),gap,'head','head',0,rib,.27+.24*v],false);
  for(const j of [0,1]){
    const rim=[[0,1.2],[.004,6.79],[.014,7.12],[.036,7.04],[.05,3.41]];
    patch(n,rim.length-1,(u,v,i,k)=>{
      const [d,w]=rim[k],q=j?1-d:d;
      return [...shield(u,q,w),k===2?bronze:k===1?side:gap,'head','head',0,alloy,.52+.46*sin(v*PI)];
    },false,j===1);
  }
  for(const s of sides)patch(2,12,(u,v)=>[...shield(s===1?1:0,v,1+5.77*u),side,'head','head',0,alloy]);
  for(const [t,y,r,m] of [[-.664,1,4.31,0],[-.426,0,8.55,1],[-.203,3.5,3.16,2],[-.195,-4.21,2.23,1],
                           [.29,0,5.23,0],[.483,-1.4,3.94,1],[.645,1.93,2.11,2]]){
    const sample=(a,k,h)=>band(t+r*cos(a)*k/70,(y+r*sin(a)*k)/17.35,h);
    const edges=[[.78,3.38],[.83,5.69],[.894,5.998],[1,5.9],[1.061,5.52],[1.1,2.93]];
    patch(detail?42:12,edges.length-1,(u,v,i,j)=>{
      return [...sample(tau*u,...edges[j]),j===2?(m===1?bronze:satin):gap,'head','head',0,alloy,.62+.3*sin(PI*v)];
    },true,true);
    patch(detail?44:12,detail?9:4,(u,v)=>{
      const a=u*tau,rr=.847*v;
      return [...sample(a,rr,3.56+1.55*(1-v*v)),signal,'head','head',0,optic,1,rr*cos(a),rr*sin(a)];
    },true,true);
    if(detail&&r>5)for(let i=0;i<18;i++){
      const a=i*tau/18;
      tube(path(v=>sample(a,.902+.083*v,6),2),.00012,i%6===0?signal:satin,'head',i%6===0?light:alloy,4);
    }
  }
  // Lidar grating, reference LEDs and a recessed beam splitter.
  patch(detail?24:6,4,(u,v)=>[...band(-.099+.234*u,(v-.5)*.83,4.65),0x165257,'head','head',0,glass,.76]);
  for(let i=0;i<(detail?18:4);i++){
    const t=-.088+i*(detail?.0122:.058);
    tube(path(v=>band(t,.29-.58*v,4.92),3),.000187,i%6===0?0x318381:satin,'head',i%6===0?light:alloy,4);
  }
  for(const s of sides){
    tube(path(v=>band(s*(.782+v*.392),.035,4.21),detail?19:6),.00038,0x448e8e,'head',light,5);
    if(detail)for(let k=0;k<6;k++){
      const p=band(s*(.844+.053*k),.252,4.39);
      g.oval(...p,.00061,.00049,.00056,k<2?0xb47f42:satin,'head',k<2?light:alloy,6,4);
    }
  }
  patch(n,detail?18:6,(u,v)=>[...shield(u,v,7.02+.481*sin(v*PI)),0x0c1b22,'head','head',0,29,1,u,v]);
  if(comp){
    patch(detail?36:12,4,(u,v)=>{
      const a=2*u-1,t=.341*a,h=(-68.8+2.32*a*a+(v-.5)*2.8*(1-a*a))/117;
      return [...surface(t,h,1.83),v===.5?gap:bronze,'head','head',0,alloy,.76,u,v];
    });
  }
}

export function vertebrae(g,b) {
  const {loft,tube,detail,patch}=g,n=detail?32:10;
  loft([[1.473,.028,.03],[1.522,.027,.026],[1.573,.029,.031],[1.601,.038,.039]],n,gap,'neck',rib);
  for(let j=0;j<5;j++){
    const y=1.493+.0167*j,w=.0376-.0064*sin(.78*j);
    const f=(p,t)=>{p[1]+=.0042*cos(t)+.0024*cos(3*t);p[0]*=1+.044*cos(4*t);};
    loft([[y,w-.006,w],[y+.002,w,w+.003],[y+.004,w,w+.003],[y+.009,w-.002,w],[y+.013,w-.004,w-.004]],
      n,j%2?0x7b8689:0x576265,'neck',alloy,f);
    loft([[y+.013,w-.004,w-.004],[y+.0146,w-.004,w-.004]],n,b.signal,'neck',light,f);
  }
  for(const s of sides){
    for(let i=0;i<(detail?9:4);i++){
      const theta=.455+.149*i;
      tube(path(v=>{
        const t=theta+.392*sin(v*2.96)+.11*v;
        const r=.049+.003*sin(i*1.41)-.011*sin(v*PI);
        return [s*r*sin(t),1.479+.119*v,r*cos(t)];
      },detail?16:5),i===2?.00331:.00146,i===2?bronze:i%3?satin:gap,'neck',alloy,detail?6:3);
    }
    patch(detail?12:5,detail?15:5,(u,v)=>{
      const a=1.052+u*.899+.22*sin(v*PI),w=.055-.012*sin(PI*v);
      return [s*w*sin(a),1.461+.117*v+.025*u,w*cos(a),b.skin,'neck','neck',0,porcelain,.74+.24*sin(PI*u)];
    },false,s<0);
  }
}
