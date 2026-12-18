import {Form,V,C,dir,TAU} from './mesh.js';

// A folded leaf with a translucent midrib. The capillaries narrow towards
// the tip, leaving the blade itself available for diffuse sky lighting.
function leaf(f,p,a,length,h,width,col,light=0,hue=.13) {
  const side=dir(a+Math.PI*.5,width);
  const axis=t=>p.clone().add(dir(a,length*t,h*t+.32*length*Math.sin(Math.PI*t)));
  const tip=axis(1);
  for(let i=0;i<4;i++){
    const t=i/3,q=axis(t),s=Math.sin(t*Math.PI)**.74;
    const rib=q.clone().addScaledVector(side,-s);rib.y+=width*.22*s;
    const far=q.clone().addScaledVector(side,s);far.y+=width*.39*s;
    const shade=col.clone().multiplyScalar(.48+.67*t);
    const k=f.point(rib,shade,5,.03,t,t*.11);
    f.point(q,col,5,.5,t,t*.11);f.point(far,shade,5,.97,t,t*.11);
    if(i){f.face(k-3,k,k+1,k-2);f.face(k-2,k+1,k+2,k-1);}
  }
  if(light){
    const start=f.flex.length;
    for(let i=0;i<4;i++){
      const t=i/3,q=axis(t);q.y+=.002;
      const j=f.point(q.clone().addScaledVector(side,-.057),0xb4dfa7,5,.4,t,t*.11);
      f.point(q.addScaledVector(side,.057),0xcbdeb1,5,.56,t,t*.11);
      if(i)f.face(j-2,j,j+1,j-1);
    }
    f.glow(start,light,hue);
  }
  return tip;
}
function calyx(f,p,size,hue,r) {
  const a=r()*TAU;
  for(let j=0;j<6;j++){
    const rot=a+TAU*j/6;
    const l=dir(rot+1.57,size*.28),m=p.clone().add(dir(rot,size*.54,size*.26));
    const end=p.clone().add(dir(rot,size*(.86+.19*r()),size*(.67+.27*r())));
    const k=f.flex.length;
    f.quad(p,m.clone().sub(l),end,m.add(l),hue>.64?0xeabb79:0xbfdcf2,5,.054);
    f.glow(k,.23+.36*r(),hue);
  }
  const bulb=f.flex.length;
  f.ball(p.clone().add(V(0,size*.33,0)),size*.29,size*.54,size*.29,0xf9d796,5,5,3);
  f.glow(bulb,1.13,hue*.8+.2);
}

function rosette(r,lod) {
  const f=new Form();
  if(lod) {
    for(let i=0;i<3;i++){
      const w=dir(i*2.4,.47);
      f.quad(w.clone().negate(),w,w.clone().add(V(0,.66,0)),V(0,.66,0).sub(w),0x81aa7b,15,.27);
    }
    const k=f.flex.length;
    f.ball(V(0,.56,0),.063,.053,.063,0xd5dcff,5,4,2);f.glow(k,.46,.36);
    return f.geometry();
  }
  for(let i=0;i<18;i++){
    const a=i*2.4+r()*.34,t=i/18;
    const col=C([0x537459,0x75a269,0x2e604c,0x6c9686][i%4],.77+.48*r());
    leaf(f,V(0,-.037,0),a,.49-.31*t,.13+.39*t,.036+.05*r(),col,i%3===0?.28:0);
  }
  for(let i=0;i<4;i++){
    const p=dir(i*2.4,.09+.14*r(),.46+.23*r());
    f.tube(V(0,-.02,0),p,.009,.005,0x79aa61,5,4);
    calyx(f,p,.063+.045*r(),.32+.26*r(),r);
  }
  return f.geometry();
}

// Compact clusters have a common origin at the rim of the planter. Positive
// local Z points away from the wall so tendrils clear the structural fascia.
// Tiny waxy five-petalled flowers with upturned rims. Compensate for
// tendril elongation in Y so a blossom stays small on a ten-metre drop.
function vineFlower(f,p,phase,wild) {
  const size=.011+.009*(.5+.5*Math.sin(phase*3.1));
  const start=f.flex.length;
  const yaw=.81*Math.cos(phase*2.63);
  const across=dir(-yaw),forward=dir(Math.PI*.5-yaw);
  const base=p.clone().addScaledVector(forward,.011);
  const tip=(a,s,z)=>base.clone().addScaledVector(across,size*s*Math.cos(a))
    .add(V(0,size*.49*s*Math.sin(a),0)).addScaledVector(forward,size*z);
  for(let j=0;j<5;j++){
    const a=phase+j*TAU/5;
    const shade=C(wild?0xc49c89:j%2?0xe497ab:0xf4c1b6,.7+.27*Math.cos(phase+j));
    const mid=tip(a,.64,.18),end=tip(a,.97+.12*Math.sin(j+phase),.54);
    const l=tip(a-.54,.79,.53),r=tip(a+.54,.76,.41);
    const k=f.point(base,shade,5,.5,0);
    f.point(l,shade,5,0,.64);f.point(mid,shade,5,.5,.59);f.point(r,shade,5,1,.65);
    f.point(end,shade.clone().multiplyScalar(1.27),5,.5,1);
    f.face(k,k+1,k+2);f.face(k,k+2,k+3);f.face(k+1,k+4,k+2);f.face(k+2,k+4,k+3);
  }
  f.glow(start,wild?.128:.42,wild?.18:.89);
  const bud=f.flex.length;
  f.tube(base,base.clone().addScaledVector(forward,size*.69),size*.28,size*.15,0xffda76,5,4,true);
  f.glow(bud,wild?.24:.82,.95);
}

