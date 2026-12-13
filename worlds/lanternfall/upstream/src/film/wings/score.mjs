// Optional offline staging aid. Run in Node only after changes to the camera.
// Art-directed crossing beats are back-projected through the lens, then routes
// are screened for collisions and camera clearance. The selected world paths
// are committed in routes.js so rendering never solves a path or tracks state.
import fs from 'node:fs';
import {frame} from './check.mjs';
import {iceTest} from './ice.mjs';
import {groupPath} from './index.js';
import {stage} from '../fleet/index.js';
import {formation} from './layout.js';
import {V} from '../math.js';

let seed=541329;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const jitter=range=>(2*random()-1)*range;
// Seconds, screen X/Y, approximate camera distance. A carrier launch, the
// counterattack and the two egress lanes each use separate groups.
const orbit=[
 null,null,null,null,
 [27.15,.83,.21,763],[28.15,.2,.66,906],[28.89,.27,.21,930],
 [29.72,.76,.34,320],[30.12,.73,.22,672],[30.72,.16,.34,532],
 [31.16,.8,.21,527],[32.07,.32,.73,760],[35.42,.2,.21,800],
 [27.37,.18,.7,590],[28.32,.8,.74,505],[29.9,.15,.31,358],
 [30.34,.69,.68,537],[30.72,.21,.21,276],[31.4,.79,.29,327],
 [31.81,.17,.75,410],[32.7,.23,.74,417],[33.49,.77,.8,393],
 [34.47,.67,.24,570],[35.94,.21,.27,652],
 [27.09,.83,.33,493],[28.51,.27,.22,318],[29.79,.7,.4,401],
 [30.3,.29,.32,357],[30.95,.18,.76,277],[31.87,.36,.19,434],
 [32.58,.83,.35,492],[33.71,.69,.74,294],[34.22,.35,.34,550],
 [35.07,.28,.32,461],[36.65,.32,.69,604]
];
const rings=[
 [-6.82,.69,.64,1070],[-5.42,.17,.3,970],[-4.73,.88,.76,1100],
 [-2.69,.85,.67,1130],[-2.16,.25,.7,1270],[-1.61,.42,.21,1030],
 [-.98,.82,.63,1320],[-.14,.17,.75,1150],[.73,.72,.8,1160],
 [1.43,.84,.68,870],[2.3,.81,.31,1170],[3.62,.31,.24,1130],[4.22,.63,.62,1280],
 [-6.15,.81,.32,1020],[-5.72,.3,.72,1420],[-3.17,.48,.82,1480],
 [-2.8,.81,.26,1560],[-1.04,.22,.22,1260],[.2,.78,.14,1520],
 [.91,.25,.78,1220],[1.87,.66,.22,1720],[2.64,.76,.8,1320],
 [3.17,.46,.58,1510],[4.37,.65,.19,1840],
 [-6.51,.47,.76,743],[-5.46,.84,.78,832],[-3.1,.29,.72,620],
 [-1.77,.81,.85,791],[-.3,.67,.73,629],[.64,.27,.81,810],
 [1.28,.82,.84,640],[2.26,.77,.65,574],[3.41,.68,.7,730],
 [3.81,.23,.72,980],[4.53,.76,.36,1180]
];
function propose(t,group,spec,attempt,ring){
  const [time,x,y,distance]=spec;
  const side=group>=13&&group<24?-1:1;
  const spread=Math.min(.4,.07+.001*attempt);
  const u=Math.max(.09,Math.min(.91,x+jitter(spread)));
  const v=Math.max(.07,Math.min(.81,y+jitter(spread)));
  const depth=Math.round(distance*(1+jitter(.36))*(1+Math.min(1.5,attempt*.003)));
  const origin=t.c.pos.clone().addScaledVector(t.front,depth)
    .addScaledVector(t.right,(u-.5)*1.6*t.aperture*depth)
    .addScaledVector(t.up,(.5-v)*2*t.aperture*depth);
  const speed=(ring?151:290)+(group>=24?108:0)+random()*(ring?148:289);
  const yaw=ring?.83+jitter(.63):jitter(1.21);
  const vx=Math.sin(yaw)*side*speed;
  const velocity=V(Math.round(vx),Math.round(ring?-.143*vx+jitter(12):jitter(speed*.45)),Math.round(-Math.cos(yaw)*side*speed));
  origin.addScaledVector(velocity,(ring?0:32)-time);
  if(!ring)origin.sub(stage);
  return [...origin.toArray().map(Math.round),...velocity.toArray()];
}
function choose(ring,schedule){
  const frames=[];
  const clearIce=ring?iceTest():null;
  const times=ring?[[-7,5]]:[[11,13],[24.25,41]];
  for(const [from,to] of times)for(let f=from;f<to;f+=1/24){
    const s=frame(f);s.other=[];
    if(!ring)for(let i=0;i<16;i++){
      const p=groupPath(i,f,1,false);
      if(p.show)s.other.push(p.pos);
    }
    frames.push(s);
  }
  const selected=[];
  const scratch=V();
  function score(plan,g,beat){
    let total=0;
    if(ring&&clearIce(plan,g)<3)return -1;
    for(const s of frames){
      const dt=s.time-(ring?0:32);
      for(const {p,velocity} of plan){
        const pos=scratch.copy(p).addScaledVector(velocity,dt);

        if(pos.distanceTo(s.c.pos)<(g>=24?61:112)||pos.distanceTo(s.hero)<94)return -1;
        if(s.test(pos).dist<29)return -1;
        if(!ring&&s.t>37.15&&Math.abs(pos.x-stage.x-270)<738&&Math.abs(pos.y-stage.y-212)<585&&Math.abs(pos.z-stage.z)<1620)return -1;
        const a=s.project(pos);
        if(a.visible){
          if(a.z<s.hp.z+20&&Math.hypot((a.u-s.hp.u)*.8,a.v-s.hp.v)<.07+14/(a.z*s.aperture)+9/(s.hp.z*s.aperture))return -1;
          let d=Math.abs(beat-s.time);
          if(d<.36)total+=(1-d*.8)*Math.min(1,500/a.z);
        }
        for(const other of s.other){
          if(Math.abs(other.y-pos.y)>45||Math.abs(other.x-pos.x)>45)continue;
          if(other.distanceToSquared(pos)<45**2)return -1;
        }
      }
    }
    return total;
  }
  for(let g=0;g<schedule.length;g++){
    const target=schedule[g];if(!target){selected.push(null);continue;}
    const t=frame(target[0]);
    let best=0,win,tries=0;
    for(;tries<900&&(tries<18||best===0);tries++){
      const proposal=propose(t,g,target,tries,ring);
      const plan=formation(proposal,g,ring);
      const points=score(plan,g,target[0]);
      if(points>best){best=points;win=proposal;}
    }
    console.log(ring?'rings':'orbit',g,tries,Math.round(best));
    if(!win)throw Error('no suitable route '+g);
    selected.push(win);
    for(const {p,velocity} of formation(win,g,ring))for(const s of frames){
      s.other.push(p.clone().addScaledVector(velocity,s.time-(ring?0:32)));
    }
  }
  return selected;
}
const emit=a=>'[\n  '+a.map(e=>JSON.stringify(e)).join(',\n  ')+'\n]';
const text='// Signed metres at t=32 for orbit and t=0 for rings, followed by m/s.\n'+
  '// Empty slots are the carrier launches and the two pilots on the hero’s wing.\n'+
  'export const orbital='+emit(choose(false,orbit))+';\nexport const rings='+emit(choose(true,rings))+';\n';
fs.writeFileSync(new URL('./routes.js',import.meta.url),text);
