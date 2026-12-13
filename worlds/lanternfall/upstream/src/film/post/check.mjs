// node src/film/post/check.mjs  -- deterministic optics test under the production lock
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { withGpuLock } from '../../../tools/gpu-lock.mjs';
import { browserPath } from '../../../tools/capture.mjs';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const folder = fileURLToPath(new URL('.',import.meta.url));
const source = await build({
  stdin: {
    resolveDir: folder,
    contents: `import * as THREE from 'three'; import { createPost } from './index.js'; window.optics = { THREE, createPost };`
  },
  bundle: true, write: false, format: 'iife', minify: true
});
const result = await withGpuLock(async () => {
  const browser = await chromium.launch({
    executablePath: browserPath(),
    headless: true,
    args: ['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--disable-gpu-watchdog']
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
      if (!msg.text().includes('ReadPixels')) console.log(msg.text());
    });
    await page.addScriptTag({ content: source.outputFiles[0].text });
    const data = await page.evaluate(() => {
      const { THREE, createPost } = window.optics;
      const renderer = new THREE.WebGLRenderer({
        preserveDrawingBuffer: true, logarithmicDepthBuffer: true, antialias: false
      });
      const gl = renderer.getContext();
      const device = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      if (!/NVIDIA/i.test(device)) throw Error('Test needs the hardware GPU, found ' + device);
      const width = 1620, height = 2025;
      renderer.setSize(width,height);
      renderer.autoClear = false;
      renderer.setClearColor(.0,1);
      const post = createPost({ renderer, width, height, quality:'final' });
      const scene = new THREE.Scene(), backdrop = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45,width/height,.02,1e6);
      camera.updateProjectionMatrix();
      const lamp = new THREE.DirectionalLight(new THREE.Color(1,.91,.78),3.85);
      lamp.position.set(-1,1,.2);
      const fill = new THREE.HemisphereLight(0xb2dcff,0x6e477e,1.28);
      scene.add(lamp,fill);
      const slate = new THREE.MeshStandardMaterial({color:0x233645, metalness:.12,roughness:.29});
      const gold = new THREE.MeshStandardMaterial({color:0xbd6932, metalness:.17,roughness:.34});
      const ivory = new THREE.MeshStandardMaterial({color:0xcad3d6, metalness:.12,roughness:.27});
      const lampMat = (r,g,b) => new THREE.MeshBasicMaterial({color:new THREE.Color(r,g,b)});
      function add(group,geometry,material,x,y,z){
        const obj = new THREE.Mesh(geometry,material);
        obj.position.set(x,y,z);
        group.add(obj);
        return obj;
      }
      const emissive = lampMat(12,4,.5);
      const face = new THREE.Group();
      scene.add(face);
      face.position.set(-.065,.04,-2);
      face.rotation.set(.35,-.44,-.41);
      add(face,new THREE.SphereGeometry(.23,64,40),slate,0,0,0);
      for(let i = 0; i < 10; ++i) {
        const r = .24 + .037 * i;
        add(face,new THREE.TorusGeometry(r,.017,16,120),[ivory,gold,slate][i%3],0,0,-.12*i);
        for(let j = 0; j < 42; ++j){
          const a = j*Math.PI/21;
          add(face,new THREE.SphereGeometry(.008,8,6), j%7 === 0 ? emissive : slate,
            r*Math.cos(a),r*Math.sin(a),.020-.12*i);
        }
      }
      const farMat = lampMat(.012,.038,.067);
      add(backdrop,new THREE.PlaneGeometry(110,110),farMat,0,0,-100);
      for(let i = 0; i < 21; ++i) for(let j = 0; j < 25; ++j) {
        const x = (i-10)*1.5, y = (j-12)*1.5;
        add(backdrop,new THREE.SphereGeometry(.1,8,6),[emissive,lampMat(.8,.8,.8),lampMat(.18,.47,3.7)][(i+j)%3],x,y,-50);
      }
      add(backdrop,new THREE.SphereGeometry(.86,32,18),lampMat(16,12,8),-9,12,-40);
      const streak = add(scene,new THREE.SphereGeometry(.009,16,9),lampMat(.24,2.9,12),0,-.65,-2.25);
      const flare = {x:-9*camera.projectionMatrix.elements[0]/40,y:12*camera.projectionMatrix.elements[5]/40,strength:1};
      const config = { near:.02, far:1e6, fov:45, samples:3, focus:2, shutter:1/120, flare };
      let times = [];
      function draw(time) {
        times.push(time);
        streak.position.x = 2.4*(time-1);
        renderer.render(backdrop,camera);
        renderer.clearDepth();
        renderer.render(scene,camera);
      }
      const snap = () => renderer.domElement.toDataURL().split(',')[1];
      post.render(1,draw,config);
      const original = snap(), samples = times.slice();
      post.render(1,draw,{...config,fold:{p:.5,centre:new THREE.Vector2(.5,.55)}});
      const fold = snap();
      post.render(1,draw,config);
      const deterministic = original === snap();
      post.render(1,draw,{...config,flare:null});
      const visible = original !== snap();
      const occludedFlare = { x:0,y:0,strength:1 };
      const noFlare = snap();
      post.render(1,draw,{...config,flare:occludedFlare});
      const occluded = noFlare === snap();
      post.render(1,draw,{...config,fStop:1e6});
      const focusAdjusted = original !== snap();
      scene.visible = false;
      backdrop.visible = false;
      const card = new THREE.Scene();
      card.background = new THREE.Color(.5,.5,.5);
      post.render(1,()=>renderer.render(card,camera),config);
      const grey = snap();
      post.render(1,()=>renderer.render(card,camera),{...config,bloom:0});
      const diffuseExcluded = grey === snap();
      const stateRestored = renderer.getRenderTarget() === null && renderer.autoClear === false &&
        renderer.toneMapping === THREE.NoToneMapping && renderer.toneMappingExposure === 1;
      post.dispose();
      const error = gl.getError();
      renderer.dispose();
      return {device,original,fold,deterministic,visible,occluded,focusAdjusted,diffuseExcluded,stateRestored,samples,error};
    });
    assert.deepEqual(errors,[]);
    return data;
  } finally {
    await browser.close();
  }
});

const { original,fold,...stats } = result;
console.log(stats);
for(const [name, data] of [['calibration', original],['fold',fold]]) {
  const frame = await sharp(Buffer.from(data,'base64')).resize(1080,1350).removeAlpha().png().toBuffer();
  writeFileSync(new URL('./' + name + '.png',import.meta.url),frame);
}
assert.notEqual(original,fold);
assert.equal(stats.error,0);
assert.ok(stats.deterministic && stats.visible && stats.occluded && stats.focusAdjusted &&
  stats.stateRestored && stats.diffuseExcluded);
assert.deepEqual(stats.samples,[1-1/360,1,1+1/360]);
