import * as THREE from '../vendor/three/three.module.js';
import { collectTextures } from './resources.js';

const BATCH_SIZE = 2;

// Compile material representatives against the original lighting, without
// reparenting objects. Even compileAsync walks its input synchronously.
export async function warmPasses(renderer, passes, pending, yieldFrame, onProgress) {
  const textures = new Set(), geometries = new Set(), programs = [], seen = new Set();
  const instanceOwners = new Map();
  for (const { scene, camera, target } of passes) {
    if (!pending()) return;
    if (seen.has(scene)) continue;
    seen.add(scene);
    const materials = new Map(), objects = [];
    const context = new THREE.Scene();
    context.fog = scene.fog;
    context.environment = scene.environment;
    scene.traverseVisible(object => {
      if (object.isLight) context.children.push(object);
      if (!object.material) return;
      if (object.geometry?.isBufferGeometry) geometries.add(object.geometry);
      // Instance attributes belong to the mesh, not its geometry. Stage the
      // largest eligible owner in the existing geometry slot without adding frames.
      if (object.isInstancedMesh && !object.children.length && object.layers.isEnabled(0)
        && object.count > (instanceOwners.get(object.geometry)?.count ?? 0)) {
        instanceOwners.set(object.geometry, object);
      }
      // Three generates distinct programs for shared materials on plain,
      // instanced, instance-coloured and skinned meshes.
      const variant = object.isInstancedMesh ? (object.instanceColor ? 4 : 2) : object.isSkinnedMesh ? 8 : 1;
      let fresh = false;
      for (const material of [].concat(object.material)) {
        const compiled = materials.get(material) ?? 0;
        if (!material || (compiled & variant)) continue;
        materials.set(material, compiled | variant);
        if (!compiled) collectTextures(material, textures);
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
  // material.visible. Stage at most two geometries and their instance buffers
  // without drawing fragments or running any world onBeforeRender hooks.
  const stage = new THREE.Scene(), camera = new THREE.Camera();
  stage.matrixWorldAutoUpdate = false;
  stage.matrixWorldNeedsUpdate = false;
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const jobs = [];
  try {
    const batches = Math.max(programs.length, images.length, Math.ceil(buffers.length / BATCH_SIZE));
    for (let i = 0; i < batches; i++) {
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
        const borrowed = [];
        try {
          for (const geometry of buffers.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE)) {
            const owner = instanceOwners.get(geometry);
            const mesh = owner ?? new THREE.Mesh(geometry, hidden);
            if (owner) borrowed.push({ mesh, material: mesh.material, frustumCulled: mesh.frustumCulled });
            mesh.material = hidden;
            mesh.frustumCulled = false;
            stage.children.push(mesh);
          }
          renderer.setRenderTarget(target);
          renderer.render(stage, camera);
        } finally {
          stage.children.length = 0;
          for (const { mesh, material, frustumCulled } of borrowed) {
            mesh.material = material;
            mesh.frustumCulled = frustumCulled;
          }
        }
      }
      renderer.setRenderTarget(null);
      onProgress?.((i + 1) / batches);
    }
    await Promise.all(jobs);
  } finally {
    stage.clear();
    target.dispose();
    hidden.dispose();
  }
}
