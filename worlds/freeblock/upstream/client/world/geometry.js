import { BackSide, Box3, Vector3 } from 'three';

export function isSkyDome(mesh) {
  return mesh.geometry?.type === 'SphereGeometry' && [].concat(mesh.material).every(material =>
    material?.side === BackSide && material.depthWrite === false);
}

// Physical queries visit meshes individually. Box3.setFromObject would also
// read bounds from children, including excluded sky or visual layers.
export function meshWorldBounds(mesh, target = new Box3()) {
  mesh.updateWorldMatrix(false, false);
  const owner = mesh.boundingBox === undefined ? mesh.geometry : mesh;
  if (!owner.boundingBox) owner.computeBoundingBox();
  return target.copy(owner.boundingBox).applyMatrix4(mesh.matrixWorld);
}

// Uploaded Three.js buffers can retain a vertex count and bounds after the
// host releases their CPU storage. Those bounds cannot establish clearance.
export function requireCpuTriangles(mesh) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes.position, index = geometry?.index;
  const missing = position?.count && !position.array?.length ? 'position' :
    index?.count && !index.array?.length ? 'index' : null;
  if (missing) {
    const error = new Error(`[CIW] 网格 ${mesh.name || mesh.uuid} 的 ${missing} 缓冲区在 CPU 上不可读。请保留几何数据，或通过 collider 提供包含地面与障碍的可读碰撞网格。`);
    error.code = 'CPU_GEOMETRY_UNAVAILABLE';
    throw error;
  }
}

// A curved deck may enter the lower uphill corner of an upright body box.
// Compare the supporting planes only across the part covered by the body.
// A separate parallel slab, a wall or an overhead face still blocks clearance.
export function isFloorContact(triangle, support, box, step) {
  if (!support) return false;
  const distances = [triangle.a, triangle.b, triangle.c].map(point => support.distanceToPoint(point));
  if (distances.every(value => Math.abs(value) < .015)) return true;
  const normal = triangle.getNormal(new Vector3());
  // Small treads and their risers can enter the capsule near a stair nosing.
  // Only ground meshes with actual tolerably close foot support on both sides get this allowance.
  if (step?.maxRise && (normal.y >= .85 || Math.abs(normal.y) < .1)) {
    const near = triangle.closestPointToPoint(step.foot, new Vector3());
    const vertical = Math.abs(normal.y) < .1;
    if (Math.abs(near.y - step.foot.y) <= step.maxRise &&
        (!vertical || Math.max(triangle.a.y, triangle.b.y, triangle.c.y) <= step.foot.y + step.maxRise + 1e-5)) {
      const samples = vertical ? [-1, 1].map(sign =>
        [near.x + sign * .075 * normal.x, near.z + sign * .075 * normal.z]) : [[near.x, near.z]];
      if (samples.every(([x, z]) => {
        const y = step.heightAt(x, z, step.foot.y + .245, .5);
        return Number.isFinite(y) && Math.abs(y - step.foot.y) <= step.maxRise;
      })) return true;
    }
  }
  // Road meshes may contain deep vertical skirts crossing a shallow, supported ramp.
  // A buried seam is traversable only if both sides have floor within a footstep.
  if (step && Math.abs(normal.y) < .1 &&
      Math.min(triangle.a.y, triangle.b.y, triangle.c.y) < step.foot.y - .16 &&
      Math.max(triangle.a.y, triangle.b.y, triangle.c.y) <= step.foot.y + .16) {
    const near = triangle.closestPointToPoint(step.foot, new Vector3());
    for (const sign of [-1, 1]) {
      const level = step.heightAt(near.x + sign * .08 * normal.x, near.z + sign * .08 * normal.z, step.foot.y + .24, .5);
      if (!Number.isFinite(level) || Math.abs(level - step.foot.y) > .16) return false;
    }
    return true;
  }
  if (normal.y < .85 || normal.dot(support.normal) > .9999) return false;
  const constant = -normal.dot(triangle.a);
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) {
    const y = -(normal.x * x + normal.z * z + constant) / normal.y;
    corners.push(support.normal.x * x + support.normal.y * y + support.normal.z * z + support.constant);
  }
  const lowest = Math.max(Math.min(...distances), Math.min(...corners));
  const highest = Math.min(Math.max(...distances), Math.max(...corners));
  return lowest >= -.16 && highest <= .16;
}
