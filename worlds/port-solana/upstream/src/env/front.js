import { MathUtils } from 'three';

// The control plane cuts through Lumen Bay. Keep the rain limit fixed as
// the hexagonal canopy powers up and down, even during the light drizzle.
export const curtainX = 686;
export const curtainGLSL = /* glsl */`
  const float curtainX = ${curtainX.toFixed(1)};
  float rainMask(float x) {
    return uLattice>0. ? smoothstep(curtainX-.4,curtainX+.4,x) : 1.;
  }
`;

// A summer cell moves inland. Integrate wetness as a separate reservoir so
// a cut from storm to sunshine doesn't remove water or steam in one frame.
// Phase, weather, coverage, overcast, rain, lightning, wind, wet film, pools.
const stages = [
  [0,    'clear',  .24,0,0,0,3.2, 0,0],
  [.10,  'clear',  .34,.03,0,0,3.9, 0,0],
  [.24,  'cloudy', .70,.32,0,.03,6.9, 0,0],
  [.33,  'cloudy', .89,.78,.12,.34,9.2, .24,.035],
  [.43,  'storm',  .98,.98,.90,.92,13.8, 1,.78],
  [.54,  'storm',  1,1,1,1,14, 1,1],
  [.61,  'rain',   .93,.89,.68,.46,9.4, 1,.94],
  [.69,  'rain',   .77,.52,.045,.08,5.7, .99,.86],
  [.75,  'cloudy', .50,.14,0,0,3.9, .91,.72],
  [.84,  'clear',  .31,.025,0,0,3.2, .63,.36],
  [.94,  'clear',  .24,0,0,0,3.2, .26,.04],
  [1,    'clear',  .24,0,0,0,3.2, 0,0],
];

export function frontState(phase, climate, state) {
  let i=0;
  while(i<stages.length-2 && phase>=stages[i+1][0])i++;
  const a=stages[i],b=stages[i+1];
  const t=MathUtils.smoothstep(phase,a[0],b[0]);
  for(let j=0;j<5;j++)climate[j]=MathUtils.lerp(a[j+2],b[j+2],t);
  climate[5]=0;
  state.wet=MathUtils.lerp(a[7],b[7],t);
  state.pools=MathUtils.lerp(a[8],b[8],t);
  state.shower=MathUtils.smoothstep(phase,.61,.708)*(1-MathUtils.smoothstep(phase,.735,.886));
  return a[1];
}

export function createGusts(game) {
  const rng=game.rng('rain:squalls');
  const u=game.uniforms;
  let timer=1.3,age=10,duration=1,strength=0,swing=0;
  return function gusts(dt,storm) {
    timer-=dt;
    if(timer<=0 && storm>.18) {
      strength=(.54+.46*rng())*Math.sqrt(storm);
      duration=2.4+rng()*3.6;
      timer=duration+1.8+4.7*rng();
      swing=(rng()-.5)*.56;
      age=0;
      const heading=2.705+swing;
      game.events.emit('env:gust',{strength,duration,direction:{x:Math.cos(heading),z:Math.sin(heading)}});
    }
    const p=age/duration;
    age+=dt;
    const envelope=MathUtils.smoothstep(p,0,.22)*(1-MathUtils.smoothstep(p,.3,1));
    u.uGust.value=strength*envelope*MathUtils.smoothstep(storm,0,.18);
    return swing*u.uGust.value;
  };
}
