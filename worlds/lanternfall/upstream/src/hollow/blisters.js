import * as THREE from 'three';
import { mounts } from './rig.js';

const axisZ=new THREE.Vector3(0,0,1),sides=[-1,1];
// Original, nonfunctional forms for the broadside VFX origins.
export function blisters(b,section){
  for(const {section:i,pos,n} of mounts){
    if(i!==section)continue;
    const tangent=new THREE.Vector3().crossVectors(n,axisZ);
    const basis=new THREE.Matrix4().makeBasis(tangent,n,axisZ);
    const q=new THREE.Quaternion().setFromRotationMatrix(basis);
    const p=(x,y,z)=>pos.clone().addScaledVector(tangent,x).addScaledVector(n,y).addScaledVector(axisZ,z).toArray();
    const tile=(m,x,y,z,w,h,l,t)=>b.block(m,p(x,y,z),[w,h,l],q,t);
    const shaft=(m,a,c,r,t)=>b.rod(m,p(...a),p(...c),r,t);
    const collar=(m,a,c,r,t)=>shaft(m,[0,a,0],[0,c,0],r,t);
    collar('slate',-7,4,27);
    collar('copper',3,6,25);
    collar('black',6,8,24);
    const rq=new THREE.Quaternion().setFromUnitVectors(axisZ,n);
    b.ring('steel',p(0,6.1,0),24,.8,rq,.64);
    b.sphere('iron',p(0,8,0),[46,32,47],q,.67+b.rand()*.55);
    b.sphere('bronze',p(0,12,4),[40,29,33],q,.59+b.rand()*.47);
    for(const s of sides){
      tile('slate',s*13,15,-3,11,16,29,.74);
      tile('armor',s*14,17,-6,8,15,23,.78+b.rand()*.37);
      tile('copper',s*11,22,3,7,7,21,.8+b.rand()*.29);
      tile('black',s*16,18,-17,3,5,2);
      tile('crimson',s*16,18,-18.1,1.8,3.6,.62,.64);
      shaft('steel',[s*7,22,10],[s*5,30,-4],2.17,.52);
      b.level=1;
      for(let j=0;j<7;j++)tile(j===2?'bronze':'slate',s*18,19,j*2-11,.57,6,1.2,.71);
      b.level=0;
    }
    tile('iron',0,25,1,17,12,22,.83);
    tile('red',0,29,5,16,4,4);
    const tip=p(0,36,-27);
    const cap=new THREE.Vector3(...tip).sub(new THREE.Vector3(...p(0,25,0))).normalize();
    const k=new THREE.Quaternion().setFromUnitVectors(axisZ,cap);
    shaft('slate',[0,25,0],[0,33,-19.7],6.4);
    shaft('bronze',[0,32,-17],[0,35,-24.6],5);
    b.ring('iron',p(0,35,-24.6),4.7,1.27,k);
    shaft('black',[0,35,-24.6],[0,36,-27],3.5);
    shaft('crimson',[0,35.98,-26.96],[0,36.07,-27.16],1.67,.57);
    b.level=1;
    for(let j=0;j<34;j++){
      const a=j*2*Math.PI/34,x=Math.cos(a),z=Math.sin(a);
      shaft(j%5?'iron':'armor',[x*23.7,3.8,z*23.7],[x*23.7,8.1,z*23.7],1.65,.5+b.rand()*.62);
      b.level=2;
      shaft('steel',[x*23.7,8.1,z*23.7],[x*23.7,8.44,z*23.7],.59,.58);
      b.level=1;
    }
    b.level=0;
  }
}
