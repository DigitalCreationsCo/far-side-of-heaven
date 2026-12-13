import * as THREE from 'three';
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const Y=V(0,1,0), Z=V(0,0,1);
export const rot=(yaw=0,pitch=0,roll=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,roll,'YXZ'));
export const facing=(d,up=Y)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(),d,up));
export const local=(pose,pt)=>pt.clone().applyQuaternion(pose.quat).add(pose.pos);
export const clamp=x=>Math.min(1,Math.max(0,x));
export const ramp=(a,b,t)=>clamp((t-a)/(b-a));
export function ease(a,b,t){const u=ramp(a,b,t);return u*u*(3-2*u)}
export const gate=(a,b,c,d,t)=>ease(a,b,t)*(1-ease(c,d,t));
export const unit=(i,s=1)=>{let x=Math.imul((i+19)^s,0x9e3779b1);x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);return ((x^(x>>>15))>>>0)/4294967296};
// C1 piecewise cubic with local slopes limited at reversals, so camera curves cannot overshoot.
export function path(rows) {
  const slopes=rows.map((r,i)=>r.map((v,j)=>{
    const a=rows[i-1], b=rows[i+1];
    const u=a && (v-a[j])/(r[0]-a[0]), w=b && (b[j]-v)/(b[0]-r[0]);
    return !a?w:!b?u:u*w<=0?0:2*u*w/(u+w);
  }));
  return t=>{
    let i=0;
    while(i+2<rows.length&&t>rows[i+1][0])i++;
    const a=rows[i],b=rows[i+1],dt=b[0]-a[0],x=clamp((t-a[0])/dt),s=x*x*(3-2*x);
    return a.slice(1).map((v,j)=>v+(b[j+1]-v)*s+dt*x*(1-x)*((1-x)*slopes[i][j+1]-x*slopes[i+1][j+1]));
  };
}
export const wrapped=t=>t<0?t+48:t>=48?t-48:t;
export const ringTime=t=>t>40?t-48:t;
