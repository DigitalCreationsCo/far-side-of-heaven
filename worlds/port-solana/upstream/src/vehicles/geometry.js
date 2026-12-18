import * as T from 'three';

export const PI=Math.PI, TAU=PI*2;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
const colors=new Map();
export function surface(hex, rough=.45, metal=.08, paint=0, lamp=0){
  if(!colors.has(hex))colors.set(hex,new T.Color(hex));
  return {c:colors.get(hex),rough,metal,paint,lamp};
}
export const paint=surface(0xffffff,.205,.375,1), rubber=surface(0x191b1e,.79),
  chrome=surface(0xd1d6d9,.19,.89), trim=surface(0x282c30,.37,.28),
  black=surface(0x0d1014,.63), shadow=surface(0x0a0b0e,.98,0),
  glass=surface(0x2d494f,.085,.29), alloy=surface(0xb8bcc2,.24,.84,0,-1),
  steel=surface(0x7d8183,.32,.73), leather=surface(0x393634,.61,0), ivory=surface(0xe4e2d8,.26,.31),
  head=surface(0xd2e8ee,.16,.56,0,1), red=surface(0xbe1016,.18,.43,0,2),
  brake=surface(0x73060c,.2,.3,0,3), reverse=surface(0xadb8c5,.19,.42,0,4),
  amber=surface(0xb6470e,.23,.3,0,5), blueLED=surface(0x0c45b6,.19,.24,0,6),
  redLED=surface(0xa11212,.2,.23,0,7), screen=surface(0xd4f3fa,.28,.15,0,8);