function hanging(r,lod,wild=false) {
  const f=new Form(),n=lod===2?4:lod===1?7:13;
  for(let i=0;i<n;i++){
    const x=(i+.15+.67*r())/n-.5,drop=.23+.76*r();
    let p=V(x,.02,.08);
    const length=lod===2?1:lod===1?3:7;
    for(let j=0;j<length;j++){
      const t=(j+1)/length;
      const q=V(x+.038*Math.sin(i*7+t*3.9),-t*drop,.096+.081*Math.sin(i*.21+2.26*t));
      const side=V((.083+.046*r())*(lod===2?1.52:1)*(1-t*.27),0,(r()-.5)*.16);
      const color=C(wild?0x688754:i%3?0x547e51:0x719856,(.7+r()*.38)*(1.26-.44*t));
      f.quad(q.clone().sub(side),q.clone().add(side),p.clone().add(side),p.clone().sub(side),
        color,lod===2?14:13,t*.091);
      if(!lod){
        f.tube(p,q,.003,.002,0x776642,5,3);
        const stem=q.clone().lerp(p,.37);
        const yaw=(i+j)%2?.43:2.79;
        leaf(f,stem,yaw,.071,-.024,.025,color);
        if(r()<.23){
          vineFlower(f,q,i*4.83+j*1.61,wild);
        }
      } else if(!wild&&i%3===1&&j===length-1){
        const k=f.flex.length;
        f.ball(q,.017,.009,.017,0xdfa5ac,5,4,2);f.glow(k,.37,.86);
      }
      p=q;
    }
  }
  return f.geometry();
}

function thicket(r,lod,edge=false) {
  const f=new Form();
  for(let i=0;i<(lod===2?4:lod?10:17);i++){
    const a=i*2.4,base=V((r()-.5)*.7,-.02,(r()-.5)*.43);
    const side=dir(a,lod===2?.47:.27);
    const tip=base.clone().add(dir(a+1.57,.17,.49+.57*r()));
    const col=C(i%3===0?0x8da884:0x628352,.74+.43*r());
    f.quad(base.clone().sub(side),base.clone().add(side),tip.clone().add(side),tip.clone().sub(side),col,7,.18);
    if(!lod){
      const mid=base.clone().lerp(tip,.72);
      f.tube(base,mid,.013,.006,0x7d7152,5,4);
      for(let j=0;j<4;j++)leaf(f,mid,a+j*1.57,.18,.16,.049,col,j===0?.31:0);
      if(i%3===1)calyx(f,tip,.065,.84,r);
    } else if(i%3===1){
      const k=f.flex.length;
      f.ball(tip,.025,.033,.026,0xffd687,5,4,2);f.glow(k,.51,.92);
    }
  }
  // Salt-tolerant arching shoots grow out over the exposed glass lip.
  // These bridge the rooted shrubs and the vines hanging down the fascia.
  if(edge&&lod<2){
    const n=lod?7:13;
    for(let i=0;i<n;i++){
      const x=(i+.15+.65*r())/n-.5,tall=.42+.37*r();
      const root=V(x,-.056,-.062),elbow=V(x+.051*(r()-.5),tall,.297);
      const tip=V(x+.19*(r()-.5),tall*(.63+.48*r()),.58+.16*r());
      const top=tip.clone().add(V(.1*(r()-.5),.19,-.026));
      const cup=tip.clone().add(V(.058*(r()-.5),-.47-.22*r(),.04));
      const side=V((lod?.24:.138)+.074*r(),.071*(r()-.5),.069*(r()-.5));
      const col=C(i%3?0x6f8c44:0x84a763,.72+.53*r());
      f.quad(cup.clone().sub(side),cup.clone().add(side),top.clone().add(side),top.clone().sub(side),
        col,i%4===0?9:6,.23);
      if(!lod){
        f.tube(root,elbow,.009,.004,0x655930,5,4);
        f.tube(elbow,tip,.004,.003,0x918253,5,3);
        f.quad(elbow.clone().sub(side),elbow.clone().add(side),tip.clone().add(side),tip.clone().sub(side),col,7,.27);
        for(let j=0;j<4;j++){
          const p=elbow.clone().lerp(tip,.24*j+.21);
          leaf(f,p,j%2?.39:2.68,.086+r()*.078,.081-.028*j,.032,col);
        }
        if(i%4===0)calyx(f,tip,.045,.34,r);
      }
    }
  }
  return f.geometry();
}

