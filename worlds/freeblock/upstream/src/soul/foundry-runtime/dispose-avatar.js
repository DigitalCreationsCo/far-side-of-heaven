export function disposeAvatar(gltf) {
  if (!gltf) return;
  const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
  gltf.scene.traverse(node=>{
    if (node.geometry) geometries.add(node.geometry);
    if (node.skeleton) skeletons.add(node.skeleton);
    for (const mat of [node.material].flat().filter(Boolean)) {
      materials.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value);
    }
  });
  gltf.scene.removeFromParent();
  for (const skeleton of skeletons) skeleton.dispose();
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  for (const t of textures) {t.dispose();t.source?.data?.close?.();}
}
