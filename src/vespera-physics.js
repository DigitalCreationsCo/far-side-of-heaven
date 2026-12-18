import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';

const identity = { x: 0, y: 0, z: 0, w: 1 };
const down = { x: 0, y: -1, z: 0 };
let init;

// Read the film's static Kit batches before clustering or adding animated traffic.
// Keep solid primitives solid, including when the player spawns inside a lobby.
export async function createCityPhysics(blocks, shape, scale, promenade) {
  await (init ??= RAPIER.init());
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const matrix = new Matrix4(), q = new Quaternion(), p = new Vector3(), size = new Vector3();
  const [cx, cz] = shape.center;
  const width = shape.width / 2 + 1, depth = shape.depth / 2 + 1;
  blocks.updateWorldMatrix(true, true);
  try {
    blocks.traverseVisible(mesh => {
      if (mesh.name === 'skins' && mesh.isMesh) {
        const { index, attributes } = mesh.geometry;
        const vertices = [], indices = [];
        const a = new Vector3(), b = new Vector3(), c = new Vector3();
        for (let i = 0; i < index.count; i += 3) {
          a.fromBufferAttribute(attributes.position, index.getX(i)).applyMatrix4(mesh.matrixWorld);
          b.fromBufferAttribute(attributes.position, index.getX(i + 1)).applyMatrix4(mesh.matrixWorld);
          c.fromBufferAttribute(attributes.position, index.getX(i + 2)).applyMatrix4(mesh.matrixWorld);
          if (Math.max(a.x,b.x,c.x) < cx-width || Math.min(a.x,b.x,c.x) > cx+width
            || Math.max(a.z,b.z,c.z) < cz-depth || Math.min(a.z,b.z,c.z) > cz+depth) continue;
          const n = vertices.length / 3;
          vertices.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
          indices.push(n,n+1,n+2);
        }
        if (indices.length) world.createCollider(RAPIER.ColliderDesc.trimesh(
          new Float32Array(vertices), new Uint32Array(indices)));
        return;
      }
      if (!mesh.isInstancedMesh || !['cube', 'drum', 'pipe', 'basalt'].includes(mesh.name)) return;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld).decompose(p, q, size);
        const drum = mesh.name !== 'cube';
        const extent = Math.hypot(size.x, size.y, size.z);
        if (Math.abs(p.x-cx) > width+extent || Math.abs(p.z-cz) > depth+extent) continue;
        // Ignore thin facade trim, lamps and painted markings.
        if (drum ? size.x < .055 : Math.max(size.x, size.z) < .22) continue;
        if (size.y < .025 && Math.min(size.x, size.z) < .22) continue;
        const desc = drum ? RAPIER.ColliderDesc.cylinder(size.y / 2, size.x)
          : RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2);
        world.createCollider(desc.setTranslation(p.x,p.y,p.z).setRotation(q));
      }
    });
    world.step();
  } catch (error) {
    world.free();
    throw error;
  }

  const curbStepClearance = .3;
  const capsule = new RAPIER.Capsule((1.8 / 2 - .28) * scale, .28 * scale);
  function blocksBody({ x, y, z }) {
    return Boolean(world.intersectionWithShape({ x, y: y + .91 * scale, z }, identity, capsule));
  }
  function supportAt(x, z, feet = promenade, step = curbStepClearance) {
    const y = feet + step * scale;
    if (y <= 0) return 0;
    const hit = world.castRay(new RAPIER.Ray({ x, y, z }, down), y, false);
    const floor = hit ? Math.max(0, y - hit.timeOfImpact) : 0;
    // Avoid alternating airborne/grounded states from single-precision ray hits.
    return Math.abs(floor - feet) < 1e-5 ? feet : floor;
  }
  return { blocks: blocksBody, supportAt, curbStepClearance, dispose: () => world.free() };
}
