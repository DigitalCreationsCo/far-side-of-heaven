import * as THREE from 'three';
import {shipyard,flatten,rotation,vec} from './kit.js';
import {technician} from './eva/index.js';
import {visorFinish} from './eva/visor.js';

// The suit meshes are shared across the whole fleet. Four draw batches up close,
// one at intermediate range. The nearest launch tech leans into the console.
const templates=new Map();
function template(frame,pose){
  if(templates.has(pose))return templates.get(pose);
  const {k,finish}=shipyard('EVA',58118);
  const p=pose===2?[0,0,10]:pose===0?[0,0,0]:[pose>0?142.45:113.55,-5.87,-266];
  const local=(kit,origin,r,scale)=>frame(kit,[0,0,0],r,scale);
  technician(k,local,p,null,1);
  const study=finish(),lod=new THREE.LOD(),near=new THREE.Group(),far=new THREE.Group();
  const bins=new Map();
  for(const m of study.children){
    if(m.name.includes('optical')){near.add(m.clone());continue}
    const kind=m.name.split('/').at(-1);
    if(!bins.has(kind))bins.set(kind,[]);
    const bin=bins.get(kind);
    if(m.isInstancedMesh){
      const p=new THREE.Matrix4();
      for(let j=0;j<m.count;j++){
        m.getMatrixAt(j,p);
        const o=new THREE.Mesh(m.geometry,m.material);
        p.decompose(o.position,o.quaternion,o.scale);
        const c=new THREE.Color();m.getColorAt(j,c);
        bin.push([o,c]);
      }
    }else bin.push([m,new THREE.Color(1,1,1)]);
  }
  for(const [kind,bin] of bins){
    const mesh=flatten(bin,bin[0][0].material);
    mesh.name='EVA / '+kind;
    mesh.castShadow=mesh.receiveShadow=kind!=='light';
    near.add(mesh);
  }
  const hulls=[];
  function volume(x,y,z,w,h,d,c,rz=0){
    const o=new THREE.Mesh(new THREE.SphereGeometry(.5,7,5));
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=rz;
    hulls.push([o,new THREE.Color(c)]);
  }
  volume(0,1.1,0,.61,.827,.45,0xbac7d4);
  volume(0,1.61,-.03,.476,.476,.476,0xe1e5e9);
  volume(0,1.63,-.119,.417,.352,.39,0x64442a);
  volume(0,1.1,.225,.51,.729,.32,0x5a7698);
  for(const s of [-1,1]){
    volume(.31*s,1.15,-.07,.207,.536,.223,0xb1c6cf,.25*s);
    volume(.144*s,.482,s*.047,.274,.90,.289,0xcbd1d2,.07*s);
    volume(.154*s,.099,.047*s-.054,.262,.204,.413,0x506176);
  }
  const mid=flatten(hulls,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58}));
  mid.name='EVA / distant';mid.castShadow=mid.receiveShadow=true;
  far.add(mid);
  lod.addLevel(near,0);lod.addLevel(far,108);lod.addLevel(new THREE.Group(),580);
  templates.set(pose,lod);
  return lod;
}
export function recruit(k,frame,p,r,scale){
  const v=vec(p);
  const radio=Math.abs(v.z+253.25)<.2 || Math.abs(v.z-60)<.1 || Math.abs(v.z-367.52)<.1 ||
    Math.abs(v.z+360.54)<.2 || (Math.abs(v.z-64)>.2 && Math.abs(v.z+246.84)>.2 && (Math.floor(Math.abs(v.z*8))%5===0));
  const pose=Math.abs(v.z+266)<.1?Math.sign((Math.abs(v.x)-128)*v.x):radio?2:0;
  const suited=template(frame,pose).clone();
  if (v.z< -96 && v.z> -269 && Math.abs(Math.abs(v.x)-128)<21)
    suited.getObjectByName('EVA / curved optical filter').material=visorFinish(true);
  suited.name='Warden / EVA technician';
  suited.position.copy(v);suited.quaternion.copy(rotation(r));suited.scale.setScalar(scale);
  k.root.add(suited);k.stats.crew++;
}
