// Zero-upward-coupling mathematical 3D affordance detector for unlabeled scenes (L3).
// Unifies seat pad + facing detection, 8-direction body-cleared approach solving,
// and extensible custom affordance slots (e.g. leanable, worktop).
import { Matrix3, Quaternion, Raycaster, Vector3 } from 'three';

export const seatCategory = category => /^(chair|sofa|bench|seat|stool)$/i.test(category);

const APPROACH_DIRECTIONS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
];

function targetMeshes(node) {
  if (node?.colliderTarget) return node.meshes;
  const meshes = [];
  node?.traverseVisible(child => {
    if (child.isMesh) meshes.push(child);
  });
  return meshes;
}

export function solveSeatAnchor(object, queries, node, { npcRadius = 0.35, npcHeight = 1.7 } = {}) {
  const anonymous = object.category === 'unknown_object';
  if (!node || (!anonymous && !seatCategory(object.category))) return null;
  const { size, center, max, min } = object.aabb;
  if (size.x < 0.3 || size.z < 0.3 || size.y < 0.30 || size.y > 1.6) return null;
  if (anonymous && (size.x > 1.12 || size.z > 1.12)) return null;
  const meshes = targetMeshes(node);
  // A deforming actor cannot supply a stable, inferred seat pad.
  if (anonymous && meshes.some(mesh => mesh.isSkinnedMesh || mesh.morphTargetInfluences?.length)) return null;
  const y = queries.raycastGround(center.x, center.z, max.y + 0.2);
  if (y == null) return null;
  const scoped = node.colliderTarget;
  const ray = new Raycaster();
  const normal = new Matrix3();
  ray.far = max.y - y + 0.25;
  const directions = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  const rotation = scoped ? new Quaternion() : node.getWorldQuaternion(new Quaternion());
  for (const axis of [new Vector3(0, 0, 1), new Vector3(1, 0, 0)]) {
    axis.applyQuaternion(rotation);
    const length = Math.hypot(axis.x, axis.z);
    if (length < 0.1) continue;
    for (const sign of [1, -1]) {
      const direction = [(axis.x * sign) / length, (axis.z * sign) / length];
      if (!directions.some(([x, z]) => x * direction[0] + z * direction[1] > 0.995)) directions.push(direction);
    }
  }
  const vertices = [];
  const vertex = new Vector3();
  if (scoped) {
    for (const x of [min.x, max.x]) {
      for (const z of [min.z, max.z]) vertices.push([x - center.x, z - center.z]);
    }
  }
  for (const mesh of scoped ? [] : meshes) {
    const positions = mesh.geometry?.getAttribute('position');
    if (!positions) continue;
    for (let i = 0; i < positions.count; i += Math.max(1, Math.floor(positions.count / 1600))) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      vertices.push([vertex.x - center.x, vertex.z - center.z]);
    }
  }
  function drops(x, z) {
    ray.ray.origin.set(x, max.y + 0.08, z);
    ray.ray.direction.set(0, -1, 0);
    return ray.intersectObjects(meshes, false).filter(hit => !scoped || node.bounds.containsPoint(hit.point));
  }
  const samples = [];
  for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) {
    for (const z of [-0.24, -0.12, 0, 0.12, 0.24]) {
      const sx = center.x + size.x * x;
      const sz = center.z + size.z * z;
      const hit = drops(sx, sz)[0];
      if (!hit?.face || hit.point.y - y < 0.30 || hit.point.y - y > 0.65) continue;
      if (hit.face.normal.clone().applyNormalMatrix(normal.getNormalMatrix(hit.object.matrixWorld)).y < 0.9) continue;
      samples.push({ x: sx, y: hit.point.y, z: sz });
    }
  }
  if (samples.length < 9) return null;
  const byHeight = [...samples].sort((a, b) => a.y - b.y);
  const floor = byHeight[Math.floor(byHeight.length / 2)].y;
  const pad = samples.filter(point => Math.abs(point.y - floor) <= 0.035);
  if (pad.length < 9) return null;
  // Seat height is measured on a real central patch, not the backrest or arm.
  const flat = pad.reduce(
    (value, point) => ({
      x: value.x + point.x / pad.length,
      z: value.z + point.z / pad.length,
    }),
    { x: 0, z: 0 },
  );
  const options = [];
  for (const [x, z] of directions) {
    let extent = 0;
    let rearExtent = 0;
    let sideExtent = 0;
    for (const [vx, vz] of vertices) {
      const projection = vx * x + vz * z;
      extent = Math.max(extent, projection);
      rearExtent = Math.max(rearExtent, -projection);
      sideExtent = Math.max(sideExtent, Math.abs(vx * z - vz * x));
    }
    const forward = { x, y: 0, z };
    const probe = (along, side, height) =>
      drops(center.x + x * along + z * side, center.z + z * along - x * side).some(hit => hit.point.y >= floor + height);
    const lateral = [-0.48, 0, 0.48].map(fraction => fraction * sideExtent);
    const back = lateral.filter(side => probe(-0.86 * rearExtent, side, 0.19)).length;
    const front = lateral.filter(side => probe(0.82 * extent, side, 0.12)).length;
    if (front >= 2 || (anonymous && back < 2)) continue;
    const stand = {
      x: flat.x + x * (extent + npcRadius + 0.18),
      y,
      z: flat.z + z * (extent + npcRadius + 0.18),
    };
    if (!queries.hasBodyClearance(stand, npcRadius, npcHeight)) continue;
    const stepOut = extent + (scoped ? 0.24 : 0.14);
    const mid = { x: flat.x + x * stepOut, y, z: flat.z + z * stepOut };
    const torso = { x: flat.x, y: floor + 0.20, z: flat.z };
    if (
      !queries.isVolumeClear(mid, { x: 0.20, y: 0.55, z: 0.20 }, node) ||
      !queries.isVolumeClear(torso, { x: 0.20, y: 0.62, z: 0.20 }, node)
    ) {
      continue;
    }
    const hint = object.frontNormalHint;
    options.push({
      stand,
      forward,
      score: back * 4 - front * 3 + (hint ? x * hint.x + z * hint.z : 0),
    });
  }
  const chosen = options.sort((a, b) => b.score - a.score)[0];
  if (!chosen || floor < min.y - 0.02) return null;
  return {
    seatPosition: { x: flat.x, y: floor, z: flat.z },
    sitFacing: chosen.forward,
    standUpPosition: chosen.stand,
    seatHeight: floor - y,
    occupiedBy: null,
  };
}

