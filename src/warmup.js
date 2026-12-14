import * as THREE from '../vendor/three/three.module.js';
import { collectTextures } from './resources.js';

const BATCH_SIZE = 2;

// Compile material representatives against the original lighting, without
// reparenting objects. Even compileAsync walks its input synchronously.
export async function warmPasses(renderer, passes, pending, yieldFrame) {
  const textures = new Set(), geometries = new Set(), programs = [], seen = new Set();
  for (const { scene, camera, target } of passes) {
    if (!pending()) return;
    if (seen.has(scene)) continue;
    seen.add(scene);
    const materials = new Set(), objects = [];
    const context = new THREE.Scene();
    context.fog = scene.fog;
    context.environment = scene.environment;
    scene.traverseVisible(object => {
      if (object.isLight) context.children.push(object);
      if (!object.material) return;
      if (object.geometry?.isBufferGeometry) geometries.add(object.geometry);
      let fresh = false;
      for (const material of [].concat(object.material)) {
        if (!material || materials.has(material)) continue;
        materials.add(material);
        collectTextures(material, textures);
        fresh = true;
      }
      if (fresh) objects.push(object);
    });
    if (!renderer.compileAsync) continue;
    for (let i = 0; i < objects.length; i += BATCH_SIZE) {
      const batch = new THREE.Group();
      batch.children = objects.slice(i, i + BATCH_SIZE);
      programs.push({ batch, camera, context, target });
    }
  }

  const images = [...textures].filter(texture => {
    const data = texture.source?.data;
    return !texture.isRenderTargetTexture && !texture.isVideoTexture && !texture.isDepthTexture
      && texture.version > 0 && data?.width && data.height && data.complete !== false;
  });
  const buffers = [...geometries].sort((a, b) => (b.attributes.position?.count ?? 0) - (a.attributes.position?.count ?? 0));
  if (!pending() || !(programs.length || images.length || buffers.length)) return;

  // In three r187, projectObject updates geometry buffers before checking
  // material.visible. Two temporary meshes stage real vertex attributes
  // without drawing fragments or running any world onBeforeRender hooks.
  const stage = new THREE.Scene(), camera = new THREE.Camera();
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const jobs = [];
  try {
    for (let i = 0; i < programs.length || i < images.length || i * BATCH_SIZE < buffers.length; i++) {
      await yieldFrame();
      if (!pending()) return;
      if (images[i]) renderer.initTexture?.(images[i]);
      if (programs[i]) {
        const pass = programs[i];
        renderer.setRenderTarget(pass.target);
        jobs.push(renderer.compileAsync(pass.batch, pass.camera, pass.context).catch(error => {
          console.warn('[worlds] shader warm-up skipped', error);
        }));
      }
      if (i * BATCH_SIZE < buffers.length) {
        for (const geometry of buffers.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE)) {
          const mesh = new THREE.Mesh(geometry, hidden);
          mesh.frustumCulled = false;
          stage.add(mesh);
        }
        renderer.setRenderTarget(target);
        renderer.render(stage, camera);
        stage.clear();
      }
      renderer.setRenderTarget(null);
    }
    await Promise.all(jobs);
  } finally {
    stage.clear();
    target.dispose();
    hidden.dispose();
  }
}
