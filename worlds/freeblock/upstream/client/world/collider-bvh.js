import { Box3, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Triangle } from 'three';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import { isFloorContact, requireCpuTriangles } from './geometry.js';

const material = new MeshBasicMaterial({ side: DoubleSide });
const trees = new WeakMap();

export function colliderProxy(source) {
  requireCpuTriangles(source);
  const { geometry } = source;
  const position = geometry.attributes.position, index = geometry.index;
  const revision = [position, position.version ?? position.data?.version, index, index?.version,
    geometry.drawRange.start, geometry.drawRange.count];
  let cached = trees.get(geometry);
  if (!cached || revision.some((value, i) => cached.revision[i] !== value)) {
    cached = { revision, tree: new MeshBVH(geometry, { indirect: true }) };
    trees.set(geometry, cached);
  }
  const boundsTree = cached.tree;
  // Keep the host's material, scene graph and raycast method untouched.
  const proxy = new Mesh(geometry, material);
  proxy.matrixAutoUpdate = false;
  proxy.raycast = function (raycaster, hits) {
    const previous = geometry.boundsTree;
    try { geometry.boundsTree = boundsTree; acceleratedRaycast.call(this, raycaster, hits); }
    finally { geometry.boundsTree = previous; }
  };
  const local = new Box3(), inverse = new Matrix4(), world = new Triangle();
  proxy.userData.ciwIntersectsBox = (box, floorPlane, step) => {
    local.copy(box).applyMatrix4(inverse.copy(proxy.matrixWorld).invert());
    return boundsTree.shapecast({
      intersectsBounds: bounds => local.intersectsBox(bounds),
      intersectsTriangle(triangle) {
        world.copy(triangle);
        for (const vertex of [world.a, world.b, world.c]) vertex.applyMatrix4(proxy.matrixWorld);
        return box.intersectsTriangle(world) && !isFloorContact(world, floorPlane, box, step);
      },
    });
  };
  return proxy;
}
