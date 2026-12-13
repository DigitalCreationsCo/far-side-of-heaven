// Continuous closest approach along a straight coasting leg against the static
// bounding spheres of the orbital sheet. No browser or GL context is required.
import * as THREE from 'three';
import {makeIce} from '../../planets/ice/index.js';
import {strike} from '../../planets/layout.js';
import {V} from '../math.js';
import {formation} from './layout.js';
import {rings} from './routes.js';
import {pathToFileURL} from 'node:url';
export function iceTest(){
 const field=makeIce({THREE,quality:'preview',seed:73193,sun:V(.68,.46,-.57),strike}).object;
 const points=[],transform=new THREE.Matrix4();
 for(const mesh of field.children){
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,transform);
     const c=V().setFromMatrixPosition(transform);
     points.push({c,r:transform.getMaxScaleOnAxis()});
   }
 }
 const scratch=V();
 return (flight,g)=>{
   let min=Infinity;
   for(const {p,velocity} of flight){
     const v=1/velocity.lengthSq();
     for(const {c,r} of points){
       scratch.subVectors(c,p);
       const t=Math.max(-7,Math.min(5,v*scratch.dot(velocity)));
       const d=scratch.addScaledVector(velocity,-t).length()-r;
       if(d<min)min=d;
     }
   }
   return min-(g<24?11:4);
 };
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const test=iceTest();
 const results=rings.map((lane,g)=>({g,d:test(formation(lane,g,true),g)}));
 console.log(results.sort((a,b)=>a.d-b.d).slice(0,10));
}
