import * as THREE from 'three';
import { V,gate,ease,local } from './math.js';
import {flagship} from './fleet/index.js';

// A procedural low-frequency light probe. This gives steel/glass a cold horizon,
// warm metallic grazing angles and the broad nebula opposite the key. Sky and
// ocean themselves still render through their own far/near shaders.
function probe(){
  const w=256,h=128,data=new Uint16Array(w*h*4);
  const pack=THREE.DataUtils.toHalfFloat;
  const cold=V(-.7,.26,.64).normalize(),warm=V(.7,.1,.55).normalize(),d=V();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const el=Math.PI*((y+.5)/h-.5),az=Math.PI*2*((x+.5)/w-.5);
    d.set(Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az));
    const rim=.43*Math.exp(-Math.pow(8*(d.y+.28+.18*d.x),2));
    const cn=Math.max(0,cold.dot(d)),wn=Math.max(0,warm.dot(d));
    const a=cn**4+3*cn**30,b=wn**9+.75*wn**70;
    const i=(y*w+x)*4;
    data[i]=pack(.106+.14*a+.85*b+rim*.36);
    data[i+1]=pack(.14+.36*a+.4*b+rim*.67);
    data[i+2]=pack(.23+.65*a+.24*b+rim);
    data[i+3]=pack(1);
  }
  const map=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.HalfFloatType);
  map.mapping=THREE.EquirectangularReflectionMapping;map.colorSpace=THREE.LinearSRGBColorSpace;
  map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}
export function lighting({modules,scenes,renderer,quality,cfg},actors){
 const {sky}=modules;
 const key=new THREE.DirectionalLight(sky.sunColor,3.8);
 const ambient=new THREE.HemisphereLight(0xa7ceff,0x506395,1.02);
 const glint=new THREE.DirectionalLight(0x91ccff,.65);
 const burst=new THREE.DirectionalLight(0xff9e57,0);
 const fire=new THREE.PointLight(0xff8637,0,950,2);
 const beam=sky.sunDir;
 const reflected=new THREE.PointLight(0xffb975,0,37,2);
 scenes.near.add(key,key.target,ambient,glint,burst,fire,reflected);
 scenes.near.environment=probe();
 glint.position.set(-.65,.47,.6);
 const shadows=cfg?.shadows!=='off';
 if(shadows){
   renderer.shadowMap.enabled=true;
   renderer.shadowMap.type=THREE.PCFShadowMap;
   key.castShadow=true;
   key.shadow.mapSize.setScalar(quality==='final'?2048:1024);
   key.shadow.bias=-.00014;
   key.shadow.normalBias=.009;
   Object.assign(key.shadow.camera,{near:1,far:126});
   for(const obj of [actors.hero,actors.enemyA,actors.enemyB]){
     obj.traverse(child=>{
       if(child.isMesh && !child.material?.transparent){
         child.receiveShadow=true;child.castShadow=true;
       }
     });
   }
 }
 const color=(s)=>new THREE.Color(s);
 const pale=color(0xc6dcff),orange=color(0xff763a),blue=color(0x6fc9ec),black=color(0x6779a3);
 return function update(t,shot){
   const {hero,location}=shot;
   const storm=gate(13.04,14.42,15.5,16.75,t), air=gate(12.9,14.5,21.4,23,t);
   key.target.position.copy(hero.pos);
   key.position.copy(hero.pos).addScaledVector(beam,63);
   key.intensity=(location==='rings'?4.25:4.05)*(1-.77*storm);
   glint.intensity=.63+.46*air;
   ambient.color.copy(pale);ambient.groundColor.copy(black);
   ambient.intensity=.93+air*.33;
   scenes.near.environmentIntensity=.94+.29*air;
   if(location==='volcano'){
     ambient.groundColor.copy(orange).multiplyScalar(1.18+1.9*gate(8.3,9.3,9.75,10.42,t));
   }else if(location==='ocean'){
     ambient.groundColor.copy(blue).multiplyScalar(.62+.34*air);
   }
   const power=gate(37.1,37.30,37.36,38.59,t);
   const reflection=gate(33.62,34.31,34.91,35.55,t);
   // Local bounce on the camera-facing chine within the radiator passage.
   reflected.intensity=530*gate(33.82,34.23,34.94,35.2,t);
   reflected.position.copy(shot.camera.pos).sub(hero.pos).normalize().multiplyScalar(10.4).add(hero.pos);
   const cooling=gate(37.2,37.98,39.85,40.93,t);
   burst.position.set(.38,-.18,.81);burst.intensity=power*4.3+cooling*.88;
   burst.color.setRGB(1,.43+.5*power,.24+.67*power);
   if(location==='rings'){
     if(t>42.6&&t<45.6){
       // Reflected instrument light on the gloves and the suit's ribbing.
       fire.position.copy(local(hero,V(.31,1.43,-4.71)));
       fire.color.set(0x6abfff);fire.intensity=.81*gate(42.6,43.56,44.51,45.6,t);
     }else{
       fire.position.set(-19,4,-131);
       fire.color.set(0x9addff);fire.intensity=20000*gate(.7,.79,.81,1.26,t);
     }
   }else if(location==='volcano'){
     fire.position.set(80,1,-1748);
     fire.color.set(0xff5613);fire.intensity=130000*gate(8,9.62,9.76,10.52,t);
   }else if(t>37.07&&t<40.7){
     // The rupture vents out of the camera-facing armour. A compact, hot
     // emitter just outside the skin catches the torus and radiator roots.
     const u=ease(37.07,40.70,t);
     fire.position.copy(local(flagship(t),V(285-48*u,90+78*u,684+362*u)));
     const flash=gate(37.10,37.29,37.39,38.16,t);
     fire.color.setRGB(1,.41+.47*flash,.22+.61*flash);
     fire.intensity=1380000*flash+250000*gate(37.26,37.67,38.12,40.69,t);
   }else if(t>26.2&&t<36.08){
     // The steel prow and hot vanes sweep a compact band of bounced light
     // across the fighter. Its short falloff separates the pilot from the hull.
     const keel=gate(31.65,32.32,33.41,34.10,t);
     const rail=gate(32.65,32.71,32.76,32.97,t);
     const cross=gate(26.26,27.11,29.67,30.18,t);
     fire.position.set(-5.9,7.25-12*keel,-3.4).add(hero.pos);
     fire.color.setRGB(.71+.29*reflection+.26*rail,.84-.25*reflection,.99-.73*reflection-.48*rail);
     fire.intensity=260*cross+425*keel+307*rail+592*reflection+148*gate(30.43,31.0,31.91,32.37,t);
   }else if(t>=12.1 && t<14.22){
     fire.position.set(.1,-1.05,-13.2).applyQuaternion(hero.quat).add(hero.pos);
     fire.color.set(0xff581c);
     fire.intensity=535*gate(12.1,12.82,13.58,14.22,t);
   }else{
     fire.color.set(0xff8a37);
     fire.position.set(42,17,-1001);
     fire.intensity=22000*gate(19.4,19.48,19.62,20.18,t);
   }
   if(shadows){
     const radius=16;
     Object.assign(key.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});
     key.shadow.camera.updateProjectionMatrix();
   }
 };
}
