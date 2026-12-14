import { Box3 } from 'three';
import { meshWorldBounds } from './geometry.js';

class Frontier {
  items = [];
  push(item) {
    let index = this.items.length;
    this.items.push(item);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.items[parent].rank <= item.rank) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }
  pop() {
    const first = this.items[0], last = this.items.pop();
    if (!this.items.length) return first;
    let index = 0;
    while (index * 2 + 1 < this.items.length) {
      let child = index * 2 + 1;
      if (this.items[child + 1]?.rank < this.items[child].rank) child++;
      if (this.items[child].rank >= last.rank) break;
      this.items[index] = this.items[child];
      index = child;
    }
    this.items[index] = last;
    return first;
  }
}

const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const maxStep = .235;
const endpointGap = .08;

export function copyWalkBounds(bounds) {
  const { minX, maxX, minZ, maxZ } = bounds ?? {};
  if (![minX, maxX, minZ, maxZ].every(Number.isFinite) || minX >= maxX || minZ >= maxZ) {
    throw new TypeError('walkBounds 需要有限且面积大于零的 X/Z 范围');
  }
  return { minX, maxX, minZ, maxZ };
}

export function createWalkGrid(ground, queries, { gridCellSize: size = .3, npcRadius = .35, npcHeight = 1.7, walkBounds } = {}) {
  if (!Number.isFinite(size) || size < .15 || size > .6) throw new Error('栅格精度须在 0.15–0.6 米之间');
  if (walkBounds !== undefined) walkBounds = copyWalkBounds(walkBounds);
  function clip(box) {
    if (walkBounds) {
      box.min.x = Math.max(box.min.x, walkBounds.minX);
      box.min.z = Math.max(box.min.z, walkBounds.minZ);
      box.max.x = Math.min(box.max.x, walkBounds.maxX);
      box.max.z = Math.min(box.max.z, walkBounds.maxZ);
    }
    return box;
  }
  function inside(x, z) {
    return !walkBounds || (x >= walkBounds.minX && x <= walkBounds.maxX &&
      z >= walkBounds.minZ && z <= walkBounds.maxZ);
  }
  const box = new Box3();
  for (const mesh of ground) {
    const bounds = clip(meshWorldBounds(mesh));
    if (!bounds.isEmpty()) box.union(bounds);
  }
  const origin = box.min.clone();
  if (walkBounds && box.isEmpty()) origin.set(walkBounds.minX, 0, walkBounds.minZ);
  const width = Math.round(6 / size), chunks = new Map();
  let sparse = false, layered = Boolean(queries.raycastGroundLevels);
  const samples = new Map(), links = new Map();
  let revision = 0, roof = box.max.y + .6, bakedCells = 0, bakeMs = 0;
  const coord = (x, z) => [Math.floor(x / width), Math.floor(z / width)];
  const chunkId = (cx, cz) => cx + ',' + cz;
  function sample(x, z) {
    if (!inside(x, z)) return layered ? [] : NaN;
    const far = Math.max(50, roof - box.min.y + 1);
    if (layered) return queries.raycastGroundLevels(x, z, roof, far)
      .filter(y => queries.hasBodyClearance({ x, y, z }, npcRadius, npcHeight));
    const y = queries.raycastGround(x, z, roof, far);
    return y != null && queries.hasBodyClearance({ x, y, z }, npcRadius, npcHeight) ? y : NaN;
  }
  function at(x, z) {
    if (sparse) {
      const wx = origin.x + (x + .5) * size, wz = origin.z + (z + .5) * size;
      if (wx < box.min.x || wx > box.max.x || wz < box.min.z || wz > box.max.z) return layered ? [] : NaN;
      const key = chunkId(x, z);
      if (!samples.has(key)) {
        if (samples.size >= 90000) samples.delete(samples.keys().next().value);
        samples.set(key, sample(wx, wz));
        bakedCells++;
      }
      return samples.get(key);
    }
    const [cx, cz] = coord(x, z);
    return chunks.get(chunkId(cx, cz))?.[(z - cz * width) * width + (x - cx * width)] ?? (layered ? [] : NaN);
  }
  function columns(x, z, sampleAt = at(x, z)) {
    const wx = origin.x + (x + .5) * size, wz = origin.z + (z + .5) * size;
    const values = layered ? sampleAt : Number.isFinite(sampleAt) ? [sampleAt] : [];
    return values.map(y => ({ x: wx, y, z: wz }));
  }
  function cell(p) { return [Math.floor((p.x - origin.x) / size), Math.floor((p.z - origin.z) / size)]; }
  function update(region, latest = queries, nextGround = ground) {
    const started = performance.now();
    ground = nextGround;
    queries = latest;
    if (layered !== Boolean(queries.raycastGroundLevels)) {
      layered = Boolean(queries.raycastGroundLevels);
      chunks.clear();
    }
    links.clear();
    const desired = new Map(), margin = npcRadius + .35;
    const boundsList = ground.map(mesh => clip(meshWorldBounds(mesh))).filter(bounds => !bounds.isEmpty());
    box.makeEmpty();
    for (const bounds of boundsList) box.union(bounds);
    roof = box.max.y + .6;
    const minChunk = coord(...cell(box.min)), maxChunk = coord(...cell(box.max));
    // Large outdoor worlds share the same queries but sample visited cells on demand.
    // A wide foundation or distant island must not allocate a city-sized rectangle.
    sparse = !walkBounds && !box.isEmpty() && (maxChunk[0] - minChunk[0] + 1) * (maxChunk[1] - minChunk[1] + 1) * width ** 2 > 12000;
    if (sparse) {
      chunks.clear();
      samples.clear();
      bakedCells = 0;
      bakeMs = performance.now() - started;
      revision++;
      return;
    }
    // Only cell centres within the host window are sampled in partial edge chunks.
    const extent = walkBounds && {
      left: Math.ceil((walkBounds.minX - origin.x) / size - .5), right: Math.floor((walkBounds.maxX - origin.x) / size - .5),
      near: Math.ceil((walkBounds.minZ - origin.z) / size - .5), far: Math.floor((walkBounds.maxZ - origin.z) / size - .5),
    };
    let totalCells = 0;
    for (const bounds of boundsList) {
      const min = coord(...cell(bounds.min)), max = coord(...cell(bounds.max));
      if (extent) {
        min[0] = Math.max(min[0], Math.floor(extent.left / width));
        min[1] = Math.max(min[1], Math.floor(extent.near / width));
        max[0] = Math.min(max[0], Math.floor(extent.right / width));
        max[1] = Math.min(max[1], Math.floor(extent.far / width));
      }
      for (let cz = min[1]; cz <= max[1]; cz++) for (let cx = min[0]; cx <= max[0]; cx++) {
        const id = chunkId(cx, cz);
        if (desired.has(id)) continue;
        const left = extent ? Math.max(0, extent.left - cx * width) : 0;
        const right = extent ? Math.min(width, extent.right + 1 - cx * width) : width;
        const near = extent ? Math.max(0, extent.near - cz * width) : 0;
        const far = extent ? Math.min(width, extent.far + 1 - cz * width) : width;
        if (left >= right || near >= far) continue;
        totalCells += (right - left) * (far - near);
        if (totalCells > 90000) throw new Error('场景地面超出 90,000 个栅格');
        desired.set(id, { cx, cz, left, right, near, far });
      }
    }
    samples.clear();
    for (const id of chunks.keys()) if (!desired.has(id)) chunks.delete(id);
    bakedCells = 0;
    const low = region && coord(...cell({ x: region.min.x - margin, z: region.min.z - margin }));
    const high = region && coord(...cell({ x: region.max.x + margin, z: region.max.z + margin }));
    for (const [id, { cx, cz, left, right, near, far }] of desired) {
      if (region && chunks.has(id) && (cx < low[0] || cx > high[0] || cz < low[1] || cz > high[1])) continue;
      const chunk = layered ? new Array(width ** 2) : new Float32Array(width ** 2);
      if (extent && !layered) chunk.fill(NaN);
      for (let dz = near; dz < far; dz++) for (let dx = left; dx < right; dx++) {
        const x = origin.x + (cx * width + dx + .5) * size, z = origin.z + (cz * width + dz + .5) * size;
        chunk[dz * width + dx] = sample(x, z);
      }
      bakedCells += (right - left) * (far - near);
      chunks.set(id, chunk);
    }
    bakeMs = performance.now() - started;
    revision++;
  }
  function segmentIsClear(a, b) {
    if (!inside(a.x, a.z) || !inside(b.x, b.z)) return false;
    if (layered) {
      const length = horizontal(a, b);
      if (length < .001 && Math.abs(a.y - b.y) > endpointGap) return false;
      const count = Math.max(1, Math.ceil(length / Math.min(.10, size / 2)));
      let previous = a.y;
      if (!sample(a.x, a.z).some(y => Math.abs(y - previous) <= endpointGap)) return false;
      for (let i = 1; i <= count; i++) {
        const alpha = i / count;
        const x = a.x + (b.x - a.x) * alpha, z = a.z + (b.z - a.z) * alpha;
        // Follow the same uppermost supporting surface as the walking feet.
        const y = queries.raycastGround(x, z, previous + .24, .49);
        if (y == null || Math.abs(y - previous) > maxStep ||
            !queries.hasBodyClearance({ x, y, z }, npcRadius, npcHeight)) return false;
        previous = y;
      }
      return Math.abs(previous - b.y) <= endpointGap;
    }
    const count = Math.max(1, Math.ceil(horizontal(a, b) / Math.min(.14, size / 2)));
    let previous = a.y;
    for (let i = 1; i <= count; i++) {
      const alpha = i / count;
      const floor = sample(a.x + (b.x - a.x) * alpha, a.z + (b.z - a.z) * alpha);
      if (!Number.isFinite(floor) || Math.abs(floor - previous) > .25) return false;
      previous = floor;
    }
    return Math.abs(previous - b.y) <= .25;
  }
  function reachableCell(p) {
    const [x, z] = cell(p);
    const candidates = [[0, 0], ...offsets].flatMap(([dx, dz]) =>
      columns(x + dx, z + dz).map(position => ({ x: x + dx, z: z + dz, position })));
    return candidates.sort((a, b) => distanceTo(a.position, p) - distanceTo(b.position, p))
      .find(item => segmentIsClear(p, item.position));
  }
  function distanceTo(a, b) {
    return layered && Number.isFinite(b.y) ? Math.hypot(horizontal(a, b), a.y - b.y) : horizontal(a, b);
  }
  function route(start, goal, { maxVisited, checkEdges = false } = {}) {
    if (walkBounds) {
      if (!inside(start.x, start.z)) return { points: null, blockedNear: start };
      const goalY = sample(goal.x, goal.z);
      const supported = layered ? goalY.some(y => Math.abs(y - goal.y) <= endpointGap)
        : Number.isFinite(goalY) && Math.abs(goalY - goal.y) <= .25;
      if (!supported) return { points: null, blockedNear: goal };
    }
    if (segmentIsClear(start, goal)) return { points: [goal] };
    const first = reachableCell(start), last = reachableCell(goal);
    if (!first || !last) return { points: null, blockedNear: start };
    const getRank = p => distanceTo(p.position, last.position);
    const frontier = new Frontier();
    const costs = new Map();
    const indexOf = node => chunkId(node.x, node.z) + (layered ? ',' + node.position.y : '');
    const targetIndex = indexOf(last);
    const visitLimit = Number.isFinite(maxVisited) ? Math.min(90000, Math.max(1, maxVisited)) : sparse ? 12000 : Infinity;
    frontier.push({ ...first, cost: 0, rank: getRank(first) });
    costs.set(indexOf(first), 0);
    let closest = first;
    while (frontier.items.length && costs.size < visitLimit) {
      const next = frontier.pop();
      if (next.cost !== costs.get(indexOf(next))) continue;
      if (getRank(next) < getRank(closest)) closest = next;
      if (indexOf(next) === targetIndex) {
        const chain = [goal];
        for (let entry = next; entry; entry = entry.parent) chain.push(entry.position);
        const raw = chain.reverse(), points = [];
        let from = start, i = 0;
        while (i < raw.length) {
          let end = Math.min(i + 12, raw.length - 1);
          while (end >= i && !segmentIsClear(from, raw[end])) end--;
          if (end === i + 12) {
            for (const span of [24, 48, 96]) {
              const farther = Math.min(i + span, raw.length - 1);
              if (farther === end || !segmentIsClear(from, raw[farther])) break;
              end = farther;
            }
          }
          if (end < i) {
            // A thin obstacle can lie between two walkable cells. Retry only failed
            // shortcuts with swept edge checks so A* can choose a different corner.
            if (!layered && !checkEdges) return route(start, goal, { maxVisited, checkEdges: true });
            return { points: null, blockedNear: from };
          }
          from = raw[end];
          points.push(from);
          i = end + 1;
        }
        return { points };
      }
      for (const [dx, dz] of offsets) {
        const x = next.x + dx, z = next.z + dz;
        const pass = y => Number.isFinite(y) && Math.abs(y - next.position.y) <= (layered ? maxStep : .25);
        const nearLevel = (wx, wz) => layered ? at(wx, wz).some(pass) : pass(at(wx, wz));
        if (dx && dz && (!nearLevel(next.x + dx, next.z) || !nearLevel(next.x, next.z + dz))) continue;
        for (const position of columns(x, z)) {
          if (!pass(position.y)) continue;
          const cost = next.cost + distanceTo(next.position, position), index = indexOf({ x, z, position });
          if (cost >= (costs.get(index) ?? Infinity)) continue;
          if (checkEdges && !layered && !segmentIsClear(next.position, position)) continue;
          if (layered) {
            const key = indexOf(next) + '/' + index;
            if (!links.has(key)) {
              if (links.size >= 120000) links.delete(links.keys().next().value);
              links.set(key, segmentIsClear(next.position, position));
            }
            if (!links.get(key)) continue;
          }
          costs.set(index, cost);
          frontier.push({ x, z, position, parent: next, cost, rank: cost + distanceTo(position, last.position) });
        }
      }
    }
    return { points: null, blockedNear: closest.position,
      ...(frontier.items.length && costs.size >= visitLimit && { searchLimited: true }) };
  }
  function project(position) {
    if (!inside(position.x, position.z)) return;
    const [x, z] = cell(position);
    let nearest, distance = Infinity;
    const range = Math.ceil(1.2 / size);
    for (let dz = -range; dz <= range; dz++) for (let dx = -range; dx <= range; dx++) {
      for (const candidate of columns(x + dx, z + dz)) {
        const offset = distanceTo(candidate, position);
        if (offset < distance) { nearest = candidate; distance = offset; }
      }
    }
    return nearest;
  }
  function spawnNear(target, excluded = [], minDistance = 0) {
    let best, distance = Infinity;
    function consider(candidate) {
      const gap = horizontal(candidate, target), score = distanceTo(candidate, target);
      if (gap >= minDistance && score < distance && excluded.every(other =>
        horizontal(candidate, other) >= .45 || layered && Math.abs(candidate.y - other.y) >= npcHeight)) {
        best = candidate; distance = score;
      }
    }
    if (sparse) {
      const [cx, cz] = cell(target);
      const range = Math.ceil((Math.max(0, minDistance) + 6) / size);
      for (let ring = 0; ring <= range && (ring - 1) * size < distance; ring++) {
        for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          for (const candidate of columns(cx + dx, cz + dz)) consider(candidate);
        }
      }
      return best;
    }
    for (const [id, values] of chunks) {
      const [cx, cz] = id.split(',').map(Number);
      for (let i = 0; i < values.length; i++) {
        if (layered ? !values[i]?.length : !Number.isFinite(values[i])) continue;
        for (const candidate of columns(cx * width + i % width, cz * width + Math.floor(i / width), values[i])) consider(candidate);
      }
    }
    return best;
  }
  function discoveryRegions(bounds) {
    if (walkBounds) bounds = clip(bounds.clone());
    if (bounds.isEmpty()) return [];
    const min = cell(bounds.min), max = cell(bounds.max), sectors = [];
    for (const [index, axis] of ['x', 'z'].entries()) {
      const count = [];
      for (let a = min[index]; a <= max[index]; a++) {
        let open = 0;
        for (let b = min[1 - index]; b <= max[1 - index]; b++) {
          const levels = at(...(index ? [b, a] : [a, b]));
          if (layered ? levels.length : Number.isFinite(levels)) open++;
        }
        count.push(open);
      }
      const minimum = Math.max(4, Math.ceil(1.8 / size));
      for (let i = minimum; i < count.length - minimum; i++) {
        const width = count[i];
        if (!width || width > 7) continue;
        const ratio = width / Math.min(Math.max(...count.slice(0, i)), Math.max(...count.slice(i + 1)));
        if (ratio < .38) sectors.push({ axis, value: origin[axis] + (min[index] + i + .5) * size,
          score: ratio + Math.abs(i / count.length - .5) * .55 });
      }
    }
    const split = sectors.sort((a, b) => a.score - b.score)[0];
    if (!split) return [bounds];
    const first = bounds.clone(), second = bounds.clone();
    first.max[split.axis] = second.min[split.axis] = split.value;
    return [first, second];
  }
  update();
  return { discoveryRegions, route, project, spawnNear, get statistics() { return { chunks: chunks.size, bakedCells, bakeMs }; }, segmentIsClear, updateGridRegion: update, get revision() { return revision; } };
}
