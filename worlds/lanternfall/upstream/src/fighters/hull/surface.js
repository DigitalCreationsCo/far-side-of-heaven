import * as T from 'three';
import {v,normal} from '../shape.js';

export function rng(seed=73193){
 let value=seed|0;
 return ()=>{value^=value<<13;value^=value>>>17;value^=value<<5;return (value>>>0)/4294967296};
}
const boltAxis=v(0,1,0);
import {pins as pinSet} from './pin.js';
export class Skin{
 constructor(paint,seed){
   this.paint=paint;this.random=rng(seed);this.bolts=[];this.partCount=0;
   this.p=[];this.n=[];this.c=[];this.w=[];this.index=[];
 }
 stud(position,direction,size=1){
   const q=new T.Quaternion().setFromUnitVectors(boltAxis,direction);
   this.bolts.push(new T.Matrix4().compose(position,q,v(size,size,size)));
 }
 // A panel is a curved machined plate. Rolled edges drop down to the dark subskin.
 patch(fn,u0,u1,a0,a1,colour,opt={}){
   const {seam=.010,bevel=.009,high=.018,base=false,subU,subA,scale=1,heat=()=>0,ao=()=>1,flip=false,bolts=true}=opt;
   const p=fn((u0+u1)*.5,a0), q=fn((u0+u1)*.5,a1);
   const L=fn(u0,(a0+a1)*.5).distanceTo(fn(u1,(a0+a1)*.5)),W=p.distanceTo(q);
   const grid=(l,n)=>{
     if(base)return Array.from({length:n+1},(_,i)=>i/n);
     const g=Math.min(.13,.5*seam/l),b=Math.min(.094,bevel/l);
     return [g,...Array.from({length:n+1},(_,i)=>g+b+(1-2*(g+b))*i/n),1-g];
   };
   const U=grid(L,subU||Math.min(16,Math.max(2,Math.ceil(L/.235)))), A=grid(W,subA||Math.min(16,Math.max(3,Math.ceil(W/.125))));
   const first=this.p.length/3, nu=U.length, na=A.length;
   const tint=new T.Color(colour);
   if(!base){
     const l=.895+this.random()*.153;
     tint.multiplyScalar(l);
     tint.r*=.98+.045*this.random();tint.b*=.956+.072*this.random();
     ++this.partCount;
   }
   for(let i=0;i<nu;i++) for(let j=0;j<na;j++){
     const outerI=!base&&(i===0||i===nu-1), outerJ=!base&&(j===0||j===na-1),rim=outerI||outerJ;
     const corner=outerI&&outerJ;
     const du=U[i]+(corner?(i?-1:1)*Math.min(bevel*.66/L,.056):0);
     const da=A[j]+(corner?(j?-1:1)*Math.min(bevel*.66/W,.056):0);
     const u=u0+(u1-u0)*du,a=a0+(a1-a0)*da;
     const pos=fn(u,a),n=normal(fn,u,a).multiplyScalar(flip?-1:1);
     const pt=pos.clone().addScaledVector(n,high-(rim?bevel*.87:0));
     const b=n.clone();
     if(outerI)b.addScaledVector(fn(u+.0007,a).sub(fn(u-.0007,a)).normalize(),(i?1:-1)*.92);
     if(outerJ)b.addScaledVector(fn(u,a+.0007).sub(fn(u,a-.0007)).normalize(),(j?1:-1)*.92);
     b.normalize();
     const shade=ao(pos,u,a)*(rim?.7:1);
     this.p.push(pt.x,pt.y,pt.z);this.n.push(b.x,b.y,b.z);
     this.c.push(tint.r*shade,tint.g*shade,tint.b*shade);
     this.w.push(base?1:Math.min(du*L,(1-du)*L,da*W,(1-da)*W,.25),heat(pos,u,a),base?0:1);
     if(i&&j){
       const k=first+i*na+j;
       if(!flip)this.index.push(k-na-1,k-1,k,k-na-1,k,k-na);
       else this.index.push(k-na-1,k,k-1,k-na-1,k-na,k);
     }
   }
   if(!base&&bolts&&Math.min(W,L)>.132*scale){
     for(const i of [0,1])for(const j of [0,1]){
       const m=Math.min(.235,.041*scale/L),k=Math.min(.235,.038*scale/W);
       const u=u0+(u1-u0)*(i?1-m:m),a=a0+(a1-a0)*(j?1-k:k),n=normal(fn,u,a).multiplyScalar(flip?-1:1);
       this.stud(fn(u,a).addScaledVector(n,high+.0006),n,scale);
     }
   }
 }
 finish(name,body=false){
   const g=new T.Group();g.name=name;g.userData={parts:this.partCount,fasteners:this.bolts.length};
   if(body)for(let k=2;k<this.w.length;k+=3)this.w[k]*=2;
   const geo=new T.BufferGeometry();
   for(const [key,values] of [['position',this.p],['normal',this.n],['color',this.c],['patina',this.w]])geo.setAttribute(key,new T.Float32BufferAttribute(values,3));
   geo.setIndex(this.index);
   const mesh=new T.Mesh(geo,this.paint);mesh.name=name+' / ceramic skin';mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
   if(this.bolts.length){
     // The orbit inspector looks for "locking pins". Limit that selection
     // to exposed crowns with headroom for its lens, clear of moving spars.
     const exposed=[],other=[];
     for(const matrix of this.bolts){
       const e=matrix.elements;
       const crown=body&&Math.abs(Math.abs(e[12])-2.05)<.096&&e[13]>1.30&&e[14]>2.51&&e[14]<3.79;
       (crown?exposed:other).push(matrix);
     }
     for(const group of [exposed,other])if(group.length){
       const pins=pinSet(group.length,group===exposed);
       pins.name=name+(group===exposed?' / locking pins':' / ceramic panel studs');
       group.forEach((m,i)=>pins.setMatrixAt(i,m));pins.receiveShadow=true;g.add(pins);
     }
   }
   return g;
 }
}
export const ceramic=0xd7d9d5,blue=0x174794,deep=0x102c5c,gold=0xf3a23b,shoe=0x43494b,under=0x171e22;
export const gauss=x=>Math.exp(-x*x);
