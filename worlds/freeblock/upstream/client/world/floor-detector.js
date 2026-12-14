import { Box3, Matrix3, Raycaster, Vector3 } from 'three';
import { isSkyDome, meshWorldBounds, requireCpuTriangles } from './geometry.js';

function sampleLocalFloor(meshes, near) {
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3.1);
  const buckets = new Map(), normal = new Matrix3();
  for (const dx of [-.45, 0, .45]) for (const dz of [-.45, 0, .45]) {
    ray.ray.origin.set(near.x + dx, near.y, near.z + dz);
    const hit = ray.intersectObjects(meshes, false).find(item => item.face &&
      item.face.normal.clone().applyNormalMatrix(normal.getNormalMatrix(item.object.matrixWorld)).normalize().y >= .85);
    if (!hit || hit.distance < .55) continue;
    const level = Math.round(hit.point.y * 10) / 10;
    if (!buckets.has(level)) buckets.set(level, []);
    buckets.get(level).push(hit);
  }
  const cluster = [...buckets.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0];
  return cluster?.[1].length >= 4 ? { y: cluster[0], meshes: new Set(cluster[1].map(hit => hit.object)) } : null;
}

function nearFootprint(a, b, tolerance) {
  return a.min.x <= b.max.x + tolerance && b.min.x <= a.max.x + tolerance &&
    a.min.z <= b.max.z + tolerance && b.min.z <= a.max.z + tolerance;
}

function connectorSurfaces(surfaces, base, top) {
  const stairs = [], connectors = new Set();
  for (const surface of surfaces) {
    const { box, planes, heights, ramps } = surface;
    if (box.max.y < base - .24 || box.min.y > top + .24) continue;
    if (ramps.reduce((total, [, , area]) => total + area, 0) >= .35) connectors.add(surface);
    const treads = [...planes].filter(([, area]) => area >= .20)
      .map(([level]) => heights.get(level)[0]).sort((a, b) => a - b);
    if (treads.some((y, index) => index > 1 && y - treads[index - 1] <= .235 && treads[index - 1] - treads[index - 2] <= .235)) {
      connectors.add(surface);
    } else if (treads.length === 1 && box.max.y >= base + .06 &&
        (box.max.x - box.min.x) * (box.max.z - box.min.z) <= 6) {
      stairs.push({ surface, rise: treads[0] });
    }
  }
  // Separately modeled treads need a sequence of supported rises. A thin
  // shelf, chair or tabletop is not a connector on its own.
  stairs.sort((a, b) => a.rise - b.rise);
  for (const [index, middle] of stairs.entries()) {
    const { surface, rise } = middle;
    const adjacent = entry => Math.abs(entry.rise - rise) >= .06 && nearFootprint(entry.surface.box, surface.box, .08);
    const above = [], below = [];
    for (let i = index + 1; i < stairs.length && stairs[i].rise - rise <= .235; i++) {
      if (adjacent(stairs[i])) above.push(stairs[i].surface);
    }
    if (!above.length) continue;
    for (let i = index - 1; i >= 0 && rise - stairs[i].rise <= .235; i--) {
      if (adjacent(stairs[i])) below.push(stairs[i].surface);
    }
    if (below.length) for (const step of [surface, ...above, ...below]) connectors.add(step);
  }
  return connectors;
}

