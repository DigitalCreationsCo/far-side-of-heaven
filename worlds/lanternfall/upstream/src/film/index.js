import * as THREE from 'three';
import { V,Y,gate,wrapped,local } from './math.js';
import { evaluate } from './flight.js';
import { flagship } from './fleet/index.js';
import { makeActors } from './actors.js';
import { lighting } from './lighting.js';
import { cues } from './cues.js';
import { createPost } from './post/index.js';
export { cues, evaluate };
export { buildEvents } from './events.js';

const centre=new THREE.Vector2(.5,.54);
const v3=s=>Array.isArray(s)?V(...s):s?.isVector3?s:V(...String(s).split(',').map(Number));
const cut=t=>[5,11,41].find(c=>Math.abs(t-c)<.45);
const syncTime=t=>Math.abs(t-2879/60)<1e-6?0:((t%48)+48)%48;
// Per-shot exposure in stops. These are continuous rides within a take,
// independent of render order or the brightness of a passing projectile.
function meteredExposure(t){
  const stops=
     .095*gate(.96,1.75,4.32,4.8,t)     // retain detail on the retreat
    -.21*gate(5.12,5.71,8.31,9.62,t)    // sulfur and vent shafts
    -.14*gate(8.31,9.42,10.28,10.97,t)  // molten crown
    -.30*gate(12.29,13.22,16.05,16.81,t)// clouds and storm
    -.14*gate(18.75,19.42,20.68,21.74,t)
    -.12*gate(22.81,23.59,24.17,25.04,t)
    +.28*gate(29.81,31.23,33.38,34.15,t)// shaded approach and keel
    -.15*gate(33.74,34.22,34.81,35.31,t)
    +.10*gate(35.47,36.14,40.1,40.86,t) // split and receding sections
    +.095*gate(41.18,41.8,46.35,47.46,t);
  return 2**stops;
}
function cameraPose(camera,shot,cfg){
  const c=shot.camera;
  camera.position.copy(cfg.eye?v3(cfg.eye):c.pos);
  camera.up.copy(cfg.eye?Y:c.up||Y);
  camera.fov=Number(cfg.fov??c.fov);
  camera.lookAt(cfg.target?v3(cfg.target):c.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
function flare(t,cam,sun){
  const peak=gate(37.1,37.29,37.36,37.98,t);
  const p=peak>0?local(flagship(t),V(0,0,624)):cam.position.clone().addScaledVector(sun,1e4);
  p.project(cam);
  if(p.z>1||p.z< -1||Math.abs(p.x)>1||Math.abs(p.y)>1)return;
  return {x:p.x,y:p.y,strength:peak>0?peak*1.55:.82};
}

export async function createFilm(ctx){
  const {scenes,cameras,renderer,modules,quality='preview',cfg={}}=ctx;
  const {sky,planets,atmosphere,vfx}=modules;
  const {near,far}=cameras;
  // Each fold opens in a different local frame. Pick the chart for every
  // exposure and subframe so a seek or reverse jump never inherits twilight.
  const systemSun=sky.sunDir.clone(),oceanSun=V(.965,.155,.205).normalize();
  function setSite(location){
    const sun=location==='ocean'?oceanSun:systemSun;
    sky.sunDir.copy(sun);
    planets.sun?.copy(sun);
  }
  near.near=.058;near.far=20e6;far.near=100;far.far=1e10;
  const ice=planets.near.rings(V()),terrain=planets.near.volcanoTerrain(V());
  scenes.near.add(ice,terrain);
  const actors=makeActors(ctx);
  const light=lighting(ctx,actors);
  const post=createPost(ctx);
  sky.setFold(0,centre);
  const baseSamples=Number(cfg.samples??(quality==='final'?7:1));
  // A centred, scrambled grid per shutter. Each side of the optical axis
  // receives identical energy. No stochastic per-frame swim on the hull seams.
  const offsets=new Map();
  function pattern(n){
    if(!offsets.has(n)){
      const stride=n===7?3:n===9?4:n===5?2:n===3?2:Math.ceil(n*.618);
      let step=stride;
      function gcd(a,b){return b===0?a:gcd(b,a%b)}
      while(gcd(step,n)!==1)step++;
      const half=(n-1)/2;
      const order=n===7?[1,5,0,3,6,2,4]:n===9?[1,6,3,8,4,0,5,2,7]:Array.from({length:n},(_,i)=>i);
      offsets.set(n,order.map(i=>[(i-half)/n,(((i*step+Math.floor(n/2)*(1-step))%n+n)%n-half)/n]));
    }
    return offsets.get(n);
  }
  function draw(sampleTime,i,count=baseSamples){
    const t=wrapped(sampleTime),s=evaluate(t);
    cameraPose(near,s,cfg);
    far.position.set(0,0,0);far.quaternion.copy(near.quaternion);
    far.fov=near.fov;far.aspect=near.aspect;far.updateProjectionMatrix();far.updateMatrixWorld();
    if(count>1){
      const [x,y]=pattern(count)[i];
      for(const cam of [near,far]){
        cam.projectionMatrix.elements[8]+=x*2/ctx.width;
        cam.projectionMatrix.elements[9]+=y*2/ctx.height;
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      }
    }
    setSite(s.location);
    actors.update(t,s);
    light(t,s);
    ice.visible=s.location==='rings';terrain.visible=s.location==='volcano';
    sky.setBrightness?.(1-.4*gate(25.64,26.94,40.55,41,t));
    planets.update(t,near.position,s.location);
    const ocean=s.location==='ocean';
    if(ocean)atmosphere.setState({
      t,altitude:near.position.y,sunDir:sky.sunDir,cameraPos:near.position,heroPos:actors.hero.position,
      storm:gate(12.75,14.25,15.5,16.9,t),lightningSeed:73193,
      flashCamera:t>14&&t<16?evaluate(Math.round(t*60)/60).camera:undefined
    });
    else atmosphere.near.visible=false;
    vfx.update(t,near);
    renderer.render(scenes.far,far);
    renderer.clearDepth();
    renderer.render(scenes.near,near);
  }
  function render(time) {
    const t=syncTime(time),shot=evaluate(t),c=shot.camera;
    setSite(shot.location);
    cameraPose(near,shot,cfg);
    const centreTime=cut(t);
    const fold={p:centreTime?(t-centreTime+.45)/.90:0,centre};
    const fast=(t>=.62&&t<2.23)||(t>=5.62&&t<10.77)||(t>=12.42&&t<16.49)||
      (t>=16.84&&t<21.71)||(t>=24.79&&t<30.39)||(t>=32.32&&t<35.65)||
      (t>=37.61&&t<39.21)||(t>=43.41&&t<45.47);
    const breakup=t>=37.77&&t<38.72;
    const whip=(t>=24.1&&t<26.68)||(t>=15.79&&t<16.38);
    const samples=baseSamples===7&&cfg.samples===undefined?(breakup?15:whip?13:fast?9:7):baseSamples;
    // 180 degrees at 60 fps on the quiet passages. The open time drops
    // during fast sweeps so bright glints overlap from tap to tap.
    const shutter=1/(120
      +120*gate(.58,.71,1.06,1.37,t)          // crystal burst
      +180*gate(5.47,5.89,10.14,10.84,t)      // moon
      +150*gate(7.53,7.95,9.02,9.48,t)        // pursuer tumble
      +70*gate(13.31,13.72,14.13,14.48,t)     // entry
      +396*gate(15.68,15.86,16.23,16.52,t)    // downward sweep past the coast
      +174*gate(16.86,17.42,18.62,19.17,t)    // sea skim
      +275*gate(19.33,19.65,20.46,20.86,t)    // stack and pull-up
      +260*gate(23.9,24.3,26.57,26.92,t)     // aurora
      +176*gate(27.61,28.47,30.17,30.65,t)    // carrier
      +335*gate(28.94,29.19,29.48,29.68,t)    // crossing pilots
      +169*gate(32.38,32.63,35.1,35.74,t)     // keel and radiator gap
      +410*gate(37.58,37.82,38.63,38.92,t));  // near debris
    const settings={
      near:near.near,far:near.far,fov:near.fov,focus:c.focus??c.pos.distanceTo(shot.hero.pos),
      exposure:(shot.exposure??1)*meteredExposure(t)*Number(cfg.exposure??1),
      shutter,samples,fStop:2.8,
      bloom:.095,threshold:1.65,flare:flare(t,near,sky.sunDir),fold
    };
    post.render(t,(time,i)=>draw(time,i,samples),settings);
  }
  // Upload the dynamic ice batches and initialise the material/light probes
  // once, offscreen. Some drivers compile their first additive draws along a
  // slightly different path. This target is discarded before any film exposure.
  const prior=renderer.getRenderTarget();
  const prime=new THREE.WebGLRenderTarget(64,80,{type:THREE.HalfFloatType});
  try {
    renderer.setRenderTarget(prime);
    renderer.clear();
    draw(.79,0,1);
  }finally{
    renderer.setRenderTarget(prior);
    prime.dispose();
  }
  return {hero:actors.hero,actors,cues,events:actors.events,render,evaluate,dispose:post.dispose};
}
