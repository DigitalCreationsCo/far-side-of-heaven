import * as T from 'three';

export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const TAU=2*Math.PI;
export const C=(h,s=1)=>new T.Color(h).multiplyScalar(s);
export const dir=(a,d=1,h=0)=>V(d*Math.cos(a),h,d*Math.sin(a));
export const axisY=V(0,1,0);

// Indexed geometry builder, shared by the plant and marine workshops.
// Each tile has a small gutter so filtered alpha silhouettes don't bleed.
export class Form {
  constructor(tiles=4) {
    this.tiles=tiles;this.pos=[];this.col=[];this.uv=[];this.indices=[];this.flex=[];
  }
  point(p,c,t,u,v,w=0) {
    const k=this.pos.length/3, n=this.tiles;
    this.pos.push(p.x,p.y,p.z);
    if(!c.isColor)c=C(c);
    this.col.push(c.r,c.g,c.b);
    this.uv.push(((t%n)+.02+u*.96)/n,1-(Math.floor(t/n)+.98-v*.96)/n);
    this.flex.push(w);
    return k;
  }
  // Signed emission selects a biological structure. Positive values mark
  // local tissue, -1 marks a banded stem and -2 a distant frond midrib.
  glow(start,strength,hue=0){
    this.glands??=[];
    for(let i=start;i<this.flex.length;i++){
      this.glands[i*2]=strength;this.glands[i*2+1]=hue;
    }
  }
  face(a,b,c,d) {
    this.indices.push(a,b,c);
    if(d!==undefined)this.indices.push(a,c,d);
  }
  quad(a,b,c,d,color,t=0,w=0) {
    const i=this.point(a,color,t,0,0);
    this.point(b,color,t,1,0);
    this.point(c,color,t,1,1,w);
    this.point(d,color,t,0,1,w);
    this.face(i,i+1,i+2,i+3);
  }
  tube(a,b,r0,r1,c,t=0,n=7,caps=false) {
    const tangent=b.clone().sub(a).normalize();
    const x=V().crossVectors(tangent,Math.abs(tangent.z)<.94?V(0,0,1):axisY).normalize();
    const z=V().crossVectors(x,tangent);
    const s=this.pos.length/3;
    for(let j=0;j<=n;j++) {
      const phi=TAU*j/n;
      const v=x.clone().multiplyScalar(Math.cos(phi)).addScaledVector(z,Math.sin(phi));
      const k=this.point(a.clone().addScaledVector(v,r0),c,t,j/n,0);
      this.point(b.clone().addScaledVector(v,r1),c,t,j/n,1);
      if(j)this.face(k-2,k-1,k+1,k);
      if(caps && j>1){this.face(s,k-2,k);this.face(s+1,k+1,k-1);}
    }
  }
  ball(p,rx,ry,rz,c,t=0,n=7,l=5) {
    for(let i=0;i<=l;i++)for(let j=0;j<=n;j++) {
      const a=TAU*j/n,b=Math.PI*(i/l-.5);
      const k=this.point(V(rx*Math.cos(a)*Math.cos(b),ry*Math.sin(b),rz*Math.sin(a)*Math.cos(b)).add(p),c,t,j/n,i/l);
      if(i&&j)this.face(k-n-2,k-1,k,k-n-1);
    }
  }
  box(p,w,h,d,c,t=0,yaw=0,pitch=0,roll=0) {
    const e=new T.Euler(pitch,yaw,roll,'YXZ');
    const a=[];
    for(let i=0;i<8;i++)a.push(V((i&1?.5:-.5)*w,(i&2?.5:-.5)*h,(i&4?.5:-.5)*d).applyEuler(e).add(p));
    for(const [i,j,k,l] of [[4,5,7,6],[1,0,2,3],[5,1,3,7],[0,4,6,2],[6,7,3,2],[0,1,5,4]])this.quad(a[i],a[j],a[k],a[l],c,t);
  }
  lamp(p,w,h,d,color,strength) {
    const base=this.flex.length;
    this.box(p,w,h,d,color);
    this.flex.fill(-strength,base);
  }
  geometry() {
    const g=new T.BufferGeometry();
    for(const [name,data,size] of [['position',this.pos,3],['color',this.col,3],['uv',this.uv,2],['flex',this.flex,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    if(this.glands){
      const data=new Float32Array(this.flex.length*2);
      for(let i=0;i<this.glands.length;i++)data[i]=this.glands[i]||0;
      g.setAttribute('glands',new T.BufferAttribute(data,2));
    }
    g.setIndex(this.indices);
    g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}

export function atlas(n,draw,tileSize=512) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n*tileSize;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<n*n;i++) {
    ctx.save();ctx.translate(i%n*tileSize,Math.floor(i/n)*tileSize);
    ctx.scale(tileSize/512,tileSize/512);
    ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip();
    draw(ctx,i);ctx.restore();
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

export function stroke(ctx,color,width,x,y,X,Y,...end) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);
  if(end.length)ctx.quadraticCurveTo(X,Y,...end);else ctx.lineTo(X,Y);
  ctx.stroke();
}
