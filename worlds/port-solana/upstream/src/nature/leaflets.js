import * as T from 'three';
import {V,dir,C} from './mesh.js';

// In the near crown, each pinna is an opaque, tapered ribbon. Its local
// offset from the midrib drives torsion independently of whole-tree sway.
export function articulated(f) {
  const hinges=[];
  let az=0;
  const point=(p,c,u,wing=0)=>{
    const k=f.point(p,c,5,.07+.8*u,.5+.41*wing,u);
    hinges[2*k]=az;hinges[2*k+1]=wing;
    return k;
  };
  function stem(a,b,r,R,col,t,u){
    const start=f.flex.length;
    f.tube(a,b,r,R,col,5,4);
    if(az>0&&u>.14)f.glow(start,.206+.076*u+.049*Math.sin(az*3.8),.08);
    for(let i=start;i<f.flex.length;i++){
      f.flex[i]=i%2===start%2?t:u;
      hinges[2*i]=az;hinges[2*i+1]=0;
    }
  }
  function finish(){
    const geo=f.geometry(),attribute=new Float32Array(f.flex.length*2);
    for(let i=0;i<hinges.length;i++)attribute[i]=hinges[i]||0;
    geo.setAttribute('hinge',new T.BufferAttribute(attribute,2));
    return geo;
  }
  return {point,stem,finish,turn(a){az=a;}};
}

function pinnate(f,joint,fr,r) {
  const {axis,start,angle,length:L,bend,pigment,dead,bank,fox}=fr;
  const {point,stem}=joint;
  const count=dead?44:fox?69:89;
  const radial=dir(axis,1),side=dir(axis+Math.PI/2,1);
  const points=[start],sections=13;
  const twig=dead?0x816044:0x9a994d;
  for(let j=1;j<=sections;j++){
    const t=j/sections,u=(j-.5)/sections;
    const beta=angle-bend*(.68*u+.32*u*u);
    const a=points[j-1];
    const b=a.clone().add(dir(axis+.126*Math.sin(axis+u*4.),Math.cos(beta)*L/sections,Math.sin(beta)*L/sections));
    points.push(b);
    const size=v=>.005+.038*(1-v)**2;
    stem(a,b,size(t-1/sections),size(t),C(twig,.66+.5*t),t-1/sections,t);
  }
  for(const sign of [-1,1])for(let i=0;i<count;i++){
    if(r()<(dead?.24:.042))continue;
    const t=.135+(i+r()*.7)/count*.856,u=t*sections,j=Math.floor(u);
    const p=points[j].clone().lerp(points[j+1],u-j);
    const envelope=Math.pow(Math.sin(Math.PI*(t-.075)/.925),.56);
    const fall=(dead?.5:0)+.73*r()+.31*sign*Math.sin(axis+t*8);
    const l=(.19+.82*envelope)*L*(fox?.143:.18)*(.69+.4*r())*(r()<.067?.52:1);
    const beta=angle-bend*(.68*t+.32*t*t);
    const roll=sign*(bank+.3*Math.sin(axis+t*4.6))+(fox?2.24*(r()-.5):.25*(r()-.5));
    const lean=.19+.37*t+(r()-.5)*.38+.048*Math.sin(t*28+axis);
    const width=(.0112+.007*r())*(.53+.47*envelope)*(fox?.86:1);
    const across=radial.clone().multiplyScalar(width*Math.cos(beta));
    across.y=width*(Math.sin(beta)+.32*Math.sin(roll*3.));
    const color=pigment.clone().multiplyScalar((.68+.65*r())*(.67+.42*t));
    const brown=dead||r()<.074;
    const tip=brown?C(0xa57b42,.78+r()*.6):color.clone().multiplyScalar(1.21);
    function blade(v) {
      const w=Math.cos(roll+.19)*sign*l*v*(1.-.22*v*fall);
      const q=p.clone().addScaledVector(side,w).addScaledVector(radial,l*v*lean*Math.cos(beta));
      q.y+=l*v*(.24+Math.sin(roll)+lean*Math.sin(beta)-(.43+.62*fall)*v);
      return q;
    }
    const base=color.clone().multiplyScalar(.43);
    const a=point(p.clone().sub(across),base,t),b=point(p.clone().add(across),base,t);
    const m=blade(.52),w=sign*l;
    const c=point(m.clone().add(across),color,t,w*.52);
    const d=point(m.clone().sub(across),color,t,w*.52);
    f.face(a,b,c,d);
    const q=blade(.84);across.multiplyScalar(.56);
    const e=point(q.clone().add(across),color,t,w*.84);
    const h=point(q.clone().sub(across),color,t,w*.84);
    f.face(d,c,e,h);
    if(r()<(dead?.39:.127)){
      const mid=point(q,color,t,w*.84);
      f.face(h,mid,point(blade(.95).addScaledVector(across,-1.7),tip,t,w*.95));
      f.face(mid,e,point(blade(1.06).addScaledVector(across,1.5),tip,t,w*1.06));
    }else f.face(h,e,point(blade(1),tip,t,w));
  }
}

