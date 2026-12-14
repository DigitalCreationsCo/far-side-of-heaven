import {Sphere, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
export function expandSkinnedBounds(scene) {
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const bounds = new Sphere(new Vector3(0, 0.95, 0), 1.6);
    if (geometry.boundingSphere) bounds.union(geometry.boundingSphere);
    geometry.boundingSphere = bounds;
    // Three tests the object-level sphere on skinned meshes before the geometry sphere.
    mesh.boundingSphere = bounds.clone();
  });
}

export function createAssetLoader(renderer, basisPath = './dist/basis/') {
  const ktx = new KTX2Loader().setTranscoderPath(basisPath).detectSupport(renderer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
  return {
    async load(url) {
      const gltf = await loader.loadAsync(url);
      expandSkinnedBounds(gltf.scene);
      return gltf;
    },
    dispose() { ktx.dispose(); }
  };
}