export function detectFloor(scene, ignored = new Set(), near, viewpoint, authoredGround) {
  if (!Array.isArray(scene)) scene.updateWorldMatrix(true, true);
  const bounds = new Box3(), surfaces = [], roofs = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), cross = new Vector3();
  const scan = node => {
    for (let parent = node; parent; parent = parent.parent)
      if (parent.userData.ciwNavigationExcluded || parent.userData.ciwCharacterLayer || ignored.has(parent)) return;
    const position = node.geometry?.getAttribute('position');
    if (!node.isMesh || !position || node.isSkinnedMesh) return;
    // A sky dome can enclose kilometers of empty space. Its bounds alone
    // would move the lowest 35% of the scene below every actual floor.
    if (isSkyDome(node)) return;
    if (node.isInstancedMesh) {
      // The skyline sets the vertical range even when its repeated buildings
      // and trees are ineligible to supply a walkable triangle cluster.
      if (node.count) {
        if (node.instanceMatrix.array?.length && (node.geometry.boundingBox || position.array?.length)) node.computeBoundingBox();
        if (node.boundingBox) bounds.union(meshWorldBounds(node));
      }
      return;
    }
    requireCpuTriangles(node);
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    const box = node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld);
    if (box.isEmpty()) return;
    bounds.union(box);
    if ((box.max.x - box.min.x) * (box.max.z - box.min.z) < .03) return;
    const index = node.geometry.index, count = Math.floor((index?.count ?? position.count) / 3);
    const stride = Math.max(1, Math.floor(count / 6000));
    const planes = new Map(), heights = new Map(), ramps = [];
    for (let face = 0; face < count; face += stride) {
      const point = (i, vector) => vector.fromBufferAttribute(position, index?.getX(face * 3 + i) ?? face * 3 + i).applyMatrix4(node.matrixWorld);
      point(0, a); point(1, b); point(2, c);
      const level = Math.round((a.y + b.y + c.y) * 10 / 3) / 10;
      const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
      cross.subVectors(b, a).cross(c.sub(a));
      const area = cross.y / 2;
      const slope = cross.y / cross.length();
      if (area <= 0 || slope < Math.SQRT1_2) continue;
      if (maxY - minY >= .08) ramps.push([minY, maxY, area * stride]);
      if (slope < .85) continue;
      planes.set(level, (planes.get(level) || 0) + area * stride);
      const previous = heights.get(level);
      heights.set(level, previous ? [Math.min(previous[0], minY), Math.max(previous[1], maxY)] : [minY, maxY]);
    }
    surfaces.push({ node, box, planes, heights, ramps });
  };
  if (Array.isArray(scene)) scene.forEach(scan);
  else scene.traverseVisible(scan);
  const size = bounds.getSize(new Vector3());
  const clusters = new Map();
  for (const item of surfaces) for (const [level, area] of item.planes) {
    if (level <= bounds.min.y + size.y * .35 + .02)
      clusters.set(level, (clusters.get(level) || 0) + area);
  }
  let [broadFloor, floorArea] = [...clusters].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || [bounds.min.y, 0];
  // A slab can overhang the finished floor slightly. The upper face of two
  // overlapping, similarly broad plates is the surface the actor can stand on.
  const basePlate = surfaces.find(item => (item.planes.get(broadFloor) || 0) >= floorArea * .8);
  if (basePlate && basePlate.box.max.y - basePlate.box.min.y <= .5) {
    for (const plate of surfaces) for (const [level, area] of plate.planes) {
      if (plate.box.max.y - plate.box.min.y > .5 || level <= broadFloor || level - basePlate.box.max.y > .35 || area < floorArea * .85) continue;
      const overlapX = Math.min(basePlate.box.max.x, plate.box.max.x) - Math.max(basePlate.box.min.x, plate.box.min.x);
      const overlapZ = Math.min(basePlate.box.max.z, plate.box.max.z) - Math.max(basePlate.box.min.z, plate.box.min.z);
      if (overlapX > 0 && overlapZ > 0 && overlapX * overlapZ >= floorArea * .85) broadFloor = level;
    }
  }
  // In outdoor scenes the largest horizontal surface is often the distant landscape.
  const surveyOrigin = near || (Math.max(size.x, size.z) > 60 ? viewpoint : undefined);
  const local = surveyOrigin && sampleLocalFloor(surfaces.map(item => item.node), surveyOrigin);
  const floorY = local?.y ?? broadFloor;
  const walkableRanges = new Map();
  // Follow the height range of the deck sampled under the camera. Keep separate
  // upward-facing storeys of a merged mesh outside the accepted interval.
  for (const { node, heights } of surfaces) {
    if (!local?.meshes.has(node)) continue;
    const bands = [];
    for (const [low, high] of [...heights.values()].sort((a, b) => a[0] - b[0])) {
      const last = bands.at(-1);
      if (last && low <= last[1] + .16) last[1] = Math.max(last[1], high);
      else bands.push([low, high]);
    }
    const band = bands.find(([low, high]) => floorY >= low - .06 && floorY <= high + .06);
    if (band) walkableRanges.set(node, band);
  }
  const ground = surfaces.filter(item => local?.meshes.has(item.node) || [...item.planes].some(([height, area]) =>
    Math.abs(height - floorY) <= .15 && area >= Math.min(2, floorArea * .15))).map(item => item.node);
  // Area alone is also large in a room exported at 100 times its real
  // scale. Keep the unit warning when every floor carries that scale.
  const meterFloor = ground.some(mesh => {
    const scale = new Vector3().setFromMatrixScale(mesh.matrixWorld);
    return Math.min(scale.x, scale.y, scale.z) < 10;
  });
  // Also recognize a scaled enclosed room with transforms baked into its
  // vertices: a high ceiling covers most of the floor in both dimensions.
  const highCeiling = size.y > 25 && floorArea > 0 && surfaces.some(({ box, planes }) => box.min.y > floorY + 25 &&
    [...planes.values()].some(area => area >= floorArea * .7) && surfaces.some(({ node, box: base }) => ground.includes(node) &&
      Math.max(0, Math.min(base.max.x, box.max.x) - Math.max(base.min.x, box.min.x)) *
      Math.max(0, Math.min(base.max.z, box.max.z) - Math.max(base.min.z, box.min.z)) >= floorArea * .7));
  const broadOutdoor = meterFloor && !highCeiling &&
    ((floorArea >= 25 && Math.max(size.x, size.z) >= 15) || local);
  const scaleWarning = (size.y > 25 && !broadOutdoor) || (size.y > .001 && size.y < .5) ? 'SCENE_SCALE' : null;
  const heightScale = scaleWarning ? 2.8 / size.y : 1;
  for (const { node, box } of surfaces) {
    const area = (box.max.x - box.min.x) * (box.max.z - box.min.z);
    if (!ground.includes(node) && box.min.y >= floorY + 1.9 && area >= 4 && box.max.y - box.min.y <= .65) roofs.push(node);
  }
  const navigationGround = new Set(authoredGround || ground);
  const navigationRanges = new Map(walkableRanges);
  let upperWalkable = false;
  if (authoredGround) {
    const authored = surfaces.filter(({ node }) => navigationGround.has(node));
    upperWalkable = authoredGround.some(node => node.userData.ciwWalkable === true) ||
      authored.some(({ box, planes }) => box.max.y - box.min.y < .65 &&
        [...planes].some(([level, area]) => level > floorY + 1.65 && area >= 1));
  } else if (!scaleWarning) {
    // The nearby survey may start upstairs. Retain the surveyed level for
    // legacy callers while looking for connectors from the broader base.
    const navigationBase = floorArea >= 4 && floorY - broadFloor <= 12 ? Math.min(floorY, broadFloor) : floorY;
    const candidates = surfaces.filter(({ node, box, planes }) => node.userData.ciwWalkable === true ||
      [...planes].some(([level, area]) => level > navigationBase + 1.65 && area >= 4 &&
        (box.max.y - box.min.y <= .65 || level < box.max.y - .4)));
    const roofY = Math.max(navigationBase, ...candidates.map(({ box }) => box.max.y));
    const connectors = candidates.length ? connectorSurfaces(surfaces, navigationBase, roofY) : [];
    const upper = candidates.filter(({ node, box, planes }) => {
      if (node.userData.ciwWalkable === true) return true;
      const floorSizedRoof = roofs.includes(node) && floorArea >= 4 &&
        [...planes.values()].some(area => area >= floorArea * .72);
      return !floorSizedRoof || [...connectors].some(candidate => candidate.node !== node &&
        candidate.box.max.y >= box.max.y - .24 && candidate.box.min.y <= box.max.y &&
        nearFootprint(candidate.box, box, .12));
    });
    upperWalkable = upper.length > 0;
    if (upperWalkable) {
      const primary = surfaces.filter(({ planes }) => [...planes].some(([level, area]) =>
        Math.abs(level - navigationBase) < .15 && area >= Math.min(2, floorArea * .15)));
      for (const surface of new Set([...upper, ...connectors, ...primary])) {
        const { node, heights, ramps } = surface;
        navigationGround.add(node);
        // Preserve individual surface bands when a single export contains several storeys.
        const bands = [...(walkableRanges.has(node) ? [walkableRanges.get(node)] : []), ...heights.values(), ...ramps]
          .map(([low, high]) => [low, high]).sort((a, b) => a[0] - b[0]);
        const ranges = [];
        for (const [low, high] of bands) {
          if (ranges.length && low <= ranges.at(-1)[1] + .04) ranges.at(-1)[1] = Math.max(high, ranges.at(-1)[1]);
          else ranges.push([low, high]);
        }
        navigationRanges.set(node, ranges);
      }
    }
  }
  const merged = surfaces.some(({ node, box }) => ground.includes(node) && box.max.y - floorY > 1.8);
  return { ground, navigationGround: [...navigationGround], floorY, walkableRanges, navigationRanges,
    roofs, bounds, surveyOrigin, scaleWarning, heightScale, upperWalkable, merged };
}