export function habitatLibrary(game,g,mat) {
  const make=(name,fn,lod)=>fn(game.rng('meridian:'+name+':'+lod),lod);
  g.species('lily',[[make('bud',rosette,0),mat,17,true,84],[make('bud',rosette,1),mat,76,false,1100]]);
  for(const [name,fn] of [['canopyBed',thicket],['rimBed',(r,l)=>thicket(r,l,true)],['pendant',hanging],['wildvine',(r,l)=>hanging(r,l,true)]]){
    g.species(name,[[make(name,fn,0),mat,28,true,56],[make(name,fn,1),mat,112,false,490],
      [make(name,fn,2),mat,426,false,1800]]);
  }
}

export function setback(game,lot,x,z,clearance=2) {
  if(lot.padId==null)return false;
  const p=game.city.pads?.[lot.padId];
  return p&&Math.hypot(p.x-x,p.z-z)<p.radius+clearance;
}

export function attachGardens(game,g,stats) {
  const buildings=game.buildings, r=game.rng('meridian:sky');
  const gardens=buildings?.skyGardens||[];
  let best=-Infinity,hero;
  for(const plot of gardens) {
    const {x,y,z,nx,nz,width,depth}=plot;
    if(!(width>.2&&depth>.12&&Number.isFinite(x+y+z+nx+nz)))continue;
    const angle=Math.atan2(nx,nz),count=Math.max(1,Math.ceil(width/3.45)),w=width/count;
    for(let j=0;j<count;j++){
      const offset=w*(j+.5)-width*.5, X=x+nz*offset,Z=z-nx*offset;
      const upper=depth>2.2&&y>65;
      // A deep sky court has room for mature specimens under the
      // canopy roof. Narrow planters carry smaller shrubs and saplings.
      const maturity=upper?Math.min(1,Math.max(0,(depth-2.75)*.5)):0;
      const h=upper?1.86+.99*r()+.87*maturity:.81+1.48*r();
      g.add('canopyBed',X,y-.042,Z,angle,w*.94,h,Math.min(depth*1.04,2.1));
      // Spire balconies have a wide solid rim below the planter. Drape
      // over it and root a second row of shrubs at the edge of the soil.
      const lip=depth*.5+(upper?.95:.086);
      const drop=upper?3.7+r()**1.3*6.81:Math.min(1.19+r()**2*4.9,Math.max(.56,y-2.05));
      if(r()<.89||upper)g.add('pendant',X+nx*lip,y,Z+nz*lip,angle,w*1.09,drop,upper?2.5:1.16);
      if(upper) {
        const margin=depth*.5-.08;
        g.add('rimBed',X+nx*margin,y-.04,Z+nz*margin,angle+.036,w*1.08,1.38+r()*.75+.69*maturity,2.51);
        if(j%2===0){
          const s=.52+.19*r()+maturity*.334;
          g.add(r()<.43?'tree2':'tree0',X,y-.05,Z,r()*TAU,s,s*(.94+r()*.48));
        }else if(r()<.65)g.add('palm4',X,y,Z,r()*TAU,.58+.2*maturity,.52+r()*.19+.14*maturity);
      }else if(j%3===1&&depth>1.39)g.add(r()<.5?'tree2':'tree0',X,y-.04,Z,r()*TAU,.42,.32+.34*r());
      if(j%2===0)g.add('lily',X+nx*depth*.24,y,Z+nz*depth*.24,angle,1.3,1.5);
      stats.skyClusters++;
    }
    const score=Math.min(width,31)+Math.min(depth,5)*2-Math.abs(y-238)*.11+
      nx*5+nz*2;
    if(y>11&&score>best){best=score;hero=plot;}
  }
  if(hero){
    const {x,y,z,nx,nz,width}=hero,d=Math.max(13.4,Math.min(30,width*.75));
    stats.terrace=[x,y,z,nx,nz,width,hero.depth];
    game.debug.addShot('vertical_forest',{pos:[x+nx*d-nz*d*.79,y+3.6,z+nz*d+nx*d*.79],target:[x,y+1.45,z],time:17.77});
  }
}
