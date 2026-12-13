import * as THREE from 'three';
import { evaluate } from '../film/flight.js';
import { createWake } from './wake.js';
import { createDischarge } from './discharge/index.js';
import { survey } from './surf.js';
import { createCoast } from './coast/index.js';
import { createAurora } from './aurora/index.js';
import { createSea } from './sea/index.js';
import { createClouds } from './clouds/index.js';
import { createScattering } from './scattering/index.js';

const V = THREE.Vector3;
const STAR = new V(.965,.155,.205).normalize();
const stacks = [
  [64,-1020,28,85], [-84,165,19,54], [138,152,40,113], [77,-108,25,85],
  [-73,-229,21,93], [-109,-246,11,35], [222,-326,47,140], [111,-440,39,98],
  [-88,-566,29,68], [-68,-646,9,32], [153,-735,27,68], [-121,-969,33,111],
  [79,-1125,24,65], [280,-1360,53,152], [-113,-1480,44,96], [142,-1930,46,106]
].map(([x,z,r,h])=>({x,z,r,h}));
const strikes = [[14.44,-510,7780,-310],[15.24,402,3080,-409],[15.77,-354,1220,-621]];
const step=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
function setWeather(s) {
  let f=0;
  for(const [peak,x,y,z] of strikes) {
    const dt=s.t-peak;
    const pulse = step(-.112,-.018,dt) * (1-step(.004,.18,dt)) * s.storm;
    if (pulse>f) {
      s.bolt.set(x,y+s.datum,z);
      f=pulse;
    }
  }
  if (f===0) s.bolt.set(0,0,0);
  s.flash=f;
}

export async function createAtmosphere({renderer,seed=73193,quality='preview'}={}) {
  const ctx = {renderer,seed,quality,stacks};
  const near = new THREE.Group();
  near.name='Pelagic atmosphere';
  const s={t:0,altitude:0,datum:0,cameraPos:new V(),sunDir:STAR.clone(),storm:0,flash:0,bolt:new V(),heroPos:new V(),lightningSeed:seed,horizon:new THREE.Color()};
  const sky = createScattering(ctx);
  const clouds = createClouds(ctx);
  ctx.water = clouds.water;
  const coast = createCoast(ctx);
  ctx.relief = survey(coast.object.children[0].geometry);
  const wake=createWake(ctx);
  ctx.disturbance=wake.uniforms;
  const layers = [sky,clouds,createSea(ctx),coast,createAurora(ctx),createDischarge(ctx),wake];
  near.add(...layers.map(l=>l.object));
  near.visible=false;
  const az = new V(0,.024,-1).normalize();
  // Sample the published trajectory at each droplet's birth. The callback
  // override lets a different flight path supply the same absolute-time poses.
  const flightAt = u => {
    const p=evaluate(u).hero.pos.clone();
    p.y+=s.datum;
    return p;
  };
  function setState({t=0,cameraPos,altitude=cameraPos?.y??0,sunDir,storm,lightningSeed,heroPos,heroAt,flashCamera}={}) {
    s.t=t;
    s.heroAt=heroAt??flightAt;
    s.flashCamera=flashCamera;
    s.cameraPos.copy(cameraPos??new V(0,altitude,0));
    s.datum=s.cameraPos.y-altitude;
    s.altitude=Math.max(.01,altitude);
    if(heroPos) s.heroPos.copy(heroPos);
    else if(t>=16.18&&t<=20.95) s.heroPos.copy(s.heroAt(t));
    else s.heroPos.set(0,12+s.datum,-300*(t-16));
    s.sunDir.copy(sunDir??STAR).normalize();
    s.storm=THREE.MathUtils.clamp(Number(storm??(step(12.75,14.25,t)*(1-step(15.5,16.9,t)))),0,1);
    s.lightningSeed=lightningSeed??seed;
    setWeather(s);
    near.visible=true;
    sky.update(s);
    s.horizon.copy(sky.skyColor(az));
    for(let i=1;i<layers.length;i++) layers[i].update(s);
  }
  return {near,setState,skyColor:(dir)=>sky.skyColor(dir)};
}