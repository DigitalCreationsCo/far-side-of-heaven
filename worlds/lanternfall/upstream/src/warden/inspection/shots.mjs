// Usage from project root: node src/warden/inspection/shots.mjs wide bridge [...]
// All GPU work, including browser creation and shutdown, is inside the Producer lock.
import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import sharp from 'sharp';
import fs from 'node:fs';
import {browserPath} from '../../../tools/capture.mjs';
import {withGpuLock} from '../../../tools/gpu-lock.mjs';

const views={
  wide:[[893,539,-1342],[0,0,-91],49,1690],
  profile:[[1790,730,-790],[0,0,-36],49,1650],
  bridge:[[88,115,-505],[4,74,-366],40,330],
  crown:[[28,100,-439],[8,84,-372],36,135],
  nose:[[249,152,-825],[0,30,-500],51,510],
  launch:[[206,41,-371],[128,1,-217],42,280],
  bay:[[126.5,1.75,-283],[129,1,-237],60,95],
  medium:[[134.45,-.7,-283.647],[142.45,-4.89,-266],49,71],
  aft:[[567,340,1129],[0,0,482],49,890],
  drive:[[127,84,800],[70,47,659],42,260],
  heat:[[204,330,664],[177,79,494],43,405],
  hub:[[347,176,-37],[0,39,130],41,520],
  spin:[[394,195,553],[0,12,162],55,560],
  axial:[[92,-198,710],[0,0,165],49,555],
  service:[[116,173,-274],[21,56,-97],53,292],
  chine:[[245,-35,-369],[57,0,-170],47,350],
  roof:[[22.52,98.62,-360.73],[21.67,98.54,-358.89],49,17],
  aftDeck:[[89,125,431],[0,72,351],42,185],
  aisle:[[146,9,-316],[128,1.3,-230],49,170],
  suit:[[141.67,-4.71,-267.83281205],[142.45,-4.89,-266],67,17],
  eva:[[2.06,74.07,369.55],[1.42,73.57,367.52],58,17],
  frigate:[[238,120,-312],[0,0,-23],47,365,0],
  frigateDeck:[[1.1,14.23,58],[1.18,14.21,60],62,24,0],
  frigateMid:[[78,46,-93],[2,13,-29],43,164,1],
  frigateDrive:[[40,12,232],[14,0,140],34,126,1],
  escort:[[239,145,336],[0,0,17],45,380,3],
  squad:[[487,907,-521],[18,0,45],47,1080,'fleet']
};
const scenes=process.argv.slice(2),initial=process.env.WARDEN_STAGE,
  W=Number(process.env.WARDEN_W||1080),H=Math.floor(W*1.25),scale=1.5;
