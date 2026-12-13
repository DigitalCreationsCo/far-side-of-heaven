import * as THREE from 'three';
import { V,rot,Y,Z,ease,gate,local,path,facing,unit } from '../math.js';

export const stage=V(0,350000,-20000);
export const world=(x,y,z)=>V(x,y,z).add(stage);
export const flagship=t=>({pos:world(270,212,-5.6*Math.max(0,t-32.65)),quat:rot(Math.PI)});
export const carrier=t=>({pos:world(-345,96,3800-21*(t-27)),quat:rot(0)});
export const squadron=t=>({
  flagship:flagship(t),carrier:carrier(t),
  // The sister is still at the rings. The second orbital capital is a heavy escort.
  escorts:[
    [1370,430,1580,.44],[-925,-300,760,-.45],[1160,410,-1380,.32],
    [-1109,389,-1740,-.6],[80,-875,-1340,-.25],[-860,930,-530,.3]
  ].map(([x,y,z,d],i)=>({pos:world(x+(i-2)*3*(t-32),y,z+13*(t-32)),quat:rot(Math.PI-d,-.07,d*.55)})),
  frigates:[
    [640,-410,2280,.24],[-1140,585,2440,-.24],[-770,-320,1630,-.4],
    [410,750,1840,.3],[1390,-270,-210,.58],[1650,835,1595,.15]
  ].map(([x,y,z,d],i)=>({pos:world(x-(i-2)*4*(t-32),y,z-29*(t-32)),quat:rot(d,.04,-.24+d)}))
});
// The exit from the cloud tower and this track share velocity, pose and lens.
// Ship stays below the keel through the muzzle crossing. Port RCS fires ahead
// of the sideways burn, pulling outboard before climbing between the hot fins.
const course=path([
  [26.5,0,0,4410],[27,0,0,4200],[28.5,0,0,3570],[29.7,85,4,3020],
  [30.7,192,-2,2510],[31.75,265,-2,1875],[32.62,270,5,1265],
  [33.02,241,8,918],[33.63,5,20,306],[33.95,-50,75,-45],
  [34.34,-57,196,-445],[34.76,-53,232,-879],[35.2,-98,260,-1330],
  [36,-480,370,-2140],[37.1,-1430,545,-3260],[39,-3140,845,-5200],[41,-4940,1160,-7240]
]);
export function position(t){return world(...course(t));}
export function lead(t) {
  const pos=position(t);
  const vel=position(t+.026).sub(position(t-.026)).normalize();
  const quat=facing(vel)
    .multiply(rot(.26*gate(32.62,33,33.2,33.6,t)-.23*gate(33.6,33.85,34,34.21,t),
                  .23*gate(33.46,33.7,33.82,34.14,t),0));
  // Short recoil impulses following the two nose volleys.
  for(const at of [30.67,31.04]) pos.z+=Math.max(0,t-at)*.41;
  return {pos,quat,wings:.14,throttle:.23+.39*gate(27.2,27.8,30.4,31.6,t)+.51*gate(31.85,32.08,33.95,34.5,t)+.76*ease(35.12,35.66,t),
    doors:gate(33.76,34.21,34.66,34.98,t)};
}
// Eye offsets in spherical coordinates around the tracked fighter. U,V are
// desired screen coordinates of its centre, origin upper left. Pull focus to
// the dying capital once its exhaust plume meets the pursuer's contrail.
const dolly=path([
  // sec  radius bearing elevation FOV     u    v  camera twist
  [27,158,.214,.154,60,.69,.6,0],
  [27.49,125,.89,.229,62,.49,.61,.049],
  [28.11,104,1.73,.23,58,.32,.625,.069],
  [28.74,87,2.26,.232,44,.32,.62,.053],
  [29.13,74,2.51,.212,43,.3,.62,.042],
  [29.58,59,2.36,.22,55,.33,.56,.018],
  [30.14,38,.82,.38,54,.43,.53,-.047],
  [30.73,45,.17,.2,48,.62,.53,-.06],
  [31.46,80,-.12,.02,56,.54,.59,-.032],
  [32.38,65,-.23,-.19,64,.54,.60,.01],
  [32.74,59,-.23,-.3,67,.52,.60,.04],
  [33.32,44,-.85,-.34,61,.33,.55,.08],
  [33.96,48,-.59,.03,68,.29,.47,.06],
  [34.41,73,-1.23,.21,67,.37,.51,-.02],
  [34.88,78,-2.29,.32,66,.38,.51,-.04],
  [35.51,56,-3.08,.23,64,.69,.52,-.06],
  [36.15,48,-3.10,.19,54,.745,.53,-.05],
  [37.1,65,-2.835,.275,42,.75,.58,-.04],
  [38.27,123,-2.72,.26,31,.73,.62,.0],
  [39.2,107,-2.65,.24,27,.71,.60,.02],
  [40.32,41,-2.62,.23,31,.65,.52,.035],
  [41,24,-2.44,.32,49,.51,.45,.014]
]);
export function fleet(t){
  const hero=lead(t), [radius,a,b,fov,u,v,twist]=dolly(t);
  const pos=hero.pos.clone().addScaledVector(V(Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(a)*Math.cos(b)),radius);
  const h=Math.tan(fov*Math.PI/360);
  const gateRay=V((2*u-1)*.8*h,(1-2*v)*h,-1).normalize();
  const q=facing(hero.pos.clone().sub(pos)).multiply(rot(0,0,twist))
    .multiply(new THREE.Quaternion().setFromUnitVectors(gateRay,V(0,0,-1)));
  const camera={pos,up:Y.clone().applyQuaternion(q),target:pos.clone().addScaledVector(Z.clone().applyQuaternion(q),-radius),focus:radius,fov};
  return {hero,camera,altitude:pos.y,exposure:1-.15*gate(37.09,37.26,37.56,38.34,t)};
}
export function launches(i,t){
  const age=t-(27.23+.31*(i>>1)+.09*(i%2)), hand=i%2?1:-1;
  const s=Math.max(0,age), ageOut=Math.max(0,s-.94);
  const power=Math.min(1.26,s);
  // The near launch pair clear the bay mouth on the rail vector, then
  // fan out across the camera lane under power. Match the initial release
  // acceleration, steer with the jets, keep the acquired transverse velocity.
  if(i===3||i===5){
    const exit=.56,d=Math.max(0,s-exit),kick=Math.min(.45,d),r=kick*(2*d-kick)/.9;
    const z=-180-110*s-98*Math.min(exit,s)*(2*s-Math.min(exit,s));
    const vx=i===3?251:286,vy=i===3?-128:-126;
    const pos=local(carrier(t),V(128+r*vx,vy*r,z));
    const turn=ease(-.05,.28,s-exit);
    return {pos,quat:facing(V(vx*turn,vy*turn,-220)),show:age>=0};
  }
  const drift=ageOut*(24+33*unit(i,547))*(i&2?1:-1);
  const pos=local(carrier(t),V(hand*(128+ageOut*(38+129*unit(i,117))),drift,-180-110*s-98*power*(2*s-power)));
  return {pos,quat:rot(-hand*.25*ease(.68,1.12,s),.13*Math.sign(drift)*ease(.68,1.12,s)),show:age>=0};
}
