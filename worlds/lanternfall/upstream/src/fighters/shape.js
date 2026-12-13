import * as T from 'three';
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const sides=[-1,1];
export const clamp=p=>T.MathUtils.clamp(Number.isFinite(p)?p:0,0,1);
// Stations: z, half beam, roof, keel, transverse curvature power.
const stations=[
 [-9.16,.30,.05,-.42,.88],[-8.9,.47,.21,-.5,.82],[-8.1,.78,.39,-.57,.77],
 [-6.35,1.10,.81,-.70,.74],[-5.55,1.32,.955,-.78,.74],[-4,1.62,.968,-.88,.76],
 [-2.55,2.05,.962,-.977,.78],[-1.2,2.79,.999,-1.01,.75],[.55,3.52,1.045,-1.014,.76],
 [2.05,3.93,1.056,-1.012,.76],[3.24,3.94,1,-.986,.77],[4.66,3.46,.913,-.915,.78],
 [5.98,2.72,.803,-.741,.8],[6.62,1.44,.628,-.61,.8],[7.32,.64,.304,-.334,.8],[7.52,.44,.19,-.21,.8]
];
const slope=(i,j)=>{
 const current=stations[i],before=stations[i-1],after=stations[i+1];
 const d0=before?(current[j]-before[j])/(current[0]-before[0]):0;
 const d1=after?(after[j]-current[j])/(after[0]-current[0]):0;
 if(!before||!after)return d0+d1;
 return d0*d1>0?2*d0*d1/(d0+d1):0;
};
const power=(f,n)=>Math.sign(f)*Math.abs(f)**n;
export function profile(z){
 const i=Math.max(0,Math.min(stations.length-2,stations.findLastIndex(x=>x[0]<=z)));
 const a=stations[i], b=stations[i+1],l=b[0]-a[0],u=clamp((z-a[0])/l),w=1-u;
 return [1,2,3,4].map(j=>a[j]*(1+2*u)*w*w+b[j]*(1+2*w)*u*u+l*u*w*(slope(i,j)*w-slope(i+1,j)*u));
}
export function shell(z,a){
 const [r,t,b,p]=profile(z);
 return v(r*power(Math.sin(a),p),(b+t)*.5+(t-b)*.5*power(Math.cos(a),p),z);
}
export function normal(fn,z,a){
 return fn(z+.001,a).sub(fn(z-.001,a)).cross(fn(z,a+.001).sub(fn(z,a-.001))).normalize();
}
export function wardenAnchors(){
 const rcs=[],rcsDirs=[];
 for(const [z,angle] of [[-7.13,.91],[-4.78,1.28],[1.4,1.25],[3.83,1.16]])for(const s of sides)for(const top of [true,false]){
   const a=(top?angle:Math.PI-angle)*s;
   const n=normal(shell,z,a);
   rcs.push(shell(z,a).addScaledVector(n,.091));rcsDirs.push(n);
 }
 return {cockpit:v(0,1.62,-3.85), engines:sides.map(s=>v(s*2.05,0,9.45)),rcs,rcsDirs, muzzle:v(0,-.19,-9.65),laser:v(0,1.37,.35),bay:v(0,-1.26,.6)};
}
export function deploy(group,s,p){
 group.rotation.order='YXZ';group.rotation.y=-s*.725*(1-p);group.rotation.z=s*(.07+.1*(1-p));
}

