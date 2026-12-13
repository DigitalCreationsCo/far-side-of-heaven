// Matched optics check on the hero and a true sky with the live ring camera.
// Run with node src/film/post/study.mjs. No stubs, network assets or animation state.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { withGpuLock } from '../../../tools/gpu-lock.mjs';
import { browserPath } from '../../../tools/capture.mjs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const folder = fileURLToPath(new URL('.',import.meta.url));
const source = await build({
  stdin:{
    resolveDir: folder,
    contents: `
      import * as THREE from 'three';
      import { createPost } from './index.js';
      import { createFighters } from '../../fighters/index.js';
      import { createSky } from '../../sky/index.js';
      import { rings } from '../rings/index.js';
      window.lens = { THREE,createPost,createFighters,createSky,rings };`
  }, format:'iife', bundle:true, write:false, minify:true
});
await withGpuLock(async()=>{
  const browser = await chromium.launch({
    executablePath:browserPath(),headless:true,
    args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--disable-gpu-watchdog']
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('console',m=>{
      if (m.type() === 'error') errors.push(m.text());
      if (!m.text().includes('ReadPixels')) console.log(m.text());
    });
    await page.addScriptTag({content:source.outputFiles[0].text});
    await page.evaluate(async()=>{
      const {THREE,createPost,createFighters,createSky,rings} = window.lens;
      const renderer = new THREE.WebGLRenderer({preserveDrawingBuffer:true,logarithmicDepthBuffer:true});
      const gl = renderer.getContext();
      const device = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      if (!/NVIDIA/i.test(device)) throw Error(device);
      console.log(device);
      const width = 1620, height = 2025;
      renderer.setSize(width,height);
      renderer.autoClear = false;
      const ctx={renderer,width,height,quality:'final',seed:73193};
      const sky = await createSky(ctx), fighters = await createFighters(ctx);
      const near = new THREE.Scene(), far = new THREE.Scene();
      const ship = fighters.makeWarden();
      const sun = new THREE.DirectionalLight(sky.sunColor,4.2);
      sun.position.copy(sky.sunDir).multiplyScalar(500);
      near.add(ship,sun,new THREE.HemisphereLight(0xb8deff,0x9f85af,1.67));
      far.add(sky.far);
      const camera = new THREE.PerspectiveCamera(51,.8,.025,2e7);
      const skyCam = new THREE.PerspectiveCamera(51,.8,1,1e10);
      const post = createPost(ctx);
      function draw(time){
        const {hero,camera:pose}=rings(time);
        ship.position.copy(hero.pos);
        ship.quaternion.copy(hero.quat);
        ship.userData.set.wings(hero.wings);
        ship.userData.set.throttle(hero.throttle);
        camera.position.copy(pose.pos);camera.up.copy(pose.up);camera.lookAt(pose.target);
        skyCam.quaternion.copy(camera.quaternion);
        camera.fov = skyCam.fov = pose.fov;
        camera.updateProjectionMatrix();skyCam.updateProjectionMatrix();
        renderer.render(far,skyCam);
        renderer.clearDepth();
        renderer.render(near,camera);
      }
      window.study = (time,progress)=>{
        const {camera:{fov,focus},exposure}=rings(time);
        post.render(time,draw,{fov,focus,exposure,near:camera.near,far:camera.far,
          fold:{p:progress,centre:new THREE.Vector2(.5,.54)}});
        return renderer.domElement.toDataURL().split(',')[1];
      };
    });
    for (const [name,time,p] of [['wide',2.86,0],['medium',0,0],['close',-4.1,0],['warp',4.95,.46]]) {
      const data=await page.evaluate(([time,p])=>window.study(time,p),[time,p]);
      if(errors.length)throw Error(errors.join('\n'));
      await sharp(Buffer.from(data,'base64')).resize(1080,1350).removeAlpha().png().toFile(folder+name+'.png');
    }
  } finally { await browser.close(); }
});
