import { V,unit,facing } from './math.js';
import { rings } from './rings/index.js';
import { fleet } from './fleet/index.js';
import { ascent } from './ascent/index.js';

// The launch lanes are surveyed once from the director's camera. Their
// absolute start and end points are then fixed in world space. A free camera
// sees exactly the same round, intersection and detonation.
function lane(t,u,v,depth,angle) {
  const {camera:c}=t<5?rings(t):t<27?ascent(t):fleet(t);
  const q=facing(c.target.clone().sub(c.pos),c.up);
  const h=Math.tan(c.fov*Math.PI/360);
  const point=V((2*u-1)*.8*h,(1-2*v)*h,-1).applyQuaternion(q).multiplyScalar(depth).add(c.pos);
  const along=V(Math.cos(angle),Math.sin(angle),-.44).normalize().applyQuaternion(q);
  const normal=V(-Math.sin(angle),Math.cos(angle),0).applyQuaternion(q);
  return {point,along,normal};
}
const W='warden',H='hollow';
export function crossfire({bolt,add,send}){
  const bursts=[
    // centre time, fraction across & down, distance, shot direction, count, team
    [-6.28,.62,.32,510,-.16,8,H],[-5.5,.21,.29,230,2.81,5,W],
    [-2.46,.21,.26,295,.43,9,W],[-1.62,.63,.19,440,3.51,11,H],
    [-.69,.75,.33,180,-.39,6,H],[0,.39,.28,212,3.54,12,H],[.018,.77,.325,133,3.65,6,H],
    [.21,.22,.17,320,.32,7,W],[.51,.65,.33,262,-.47,6,H],
    [1.51,.35,.24,360,.19,7,W],[2.32,.52,.13,280,3.49,11,H],
    [2.92,.67,.28,590,3.45,12,H],[3.16,.26,.44,520,.29,12,W],
    [3.65,.66,.30,760,3.27,8,H],[4.11,.17,.50,690,.44,17,W],[4.45,.63,.25,920,3.66,14,H],
    [26.83,.67,.28,583,2.7,12,W],[27.02,.63,.64,702,.24,17,W],
    [27.16,.28,.24,893,3.53,18,H],[27.55,.66,.31,310,-.24,12,H],
    [27.93,.37,.57,260,.52,11,W],[28.35,.54,.26,253,3.44,18,H],
    [28.8,.68,.38,420,2.85,10,W],[29.25,.31,.33,175,.29,14,H],
    [29.64,.64,.58,215,-.34,12,H],[30.17,.49,.22,185,2.76,18,W],
    [30.67,.49,.33,221,3.39,13,H],[31.08,.76,.37,366,3.44,8,H],
    [31.23,.28,.46,330,.51,10,W],[31.59,.56,.32,495,3.57,14,H],
    [31.95,.45,.49,295,.23,9,W],[32.23,.76,.31,162,3.70,15,H],
    [33.21,.21,.67,151,.36,9,W],[33.61,.67,.47,131,-.4,7,H],
    [34.08,.24,.43,95,3.40,5,H],[35.16,.35,.22,143,.41,11,W],
    [35.61,.26,.52,246,2.98,11,H],[36.21,.33,.34,560,.27,17,W],
    [36.69,.65,.36,725,.17,13,W],[37.02,.31,.26,934,3.40,9,H],
    [38.04,.13,.42,1010,2.81,9,W],[39.21,.69,.37,755,3.39,8,H],[40.14,.28,.29,578,.16,8,W]
  ];
  for(const [j,[t,u,v,d,a,count,team]] of bursts.entries()){
    const {point,along,normal}=lane(t,u,v,d,a);
    const span=2.65*d+260;
    const start=point.clone().addScaledVector(along,-span);
    const dt=span/(5340+1750*unit(j,731));
    for(let i=0;i<count;i++){
      const k=j*90+i;
      const rail=i===0&&d>630;
      const time=t+(i-Math.floor(count/2))*.022+(unit(k,644)-.5)*.009;
      const shift=d*((i%2?1:-1)*.016+(.5-unit(k,105))*.041);
      const to=point.clone().addScaledVector(along,span).addScaledVector(normal,2*shift);
      bolt(rail?'rail':'tracer',time-dt,dt*2,start,to,Math.min(.71,.113+d*.00055)*(rail?2.4:1),team);
    }
  }
  // Interceptors arrive by staggered flights, close enough to resolve both
  // the nozzle and the deflection of the stream after point defence connects.
  for(const [t,u,v,d,a,team] of [
    [26.98,.61,.28,510,.22,W],[27.62,.53,.63,313,-.44,H],[28.44,.68,.32,301,2.84,W],
    [29.42,.39,.27,188,.32,H],[30.33,.56,.38,176,3.54,H],[31.15,.27,.29,168,.19,W],
    [31.95,.64,.41,206,3.56,H],[33.5,.31,.55,115,-.28,W],[35.9,.31,.34,210,.24,W]
  ]){
    const {point,along,normal}=lane(t,u,v,d,a);
    for(let j=0;j<7;j++){
      const off=normal.clone().multiplyScalar(d*.033*(j-3));
      const to=point.clone().add(off).addScaledVector(along,d*(.41+.16*Math.sin(j*3.8)));
      const from=point.clone().addScaledVector(along,-d*(2.1+.03*j)).addScaledVector(off,.3);
      const end=t+.09+(j-3)*.055;
      const m=send(end-.99,end,from,to,team,off.clone().multiplyScalar(.51));
      const source=point.clone().addScaledVector(normal,-d).addScaledVector(along,d*1.43);
      for(let i=0;i<4;i++){
        const arrive=end-i*.027;
        bolt('pd',arrive-.18,.18,source,m.motion(arrive).pos.addScaledVector(normal,i*1.08),.13,team===W?H:W);
      }
      add('impact',end,.57,to,Math.min(7,d*.018),{vel:along.clone().multiplyScalar(d*1.11),team,strength:.65});
    }
  }
}
