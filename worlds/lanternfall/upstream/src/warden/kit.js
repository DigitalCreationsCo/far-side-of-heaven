import * as THREE from 'three';
import {sequence,finishes,palette} from './surface.js';
import {outfit} from './outfit.js';

const X=new THREE.Vector3(1,0,0), Y=new THREE.Vector3(0,1,0), Z=new THREE.Vector3(0,0,1);
const axes=[X,Y,Z], signs=[-1,1];
export const vec=p=>p?.isVector3?p.clone():new THREE.Vector3().fromArray(p);
export const rotation=r=>r?.isQuaternion?r.clone():r?new THREE.Quaternion().setFromEuler(r.isEuler?r:new THREE.Euler(...r)):new THREE.Quaternion();
function triangles(coords) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.computeVertexNormals();return g;
}
// Six faces, twelve chamfered edge runs and eight corner facets.
function chamfer(){
  const p=[],edge=.453;
  const point=(i,s,t,u)=>axes[i].clone().multiplyScalar(.5*s)
    .addScaledVector(axes[(i+1)%3],t).addScaledVector(axes[(i+2)%3],u);
  function tri(a,b,c) {
    const n=b.clone().sub(a).cross(c.clone().sub(a));
    p.push(...a,...(n.dot(a)>0?[...b,...c]:[...c,...b]));
  }
  function quad(a,b,c,d){tri(a,b,c);tri(a,c,d)}
  for(let i=0;i<3;i++) for(const s of signs) {
    quad(point(i,s,edge,edge),point(i,s,edge,-edge),point(i,s,-edge,-edge),point(i,s,-edge,edge));
    for(const t of signs){
      const j=(i+1)%3;
      quad(point(i,s,t*edge,edge),point(i,s,t*edge,-edge),point(j,t,-edge,s*edge),point(j,t,edge,s*edge));
    }
  }
  for(const s of signs)for(const t of signs)for(const u of signs)
    tri(point(0,s,t*edge,u*edge),point(1,t,u*edge,s*edge),point(2,u,s*edge,t*edge));
  return triangles(p);
}
const geometries={
  box:chamfer(),chip:new THREE.BoxGeometry(1,1,1),
  tube:new THREE.CylinderGeometry(1,1,1,8,1,false).rotateX(Math.PI/2),
  cyl:new THREE.CylinderGeometry(1,1,1,16,1,false).rotateX(Math.PI/2),
  ball:new THREE.SphereGeometry(.5,12,8),
};
function loft(stations,cut){
  const verts=[],loops=stations.map(([z,w,h,x=0,y=0,c=cut])=>{
    const u=1-c;
    return [[1,-u],[1,u],[u,1],[-u,1],[-1,u],[-1,-u],[-u,-1],[u,-1]].map(([i,j])=>[x+w*i,y+h*j,z]);
  });
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    for(let s=1;s<loops.length;s++){
      const a=loops[s-1],b=loops[s];
      verts.push(...a[i],...a[j],...b[j],...b[j],...b[i],...a[i]);
    }
    if(i>0&&i<7)verts.push(...loops[0][0],...loops[0][j],...loops[0][i],...loops.at(-1)[0],...loops.at(-1)[i],...loops.at(-1)[j]);
  }
  return triangles(verts);
}
function white(g){
  if(!g.attributes.color)g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(3*g.attributes.position.count).fill(1),3));
  return g;
}
export function flatten(entries,material){
  const size=entries.reduce((sum,[v])=>sum+(v.geometry.index?.count??v.geometry.attributes.position.count),0)*3;
  const position=new Float32Array(size),normal=new Float32Array(size),color=new Float32Array(size);
  let off=0;
  const norm=new THREE.Matrix3(),temp=new THREE.Vector3(),rgb=new THREE.Color();
  for(const [obj,tint] of entries){
    obj.updateMatrix();norm.getNormalMatrix(obj.matrix);
    const g=obj.geometry;
    if(!g.attributes.normal) g.computeVertexNormals();
    const {position:p,normal:n,color:c}=g.attributes;
    for(let i=0,l=g.index?.count??p.count;i<l;i++){
      const j=g.index?g.index.getX(i):i;
      temp.fromBufferAttribute(p,j).applyMatrix4(obj.matrix).toArray(position,off);
      temp.fromBufferAttribute(n,j).applyNormalMatrix(norm).toArray(normal,off);
      if(c)rgb.fromBufferAttribute(c,j).multiply(tint).toArray(color,off);else tint.toArray(color,off);
      off+=3;
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [key,array] of Object.entries({position,normal,color}))g.setAttribute(key,new THREE.BufferAttribute(array,3));
  return new THREE.Mesh(g,material);
}

// Instances are sorted by length. A distant escort can omit subpixel hardware without
// swapping its silhouette. Restore count immediately after each pass for other cameras.
function cullSmall(obj,lengths) {
  let all=obj.count,centre=new THREE.Vector3(),view=new THREE.Vector2();
  obj.computeBoundingSphere();
  obj.onBeforeRender=function(renderer,scene,camera){
    if(!camera.isPerspectiveCamera)return;
    centre.copy(obj.boundingSphere.center).applyMatrix4(obj.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const distance=-centre.z-obj.boundingSphere.radius;
    if(distance<=0)return;
    const height=renderer.getRenderTarget()?.height || renderer.getDrawingBufferSize(view).y;
    const threshold=.85*distance/(height*camera.projectionMatrix.elements[5]);
    let lo=0,hi=all;
    while(lo<hi) {
      const half=(lo+hi)>>>1;
      if(lengths[half]>=threshold)lo=half+1;
      else hi=half;
    }
    obj.count=lo;
  };
  obj.onAfterRender=()=>{obj.count=all};
}
export function shipyard(name,seed) {
  const rand=sequence(seed),tintRand=sequence(seed^0xac1),style=finishes(seed),builds=[];
  const anchors={engines:[],bays:[],turrets:[],rcs:[],dishes:[]},set={};
  const stats={instances:0,windowsAndLights:0,draws:0,parts:{},crew:0,drones:0,tracking:0};
  function colour(c,gain){
    const {tint,kind,power}=typeof c==='number'?{tint:new THREE.Color(c),kind:'coat',power:1}:palette[c]||{};
    if(!tint)throw Error('Unknown Warden finish '+String(c));
    const light=kind==='light';
    const b=gain??(light?.55+.86*tintRand():.86+.21*tintRand());
    return [kind,tint.clone().multiplyScalar(b*power)];
  }
  function mount(label,pos,rot){
    const root=new THREE.Group(),batches=new Map(),solids=new Map();
    root.name=label;
    if(pos)root.position.copy(vec(pos));if(rot)root.quaternion.copy(rotation(rot));
    const k={root,rand,anchors,set,stats};
    k.child=(id,p,r)=>{const child=mount(id,p,r);root.add(child.root);return child};
    function emit(type,p,size,c,r,gain){
      const [kind,col]=colour(c,gain),key=type+'/'+kind;
      if(!batches.has(key))batches.set(key,[]);
      const matrix=new THREE.Matrix4().compose(vec(p),rotation(r),vec(size));
      batches.get(key).push([matrix,col,Math.max(...size)]);
    }
    for(const type of ['chip','box','ball'])k[type]=(p,size,c,r,gain)=>emit(type,p,size,c,r,gain);
    k.cyl=(p,rad,len,c,r,gain)=>emit('cyl',p,[rad,rad,len],c,r,gain);
    function rod(type,from,to,x,y,c,gain){
      const p=vec(from),d=vec(to).sub(p),len=d.length();
      if(len<1e-6)return;
      const q=new THREE.Quaternion().setFromUnitVectors(Z,d.normalize());
      emit(type,p.addScaledVector(d,len/2),[x,y,len],c,q,gain);
    }
    k.pipe=(a,b,r,c,gain)=>rod('tube',a,b,r,r,c,gain);
    k.beam=(a,b,x,y,c,gain)=>rod('chip',a,b,x,y,c,gain);
    k.mesh=(geo,c,p,r,gain)=>{
      const [kind,col]=colour(c,gain);
      const mesh=new THREE.Mesh(geo,style.materials[kind]);
      if(p)mesh.position.copy(vec(p));if(r)mesh.quaternion.copy(rotation(r));
      if(!solids.has(kind))solids.set(kind,[]);
      solids.get(kind).push([mesh,col]);
      return mesh;
    };
    k.ring=(p,r,t,c,rot,gain)=>k.mesh(new THREE.TorusGeometry(r,t,6,r<1?20:r<7?36:64),c,p,rot,gain);
    k.hull=(stations,c,cut=.34)=>k.mesh(loft(stations,cut),c);
    Object.assign(k,outfit(k));
    builds.push(()=>{
      function add(obj,key){
        obj.name=label+' / '+key;
        obj.castShadow=obj.receiveShadow=!(key.endsWith('/light')||key.endsWith('/heat'));
        root.add(obj);stats.draws++;
      }
      for(const [key,batch] of batches){
        const [type,kind]=key.split('/');
        batch.sort((a,b)=>b[2]-a[2]);
        const obj=new THREE.InstancedMesh(white(geometries[type]),style.materials[kind],batch.length);
        const lengths=new Float32Array(batch.length);
        for(let i=0;i<batch.length;i++){
          const [mat,col,len]=batch[i];
          obj.setMatrixAt(i,mat);obj.setColorAt(i,col);lengths[i]=len;
        }
        stats.instances+=batch.length;
        stats.parts[key]=(stats.parts[key]??0)+batch.length;
        if(kind==='light')stats.windowsAndLights+=batch.length;
        if(batch.length>=170&&kind!=='light'&&kind!=='heat')cullSmall(obj,lengths);
        add(obj,key);
      }
      for(const [kind,entries] of solids)add(flatten(entries,style.materials[kind]),'skin/'+kind);
      batches.clear();solids.clear();
    });
    return k;
  }
  const main=mount(name);
  main.root.userData={anchors,set,stats};
  return {k:main,style,finish(){for(const assemble of builds)assemble();builds.length=0;return main.root}};
}
