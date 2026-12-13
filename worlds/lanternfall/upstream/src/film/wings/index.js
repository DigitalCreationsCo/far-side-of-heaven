import {V,ringTime,ease,facing,rot} from '../math.js';
import {launches,position} from '../fleet/index.js';
import {formation,slot} from './layout.js';
import {orbital,rings} from './routes.js';

const patrol=rings.map((lane,i)=>formation(lane,i,true));
const battle=orbital.map((lane,i)=>lane&&formation(lane,i,false));

// The escort pair catch up to the lead, hold a staggered formation below
// the rail, follow through the radiator gap, then peel into two clear lanes.
function escort(t,hand){
  const dt=t-(hand<0?.017:.022)-.030*ease(34.85,35.65,t);
  const burn=ease(27.43,30.73,t);
  const gap=ease(32.45,33.83,t);
  const stagger=hand<0?13:-12-18*(1-ease(30.19,30.79,t));
  const peel=Math.max(0,t-35.1);
  const travel=peel<1?.5*peel*peel:peel-.5;
  const state=position(Math.max(26.51,dt));
  state.z+=Math.max(0,26.51-dt)*420+(1-burn)*138+travel*125;
  state.y+=stagger+(1-burn)*(hand<0?52:88)+travel*hand*87;
  if(hand>0)state.y-=21*ease(34.27,34.72,t);
  const lateral=hand<0?24+8*(1-burn)+102*ease(32.43,33.53,t):18+109*(1-burn)+13*gap;
  state.x+=hand*(lateral+travel*180);
  return state;
}
export function groupPath(i,t,side,ring){
  if(!ring&&side===1){
    if(i<14){
      const p=launches(i,t);
      // Two pilots correct their lanes after the six-second launch plume.
      // Slew before the powered leg. No speed is lost after burnout.
      if(i===7||i===8){
        const dt=t-(27.23+.31*(i>>1)+.09*(i%2))-6;
        const s=Math.max(0,dt-.115);
        const burn=s<.32?.5*s*s/.32:s-.16;
        const yaw=i===8?.385:0,pitch=i===8?0:.25;
        const slew=ease(0,.115,dt);
        p.quat.multiply(rot(yaw*slew,pitch*slew));
        if(i===8)p.pos.x-=burn*164;
        else p.pos.y+=burn*93;
      }
      return p;
    }
    if(i<16){
      const hand=i===14?-1:1;
      const pos=escort(t,hand);
      const quat=facing(escort(t+.04,hand).sub(escort(t-.04,hand)));
      return {pos,quat,show:true};
    }
  }
  const group=(ring?patrol:battle)[slot(side,i)];
  if(!group)return {pos:V(),quat:rot(),show:false};
  const {p,q,velocity}=group[i%4];
  const elapsed=ring?ringTime(t):t-32;
  return {pos:p.clone().addScaledVector(velocity,elapsed),quat:q.clone(),show:true};
}
