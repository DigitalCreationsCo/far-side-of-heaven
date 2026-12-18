import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {prepare} from './common.js';

// Combine painted parts into a single indexed mesh. All dimensions are metres.
const up=new T.Vector3(0,1,0);
export function form(){
  const bits=[],color=new T.Color();
  function part(g,paint,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);
    g.translate(x,y,z);
    const count=g.attributes.position.count,colors=new Float32Array(count*3);
    color.set(paint);
    for(let i=0;i<count;i++)color.toArray(colors,i*3);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.deleteAttribute('uv');
    if(!g.index)g.setIndex(Array.from({length:count},(_,i)=>i));
    bits.push(g);return g;
  }
  function box(c,x,y,z,w,h,d,...rot){return part(new T.BoxGeometry(w,h,d),c,x,y,z,...rot)}
  function oval(c,x,y,z,w,h,d,...rot){return part(new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z,...rot)}
  function tube(c,a,b,r,t=r,segments=8){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);
    const g=new T.CylinderGeometry(t,r,v.length(),segments);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    return part(g,c,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
  }
  function ring(c,x,y,z,r,w,rx=0,ry=0,rz=0){
    return part(new T.TorusGeometry(r,w,8,28),c,x,y,z,rx,ry,rz);
  }
  function finish(){
    const geo=mergeGeometries(bits);
    for(const g of bits)g.dispose();
    bits.length=0;geo.computeBoundingSphere();return geo;
  }
  return {part,box,tube,oval,ring,finish};
}

export function finishMaterial(game,props={}){
  return prepare(game,new T.MeshStandardMaterial({vertexColors:true,roughness:.68,...props}));
}
