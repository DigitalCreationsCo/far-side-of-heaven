import * as THREE from 'three';
import {skin} from './shell.js';
import {apron,archways,pressureGate} from './bay.js';
import {crews,cranes} from './rig.js';
import {transfer,overhaul} from './handling.js';
import {runnerWear} from './wear.js';

// Mirror local station coordinates onto the two sides of the carrier without
// negative instance scales or reversed normals in the lighting shader.
function station(k,S) {
  const P=(u,y,z)=>[S*(128+u),y,z];
  const R=r=>r?[r[0],r[1]*S,r[2]*S]:null;
  return {
    k,P,S,
    box:(p,d,c,r,a)=>k.box(P(...p),d,c,R(r),a),
    chip:(p,d,c,r,a)=>k.chip(P(...p),d,c,R(r),a),
    cyl:(p,r,l,c,o,a)=>k.cyl(P(...p),r,l,c,R(o),a),
    beam:(p,q,w,h,c,a)=>k.beam(P(...p),P(...q),w,h,c,a),
    pipe:(p,q,r,c,a)=>k.pipe(P(...p),P(...q),r,c,a)
  };
}
export function build(k) {
  const gates=[k.child('Flight deck gate / port leaves'),k.child('Flight deck gate / starboard leaves')];
  for(const S of [1,-1]) {
    const local=station(k,S);
    k.anchors.bays.push(new THREE.Vector3(...local.P(0,0,-268)));
    skin(local);
    apron(local);
    archways(local);
    pressureGate(k,S,gates);
    cranes(local);
    crews(local);
    transfer(local);
    overhaul(local);
    runnerWear(local);
  }
  return {
    launch(p) {
      const shift=19.44*THREE.MathUtils.smoothstep(p,0,1);
      gates[0].root.position.x=-shift;
      gates[1].root.position.x=shift;
    }
  };
}

