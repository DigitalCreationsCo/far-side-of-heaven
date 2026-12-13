import * as THREE from 'three';
import { bakeInterior } from './occlusion.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const P = (x,y,z)=>new THREE.Vector3(x,y,z);
export const pi=Math.PI, TAU=2*pi;
export const span=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
export const mix=(a,b,t)=>a+(b-a)*t;
export const sides=[-1,1];

const eye = new THREE.Quaternion();
const up = P(0,1,0), one=P(1,1,1);
const rotation = r=>!r ? eye : r.isQuaternion ? r :
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
const transform = (p,r,s=one)=>new THREE.Matrix4().compose(p,rotation(r),s);

export function tools(finishes) {
  const byMaterial=new Map();
  let origin=new THREE.Matrix4();
  function group(pos,rot,fn) {
    const base=origin;
    origin=origin.clone().multiply(transform(pos,rot));
    fn();
    origin=base;
  }
  function add(m,g,pos,rot,scale) {
    if (!byMaterial.has(m)) byMaterial.set(m,[]);
    if (pos) g.applyMatrix4(transform(pos,rot,scale));
    g.applyMatrix4(origin);
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    byMaterial.get(m).push(g);
    return g;
  }
  function block(m,p,w,h,d,r=.01,rot,steps=1) {
    return add(m,new RoundedBoxGeometry(w,h,d,steps,r),p,rot);
  }
  function oval(m,p,x,y,z,rot,n=16,v=10) {
    return add(m,new THREE.SphereGeometry(1,n,v),p,rot,P(x,y,z));
  }
  function link(m,a,b,r,n=10,r2=r) {
    const axis=b.clone().sub(a);
    const g=new THREE.CylinderGeometry(r2,r,axis.length(),n);
    return add(m,g,a.clone().lerp(b,.5),new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()));
  }
  function pipe(m,points,r,steps=14,n=7,closed=false) {
    const c=new THREE.CatmullRomCurve3(points,closed);
    return add(m,new THREE.TubeGeometry(c,steps,r,n,closed));
  }
  function disk(m,p,axis,r,t,n=18,r2=r) {
    const dir=axis.clone().normalize().multiplyScalar(t*.5);
    return link(m,p.clone().sub(dir),p.clone().add(dir),r,n,r2);
  }
  function ring(m,p,axis,r,t,n=22,steps=6) {
    return add(m,new THREE.TorusGeometry(r,t,steps,n),p,
      new THREE.Quaternion().setFromUnitVectors(P(0,0,1),axis.clone().normalize()));
  }
  function grid(m,nu,nv,f,reverse=false) {
    const pts=[], idx=[];
    for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {
      const p=f(i/nu,j/nv);
      pts.push(p.x,p.y,p.z);
      if (j===nv || i===nu) continue;
      const a=i+j*(nu+1), b=a+1, c=b+nu,d=c+1;
      if(reverse) idx.push(a,c,b,b,c,d);
      else idx.push(a,b,c,b,d,c);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return add(m,geo);
  }
  function assemble() {
    const obj = new THREE.Group();
    obj.name='Pressure capsule / Warden';
    let count=0;
    for(const [mat,list] of byMaterial) {
      count+=list.length;
      const merged=mergeGeometries(list);
      if(mat!=='bubble') merged.setAttribute('color',new THREE.BufferAttribute(new Float32Array(merged.attributes.position.count*3).fill(1),3));
      const mesh=new THREE.Mesh(merged,finishes[mat]);
      mesh.name='Cockpit / '+finishes[mat].name;
      mesh.castShadow=mat!=='bubble';
      mesh.receiveShadow=true;
      mesh.userData.pieces=list.length;
      if(mat==='bubble') mesh.renderOrder=2;
      obj.add(mesh);
    }
    bakeInterior(obj.children);
    obj.userData.pieces=count;
    return obj;
  }
  return {group,block,oval,link,pipe,disk,ring,grid,assemble};
}