// Palmate leaflets radiate from a curved costa. Adjacent blades share
// valleys for their lower third, then split into pleated, drooping fingers.
function palmate(f,joint,fr,r,medium) {
  const {axis,start,angle,length:L,pigment,dead,bank}=fr;
  const {point,stem}=joint;
  const out=dir(axis,Math.cos(angle),Math.sin(angle));
  const side=dir(axis+Math.PI/2,Math.cos(bank),Math.sin(bank));
  const normal=V().crossVectors(side,out).normalize();
  const l=L*(dead?.43:.54);
  const elbow=start.clone().addScaledVector(out,l*.48);elbow.y+=.061;
  const hub=start.clone().addScaledVector(out,l);hub.y-=.082;
  const wood=dead?0x80553c:0x909051;
  stem(start,elbow,.042,.03,wood,0,.217);
  stem(elbow,hub,.03,.018,wood,.217,.44);
  const radius=L*(dead?.52:.53);
  const blades=medium?10:31;
  const extent=(dead?.48:1.31)+r()*.23;
  const wobble=.08+.13*r();
  const reach=(a,t,pleat,slump)=>{
    const p=hub.clone().addScaledVector(side,radius*t*Math.sin(a)*.85)
      .addScaledVector(out,radius*t*(.77*Math.cos(a)+.23));
    p.addScaledVector(normal,radius*(.12*t*t+pleat));
    p.y-=radius*slump*t*t*t;
    return p;
  };
  const base=point(hub,pigment.clone().multiplyScalar(.49),.44);
  for(let i=0;i<blades;i++){
    const step=extent*2/blades,a=-extent+step*(i+.5);
    const depth=.39+.064*Math.cos(2*a);
    const length=(.83+.2*r())*(r()<(dead?.25:.08)?.48+.35*r():1);
    const slump=(dead?.56:.03)+wobble+r()*.37+.18*Math.abs(a);
    const col=pigment.clone().multiplyScalar(.66+r()*.57);
    const shadow=col.clone().multiplyScalar(.62),ridge=col.clone().multiplyScalar(1.37);
    const at=(a,t,k,s,c)=>point(reach(a,t,k,s),c,.44+.55*t,.85*Math.sin(a)*t);
    const A=at(a-step*.5,depth,-.018,.09,shadow),B=at(a,depth,.034,.09,ridge);
    const D=at(a+step*.5,depth,-.018,.09,shadow);
    f.face(base,A,B);f.face(base,B,D);
    if(!dead&&i%3===0){
      f.glow(B,.205,.09);f.glow(D,0);
    }
    const T=at(a+.013,length,.016,slump,col);
    if(medium){f.face(A,B,T);f.face(B,D,T);continue;}
    const l=length*.74;
    const u=at(a-step*.39,l,-.015,slump,shadow),v=at(a,l,.029,slump,ridge),w=at(a+step*.39,l,-.015,slump,shadow);
    f.face(A,u,v,B);f.face(B,v,w,D);
    f.face(u,T,v);
    const tip=r()<.64?at(a+step*.28,.94*length,.007,slump+.048,col):T;
    f.face(v,tip,w);
  }
}

