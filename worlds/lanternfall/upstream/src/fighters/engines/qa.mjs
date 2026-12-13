import { withPage, config, save, snap } from '../../../tools/capture.mjs';
const cfg = config({ width: 1080, height: 1350, quality: 'final', stubs: 'all' });
const preset = {
  pair: [[6, 4, 17.45], [0, 0, 7.8], 47, 0.78],
  side: [[8.29, 1.08, 9.17], [2.05, 0, 7.62], 45, 0.55],
  exit: [[3.14, 0.6, 11.018], [2.05, 0, 9.06], 71, 0.8],
  cold: [[2.32, 0.02, 11.91], [2.05, 0, 9.08], 61, 0],
};
await withPage(cfg, async (page, check) => {
  await page.evaluate(async () => {
    const THREE = await import('three');
    const {engines} = await import('/src/fighters/engines/index.js');
    const { renderer } = window.lantern;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(47, 0.8, 0.05, 100);
    const system = engines();
    const key = new THREE.DirectionalLight(0xffedd0, 4);
    key.position.set(1, 1.5, 1.8);
    const rim = new THREE.DirectionalLight(0x88bbff, 2.3);
    rim.position.set(-0.2, 0.5, -1.2);
    const fill = new THREE.HemisphereLight(0xbad4ff, 0xb88486, 1.5);
    scene.add(system, key, rim, fill);
    renderer.setClearColor(0x0f1223);
    window.renderFrame = (t, [eye, target, fov, throttle]) => {
      camera.position.fromArray(eye); camera.lookAt(...target); camera.fov = fov;
      camera.updateProjectionMatrix();
      system.userData.throttle(throttle);
      renderer.clear();
      renderer.render(scene, camera);
    };
  });
  for (const [name, params] of Object.entries(preset)) {
    await save(await snap(page, cfg, 0, params), 'src/fighters/engines/' + name + '.png');
    check();
  }
});

