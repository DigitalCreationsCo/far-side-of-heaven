import {mix,smooth,clamp,tau} from './rig.js';

// One cycle is heel strike to ipsilateral heel strike. Joint angles are
// authored in degrees. The support ankle is constrained in world space and
// the pelvis follows the stance knee. In flight, joint angles lead the foot.
const rad=Math.PI/180;
const supportKnee=[[0,8],[.055,14],[.12,17],[.21,13],[.3,9],[.37,10],[.44,13],[.49,18],[.5,22]];
const heelRoll=[[0,-13],[.035,-7],[.087,0],[.355,0],[.425,3],[.49,9],[.545,34],[.59,52]];
const walkHip=[[0,0],[.12,6],[.29,17],[.47,24],[.63,29],[.8,30],[.92,28],[1,26]];
const walkKnee=[[0,34],[.13,51],[.29,62],[.42,57],[.59,41],[.73,25],[.89,10],[1,8]];
const walkSole=[[0,52],[.09,52],[.28,37],[.5,12],[.7,-2],[.9,-12],[1,-13]];
const runHip=[[0,1],[.11,3],[.25,16],[.46,38],[.64,50],[.78,48],[.9,38],[1,30]];
const runKnee=[[0,34],[.11,65],[.27,93],[.41,99],[.58,87],[.71,66],[.89,30],[1,22]];
const runSole=[[0,48],[.11,68],[.29,74],[.48,46],[.68,15],[.85,-1],[1,-5]];
const runBend=[[0,20],[.15,31],[.36,42],[.56,43],[.75,36],[.91,28],[1,30]];
const runRoll=[[0,-5],[.12,0],[.56,0],[.73,10],[.9,31],[1,48]];
const {sin,cos,sqrt}=Math;
const A=.42017,B=.42817;
// Unevenly spaced cubic Hermite curves with flat extrema to prevent overshoot.
function curve(keys,t) {
  let i=1;
  while(i<keys.length-1&&keys[i][0]<t)i++;
  const a=keys[Math.max(i-2,0)],b=keys[i-1],c=keys[i],d=keys[Math.min(i+1,keys.length-1)];
  const h=c[0]-b[0],v=clamp((t-b[0])/h,0,1);
  const m=(c[1]-b[1])*(b[1]-a[1])>0?(c[1]-a[1])*h/(c[0]-a[0]):0;
  const n=(c[1]-b[1])*(d[1]-c[1])>0?(d[1]-b[1])*h/(d[0]-b[0]):0;
  return rad*(b[1]+(c[1]-b[1])*v*v*(3-2*v)+v*(1-v)*(m*(1-v)-n*v));
}
export const strideFor=v=>clamp(.95+.31*v,1.04,2.95);
const sprint=c=>smooth(c.stride,1.91,2.91);
export const stanceFor=c=>mix(.59,.367-.1*sprint(c),c.run);
const lead=c=>mix(.258*c.stride,.25+.043*sprint(c),c.run);
const width=c=>c.body.hip-mix(.027,.039,c.run);
const pitch=(c,t)=>mix(curve(heelRoll,t),curve(runRoll,t/stanceFor(c)),c.run);
// Rotate about the planted heel, then around the metatarsal pivot. Keeping
// the toe bone parallel to the floor fixes both contact points through push-off.
const rollY=q=>q<=0?.088*cos(q)-.068*sin(q):.035+.053*cos(q)+.122*sin(q);
const rollZ=q=>q<=0?-.068*(1-cos(q))+.088*sin(q):.122*(1-cos(q))+.053*sin(q);
const yaw=.052;
function pelvis(c,t) {
  const run=c.run,stance=stanceFor(c),u=t/stance,roll=pitch(c,t);
  const knee=mix(curve(supportKnee,t),curve(runBend,u)+sprint(c)*.053,run);
  const dist2=A*A+B*B+2*A*B*cos(knee);
  const hip=c.body.hip;
  const z=lead(c)-c.stride*t+rollZ(roll)*cos(yaw)-hip*sin(.117*cos(t*tau));
  const x=width(c)+rollZ(roll)*sin(yaw)-hip-.023*sin(t*tau);
  return rollY(roll)+sqrt(Math.max(.16,dist2-z*z-x*x))-.5*hip*(c.body.f?.053:.037)*sin(t*tau);
}
export function pelvisAt(c) {
  const t=c.phase% .5,stance=stanceFor(c);
  const base=pelvis(c,0);
  const end=Math.min(stance,.5);
  const start=Math.min(.443,end*.88);
  const standing=pelvis(c,Math.min(t,end));
  if(t<start)return standing;
  // The transition to the opposite leg includes a ballistic flight interval
  // once ground support occupies less than half a cycle.
  const f=clamp((t-start)/(.5-start),0,1);
  const flight=c.run*(.026+.023*sprint(c))*Math.sin(Math.PI*f)**2;
  return Math.min(standing,base+.065)+smooth(f)*(base-Math.min(standing,base+.065))+flight;
}
export function footAt(out,c,phase,s,y) {
  const end=stanceFor(c),run=c.run;
  const u=clamp((phase-end)/(1-end),0,1);
  const t=phase<=end?phase:u<.5?end:0;
  const q=pitch(c,t);
  const rz=rollZ(q);
  let z=lead(c)-c.stride*t+rz*cos(yaw),h=rollY(q),heel=q;
  let x=s*(width(c)+rz*sin(yaw));
  if(phase>end){
    const fast=sprint(c);
    const hip=mix(curve(walkHip,u),curve(runHip,u)+fast*.236*sin(u*Math.PI),run);
    const knee=mix(curve(walkKnee,u),curve(runKnee,u)+fast*.37*sin(u*Math.PI),run);
    const sole=mix(curve(walkSole,u),curve(runSole,u),run);
    const alpha=smooth(u,0,.19)*(1-smooth(u,.78,1));
    const advance=(u<.5?u:u-1)*(1-end);
    const hipZ=c.body.hip*sin(.117*cos(tau*phase));
    z=mix(z-c.stride*advance,hipZ+A*sin(hip)+B*sin(hip-knee),alpha);
    h=mix(h,Math.max(y-A*cos(hip)-B*cos(hip-knee),rollY(sole)+.012),alpha);
    x=mix(x,s*(width(c)+.017*sin(u*Math.PI)),alpha);
    heel=sole;
    const tip=Math.max(0,sole)*smooth(u,0,.2);
    const ground=rollY(sole)+.035*(cos(tip)-1)+.064*sin(tip);
    // Limit leg extension continuously in recovery, including the first
    // frames after toe-off and the short backswing just before heel strike.
    const minKnee=mix(7,17,run)*rad+(1-smooth(u,.08,.21))*mix(25,13,run)*rad;
    const reach=A*A+B*B+2*A*B*cos(minKnee);
    const sway=.023*sin(tau*phase);
    const dy=y+.0025*sin(tau*phase);
    const limit=dy-sqrt(Math.max(.1,reach-(z-hipZ)**2-(x*s-c.body.hip-sway)**2));
    h=Math.max(h,ground+.011*alpha,limit);
  }
  out.x=x;out.z=z;out.h=h;out.pitch=heel;
  out.toe=-Math.max(0,heel)*(1-smooth(u,0,.2));
  return out;
}
