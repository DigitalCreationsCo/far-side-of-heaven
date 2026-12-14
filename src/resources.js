// Render passes can share meshes, textures and uniforms. Track roots and
// private targets even for films/pages that don't expose a dispose method.
export function collectTextures(material, textures) {
  function add(value) {
    if (value?.isTexture) textures.add(value);
    else if (Array.isArray(value)) for (const item of value) if (item?.isTexture) textures.add(item);
  }
  for (const value of Object.values(material)) add(value);
  for (const uniform of Object.values(material.uniforms ?? {})) add(uniform?.value);
}

export function disposeResources(roots, targets = new Set()) {
  const textures = new Set(), materials = new Set(), geometries = new Set(), objects = new Set();
  for (const root of roots) {
    root.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.isInstancedMesh || object.isBatchedMesh) objects.add(object);
      if (object.skeleton) objects.add(object.skeleton);
      if (object.shadow) objects.add(object.shadow);
      if (Array.isArray(object.material)) {
        for (const material of object.material) if (material) materials.add(material);
      } else if (object.material) materials.add(object.material);
    });
    for (const value of [root.environment, root.background]) if (value?.isTexture) textures.add(value);
  }
  for (const material of materials) {
    collectTextures(material, textures);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const object of objects) object.dispose?.();
  for (const texture of textures) {
    if (texture.renderTarget) targets.add(texture.renderTarget);
    else if (!texture.isRenderTargetTexture) texture.dispose();
  }
  for (const target of targets) target.dispose();
}

export function disposeScene(scene) { disposeResources([scene]); }
