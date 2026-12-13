import {V,unit,facing,rot} from '../math.js';
import {stage} from '../fleet/index.js';

// One leader and three staggered wing positions, scaled by flight class.
// All four hulls coast with the same velocity: no aerodynamic bank in vacuum.
export function formation(lane,group,ring){
  const [x,y,z,vx,vy,vz]=lane;
  const velocity=V(vx,vy,vz),heading=facing(velocity);
  const centre=V(x,y,z);
  if(!ring)centre.add(stage);
  const scale=(group>=24?.56:1)*(.91+.36*unit(group,647));
  const mirror=group%2?1:-1;
  const shape=[
    V(),
    V(-mirror*(31+15*unit(group,744)),18,47),
    V(mirror*(28+36*unit(group,593)),-12,65),
    V(-mirror*(41+49*unit(group,207)),26,106)
  ];
  return shape.map((offset,rank)=>{
    const p=centre.clone().add(offset.multiplyScalar(scale).applyQuaternion(heading));
    const q=heading.clone().multiply(rot(.10*(unit(rank+4*group,357)-.5),.067*(unit(rank+4*group,812)-.5)));
    return {p,q,velocity};
  });
}
export const slot=(side,i)=>side<0?13+(i>>2):i>=84?24+((i-84)>>2):i>>2;
