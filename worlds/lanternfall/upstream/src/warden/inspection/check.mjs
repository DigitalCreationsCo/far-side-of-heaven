import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWarden} from '../index.js';

const test=await createWarden({seed:73193});
const {ships:{carrier,frigates},update}=test;
const fleet=[carrier,...frigates];
assert.equal(frigates.length,6);
const visibleCount=object=>{let count=0;object.traverse(o=>{if(o.isInstancedMesh)count+=o.count});return count};
const matrix=new THREE.Matrix4(),inter=new THREE.Matrix4(),tmp=new THREE.Box3();
function digest(object){
  const hash=createHash('sha256');
  object.updateMatrixWorld(true);
  object.traverse(o=>{
    hash.update(JSON.stringify(o.matrixWorld.elements));
    if(!o.isMesh)return;
    const add=attr=>{
      if(!attr)return;
      const data=attr.array;
      assert.ok(data.every(Number.isFinite),o.name+' has non-finite attributes');
      hash.update(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
    };
    for(const attr of Object.values(o.geometry.attributes))add(attr);
    add(o.geometry.index);add(o.instanceMatrix);add(o.instanceColor);
    if(o.isInstancedMesh)for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);
      assert.ok(matrix.determinant()>0,o.name+' non-positive instance');
    }
    hash.update(JSON.stringify(o.material.color));
  });
  return hash.digest('hex');
}
const hashes=[];
for(const ship of fleet){
  const {anchors:a,stats}=ship.userData;
  const n=visibleCount(ship);
  assert.ok(n>=20000);assert.equal(n,stats.instances);
  assert.equal(a.engines.length,ship===carrier?4:2);
  for(const key of ['turrets','dishes','engines','bays','rcs'])for(const v of a[key])assert(v.isVector3&&v.toArray().every(Number.isFinite));
  assert.ok(a.turrets.length&&a.dishes.length);
  hashes.push(digest(ship));
  console.log(ship.name,n,'instances',stats.crew,'crew',stats.drones,'drones',a.turrets.length,'tracking pods',a.dishes.length,'dishes',stats.windowsAndLights,'luminous details');
}
assert.equal(new Set(hashes).size,7);
const second=await createWarden({seed:73193});
assert.deepEqual([second.ships.carrier,...second.ships.frigates].map(digest),hashes);
const rotor=carrier.children.find(o=>o.userData.deckRadius);
assert.equal(rotor.userData.deckRadius,188);
update(27);
const t0=rotor.rotation.z;
const before=digest(carrier);
update(28);
const omega=rotor.rotation.z-t0;
assert.ok(Math.abs(omega**2*188-9.80665)<1e-8);
update(0);update(27);assert.equal(digest(carrier),before);
update(48);assert.deepEqual(fleet.map(digest),hashes);
console.log('Rebuilt buffers and poses match at 0 and 48 s. Spin',omega,'rad/s');

// Triangle vs box test of the actual open and shut flight corridors.
// Early-out per batch and per transformed instance before checking triangles.
const tri=new THREE.Triangle();
function obstruction(leaf){
  const {anchors,set}=carrier.userData;
  set.launch(leaf);carrier.updateMatrixWorld(true);
  return anchors.bays.map(c=>{
    const zone=new THREE.Box3(new THREE.Vector3(c.x-10,-3.35,-708),new THREE.Vector3(c.x+10,7,-101));
    let contact=null;
    carrier.traverse(o=>{
      if(!o.isMesh||contact)return;
      const g=o.geometry,p=g.attributes.position;
      if(!g.boundingBox)g.computeBoundingBox();
      const count=o.isInstancedMesh?o.count:1;
      for(let i=0;i<count;i++){
        matrix.copy(o.matrixWorld);
        if(o.isInstancedMesh){o.getMatrixAt(i,inter);matrix.multiply(inter)}
        if(!tmp.copy(g.boundingBox).applyMatrix4(matrix).intersectsBox(zone))continue;
        const read=(v,j)=>v.fromBufferAttribute(p,g.index?g.index.getX(j):j).applyMatrix4(matrix);
        for(let j=0,len=g.index?.count??p.count;j<len;j+=3){
          read(tri.a,j);read(tri.b,j+1);read(tri.c,j+2);
          if(zone.intersectsTriangle(tri)){contact=o.name;return}
        }
      }
    });
    return contact;
  });
}
assert.deepEqual(obstruction(1),[null,null]);assert.deepEqual(obstruction(.6),[null,null]);
assert.ok(obstruction(0).every(x=>x?.includes('gate')));
console.log('Both 20 x 10.35 m forward corridors clear at .6 and 1, sealed at 0.');
const leaves=carrier.children.filter(o=>o.name.includes('Flight deck gate'));
const heat=fleet.map(ship=>ship.children.find(o=>o.material?.name==='Warden / heat exchangers').material);
function state(frame){
  update(frame/60);
  const result=[rotor.rotation.z,...leaves.map(o=>o.position.x),...heat.flatMap(m=>m.color.toArray())];
  assert.ok(result.every(Number.isFinite));return result;
}
const frames=Array.from({length:2880},(_,i)=>state(i));
for(let i=frames.length-1;i>=0;i--)assert.deepEqual(state(i),frames[i]);
assert.equal(leaves.length,2);
console.log('2,880 absolute states matched in reverse order.',rotor.userData.glazing);
