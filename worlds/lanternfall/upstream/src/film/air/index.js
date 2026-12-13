import * as THREE from 'three';
import { V, Y, rot, path, ease, facing } from '../math.js';

// All distances are metres. The high pass looks over the eye at x=24 km,
// z=-316 km. At cloud level the flight is threaded between three discharges.
const descent=path([
  // seconds   x       altitude      z         nose pitch      bank
  [11,         0,      340000,       209000,    -.34,           0],
  [11.72,      0,      212000,       116000,    -.38,           0],
  [12.10,      0,      129000,        63400,    -.94,           0],
  [12.80,      0,       56000,        18200,   -1.12,         -.04],
  [13.45,      0,       21100,         3950,   -1.26,         -.22],
  [14,        -2,        9000,          600,   -1.36,         -.08],
  [14.44,      4,        7760,          468,   -1.45,          .24],
  [15.24,     -9,        3100,          228,   -1.49,         -.28],
  [15.77,      2,        1150,           69,   -1.40,          .10],
  [16.02,      6,         302,           -6,   -1.14,          .18],
  [16.19,      5,          47,          -57,    -.44,          .27],
  [16.36,      1,          12,         -108,     .01,          .36],
  [16.68,     -8,          12.7,       -204,     .03,          .12],
  [17.23,    -18,          10.5,         -369,     .01,         -.83],
  [17.80,     -1,          13.4,       -540,     .02,          .04],
  [18.36,     17,          10.9,       -708,     .02,          .93],
  [18.92,      0,          13.2,       -876,     .02,          .15],
  [19.36,    -11,          12.4,      -1008,    -.01,         -.72],
  [19.72,     -4,          11.4,      -1116,     .01,          .14],
  [20,         0,          12,        -1200,      0,            0],
  [20.2,       0,          12,        -1260,      0,            0]
]);
// Pursuer offsets. It falls behind on the pull-out, closes along the
// starboard side, and misses the Warden's last change of direction.
const pursuit=path([
  [11,    46,  14,  81,  0],
  [12.4,  31,  61,  44,  0],
  [14.4, -23,  83,  21,  .12],
  [15.77,-18,  92,  11, -.23],
  [16.26, -8,  48,  48,  .10],
  [16.84,  3,  11,  72, -.26],
  [17.32, 10,  15,  63, -.46],
  [17.92, 17,   6,  51,  .16],
  [18.36,  8,  11,  43,  .52],
  [18.91, 31,   5,  29, -.56],
  [19.4,  53,   5,  19,  .72]
]);
function position(t, hollow=false) {
  const [x,y,z]=descent(t);
  const p=V(x,y,z);
  if(!hollow) return p;
  const [dx,dy,dz]=pursuit(t);
  p.add(V(dx,dy,dz));
  // The last 140 m of the pursuer's run are straight toward the basalt.
  return p.lerp(V(42+21*(t-19.4),17-4*(t-19.4),-1001-321*(t-19.4)),ease(18.91,19.34,t));
}
function craft(t,hollow=false) {
  const pos=position(t,hollow);
  const [, , ,pitch,roll]=descent(t);
  const tilt=hollow?pursuit(t)[3]:roll;
  const v=position(t+.012,hollow).sub(position(t-.012,hollow));
  const yaw=Math.atan2(-v.x,-v.z)*(1-ease(19.93,20,t));
  const quat=rot(yaw,pitch,tilt);
  const wings=ease(13.4,15.95,t);
  const throttle=.19+.18*ease(12.12,11.91,t)+.44*ease(15.49,16.35,t)+.37*ease(19.46,20,t);
  return {pos,quat,wings,throttle};
}

// A rising crane over the limb, a side pass through the plasma, then a low
// tracking arc. During the skimming turn the camera overtakes both pilots
// to reveal the pursuer. It hangs back again to see the impact over the wake.
const track=path([
  // second eye offset xyz       FOV   Warden UV (top-left)   twist
  [11,       7,  14,   47,        54,     .32, .40,          -.08],
  [11.62,   13,  29,   53,        61,     .32, .37,          -.12],
  [12.18,   16,  39,   33,        65,     .38, .38,          -.08],
  [12.84,   35,  26,   10,        58,     .47, .39,           .07],
  [13.32,   35,   5,  -13,        61,     .52, .39,           .09],
  [13.76,   31,   8,   12,        68,     .52, .37,           .05],
  [14.07,   24,  22,   36,        66,     .53, .38,          -.02],
  [14.44,   10,   4,   47,        67,     .60, .43,          -.10],
  [14.86,    0,   6,   36,        65,     .55, .40,          -.02],
  [15.24,   -5,   6,   35,        65,     .43, .39,           .09],
  [15.77,    3,   4,   40,        67,     .56, .39,          -.04],
  [16.12,   15,  13,   46,        64,     .61, .39,          -.07],
  [16.36,   10,  10,   33,        61,     .51, .38,          -.03],
  [16.86,   16,  -4,   27,        62,     .54, .39,           .04],
  [17.23,   33,  -4,   17,        58,     .57, .42,           .07],
  [17.61,   43,   4,  -24,        56,     .57, .44,           .03],
  [17.99,   15,  12,  -49,        54,     .64, .46,          -.03],
  [18.26,   26,   6,  -40,        57,     .60, .42,          -.08],
  [18.58,   44,   4,   -4,        59,     .53, .40,           -.06],
  [18.85,   38,  14,   33,        59,     .46, .40,          -.05],
  [19.08,   21,  15,   79,        61,     .40, .45,           .01],
  [19.40,    4,  22,  129,        67,     .28, .46,           .04],
  [19.62,    1,  21,  157,        68,     .30, .43,           .05],
  [19.81,    6,  14,   79,        63,     .39, .44,           .02],
  [20,      10,   8,   33,        55,     .50, .50,           0],
  [20.2,    10,   8,   33,        55,     .50, .50,           0]
].map(([time,x,y,z,...lens])=>[time,Math.hypot(x,z),y,Math.atan2(x,z),...lens]));
function frame(t,subject) {
  // Interpolate bearing separately so a whip around a wingtip never cuts
  // a chord through the subject or accelerates at closest approach.
  const [radius,dy,bearing,fov,u,v,twist]=track(t);
  const eye=V(radius*Math.sin(bearing),dy,radius*Math.cos(bearing));
  const pos=subject.clone().add(eye);
  const h=Math.tan(fov*Math.PI/360);
  const ray=V((2*u-1)*.8*h,(1-2*v)*h,-1).normalize();
  const q=facing(eye.clone().negate()).multiply(rot(0,0,twist))
    .multiply(new THREE.Quaternion().setFromUnitVectors(ray,V(0,0,-1)));
  const focus=eye.length();
  const seam=ease(19.79,20,t);
  const target=V(0,0,-focus).applyQuaternion(q).add(pos).lerp(subject.clone().add(V(0,0,-2)),seam);
  const up=Y.clone().applyQuaternion(q).lerp(Y,seam).normalize();
  return {pos,target,up,fov,focus:THREE.MathUtils.lerp(focus,35.5,seam)};
}
export function air(t) {
  const hero=craft(t),enemyB=t<=19.4?craft(t,true):null;
  const camera=frame(t,hero.pos);
  return {hero,enemyB,camera,altitude:camera.pos.y,exposure:1};
}