const noMotion=[0,0,0,0];
export class Builder {
  constructor(lod,scratch={}){
    this.lod=lod;this.high=lod===0;this.mid=lod<=1;
    this.scratch=scratch;
    this.count=this.used=0;
    this.motion=noMotion;this.seams=[];this.lofts=[];
    this.reserve(256,768);
  }
  move(code=0,x=0,y=0,z=0){this.motion=code?[x,y,z,code]:noMotion}
  reserve(vertices,indices){
    // The factory owns a pair of scratch buffers, one for each material.
    // The baked geometry copies only its occupied prefix. No transient
    // per-class JS arrays or spread arguments survive into the game.
    const cache=this.scratch;
    const stream=(name,n,Type)=>{
      let buf=cache[name];
      if(!buf||buf.length<n){
        const prev=buf;
        buf=cache[name]=new Type(2**Math.ceil(Math.log2(n)));
        if(prev)buf.set(prev);
      }
      this[name]=buf;
    };
    stream('xyz',3*vertices,Float32Array);
    stream('color',3*vertices,Float32Array);
    stream('finish',4*vertices,Float32Array);
    stream('pivot',4*vertices,Float32Array);
    stream('uv',2*vertices,Float32Array);
    stream('index',indices,Uint32Array);
  }
  vertex(p,m,uv){
    const i=this.count++,a=i*3,d=i*4,j=i*2;
    this.xyz[a]=p[0];this.xyz[a+1]=p[1];this.xyz[a+2]=p[2];
    this.color[a]=m.c.r;this.color[a+1]=m.c.g;this.color[a+2]=m.c.b;
    this.finish[d]=m.rough;this.finish[d+1]=m.metal;
    this.finish[d+2]=m.paint;this.finish[d+3]=m.lamp;
    this.pivot[d]=this.motion[0];this.pivot[d+1]=this.motion[1];
    this.pivot[d+2]=this.motion[2];this.pivot[d+3]=this.motion[3];
    this.uv[j]=uv?uv[0]:-1;this.uv[j+1]=uv?uv[1]:-1;
  }
  // Sample a rectangular patch with independent boundary normals at panel seams.
  grid(n,m,material,fn,flip=false,rect){
    const off=this.count,vertices=off+(n+1)*(m+1),indices=this.used+n*m*6;
    if(vertices*3>this.xyz.length||vertices*4>this.finish.length||vertices*2>this.uv.length||indices>this.index.length)
      this.reserve(vertices,indices);
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m;
      this.vertex(fn(u,v,i,j),material,rect&&[mix(rect[0],rect[2],u),mix(rect[1],rect[3],v)]);
      if(i&&j){
        const a=off+(j-1)*(n+1)+i-1,b=a+n+1;
        const f=this.used,out=this.index;this.used+=6;
        out[f]=a;out[f+1]=flip?b:a+1;out[f+2]=flip?a+1:b;
        out[f+3]=b;out[f+4]=flip?b+1:a+1;out[f+5]=flip?a+1:b+1;
      }
    }
  }
  // Use the panel derivatives to remove triangle-area bias while preserving
  // a different normal on either side of a stamped crease.
  loft(n,m,mat,fn,flip,slope){
    if(this.high)this.lofts.push({off:this.count,n,m,slope,flip});
    this.grid(n,m,mat,fn,flip);
  }
  // Join the normals across the closing ring of each tyre and machined rim.
  panel(n,m,mat,fn,flip){
    const first=this.count;
    this.grid(n,m,mat,fn,flip);
    if(!this.mid)return;
    for(let j=0;j<=m;j++){
      const i=first+j*(n+1);
      this.seams.push([i,i+n]);
    }
  }
  quad(a,b,c,d,mat,rect){
    this.grid(1,1,mat,(u,v)=>v?u?c:d:u?b:a,false,rect);
  }
  box(x,y,z,w,h,d,mat,rx=0,ry=0,rz=0,bevel=0){
    const q=(rx||ry||rz)?new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)):null;
    const v=new T.Vector3(),b=new T.Vector3(),size=[w*.5,h*.5,d*.5];
    const r=this.high?Math.min(bevel,...size)*.96:0, steps=r?3:1;
    for(let a=0;a<3;a++)for(const s of [-1,1]){
      const i=(a+1)%3,j=(a+2)%3;
      this.grid(steps,steps,mat,(u,t)=>{
        const f=(p,k)=>p===0?-size[k]:p===1?size[k]:(p<.5?-1:1)*(size[k]-r);
        v.setComponent(a,s*size[a]);v.setComponent(i,f(u,i));v.setComponent(j,f(t,j));
        if(r){
          for(let k=0;k<3;k++)b.setComponent(k,clamp(v.getComponent(k),r-size[k],size[k]-r));
          v.sub(b).setLength(r).add(b);
        }
        if(q)v.applyQuaternion(q);
        return [x+v.x,y+v.y,z+v.z];
      },s<0);
    }
  }
  // Surface of revolution about a segment. Radii may differ at the ends.
  rod(a,b,r,mat,n=8,r2=r,cap=true){
    if(!this.high)n=Math.min(n,this.mid?10:7);
    const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u=new T.Vector3(0,1,0);if(Math.abs(axis.y)>.95)u.set(1,0,0);
    u.cross(axis).normalize();const v=new T.Vector3().crossVectors(axis,u);
    const ring=(k,c,w)=>{const f=Math.cos(k*TAU)*w,g=Math.sin(k*TAU)*w;
      return [c[0]+u.x*f+v.x*g,c[1]+u.y*f+v.y*g,c[2]+u.z*f+v.z*g]};
    this.grid(n,1,mat,(k,t)=>ring(k,t?b:a,t?r2:r));
    if(cap)for(const e of [0,1])this.grid(n,1,mat,(k,t)=>ring(k,e?b:a,t*(e?r2:r)),!!e);
  }
  line(points,r,mat,n=5){
    if(this.high){
      // Parallel-transport the cross-section along the path. Shared rings prevent
      // daylight cracks and segmented reflections around curved window surrounds.
      const path=points.filter((p,i)=>!i||p.some((value,j)=>Math.abs(value-points[i-1][j])>1e-6));
      if(path.length<2)return;
      const normal=new T.Vector3(0,1,0),binormal=new T.Vector3(),tangent=new T.Vector3();
      this.grid(n,path.length-1,mat,(u,v,i,j)=>{
        if(!i){
          const a=path[Math.max(0,j-1)],d=path[Math.min(j+1,path.length-1)];
          tangent.set(d[0]-a[0],d[1]-a[1],d[2]-a[2]).normalize();
          if(Math.abs(normal.dot(tangent))>.999)normal.set(1,0,0);
          normal.addScaledVector(tangent,-normal.dot(tangent)).normalize();
          binormal.crossVectors(tangent,normal);
        }
        const c=r*Math.cos(TAU*u),s=r*Math.sin(TAU*u),p=path[j];
        return [p[0]+normal.x*c+binormal.x*s,p[1]+normal.y*c+binormal.y*s,p[2]+normal.z*c+binormal.z*s];
      });
      return;
    }
    if(r<.006)return;
    const step=this.mid?2:3;
    for(let k=0;k<points.length-1;k+=step)this.rod(points[k],points[Math.min(points.length-1,k+step)],r,mat,3,r,false);
  }
  blob(x,y,z,w,h,d,mat,n=12,m=7){
    if(!this.high){n=7;m=4}
    this.grid(n,m,mat,(u,v)=>{
      const a=u*TAU,t=(v-.5)*PI,c=Math.cos(t);
      return [x+w*Math.sin(a)*c,y+h*Math.sin(t),z+d*Math.cos(a)*c];
    });
  }
  geometry(){
    const g=new T.BufferGeometry();
    for(const [name,array,size] of [['position',this.xyz,3],['color',this.color,3],['finish',this.finish,4],
      ['pivot',this.pivot,4],['uv',this.uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(array.subarray(0,this.count*size),size));
    const Indices=this.count>65535?T.Uint32BufferAttribute:T.Uint16BufferAttribute;
    g.setIndex(new Indices(this.index.subarray(0,this.used),1));g.computeVertexNormals();g.computeBoundingSphere();
    const normals=g.getAttribute('normal'),sum=new T.Vector3(),q=new T.Vector3();
    // Nonuniform station spacing is essential at arch tangencies. Evaluate the
    // loft derivative directly there, avoiding the triangle area's normal bias.
    const tangent=new T.Vector3();
    for(const {off,n,m,slope,flip} of this.lofts){
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const id=off+j*(n+1)+i;
        const points=slope(i/n,j/m,i,j);
        if(!points)continue;
        const [a,b,c,d]=points;
        tangent.set(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
        q.set(c[0]-d[0],c[1]-d[1],c[2]-d[2]);
        tangent.cross(q).normalize().multiplyScalar(flip?-1:1);
        normals.setXYZ(id,tangent.x,tangent.y,tangent.z);
      }
    }
    for(const ids of this.seams.values())if(ids.length>1){
      sum.set(0,0,0);
      for(const id of ids)sum.add(q.fromBufferAttribute(normals,id));
      if(sum.lengthSq()<.001)continue;
      sum.normalize();
      for(const id of ids)normals.setXYZ(id,sum.x,sum.y,sum.z);
    }
    return g;
  }
}
