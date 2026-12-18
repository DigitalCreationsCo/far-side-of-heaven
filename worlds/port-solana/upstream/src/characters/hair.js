import {tau,mix,smooth,clamp,sides} from './rig.js';
import {bell} from './anatomy.js';
const {sin,cos,abs,PI}=Math;

// Each guide has a fixed root on the scalp, a sweep away from the part
// and progressively less freedom as it approaches the tie.
export function gathered(g,b,front,profile) {
  const {patch,rgb}=g,{hair,skin,random:rand}=b,high=!!g.detail,hero=high&&b.hero;
  const buzz=b.style==='buzz',receding=b.style==='receding',fade=b.style==='fade',short=b.style==='short';
  const part=short?-.531:receding?-.36:-tau*6/138;
  const sweep=short?.42:receding?.33:fade?.22:.127;
  const root=t=>{
    const k=cos(t);
    if(receding)return 1609+100*smooth(k,-.61,.4)+24*smooth(k,.17,.96)
      +16*bell((abs(t)-.646)/.452)+3.1*sin(7.1*t+.77)+1.1*cos(29*t);
    if(fade)return 1658+64*smooth(k,-.32,.92)+8*bell((abs(t)-.724)/.22)+2.18*sin(t*8);
    return 1594+76*smooth(k,-.49,.04)+57.8*smooth(k,.01,.783)+
      (2.7*sin(5.6*t)-1.8*cos(11*t)+.87*sin(24*t)+.7*cos(37*t))*smooth(k,.12,.92)
      -9*bell((abs(t)-1.224)/.105)+2.55*bell((t-part)/.095);
  };
  const guide=(theta,v,offset=0,drift=0)=>{
    const y0=root(theta),s=clamp(v,0,1),splay=smooth(theta-part,-.26,.26)*2-1;
    const twist=sin(PI*s)*smooth(cos(theta),-.34,.91);
    const t=theta+(.074*splay+sweep+drift+.022*sin(theta*8+s*3.4))*twist+.14*s*s;
    const y=mix(y0,1785,sin(s*PI*.5))+Math.min(0,v)*103;
    const row=profile(y),x=row[0]*sin(t),z=front(x,y,row,cos(t));
    const peak=sin(PI*s),edge=cos(s*PI*.5);
    const wave=(1.21*sin(theta*13+s*3.76)+.48*cos(theta*32-s*8.5)+.12*cos(theta*72+s*11))*edge;
    const gather=.61+.39*smooth(cos(theta),-.01,.99);
    const line=1-.56*bell((theta-part)/.032)*smooth(cos(theta),.7,1)*(1-smooth(s,.35,.69));
    const forelock=short?(9.2*bell((theta-.11)/.89,(s-.36)/.25)+3.4*sin(6.4*theta+5.6*s)*twist):0;
    const volume=((buzz?.346:receding?.66:fade?.86:short?1.386:1)*(2.58+5.45*peak*gather+wave+(1.1+1.08*splay)*peak)+forelock)*smooth(s,0,.14)*line;
    const lift=offset+volume-(high?.47:1.65)*(1-smooth(s,0,.04));
    const open=lift*edge;
    return [(x+open*sin(t))*.001,(y+lift*sin(s*PI*.53)+s*s*(buzz?1.8:receding?3.8:short?7.7:9.5))*.001,
      (z+open*cos(t)-9*s*s)*.001];
  };
  const n=hero?138:high?(buzz?49:80):29;
  patch(n,hero?24:high?13:8,(u,v)=>{
    const t=(u-.5)*tau;
    const coverage=smooth(v,.007,.122)*(1-.72*bell((t-part)/.022)*(1-smooth(v,.24,.61)));
    const base=rgb(skin).clone().multiplyScalar(.69).lerp(rgb(hair),coverage);
    const shade=.78+.084*sin(16*t+v*4)+.086*cos(29*t-v*5)+.047*cos(t*71-v*11);
    const p=guide(t,v);
    const normal=[p[0]/.071**2,(p[1]-1.687)/.118**2,(p[2]+.009)/.105**2,.58];
    return [...p,base,'head','head',0,27,shade,u,v,normal];
  },true);
  if(!high){
    // Use the same root, part and lift as the portrait. A thin comb of
    // ribbons breaks the silhouette even at 12–15 metres.
    for(let i=0;i<38;i++){
      const theta=(i/38-.5)*tau+.043*cos(i*19.3);
      patch(1,4,(u,v)=>{
        const p=guide(theta+.093*(u-.5),-.013+.872*v,.9+1.81*sin(PI*v),.041*cos(i*3.9));
        return [...p,hair,'head','head',0,11,.84+.25*sin(i*6.18),u,v,
          [p[0]/.071**2,(p[1]-1.687)/.118**2,(p[2]+.009)/.105**2,.74]];
      });
    }
  }
  if(high){
    // Stagger two layers of bundles. Separate fibres at the edges.
    const count=hero?231:buzz?73:short?187:151;
    for(let i=0;i<count;i++){
      const t=(i/count-.5)*tau+.019*cos(i*12.4),side=Math.sign(t-part);
      const start=-.021+.157*rand(),width=.014+.063*rand();
      const length=.419+.44*rand(),h=.21+1.54*rand(),drift=(rand()-.5)*(short?.173:.115);
      const shade=.66+.49*rand(),phase=rand()*tau;
      const tint=receding&&i%4===3?0x63574b:hair;
      patch(2,hero?18:9,(u,v)=>{
        const s=start+length*v;
        // Keep increasing u in the same direction on both sides of
        // the part. Otherwise DoubleSide reverses the blended card normals.
        const q=side*Math.max(.011,abs(t-part)+side*(u-.5)*width*(1-v*.51)+.017*sin(phase+v*6.2))+part;
        const r=.49+h*sin(PI*v)+.094*sin(PI*u);
        const p=guide(q,s,r,drift);
        return [...p,tint,'head','head',0,11,shade,u,v,[p[0]/.071**2,(p[1]-1.687)/.118**2,(p[2]+.009)/.105**2,.73]];
      });
    }
    const wisps=hero?537:buzz?113:short||receding||fade?311:264;
    for(let i=0;i<wisps;i++){
      const t=(i/wisps-.5)*3.14,phase=rand()*tau,l=.061+.17*rand();
      const start=-(receding?.098:.048)*rand(),span=.00104+rand()*.00194;
      const h=.2+1.07*rand(),sway=(rand()-.5)*.133;
      patch(1,6,(u,v)=>{
        const q=t+span*(u-.5)+sway*sin(PI*v+phase*.18);
        return [...guide(q,start+v*l,.38+h*sin(PI*v)),hair,'head','head',0,15,1.42+.27*sin(phase),u,v];
      });
    }
    for(let i=0;i<(hero?98:buzz?0:53);i++){
      const t=tau*rand(),phase=rand()*tau,l=.32+.53*rand(),h=1.7+rand()*(short?3.2:5.12);
      patch(1,12,(u,v)=>{
        const q=t+.066*sin(phase+v*5)+.0024*(u-.5);
        return [...guide(q,.047+v*l,h*sin(PI*v)),hair,'head','head',0,15,1.14,u,v];
      });
    }
  }
  if(b.style!=='bun')return;
  // Coiled sections pass over and under the hair tie. Each tuft has its
  // own taper, lift and angular drift around an oblique axis.
  const turns=hero?14:9;
  const bun=(theta,v,h=0)=>{
    const a=theta+v*1.108+.11*sin(3*theta+v*.7),t=tau*v;
    const knot=.029+.0047*cos(3*a+.4)+.0026*sin(7*a-t);
    const d=.022+h+.0027*sin(5*a+t);
    const r=knot+d*cos(t),x=r*sin(a),z=r*cos(a),y=d*1.48*sin(t);
    return [.007+x+.23*y,1.77+.83*y-.531*z+.0026*sin(3*a),-.087+.845*z+.523*y];
  };
  patch(hero?65:high?28:16,hero?33:high?16:9,(u,v)=>[...bun(u*tau,v,-.001),hair,'head','head',0,3,
    .59+.16*cos(tau*(u*turns-v*1.2)),u,v],true);
  if(!high)return;
  for(let j=0;j<turns;j++){
    const shift=j*tau/turns,rise=.0028+.0037*rand(),shade=.78+.52*rand();
    patch(hero?7:4,hero?31:17,(u,v)=>{
      const a=shift+(u-.5)*tau/turns*1.2+.31*v+.082*sin(tau*v+shift);
      const h=rise*sin(PI*u)*smooth(v,0,.139)*smooth(1-v,0,.142)-.0027;
      return [...bun(a,v+.439,h),hair,'head','head',0,3,shade*(.58+.52*sin(PI*u)),u,v];
    });
    for(let k=0;k<(hero?9:3);k++){
      const a=shift+(rand()-.5)*tau/turns*.78,loose=rand()*.0057;
      patch(2,hero?17:9,(u,v)=>{
        const q=a+.31*v+.082*sin(tau*v+shift)+(u-.5)*.094;
        const d=(rise+loose*sin(PI*v))*(.5+.5*sin(PI*v))+.00014;
        return [...bun(q,v+.439,d),hair,'head','head',0,11,shade*1.22,u,v];
      });
    }
  }
  if(hero)for(const side of sides)for(let i=0;i<24;i++){
    const phase=.65*rand()+side*.51,length=.06+.075*rand(),offset=.004*rand();
    const [x,y,z]=guide(side*1.04,.134,1.3);
    patch(1,14,(u,v)=>{
      const blend=smooth(v,0,.32),width=(u-.5)*(.00021+.00017*sin(i))*(1-v*v);
      return [mix(x,side*(.071+offset+.004*sin(8.5*v+phase)+width),blend),
        y-length*v,mix(z,.04+.006*sin(v*8+i*.145+side*.41),blend),hair,'head','head',0,15,1.4,u,v];
    });
  }
}
