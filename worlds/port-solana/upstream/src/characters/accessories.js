import {sides,tau,smooth,mix} from './rig.js';

// Small role-specific pieces are sewn into the same indexed mesh as the coat.
export function accessories(g,b,at,shirt,drape) {
  const {loft,oval,tube,patch,detail}=g;
  const worker=b.outfit==='construction', patrol=b.uniform, hood=b.outfit==='hoodie';
  const n=detail?20:10, gold=0xd2a55b;
  // Bake the phone into the same skinned draw. A dedicated bone stows it
  // inside the head until a call. No first-use draw or shader on the street.
  const ring=[[-.004,-.033],[.004,-.033],[.006,-.03],[.006,.03],[.004,.033],[-.004,.033],[-.006,.03],[-.006,-.03],[-.004,-.033]];
  const phone=[[-.069,0],[-.068,.93],[-.065,1],[.065,1],[.068,.93],[.069,0]];
  patch(8,5,(u,v,i,j)=>{
    const [y,k]=phone[j],[x,z]=ring[i];
    return [-.092+k*x,1.619+y,.026+k*z,0x252c31,'handset','handset',0,8,.75+.21*Math.sin(v*Math.PI)];
  },true);
  if(patrol||worker||b.outfit==='cap'||b.cap){
    const dye=worker?0xf0bd56:patrol?0x24344b:b.top;
    loft([[1.694,.086,.11,0,-.004],[1.71,.09,.114,0,-.005],[1.754,.089,.111],
      [1.79,.074,.086],[1.807,.045,.054],[1.818,0,0]],n,dye,'head',1);
    patch(n,3,(u,v)=>{
      const a=(u-.5)*2.17,x=.095*Math.sin(a);
      return [x,1.708-.022*Math.abs(Math.sin(a))-.013*v,.047+(.062+.061*v)*Math.cos(a),dye,'head','head',0,1,.85+.12*u];
    });
    if(patrol)oval(0,1.732,.111,.014,.017,.003,gold,'head',6,8,4);
  }
  if(b.shades) {
    const rim=b.seed%3===0?0x69533d:0x202126;
    for(const s of sides){
      oval(.034*s,1.656,.095,.028,.018,.007,0x222a2b,'head',8,n,6,(p,t)=>{
        p[2]-=.31*(Math.abs(p[0])-.034);
      });
      const curve=[];
      for(let j=0;j<=n;j++){
        const a=tau*j/n;
        curve.push([s*(.034+.028*Math.sin(a)),1.656+.018*Math.cos(a),.095-.009*Math.sin(a)]);
      }
      tube(curve,.0021,rim,'head',6,4);
      tube([[.06*s,1.666,.085],[.073*s,1.666,.064],[.079*s,1.664,-.009]],.0026,rim,'head',1,4);
    }
    tube([[-.008,1.661,.104],[0,1.663,.108],[.008,1.661,.104]],.002,rim,'head',6,4);
  }
  if(worker) {
    for(const y of [1.11,1.24]){
      let j=shirt.findIndex(p=>p[0]>y);
      const rows=[y-.016,y+.019].map(h=>{
        const a=shirt[j-1],b=shirt[j],t=(h-a[0])/(b[0]-a[0]);
        return [h,mix(a[1],b[1],t)+.006,mix(a[2],b[2],t)+.007];
      });
      loft(rows,n+8,0xd5d9d2,'chest',6,drape);
    }
    for(const s of sides)patch(2,12,(u,v)=>{
      const p=at(s*(.067+.043*u),1.044+.423*v,.006);p[3]=0xdce399;p[7]=1;return p;
    },false,s<0);
  }
  if(patrol){
    for(const s of sides){
      patch(4,5,(u,v)=>{
        const p=at(s*(.046+.078*u),1.282+.092*v,.006);
        p[3]=v>.79?0x374b64:0x293951;p[7]=1;return p;
      },false,s<0);
      const x=s*.086,y=1.351,z=at(x,y)[2];
      oval(x,y,z+.01,.004,.004,.002,gold,'chest',6,6,4);
    }
    const p=at(.084,1.395,.007);
    oval(p[0],p[1],p[2],.018,.022,.005,gold,'chest',6,8,5);
    oval(p[0],p[1],p[2]+.005,.01,.012,.002,0x425264,'chest',6,8,4);
  }
  if(hood){
    const radius=b.arm*.79;
    loft([[1.261,.058,.026,0,-.129],[1.287,.098,.045,0,-.134],[1.365,radius,.078,0,-.115],
          [1.438,radius,.068,0,-.104],[1.479,radius*.92,.071,0,-.073],[1.506,.092,.066,0,-.041],
          [1.514,.065,.05,0,-.021]],n,b.top,'chest',1,(p,t,j,v)=>p[8]=.78+.12*Math.sin(t*8+v*5));
    for(const s of sides){
      const draw=[];
      for(let j=0;j<10;j++){
        const p=at(s*(.044+.009*Math.sin(j*.49)),1.472-j*.019,.009);
        draw.push(p.slice(0,3));
      }
      tube(draw,.0026,0xe2dccc,'chest',1,4);
    }
  }
  if(b.outfit==='tee'&&b.seed%2) {
    for(let j=0;j<5;j++){
      const width=.067*Math.sqrt(1-((j-2)/3)**2);
      patch(9,2,(u,v)=>{
        const p=at(width*(2*u-1),1.24+.024*j+.017*v,.003);
        p[3]=[0x346678,0x427e85,0xe2c895,0xb96545,0xd5995e][j];p[7]=1;return p;
      });
    }
  }
  if(b.suit) {
    patch(4,9,(u,v)=>{
      const p=at((u-.5)*(.024+.019*(1-v)),1.317+v*.16,.013);
      p[3]=0x8c3e45;p[7]=1;return p;
    });
  }
  if(b.bag){
    const dark=0x533125, leather=b.seed%2?0x935433:0x633831;
    const z=at(-.101,1.135)[2]+.032;
    patch(3,18,(u,v)=>{
      const p=at(mix(-.135,.119,v)+.022*u,1.121+.343*v,.011);
      p[3]=dark;p[7]=1;p[8]=.74+.31*Math.sin(u*Math.PI);return p;
    });
    const shape=[[1.064,0],[1.064,.74],[1.068,.93],[1.079,1],[1.18,1],[1.189,.94],[1.195,.71],[1.195,0]];
    patch(detail?24:12,7,(u,v,i,j)=>{
      const [y,w]=shape[j],a=tau*u;
      const squircle=k=>Math.sign(k)*Math.abs(k)**.45;
      return [-.118+w*.108*squircle(Math.sin(a))+v*.015,y,z+.044*squircle(Math.cos(a))*w,
        j>2?leather:dark,'spine','spine',0,1,.81+.15*v];
    },true);
    patch(6,3,(u,v)=>{
      const t=u*2-1;
      return [-.108+.098*t,1.119+.072*v+.012*t*t,z+.046-.005*t*t,
        leather,'spine','spine',0,1,.74+.21*v];
    });
    oval(-.108,1.126,z+.048,.014,.01,.004,gold,'spine',6,8,4);
  }
}