const outputDir='src/warden/review/';
const code=initial? `
import {shipyard} from './kit.js';
${initial.split(',').map((v,i)=>"import {build as f"+i+"} from './"+v+"/index.js';").join('\n')}
window.make=async()=>{
  const {k,style,finish}=shipyard('Carrier',73193);
  const moves=[${initial.split(',').map((_,i)=>'f'+i+'(k)').join(',')}];
  const carrier=finish();style.radiatorHeat(.89);
  return {ships:{carrier,frigates:[]},update(t){moves.forEach(a=>{a?.spin?.(t*Math.sqrt(9.80665/188));a?.launch?.(1)})}};
}` : "import {createWarden} from './index.js';window.make=createWarden;";
const bundle=await build({stdin:{contents:"import * as THREE from 'three';window.THREE=THREE;"+code,resolveDir:process.cwd()+'/src/warden'},bundle:true,format:'iife',write:false,logLevel:'silent'});
await withGpuLock(async()=>{
  const browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--disable-gpu-watchdog','--force-color-profile=srgb']});
  try{
    const page=await browser.newPage();
    const errors=[];
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    console.log(await page.evaluate(async ([w,h,compile,skipLOD])=>{
      const T=window.THREE;
      const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true});
      renderer.setSize(w,h);renderer.toneMapping=T.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.035;
      const gl=renderer.getContext(),gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      if(!gpu.includes('NVIDIA'))throw new Error(gpu);
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
      const camera=new T.PerspectiveCamera(48,w/h,.02,6000);
      const scene=new T.Scene();scene.background=new T.Color(0x081322);
      const key=new T.DirectionalLight(0xfff1d6,3.49);
      const fill=new T.DirectionalLight(0x829cf9,1.1);
      fill.position.set(-1,-.45,1);
      const rim=new T.DirectionalLight(0x73cfff,1.5);
      rim.position.set(-1,.45,1.25);
      key.castShadow=true;key.shadow.mapSize.set(4096,4096);
      const ambient=new T.HemisphereLight(0xb6d5ff,0x78a6f8,.81);
      scene.add(key,fill,rim,ambient,key.target);
      const warden=await window.make({quality:'final',renderer,seed:73193});
      const {carrier,frigates}=warden.ships;
      const ships=[carrier,...frigates];scene.add(...ships);
      window.capture=([eye,target,fov,span,which])=>{
        warden.update(29.35);
        ships.forEach((s,i)=>{
          s.visible=which==='fleet'?i>0:which===undefined?i===0:which===i-1;
          s.position.set(0,0,0);s.rotation.set(0,0,0);
          if(which==='fleet'){
            s.position.set((i-3)*93,(i%2)*49-23,Math.abs(i-3)*59-56);s.rotation.y=.24-(i-1)*.11;
          }
        });
        camera.position.set(...eye);camera.fov=fov;camera.updateProjectionMatrix();camera.lookAt(...target);camera.updateMatrixWorld();
        key.target.position.set(...target);key.position.set(...target).addScaledVector(new T.Vector3(.68,.89,.58*Math.sign(eye[2]-target[2])).normalize(),1800);
        Object.assign(key.shadow.camera,{near:50,far:3700,left:-span*.5,right:span*.5,top:span*.5,bottom:-span*.5});
        key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.000083*span;key.shadow.bias=-.00000045;
        if(compile){renderer.compile(scene,camera);compile=false}
        if(skipLOD)scene.traverse(o=>{if(o.isInstancedMesh)o.onBeforeRender=()=>{}});
        renderer.render(scene,camera);
        return [renderer.domElement.toDataURL('image/png').split(',')[1],renderer.info.render];
      };
      return [gpu,ships.map(s=>s.userData.stats?.instances)];
    },[W*scale,H*scale,!!process.env.WARDEN_COMPILE,!!process.env.WARDEN_SKIPLOD]));
    if(process.env.WARDEN_CHECK) {
      const {createHash}=await import('node:crypto');
      const known=new Map();let previous;
      for(const name of ['wide','wide','spin','suit','wide','suit','spin','wide']){
        const [data]=await page.evaluate(params=>window.capture(params),views[name]);
        const hash=createHash('sha256').update(data).digest('hex');
        console.log(name,hash.slice(0,16),!known.has(name)||known.get(name)===hash);
        if(name==='wide'){
          const raw=await sharp(Buffer.from(data,'base64')).removeAlpha().raw().toBuffer();
          if(previous&&hash!==known.get(name)){
            let n=0,max=0,x0=9999,x1=0,y0=9999,y1=0;
            for(let i=0;i<raw.length;i++){
              const d=Math.abs(raw[i]-previous[i]);if(!d)continue;
              const x=Math.floor(i/3)%(W*scale),y=Math.floor(i/(3*W*scale));
              n++;max=Math.max(max,d);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
            }
            console.log({n,max,x0,x1,y0,y1});
          }
          previous=raw;
        }
        known.set(name,hash);
      }
    }
    for(const name of scenes){
      if(!views[name])throw Error('Unknown preset '+name);
      const [image,info]=await page.evaluate(params=>window.capture(params),views[name]);
      if(errors.length)throw Error(errors[0]);
      const path=outputDir+name+'.png';
      await sharp(Buffer.from(image,'base64')).resize(W,H).removeAlpha().png().toFile(path);
      console.log(path,info.calls,info.triangles);
      fs.appendFileSync('TEAM.md','\n- WARDEN | '+(initial?'Section '+initial:'Fleet')+' inspection '+path+' ('+W+'x'+H+', 1.5x internal)\n');
    }
  }finally{await browser.close()}
});
