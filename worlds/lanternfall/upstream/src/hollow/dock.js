import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { palette } from './metal.js';

const V=THREE.Vector3, Q=THREE.Quaternion;
const plusZ=new V(0,0,1), signs=[-1,1];
const a=[], shapes=new Map();
for(const x of signs) for(const y of signs) for(const z of signs) {
  a.push(new V(x*.5,y*.414,z*.414),new V(x*.414,y*.5,z*.414),new V(x*.414,y*.414,z*.5));
}
shapes.set('block',new ConvexGeometry(a));
shapes.set('box',new THREE.BoxGeometry());
shapes.set('rod',new THREE.CylinderGeometry(1,1,1,8).rotateX(Math.PI*.5));
shapes.set('sphere',new THREE.SphereGeometry(.5,32,21));

export function stream(seed) {
  let x=(seed|0)||92367301;
  return ()=>{x ^= x << 13; x ^= x >>> 17; x ^= x << 5;return (x>>>0)/4294967296};
}
function metal(mat,tint=1) {
  const p=palette[mat];
  if(!p)throw Error('Hollow: unknown material '+mat);
  const c=new THREE.Color(p[0]);
  if(tint>3) c.multiply(new THREE.Color(tint)); else c.multiplyScalar(tint);
  return [c,p[1],p[2],p[3]||0];
}
function rotation(r){
  if(r?.isQuaternion)return r;
  return r ? new Q().setFromEuler(new THREE.Euler(...r)) : new Q();
}
// The dock keeps prototypes immutable. Surface records vary across instances even
// within a single draw. Large swept hull sections are welded into one mesh per cut.
export function dock(parent, material, seed, sister=false, escort=false, cavity=null) {
  const rows=[new Map(),new Map(),new Map()], rand=typeof seed==='function'?seed:stream(seed);
  const faceP=[], faceC=[], faceM=[];
  let total=0;
  function push(kind,mat,p,size,rot,tint){
    const group=rows[b.level];
    let row=group.get(kind);
    if(!row)group.set(kind,row=[]);
    const matrix=new THREE.Matrix4().compose(new V(...p), rotation(rot), new V(...size));
    if(b.level===0||cavity?.close)cavity?.cast(matrix,kind);
    row.push([matrix,...metal(mat,tint)]);
    total++;
  }
  function stick(kind,m,u,v,w,h,c){
    const dir=new V(...v).sub(new V(...u));
    const len=dir.length();
    if(len<1e-5)return;
    const mid=new V(...u).addScaledVector(dir,.5);
    push(kind,m,mid.toArray(),[w,h,len],new Q().setFromUnitVectors(plusZ,dir.normalize()),c);
  }
  const b={
    rand, sister, level:0,
    box:(...args)=>push('box',...args),
    block:(...args)=>push('block',...args),
    sphere:(...args)=>push('sphere',...args),
    rod:(m,u,v,r,c)=>stick('rod',m,u,v,r,r,c),
    beam:(m,u,v,w,h,c)=>stick('box',m,u,v,w,h,c),
    tube(m,p,r0,r1,len,rot,tint) {
      const s=Math.max(r0,r1);
      if(s<1e-6)return;
      const k0=Math.round(r0/s*32),k1=Math.round(r1/s*32);
      const key='tube'+k0+','+k1;
      if(!shapes.has(key))shapes.set(key,new THREE.CylinderGeometry(k1/32,k0/32,1,24,1,true).rotateX(Math.PI*.5));
      push(key,m,p,[s,s,len],rot,tint);
    },
    ring(m,p,r,t,rot,tint) {
      const bucket=Math.round(Math.log(t/r)*5);
      const key='ring'+bucket;
      if(!shapes.has(key))shapes.set(key,new THREE.TorusGeometry(1,Math.exp(bucket/5),6,32));
      push(key,m,p,[r,r,r],rot,tint);
    },
    patch(m,points,tint) {
      const [c,rough,met,id]=metal(m,tint);
      for(let j=1;j<points.length-1;j++){
        faceP.push(...points[0],...points[j],...points[j+1]);
        for(let i=0;i<3;i++){faceC.push(c.r,c.g,c.b);faceM.push(rough,met,id)}
      }
    },
    loft(m,sections,tint) {
      const [c,rough,met,id]=metal(m,tint);
      cavity?.loft(sections);
      const profile=sections.map(([z,x,y,w,h,k=.32])=>{
        const u=w*(1-k), v=h*(1-k);
        return [[w,v],[u,h],[-u,h],[-w,v],[-w,-v],[-u,-h],[u,-h],[w,-v]].map(([dx,dy])=>[x+dx,y+dy,z]);
      });
      function triangle(x,y,z) {
        faceP.push(...x,...y,...z);
        for(let i=0;i<3;i++){faceC.push(c.r,c.g,c.b); faceM.push(rough,met,id)}
      }
      for(let j=1;j<profile.length;j++){
        const f=profile[j-1],r=profile[j];
        for(let i=0;i<8;i++){
          const n=(i+1)%8;
          triangle(f[i],f[n],r[i]);triangle(f[n],r[n],r[i]);
        }
      }
      const f=profile[0],r=profile.at(-1);
      for(let i=1;i<7;i++){triangle(f[0],f[i+1],f[i]);triangle(r[0],r[i],r[i+1]);}
    },
    finish(){
      if(faceP.length){
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.Float32BufferAttribute(faceP,3));
        g.setAttribute('color',new THREE.Float32BufferAttribute(faceC,3));
        g.setAttribute('alloy',new THREE.Float32BufferAttribute(faceM,3));
        g.computeVertexNormals();
        const mesh=new THREE.Mesh(g,material);
        mesh.castShadow=mesh.receiveShadow=true; mesh.name='Hollow · pressure castings';
        parent.add(mesh);
      }
      rows.forEach((group,l)=>{
        if(!group.size)return;
        let container=parent;
        if(l){
          const lod=new THREE.LOD();
          parent.add(lod);
          container=new THREE.Group();
          if(cavity?.close){
            lod.position.set(103.2,94.6,278.1);
            container.position.copy(lod.position).negate();
          }
          lod.addLevel(container,0);
          lod.addLevel(new THREE.Group(),cavity?.close?(l===1?2800:340):escort?(l===1?2300:535):(l===1?4850:1490));
        }
        for(const [kind,row] of group){
          const proto=shapes.get(kind);
          const g=new THREE.BufferGeometry();
          g.index=proto.index;
          if(!proto.attributes.color)proto.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(proto.attributes.position.count*3).fill(1),3));
          g.setAttribute('color',proto.attributes.color);
          g.setAttribute('position',proto.attributes.position);
          g.setAttribute('normal',proto.attributes.normal);
          const alloy=new Float32Array(row.length*4);
          const mesh=new THREE.InstancedMesh(g,material,row.length);
          for(let i=0;i<row.length;i++){
            const [matrix,c,r,m,id]=row[i];
            mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,c);
            const e=matrix.elements;
            const span=Math.min(Math.max(Math.abs(e[0]),Math.abs(e[1]),Math.abs(e[2])),Math.max(Math.abs(e[8]),Math.abs(e[9]),Math.abs(e[10])));
            const mayTile=kind==='block'&&span>8&&l<2;
            alloy.set([r,m,id,mayTile?Math.min(1,span*.04):0],i*4);
          }
          g.setAttribute('alloy',new THREE.InstancedBufferAttribute(alloy,4));
          mesh.castShadow=l===0; mesh.receiveShadow=true;
          mesh.name='Hollow · '+kind+' / '+l;
          mesh.computeBoundingSphere();
          container.add(mesh);
        }
      });
      return total;
    }
  };
  return b;
}
