import { rings } from './rings/index.js';
import { volcano } from './volcano/index.js';
import { air } from './air/index.js';
import { ascent } from './ascent/index.js';
import { fleet, squadron } from './fleet/index.js';
import { V,rot,ringTime,wrapped } from './math.js';
export function evaluate(t){
  t=wrapped(t);
  if(t<5||t>=41) return {...rings(ringTime(t)),location:'rings'};
  if(t<11)return {...volcano(t),location:'volcano'};
  const shot=t<20?air(t):t<27?ascent(t):fleet(t);
  return {...shot,location:'ocean'};
}
export function capitals(t,shot=evaluate(t)){
  const tau=ringTime(t);
  if(shot.sister){
    const array=(rows,kind)=>rows.map(([x,y,z],i)=>({
      pos:V(x+tau*(i-2)*2,y,z+(kind?15:-21)*tau),
      quat:rot((kind?2.53:-.82)+(i-2)*.12,(i%3-1)*.12,.41-.16*i)
    }));
    return {
      sister:shot.sister,
      carrier:{pos:V(-1790,-320,-1780-12*tau),quat:rot(-.72,.03,-.18)},
      frigates:array([[-2010,-390,-2250],[-2430,30,-2570],[-1870,-100,-1688],[-1030,-120,-1050],[-1330,415,-1540],[-2850,120,-3280]],false),
      escorts:array([[600,280,-2540],[-850,-285,-2810],[440,860,-3820],[850,-360,-3730],[-1380,940,-4210],[1830,330,-3120]],true)
    };
  }
  if(t>=11&&t<13){
    // The orbital picket is visible across the hurricane on entry, at a
    // lower altitude than the carrier group encountered after ascent.
    const p=squadron(t);
    for(const [i,craft] of [...p.escorts,...p.frigates].entries()){
      craft.pos.sub(V(0,350000,-20000)).multiplyScalar(7.5)
        .add(V(43000,144000,-88000)).addScaledVector(V(-600,0,440),t-11);
    }
    delete p.carrier;delete p.flagship;
    return p;
  }
  if(t>=24.25&&t<41)return squadron(t);
  return null;
}