const palette=[0x738253,0x607754,0x86935e,0x5d704b,0x718454,0x6d7b59];
function frondCard(f,fr,stamp,lod) {
  const {axis,start,angle,bend,length:L,pigment,dead,bank,fox}=fr;
  const first=f.flex.length;
  const segments=lod===1?9:4;
  const span=(stamp===3?.4:fox?.19:.168)*L;
  let p=start;
  const columns=lod===1?5:2;
  for(let j=0;j<=segments;j++){
    const t=j/segments,u=(j-.5)/segments;
    const beta=angle-bend*(.68*u+.32*u*u)*(stamp===3?.35:1);
    if(j)p=p.clone().add(dir(axis+.13*Math.sin(axis+u*4),L/segments*Math.cos(beta),L/segments*Math.sin(beta)));
    const roll=bank+.16*Math.sin(t*6+axis);
    const col=pigment.clone().multiplyScalar(.61+.73*Math.sqrt(t));
    for(let i=0;i<columns;i++){
      const a=i/(columns-1),s=2*a-1;
      // Project each half of the leaflet texture onto a bowed wing.
      const droop=.52+.19*Math.sin(axis+.85*s+8.*t)+.09*Math.sin(s*8.+25.*t);
      const extra=s*s*span*(stamp===3?.06:droop)-Math.abs(s)*span*.083;
      const v=p.clone().add(dir(axis+Math.PI*.5,span*s*Math.cos(roll),span*s*Math.sin(roll)-extra));
      v.add(dir(axis,.085*span*Math.abs(s)*Math.cos(3.9*t+axis)));
      const n=f.point(v,col,stamp,a,t,t);
      if(i&&j)f.face(n-columns-1,n-1,n,n-columns);
    }
  }
  if(!dead&&stamp!==3)f.glow(first,-2,.11);
}

export function fronds(k,O,profile,random) {
  const [,,,radius,total,stamp]=profile,fan=stamp===3,fox=k===4;
  const list=[];
  const r=random;
  const brown=k===3?33:k===2?6:k===0?4:2;
  for(let i=-brown;i<total;i++) {
    const dead=i<0,a=i*2.39996+.41*r(),t=i/total;
    const angle=dead?(fan?-1.52:-.86)+.56*r():-.48+1.97*t+.23*r();
    const bend=dead?.85:1.025+r()*.49;
    const length=radius*(.83+.28*r())*(dead?(fan?.53:.46)+.36*r():1-.18*t);
    const bank=(r()-.5)*(fan?.85:.66);
    const color=palette[Math.floor(r()*palette.length)];
    const pigment=dead?C([0xa57947,0x75533b,0xa68a62,0x927455][(-i)%4],.53+r()*.62):
      C(t<.17&&i%3===0?0xad9941:color,.67+r()*.35+.21*t);
    const y=dead?(k===3?1.41*i/brown:-.21):t*.47;
    const start=O.clone().add(dir(a,k===3&&dead?.194:.093,y));
    const fr={axis:a,angle,bend,length,bank,pigment,dead,start,fox};
    list.push(fr);
  }
  return list;
}

export function botanicalCrown(f,k,O,profile,random,leafRandom,lod=0) {
  const joint=articulated(f),stamp=profile[5],fan=stamp===3;
  for(const fr of fronds(k,O,profile,random)){
    joint.turn(fr.axis);
    if(fan&&lod<2)palmate(f,joint,fr,leafRandom,lod===1);
    else if(!lod)pinnate(f,joint,fr,leafRandom);
    else frondCard(f,fr,stamp,lod);
  }
  return joint;
}
