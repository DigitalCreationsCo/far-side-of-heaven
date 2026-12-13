import {V} from './forms.js';
export const duration=54;
// Seconds, eye, point of interest, vertical field of view and bank in degrees.
const marks=[
    [0,    153,111,355,     0,-.5,0,     31.4,0],
    [4.4,   38,97,362,     1,.3,0,     32,-.6],
    [7,    -27,57,293,    -1,5,0,    34,-.9],
    [9.6,  -55,14,211,    -5,18,1,    37,-.4],
    [11.8, -41,1,148,     -9,13,25,   42,1.1],
    [13.7, -21,4.1,111,   -9,10,47,   49,1.7],
    [15.6, -10,6.4,90,   -14,10,49,   55,1.5],
    [17.3, -5,5.7,71,    -14,8,42,    57,.25],
    [19,    .4,4.1,57,    -8,7.3,34,  60,-1.25],
    [21,    7,2.2,44,      7,5.9,20,  61,-1.7],
    [22.9,  9,1.62,31,    11,4.8,8,   59,-.6],
    [24.4, 9,2.65,22,    16.3,4.97,.4,   62,1.6],
    [26,    8.8,5.9,13,    27,14.1,-.2,  64,2.4],
    [27.4,  1.2,9.9,4,    27,16.8,-7.7, 62,1.3],
    [29.18,-6.7,11.1,-8.1, 13,13,-36,  59,-1.15],
    [30.8, -9,9.96,-20,    5,10,-46,  57,-1.85],
    [32.6, -6,11,-34,     18,9,-53,   55,-1.45],
    [34.3, -3,17.6,-49,   20,9,-47,   54,-1.2],
    [35.7, -5,26,-60,     19,11,-38,  52,-.7],
    [37.4, -8,40,-63,     10,20,-17,  51,0],
    [39.3,-14,56,-53,    -15,47,-6,   57,1.5],
    [41,  -23,66,-42,    -25,68.8,-5,   60,2.2],
    [42.7,-42,76,-36,    -27,72.7,-5,  57,2.7],
    [44.3,-60,82,-14,    -26,73.85,-4,   55,1.25],
    [45.8,-70,85,13,     -25,69.4,-3,   52,.4],
    [47.5,-103,87,61,     -17,55,-2,   46,-.9],
    [49.4,-155,87,143,    -9,20,-1,   38,-1.35],
    [52,  -146,108,308,   -2,.3,0,    33.1,-.5],
    [54,   -91,125,388,    0,-2,0,    32.2,0]
];
function slope(i,j){
    const a=marks[Math.max(0,i-1)], b=marks[Math.min(i+1,marks.length-1)];
    return (b[j]-a[j])/(b[0]-a[0])*(i===0?.43:i===marks.length-1?.04:1);
}
function key(t){
    let i=0;
    while(i<marks.length-2&&t>marks[i+1][0])i++;
    const a=marks[i],b=marks[i+1],dt=b[0]-a[0];
    const f=(t-a[0])/dt, u=1-f;
    const at=j=>a[j]*u*u*(1+2*f)+b[j]*f*f*(1+2*u)+dt*f*u*(slope(i,j)*u-slope(i+1,j)*f);
    const eye=V(at(1),at(2),at(3));
    return {eye,dir:V(at(4),at(5),at(6)).sub(eye).normalize(),roll:at(8),fov:at(7)};
}
export function flight(camera,t,aspect){
    // Damp changes in angular velocity independently of the flight path.
    const pose=key(t),dir=V();
    for(let i=-8;i<=8;i++){
        const d=i*.109;
        const weight=Math.exp(-d*d/.306);
        dir.addScaledVector(key(Math.min(duration,Math.max(0,t+d))).dir,weight);
    }
    camera.position.copy(pose.eye);
    camera.up.set(0,1,0);
    camera.lookAt(dir.normalize().add(pose.eye));
    camera.rotateZ(pose.roll*Math.PI/180);
    camera.fov=pose.fov;camera.aspect=aspect;
    camera.near=Math.min(3.5,.22+Math.max(0,camera.position.length()-119)*.015);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
