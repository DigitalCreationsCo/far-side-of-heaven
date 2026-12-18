import {label} from './atlas.js';
import {TAU,PI,trim,rubber,alloy,black,steel,chrome,surface} from './geometry.js';

export function wheels(b,s){
  const {track,r,front,rear,bike,coupe,bus}=s;
  const lip=s.tyre[2]*.0127+.008;
  const n=b.high?54:b.mid?14:9;
  for(let i=0;i<(bike?2:4);i++){
    const half=bike?(i===0 ? .066:.097):s.tyre[0]*.0005;
    const k=bike?1:i%2?-1:1,z=i<(bike?1:2)?front:rear,x=track*k;
    b.move(bike?1+i*2:i+1,x,r,z);
    const profile=(rows,mat)=>b.panel(n,rows.length-1,mat,(u,v,_,j)=>{
      const [axial,rad]=rows[j];return [x+axial*k,r+rad*Math.cos(u*TAU),z+rad*Math.sin(u*TAU)];
    },k<0);
    const disc=(a,d,rad,mat,N=n)=>b.rod([x+k*a,r,z],[x+k*d,r,z],rad,mat,N);
    if(!b.high&&!bike){
      disc(-half,half,r,rubber,12);
      disc(half,half+.006,lip,steel,10);
      if(b.mid){
        disc(half+.007,half+.008,lip*.89,trim,10);
        for(let i=0;i<6;i++){
          const a=i*TAU/6,point=(t,off)=>[x+k*(half+.01),r+lip*t*Math.cos(a+off),z+lip*t*Math.sin(a+off)];
          b.quad(point(.09,-.51),point(.94,-.156),point(.94,.123),point(.09,.51),alloy);
        }
      }
      continue;
    }
    if(!b.mid){
      disc(-half,half,r,rubber);
      disc(half,half+.005,lip,steel);
      continue;
    }
    const shoulder=bike ? .46:.814;
    const side=[[half*.99,lip],[half*1.055,lip+.021],[half*1.06,r*.902],[half,r*.96],[half*shoulder,r]];
    profile([...side,[-half*shoulder,r],[-half,r*.96],[-half*1.04,r*.88],[-half,lip]],rubber);
    profile([[-half,lip],[half,lip],[half+.005,lip-.016],[half-.015,lip-.02]],alloy);
    disc(-half*.9,half*.41,lip-.015,black);
    disc(half*.38,half*.56,lip*.813,steel);
    const spokes=bike?6:bus?9:coupe?5:s.truck?6:s.suv||s.type==='police'?8:s.type==='compact'?5:7;
    const split=coupe||s.suv||s.type==='sedan';
    const machined=surface(0xd3d6d7,.224,.74,0,-1);
    for(let j=0;j<spokes;j++){
      const a=j*TAU/spokes;
      for(const fork of b.high&&split?[-1,1]:[1]){
        const offset=a+fork*(split ? .136:.053);
        if(b.high){
          // Tapered spoke web with polished bevels, a dark recessed face and a swept tip.
          const shape=(u,v)=>{
            const f=.16+.803*v,angle=a+(offset-a)*v*v;
            const dy=Math.cos(angle),dz=Math.sin(angle);
            const w=(split ? .016:.026)*(1-.4*v+.22*Math.cos(v*TAU));
            const y=lip*f*dy-u*w*dz,zz=lip*f*dz+u*w*dy;
            const depth=half-.027+.022*(1-(1-v)**3)-.006*Math.max(0,Math.abs(u)-.72)/.28;
            return [x+k*depth,r+y,z+zz];
          };
          b.grid(4,4,machined,(u,v,i)=>shape([-1,-.73,0,.73,1][i],v),k>0);
          for(const dir of [-1,1])b.grid(1,4,steel,(u,v)=>{
            const q=shape(dir,v);q[0]-=k*.023*u;return q;
          },k*dir>0);
        }else b.rod([x+k*(half+.002),r+lip*.126*Math.cos(a),z+lip*.126*Math.sin(a)],
          [x+k*(half-.018),r+lip*.956*Math.cos(offset),z+lip*.956*Math.sin(offset)],
          .023,alloy,4,.015,false);
      }
    }
    disc(half*.5,half-.014,.056,alloy,12);
    if(b.high){
      disc(half-.015,half-.009,.032,trim,14);
      for(let j=0;j<5;j++){
        const y=r+.043*Math.cos(j*TAU/5),zz=z+.043*Math.sin(j*TAU/5);
        b.rod([x+k*(half-.014),y,zz],[x+k*(half-.005),y,zz],.006,chrome,6);
      }
      const relief=surface(0x23262a,.763,.02);
      for(const a of [lip+.015,r*.904])profile([[half*1.064,a-.001],[half*1.063,a+.001]],relief);
      if(!bike){
        const ink=surface(0xffffff,.814,.037);
        for(const [angle,name] of [[0,'tyre'],[PI,'radial'],[1.58,'sport']]){
          b.grid(19,1,ink,(u,v)=>{
            const a=angle-k*(u-.5)*.734,rr=mixRadius(v);
            return [x+k*half*1.065,r+rr*Math.cos(a),z+rr*Math.sin(a)];
          },k<0,label(name));
        }
      }
      function mixRadius(v){return (lip+r*.912)*.5+(v-.5)*Math.min(.029,(r-lip)*.352);}
      for(const a of [-.68,-.24,.24,.68])profile([[half*a-.004,r+.0004],[half*a+.004,r+.0004]],black);
      for(let j=0;j<54;j++){
        const a=j*TAU/54;
        const p=(ra,aa,d)=>[x+k*d,r+ra*Math.cos(aa),z+ra*Math.sin(aa)];
        if(j%2===0){
          const ra=lip*(.693+.028*Math.cos(j*.75));
          b.grid(5,1,black,(u,v)=>p(ra+v*.005*Math.sin(u*TAU),a+v*.028*Math.cos(u*TAU),half*.565));
        }
        for(const dir of [-1,1]){
          b.grid(1,1,black,(u,v)=>p(r+.0009,a+u*.017+v*dir*.081,half*dir*(.13+.65*v)));
          b.grid(1,2,black,(u,v)=>p(r*(1.003-.04*v),a+u*.015+dir*(.081+.022*v),half*dir*(shoulder+.186*v)));
        }
      }
      b.move((bike?i*2:i)+11,x,r,z);
      b.box(x+k*half*.654,r+.024,z-lip*.685,.048,lip*.665,.065,surface(coupe?0xaf2718:0x565151,.35,.55),-.18,0,0,.014);
    }
    b.move();
  }
}
