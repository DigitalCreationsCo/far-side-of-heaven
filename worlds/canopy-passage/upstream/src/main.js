import * as THREE from 'three';
import { buildTerrain } from './world/terrain.js';
import { buildFloorDetail,buildFloatingLeaves } from './world/floor-detail.js';
import { buildCliff } from './world/cliff.js';
import { buildTrees } from './world/trees.js';
import { buildCrowns } from './world/crowns.js';
import { buildEpiphytes } from './world/epiphytes.js';
import { buildFauna } from './world/fauna.js';
import { buildUnderstory } from './world/understory.js';
import { buildDeadwood } from './world/deadwood.js';
import { createAtmosphere } from './atmosphere/pipeline.js';
import { buildRuins } from './world/ruins.js';
import { buildRuinPlants } from './world/ruin-plants.js';
import { buildReliefs } from './world/reliefs.js';
import { shadeMasonry } from './world/stone-occlusion.js';
import { buildWaterfall } from './world/waterfall.js';
import { buildPool } from './world/pool.js';
import { buildSpray } from './world/spray.js';
import { buildRavinePlants } from './world/ravine-plants.js';
import { createSceneDetail } from './world/scene-detail.js';
import { createWalker } from './walk.js';
import { connectSound } from './sound/field.js';

const canvas=document.querySelector('canvas');
const query=new URLSearchParams(location.search);
const stillFrame=query.get('still')==='1';
let renderer;
try {
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
} catch (error) {
  const message=document.createElement('p');
  message.textContent='This jungle walk needs WebGL 2. Enable graphics acceleration in your browser to enter the trail.';
  canvas.after(message);
  throw error;
}
const gl=renderer.getContext(),driverInfo=gl.getExtension('WEBGL_debug_renderer_info');
const driver=driverInfo?gl.getParameter(driverInfo.UNMASKED_RENDERER_WEBGL):'';
const economy=!stillFrame && /SwiftShader|llvmpipe|software rasterizer|basic render driver/i.test(driver);
let pixelRatio=Math.min(devicePixelRatio,economy?.79:1.5);
renderer.setPixelRatio(pixelRatio);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.03;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(61,1,.055,180);
let lightTransition=location.hash.toLowerCase()==='#night'?1:0;
let nightSelected=lightTransition===1;
const nightAmount={value:lightTransition};
function describeLight(){
  const mode=nightSelected?'night':'day';
  document.documentElement.dataset.timeOfDay=mode;
  canvas.setAttribute('aria-description',nightSelected?'Moonlit jungle trail.':'Daylit jungle trail.');
}
describeLight();
const walker=createWalker(camera,canvas,query,()=>{
  nightSelected=!nightSelected;
  describeLight();
});
buildTerrain(scene);
const floor=buildFloorDetail(scene);
floor.traverse(o=>{if(o.isMesh && !o.material.transparent)o.castShadow=true;});
const cliff=buildCliff(scene);
const forest=buildTrees(scene,economy);
const moveCrowns=buildCrowns(scene,forest,economy);
buildEpiphytes(scene,forest);
buildDeadwood(scene);
const understory=buildUnderstory(scene,economy);
const ravinePlants=buildRavinePlants(scene,cliff,understory);
const wildlife=buildFauna(scene,forest);
const ruins=buildRuins(scene);
buildReliefs(scene,ruins.reliefSites,ruins.material);
shadeMasonry(scene,ruins.material);
buildRuinPlants(scene,ruins.plantSites);
walker.setNavigation(ruins);
const atmosphere=createAtmosphere(renderer,scene,camera,forest,{economy,nightAmount});
const waterfall=buildWaterfall(scene,atmosphere.daylight.openLight);
atmosphere.daylight.visibility?.include(waterfall.group);
atmosphere.setImpact(waterfall.impact);
const pool=buildPool(scene,renderer,camera,atmosphere.daylight);
pool.setImpact(waterfall.impact.x,waterfall.impact.z,waterfall.impactHalfWidth);
const moveDrift=buildFloatingLeaves(scene,floor);
const spray=buildSpray(scene,waterfall.impact,understory,atmosphere.daylight);
const moveListener=connectSound(walker,camera,waterfall.impact,wildlife,ruins.isStoneAt,nightAmount);
const detail=createSceneDetail(scene,economy);
function resolutionLimit(width,height){
  return Math.min(devicePixelRatio,economy?.89:1.5,Math.sqrt((economy?580000:2390000)/Math.max(1,width*height)));
}
function resize(){
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
  const allowed=resolutionLimit(width,height);
  pixelRatio=Math.min(pixelRatio,allowed);
  if(renderer.getPixelRatio()!==pixelRatio)renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width,height,false);
  camera.aspect=width/height; camera.updateProjectionMatrix();
  atmosphere.resize();
}
resize();
const observer=new ResizeObserver(resize); observer.observe(canvas);
const previewTime=Number(query.get('time'));
let last=performance.now(),elapsed=stillFrame&&Number.isFinite(previewTime)?Math.max(0,previewTime)%1200:0;
let measured=0,frames=0,spareTime=0;
function regulateResolution(seconds){
  if(stillFrame||document.hidden||seconds<=0)return;
  measured+=Math.min(seconds,1.2);frames++;
  if(measured<1.8 || frames<4)return;
  const average=measured/frames,width=canvas.clientWidth,height=canvas.clientHeight;
  const ceiling=resolutionLimit(width,height);
  const floor=Math.min(ceiling*.77,Math.min(width,height)<480?.75:.64);
  let target=pixelRatio;
  if(average>.034){target=Math.max(floor,pixelRatio*.85);spareTime=0;}
  else if(average<.0195){
    spareTime+=measured;
    if(spareTime>7){target=Math.min(ceiling,pixelRatio*1.085);spareTime=0;}
  } else spareTime=0;
  if(Math.abs(target-pixelRatio)>.012){pixelRatio=target;resize();}
  measured=0;frames=0;
}
document.addEventListener('visibilitychange',()=>{last=performance.now();measured=frames=spareTime=0;});
function frame(now){
  const seconds=Math.max(0,(now-last)/1000),dt=Math.min(.80,seconds);
  last=now; elapsed+=dt;
  regulateResolution(seconds);
  const fade=walker.reduced?1:dt/1.8;
  lightTransition=nightSelected?Math.min(1,lightTransition+fade):Math.max(0,lightTransition-fade);
  nightAmount.value=THREE.MathUtils.smoothstep(lightTransition,0,1);
  const substeps=Math.max(1,Math.ceil(dt/.050));
  for(let i=0;i<substeps;i++)moveListener(walker.update(dt/substeps));
  moveCrowns(elapsed);
  understory.update(elapsed,camera);
  wildlife.update(elapsed,dt,camera,nightAmount.value,canvas.height);
  if(stillFrame && query.get('subject')==='bird'){
    const bird=wildlife.birds[0];
    camera.lookAt(bird.position.x,bird.position.y+.075,bird.position.z);
    camera.userData.focusDistance=camera.position.distanceTo(bird.position);
    camera.fov=17;camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  detail.update(camera);
  ravinePlants.visible=walker.pose.s>43;
  if(economy){
    // The first bends are enclosed by 30–40 m of trunks and overlapping
    // undergrowth. Reveal the basin before the first sightline to the glade.
    cliff.visible=waterfall.group.visible=pool.surface.visible=walker.pose.s>32;
  }
  waterfall.update(elapsed,camera);
  pool.update(elapsed,camera);
  moveDrift(elapsed,walker.pose.s);
  spray.update(elapsed,camera,canvas.height);
  atmosphere.render(elapsed);
  if(!document.documentElement.dataset.ready)document.documentElement.dataset.ready='true';
  if(stillFrame)renderer.setAnimationLoop(null);
}
renderer.setAnimationLoop(frame);
