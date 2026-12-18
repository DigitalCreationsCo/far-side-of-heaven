import * as THREE from 'three';
import {createInput} from './input.js';
import {standardShots} from './shots.js';
import {createPhysics} from './physics.js';
import {createRender} from '../render/index.js';
import {createProfiler} from './profiler.js';
import {createLod} from './lod.js';

function parameters(){
  const query = new URLSearchParams(location.search);
  const p=Object.fromEntries(query);
  for(const k of ['bench','hud','nohud','perf','freecam'])p[k]=p[k]==='1'||p[k]==='true';
  p.seed=Number(p.seed??1); p.time=Number(p.time??17.8);
  p.weather=p.weather||'clear';
  if(!['high','medium','ultra','low'].includes(p.quality))p.quality='high';
  for(const [k,n] of [['cam',6],['spawn',2]]){
    p[k]=p[k]?.split(',').map(Number);
    if(p[k]?.length!==n||!p[k].every(Number.isFinite))p[k]=null;
  }
  // QA bookmark reproduces a normal Heritage boot with the live player
  // camera. No shot setup or fixed camera should override the spawn.
  if(p.shot==='heritage_spawn'){
    p.spawn??=[1089.5,0];if(!query.has('time'))p.time=22.1;
    delete p.shot
  }
  p.only=p.only?.split(',')||null;p.has=k=>query.has(k);p.get=k=>query.get(k);
  return p
}

import {rng} from './parallel.js';
function uniforms(){
  const v=new THREE.Vector3(-.9,.33,.19).normalize();
  return Object.fromEntries(Object.entries({
    uMeridianPulse:new THREE.Vector4(108,0,583,0),uMeridianAttention:new THREE.Vector3(),
    uTime:0,uDitherPhase:0,uCameraPos:new THREE.Vector3(),uResolution:new THREE.Vector2(),
    uSunDir:v,uMoonDir:v.clone().negate(),uSunColor:new THREE.Color(3.8,2.86,2.1),
    uSkyAmbient:new THREE.Color(.36,.45,.55),uNight:0,uWetness:0,uRain:0,uPuddles:0,
    uWind:new THREE.Vector2(2,.4),uFogColor:new THREE.Color(0xc7d5dc),
    uFogDensity:.0006,uHazeHeight:230,uExposure:1
  }).map(([k,value])=>[k,{value}]))
}
function debugState(g){
  const panel=document.querySelector('#engine-panel');
  return {
    shots:new Map(), freecam:g.params.freecam,photo:false,panel,
    pose:{position:g.camera.position.clone(),quaternion:g.camera.quaternion.clone()},
    addShot(name,shot){g.debug.shots.set(name,shot)},
    addToggle(label,fn){
      const b=document.createElement('button');b.textContent=label;
      let active=false;b.onclick=()=>{active=!active;b.setAttribute('aria-pressed',active);fn(active,g)};
      panel.append(b);return ()=>b.remove()
    }
  }
}
export function createGame(){
  const params=parameters(),canvas=document.getElementById('world');
  const channels=new Map(), callbacks=new Set();
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  const reverse=params.depth!=='standard'&&!!context?.getExtension('EXT_clip_control');
  const g={
    THREE,params,scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,24000),
    renderer:new THREE.WebGLRenderer({canvas,context,reversedDepthBuffer:reverse,antialias:false,powerPreference:'high-performance',alpha:false}),
    time:{hours:params.time,day:0,scale:1,paused:false},uniforms:uniforms(),state:'loading',modules:[],errors:[],
    events:{
      on(k,fn){if(!channels.has(k))channels.set(k,new Set());channels.get(k).add(fn);return ()=>channels.get(k).delete(fn)},
      off(k,fn){channels.get(k)?.delete(fn)},
      emit(k,payload){channels.get(k)?.forEach(fn=>{try{fn(payload)}catch(e){channels.get(k).delete(fn);g.fail(k,e)}})}
    },
    loading:{
      base:0,step:1,
      progress(name,frac=0,label=name){
        const f=THREE.MathUtils.clamp(g.loading.base+g.loading.step*frac,0,1);
        document.querySelector('#loadline i').style.transform='scaleX('+f+')';
        document.querySelector('#stage').textContent=label;document.querySelector('#percent').textContent=Math.round(f*100)+'%';
      }
    },
    rng:name=>rng(name,params.seed),
    yieldFrame:()=>new Promise(resolve=>requestAnimationFrame(resolve)),
    onBeforeRender(fn){callbacks.add(fn);return ()=>callbacks.delete(fn)},
    before(dt){callbacks.forEach(fn=>{try{fn(dt,g)}catch(e){callbacks.delete(fn);g.fail('beforeRender',e)}})},
    fail(name,e){const msg=name+' • '+(e.message||e);g.errors.push(msg);console.error(name,e.stack||e);document.querySelector('#faults').textContent+=msg+'\n'}
  };
  g.camera._reversedDepth=reverse;g.camera.updateProjectionMatrix();
  g.camera.position.set(1089.5,3.6,-5);g.camera.lookAt(1089.5,3.5,0);
  g.input=createInput(canvas,g);g.debug=debugState(g);standardShots(g);
  g.physics=createPhysics(g);g.lod=createLod(g);g.profiler=createProfiler(g);g.render=createRender(g);
  addEventListener('resize',()=>g.render.resize());g.render.resize();
  return g
}

const euler=new THREE.Euler(0,0,0,'YXZ'),step=new THREE.Vector3();
export function controls(g,dt){
  const {input:i,debug:d,camera:c}=g;
  if(i.pressed('F3')){d.panel.hidden=!d.panel.hidden;if(!d.panel.hidden)document.exitPointerLock?.()}
  if(i.pressed('F2')){
    if(!d.photo){d.wasFree=d.freecam;d.wasPaused=g.time.paused}
    d.photo=!d.photo;d.freecam=d.photo||d.wasFree;g.time.paused=d.photo||d.wasPaused;
    g.events.emit('photo:changed',d.photo)
  }
  if(!g.ui&&(i.pressed('Escape')||i.pressed('KeyP')))g.state=g.state==='paused'?'playing':'paused';
  if(d.freecam){
    if(!d.flying){d.pose.position.copy(c.position);d.pose.quaternion.copy(c.quaternion)}
    euler.setFromQuaternion(d.pose.quaternion);
    euler.y-=i.mouse.dx*.002;euler.x=THREE.MathUtils.clamp(euler.x-i.mouse.dy*.002,-1.56,1.56);
    d.pose.quaternion.setFromEuler(euler);
    step.set(i.action('right')-i.action('left'),0,i.action('back')-i.action('forward')).applyQuaternion(d.pose.quaternion);
    step.y+=i.isDown('KeyE')-i.isDown('KeyQ');
    d.pose.position.addScaledVector(step,dt*(i.action('sprint')?100:12));
  }
  d.flying=d.freecam;
  applyCamera(g)
}
export function applyCamera(g){
  const {debug:d,camera:c}=g;
  if(d.freecam||d.fixed){c.position.copy(d.pose.position);c.quaternion.copy(d.pose.quaternion)}
  c.updateMatrixWorld();
  g.uniforms.uCameraPos.value.copy(c.position)
}
