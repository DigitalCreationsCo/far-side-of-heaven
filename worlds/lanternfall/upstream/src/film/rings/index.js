import * as THREE from 'three';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const radians=Math.PI/180;
const up=v(0,1,0), aft=v(0,0,1);
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,t) {
  const u=clamp((t-a)/(b-a));
  return u*u*(3-2*u);
}

// Antiderivatives of a smooth thrust ramp. Each firing changes the subsequent
// coasting velocity; a cold engine never eases a ship to a halt.
function impulse(t,span) {
  if (t<=0) return 0;
  if (t>=span) return t-.5*span;
  const u=t/span;
  return span*u*u*u*(1-.5*u);
}
function distance(t,span) {
  if (t<=0) return 0;
  if (t>=span) return .5*t*(t-span)+.15*span*span;
  const u=t/span;
  return span*span*u*u*u*u*(.25-.1*u);
}
const burns=[
  // ignition, rise/fall interval, change in acceleration, change in throttle
  [-8,.50,-2.6,.32], [-6.48,.46,-2.3,.24], [-4.83,.73,3.6,-.36],
  [-2.99,.36,-7.4,.54], [.33,.32,8.7,-.74],
  [2.01,.17,98,1], [3.46,.21,-95,-.78], [3.81,.54,-3,-.22]
];
function lead(t) {
  let z=-155*t, throttle=0;
  for(const [start,span,acc,power] of burns) {
    // Anchor the integral exactly on the frame-zero position and velocity.
    z+=acc*(distance(t-start,span)-distance(-start,span)-impulse(-start,span)*t);
    throttle+=power*smooth(start,start+span,t);
  }
  // Long-axis RCS roll to knife between bergs; a transverse RCS pair
  // reverses the hull in inertial flight, then the main engines relight.
  const roll=(-24+20*smooth(-6.2,-4.12,t)-6*smooth(-3.92,-2.23,t)
    -30*smooth(-.7,.18,t)+20*smooth(.21,.94,t)-7*smooth(1.7,2.26,t))*radians;
  const quat=new THREE.Quaternion().setFromAxisAngle(aft,roll)
    .multiply(new THREE.Quaternion().setFromAxisAngle(up,Math.PI*smooth(1.04,2,t)));
  const wings=.78+.22*smooth(-3.93,-2.24,t)-.88*smooth(.34,1.16,t)+.41*smooth(2,3.3,t);
  return {pos:v(0,0,z),quat,throttle:clamp(throttle),wings};
}
function dreadnought(t) {
  const quat=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.14,2.35,-.14,'YXZ'));
  const pos=v(-260+6*t,302-.8*t,-3350+8*t)
    .addScaledVector(aft.clone().applyQuaternion(quat),18*impulse(t-3.35,.075));
  return {pos,quat,throttle:.12,wings:0};
}

// Time, log-interpolated focus distance, azimuth, elevation, vertical field of
// view, screen-space pivot (NDC), camera roll. The pivot rides from the
// fuselage up to the glass, then returns to the airframe without a cut.
const lens=[
  [-7.8,266,  5,  14,   66,   .21, .04, -9],
  [-7,  173,  9,  15,   65,   .22, .07, -8],
  [-6.3, 94, 18,  17,   55,   .19, .08, -4],
  [-5.5, 41, 39,  20,   49,   .09, .12,  2],
  [-4.8,9.8, 77,  20,   58,  -.09, .09,  4],
  [-4.1,  2,116,  11,   51,  -.04, .07,  3],
  [-3.5,5.1, 87,  20,   59,  -.07, .00,  3],
  [-2.8, 26, 34,  18,   54,   .03, .19,  0],
  [-2.1, 38, 11,   8,   48,  -.13, .11, -5],
  [-1.4, 33,  4, 6.5,   50,  -.14, .15, -7],
  [-.55, 27,  6, 7.5,   51,   .00, .21, -5],
  [   0,23.5,10, 8.0,   51,   .04, .29, -3],
  [ .45, 24, 16, 9.0,   51,   .14, .29, -1],
  [ .73, 31, 23, 9.5,   56,   .21, .22,  1],
  [1.05, 36, 30,  12,   56,   .21, .19,  3],
  [1.46, 31, 32,  17,   53,   .11, .21,  6],
  [2.04, 28, 43,  26,   49,  -.03, .02,  7],
  [2.35, 32, 39,  25,   50,   .00, .02,  6],
  [2.86, 56, 21,  19,   60,   .19, .08,  1],
  [3.35, 81, 17,  13,   73,   .23, .03, -4],
  [4.04,101, 23,  11,   80,   .13, .00, -8],
  [4.65,122, 24,  10,   86,   .09,-.02,-11],
  [5.5, 179, 22,   9,   91,   .05, .00,-13]
].map(([time,d,...k])=>[time,Math.log(d),...k]);

// Shape-preserving cubic interpolation avoids overshoot into the cockpit.
function slopes(a,b,c) {
  return b.map((value,j)=>{
    if (!a || !c) return 0;
    const l=(value-a[j])/(b[0]-a[0]), r=(c[j]-value)/(c[0]-b[0]);
    return l*r>0 ? 2*l*r/(l+r) : 0;
  });
}
const tangent=lens.map((b,i)=>slopes(lens[i-1],b,lens[i+1]));
function interpolate(t) {
  let i=0;
  while(i<lens.length-2&&lens[i+1][0]<t) ++i;
  const a=lens[i], b=lens[i+1], dt=b[0]-a[0];
  const u=clamp((t-a[0])/dt), w=1-u;
  return a.map((value,j)=>value*w*w*(1+2*u)+b[j]*u*u*(1+2*w)
      +dt*u*w*(w*tangent[i][j]-u*tangent[i+1][j]));
}
function pursuit(t,hero) {
  const [,logD,az,el,fov,x,y,roll]=interpolate(t);
  const d=Math.exp(logD);
  const cockpit=smooth(-5.84,-4.55,t)*(1-smooth(-3.33,-2.48,t));
  const pivot=v(0,1.62,-3.85).applyQuaternion(hero.quat).multiplyScalar(cockpit).add(hero.pos);
  const aim=new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-el*radians,az*radians,roll*radians,'YXZ')
  );
  const pos=v(0,0,d).applyQuaternion(aim).add(pivot);
  const k=Math.tan(.5*fov*radians);
  const ray=v(.8*x*k,y*k,-1);
  const focus=d/ray.length();
  aim.multiply(new THREE.Quaternion().setFromUnitVectors(ray.normalize(),v(0,0,-1)));
  const target=v(0,0,-d).applyQuaternion(aim).add(pos);
  return {pos,target,up:up.clone().applyQuaternion(aim),fov,focus};
}

// Signed time across the loop. The edit maps frames 41..48 here as -7..0.
export function rings(t) {
  const hero=lead(t);
  return {hero,sister:dreadnought(t),camera:pursuit(t,hero),exposure:1,altitude:0};
}