export function hasSeatSurface(node, position) {
  const meshes = targetMeshes(node);
  const origin = new Vector3(position.x, position.y + 0.06, position.z);
  const ray = new Raycaster(origin, new Vector3(0, -1, 0), 0, 0.09);
  const hit = ray
    .intersectObjects(meshes, false)
    .find(item => !node?.colliderTarget || node.bounds.containsPoint(item.point));
  return Boolean(hit && Math.abs(hit.point.y - position.y) <= 0.02);
}

export function solveApproachPoints(
  object,
  queries,
  targetNode,
  { npcRadius = 0.35, npcEyeHeight = 1.55, npcHeight = 1.7 } = {},
) {
  const { center, size, max } = object.aabb;
  const candidates = [];
  for (const [index, [dx, dz]] of APPROACH_DIRECTIONS.entries()) {
    for (const margin of [0.35, 0.75]) {
      const extent = (Math.abs(dx) * size.x) / 2 + (Math.abs(dz) * size.z) / 2;
      const distanceToTarget = extent + npcRadius + margin;
      const x = center.x + dx * distanceToTarget;
      const z = center.z + dz * distanceToTarget;
      const y = queries.raycastGround(x, z, max.y + 1);
      if (y == null) continue;
      const position = { x, y, z };
      if (!queries.hasBodyClearance(position, npcRadius, npcHeight)) continue;
      const lookAt = { ...(object.lookAt || center) };
      if (!queries.checkLineOfSight({ x, y: y + npcEyeHeight, z }, lookAt, targetNode)) continue;
      const front = object.frontNormalHint;
      const wideFace =
        /^(bookshelf|cabinet|door)$/.test(object.category) &&
        Math.max(size.x, size.z) > 1.6 * Math.min(size.x, size.z);
      const fullView = wideFace ? 45 * (size.x > size.z ? Math.abs(dz) : Math.abs(dx)) : 0;
      const score = 100 + fullView + (front ? 30 * (dx * front.x + dz * front.z) : 0) - margin * 10;
      candidates.push({
        id: object.id + '-ap-' + index + '-' + margin,
        position,
        lookAt,
        distanceToTarget,
        hasLineOfSight: true,
        score,
        index,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const used = new Set();
  return candidates
    .filter(candidate => {
      if (used.has(candidate.index)) return false;
      used.add(candidate.index);
      return true;
    })
    .slice(0, 3)
    .map(({ index, ...candidate }) => candidate);
}

export function solveObjectAnchors(object, queries, node, options, authoredPoints = []) {
  const seatAnchor = solveSeatAnchor(object, queries, node, options);
  if (seatAnchor && object.category === 'unknown_object') {
    object.category = 'chair';
    object.name = '椅子';
    object.aliases = [...new Set([...(object.aliases || []), '椅子', 'chair'])];
  }
  object.affordances = { ...object.affordances, sittable: Boolean(seatAnchor), seatAnchor };
  object.approachPoints = authoredPoints.length ? authoredPoints : solveApproachPoints(object, queries, node, options);
}

// Built-in optional geometric heuristic for waist-high worktops / counters (extensible slot).
export function detectWorktopAffordance(object, queries) {
  const { size, center, max } = object.aabb;
  const floorY = queries?.raycastGround?.(center.x, center.z, max.y + 0.2);
  if (floorY == null) return null;
  const topHeight = max.y - floorY;
  const flatSpan = Math.max(size.x, size.z);
  const minDepth = Math.min(size.x, size.z);
  if (topHeight < 0.72 || topHeight > 1.18 || flatSpan < 0.65 || minDepth < 0.35) return null;
  return {
    kind: 'worktop',
    surfaceY: max.y,
    heightAboveFloor: Number(topHeight.toFixed(3)),
    center: { x: center.x, y: max.y, z: center.z },
  };
}

// Built-in optional geometric heuristic for waist-to-chest leanable rails/walls (extensible slot).
export function detectLeanableAffordance(object, queries) {
  const { size, center, max } = object.aabb;
  const floorY = queries?.raycastGround?.(center.x, center.z, max.y + 0.2);
  if (floorY == null) return null;
  const height = max.y - floorY;
  const span = Math.max(size.x, size.z);
  const thickness = Math.min(size.x, size.z);
  if (height < 0.85 || height > 1.35 || span < 0.8 || thickness > 0.55) return null;
  return {
    kind: 'leanable',
    railY: max.y,
    heightAboveFloor: Number(height.toFixed(3)),
    center: { x: center.x, y: max.y, z: center.z },
  };
}

// Reusable detector instance with pluggable affordance slots (leanable, worktop, custom).
export function createAffordanceDetector({ includeWorktop = false, includeLeanable = false, detectors = {} } = {}) {
  const registry = new Map();
  if (includeWorktop) registry.set('worktop', detectWorktopAffordance);
  if (includeLeanable) registry.set('leanable', detectLeanableAffordance);
  for (const [name, fn] of Object.entries(detectors)) {
    if (typeof fn === 'function') registry.set(name, fn);
  }

  return {
    registerDetector(name, fn) {
      if (typeof name !== 'string' || !name.trim() || typeof fn !== 'function') {
        throw new TypeError('Affordance detector requires a non-empty name and function');
      }
      registry.set(name.trim(), fn);
    },
    unregisterDetector(name) {
      registry.delete(name);
    },
    listDetectors() {
      return ['sittable', 'approachable', ...registry.keys()];
    },
    detectObject(object, queries, node, options = {}, authoredPoints = []) {
      solveObjectAnchors(object, queries, node, options, authoredPoints);
      const extras = {};
      for (const [name, fn] of registry.entries()) {
        const result = fn(object, queries, node, options);
        if (result) {
          extras[name] = result;
          object.affordances[name] = result;
        }
      }
      return {
        objectId: object.id,
        category: object.category,
        seatAnchor: object.affordances.seatAnchor ?? null,
        approachPoints: object.approachPoints || [],
        extras,
      };
    },
    detectAll(objects, queries, nodes, options = {}) {
      const seats = [];
      const approaches = [];
      const custom = [];
      for (const object of objects || []) {
        const node = nodes?.get?.(object.id) ?? null;
        const result = this.detectObject(object, queries, node, options, object.approachPoints || []);
        if (result.seatAnchor) {
          seats.push({ objectId: object.id, name: object.name, ...result.seatAnchor });
        }
        for (const ap of result.approachPoints) {
          approaches.push({ objectId: object.id, name: object.name, ...ap });
        }
        if (Object.keys(result.extras).length) {
          custom.push({ objectId: object.id, name: object.name, extras: result.extras });
        }
      }
      return {
        seats,
        approaches,
        custom,
        summary: {
          objectsScanned: objects?.length ?? 0,
          sittableCount: seats.length,
          approachPointCount: approaches.length,
          customAffordanceCount: custom.length,
        },
      };
    },
  };
}
