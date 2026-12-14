import { dressShop } from './shop-style.js';
import { Box3, BufferGeometry, Float32BufferAttribute, FrontSide, Group, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { colliderProxy } from './collider-bvh.js';
import { createAffordanceDetector } from './affordance-detector.js';
import { disposeModelAssets } from './dispose-assets.js';
import { detectFloor } from './floor-detector.js';
import storefronts from './mercer/assets/street-slots.json' with { type: 'json' };
import { openModuleDoors } from './mercer/open-doors.js';
import { createRoomDetail, createRoomOverview } from './room-overview.js';
import { scanWorld } from './world-scanner.js';

const GLB_MAX_BYTES = 4_000_000;
const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const CLOSED_LEAF = /^(door_left|door_right|bar_entrance_door)(?:$|_)/i;
const MERCER_SHOP = /(?:^|\/)(mod_(?:convenience_store|bank_lobby|afterglow_bar|corner_cafe|ramen_shop|retro_arcade|laundromat|barber_shop|antique_shop))\.glb(?:$|[?#])/;
const SHOP_ENVELOPES = Object.freeze({
  mod_corner_cafe: { width: 8.5, depth: 8.0, height: 3.6 },
  mod_ramen_shop: { width: 8.0, depth: 7.5, height: 3.4 },
  mod_retro_arcade: { width: 9.0, depth: 8.5, height: 3.6 },
  mod_laundromat: { width: 8.5, depth: 8.0, height: 3.5 },
  mod_barber_shop: { width: 8.0, depth: 7.5, height: 3.5 },
  mod_antique_shop: { width: 8.5, depth: 8.5, height: 3.8 },
});

function glbAddress(source) {
  if (!source.startsWith('/worlds/')) return new URL(source, document.baseURI);
  return new URL(source.slice(1), document.baseURI);
}

async function readGlb(source, profile) {
  const max = profile === 'baked_room' ? GLB_MAX_BYTES : 16 * GLB_MAX_BYTES;
  let bytes;
  if (source instanceof ArrayBuffer) {
    bytes = source;
  } else if (ArrayBuffer.isView(source)) {
    bytes = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  } else if (source && typeof source.arrayBuffer === 'function') {
    if (source.size > max) throw new Error('Room GLB exceeds the size limit');
    bytes = await source.arrayBuffer();
  } else if (typeof source === 'string' && typeof document !== 'undefined') {
    const address = glbAddress(source);
    if (!['http:', 'https:', 'blob:'].includes(address.protocol)) throw new Error('Room GLB URL is unsupported');
    const response = await fetch(address, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Room GLB could not be loaded (HTTP ${response.status})`);
    if (Number(response.headers.get('content-length')) > max) throw new Error('Room GLB exceeds the size limit');
    if (!response.body) {
      bytes = await response.arrayBuffer();
    } else {
      const reader = response.body.getReader();
      const chunks = [];
      let length = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          length += value.byteLength;
          if (length > max) {
            await reader.cancel();
            throw new Error('Room GLB exceeds the size limit');
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const data = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
      bytes = data.buffer;
    }
  }
  if (!bytes || bytes.byteLength < 20 || bytes.byteLength > max) throw new Error('Room requires a valid GLB within the size limit');
  const data = new DataView(bytes);
  const jsonLength = data.getUint32(12, true);
  if (data.getUint32(0, true) !== GLB_MAGIC || data.getUint32(4, true) !== 2 ||
      data.getUint32(8, true) !== bytes.byteLength || data.getUint32(16, true) !== JSON_CHUNK ||
      jsonLength > bytes.byteLength - 20) throw new Error('Room requires a valid GLB 2.0 file');
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  if ([...(manifest.buffers ?? []), ...(manifest.images ?? [])].some(asset => asset.uri && !asset.uri.startsWith('data:'))) {
    throw new Error('Room GLB requires embedded buffers and textures');
  }
  return bytes;
}

function visibleMeshes(root) {
  const meshes = [];
  root.traverseVisible(node => {
    if (!node.isMesh || node.isSkinnedMesh || !node.geometry.getAttribute('position')) return;
    for (let part = node; part && part !== root; part = part.parent) {
      if (part.userData.ciwNavigationExcluded || part.userData.ciwCharacterLayer) return;
    }
    meshes.push(node);
  });
  return meshes;
}

function keepBakedLighting(model) {
  const materials = new Set();
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = false;
    node.receiveShadow = false;
    for (const material of [].concat(node.material)) materials.add(material);
  });
  for (const material of materials) {
    // Prefer the baked surface where its threshold meets the procedural pavement.
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = -2;
    material.toneMapped = false;
    if ('envMapIntensity' in material) material.envMapIntensity = 0;
    if (material.lightMap) material.lightMapIntensity = Math.min(material.lightMapIntensity, 1);
    // image2room exports unlit baked base color. Standard emissive exports retain
    // their maps while the matching base map avoids double lighting.
    if (material.emissiveMap && material.map?.source === material.emissiveMap.source) material.color.setScalar(0);
  }
}

function splitPolygon(polygon, axis, threshold, sign, output) {
  const outside = [], inside = [];
  let a = polygon.at(-1);
  let aGap = (a.point[axis] - threshold) * sign;
  for (const b of polygon) {
    const bGap = (b.point[axis] - threshold) * sign;
    if ((aGap < 0) !== (bGap < 0)) {
      const t = aGap / (aGap - bGap);
      const cut = {
        point: a.point.clone().lerp(b.point, t),
        weights: a.weights.map((weight, index) => weight + (b.weights[index] - weight) * t),
      };
      outside.push(cut);
      inside.push(cut);
    }
    (bGap < 0 ? outside : inside).push(b);
    a = b;
    aGap = bGap;
  }
  if (outside.length >= 3) output.push(outside);
  return inside;
}

function openBakedEntry(root, width, height) {
  const cutBounds = new Box3(new Vector3(-width / 2, .001, -.70), new Vector3(width / 2, height, .14));
  const planes = [['x', cutBounds.min.x, 1], ['x', cutBounds.max.x, -1], ['y', cutBounds.min.y, 1],
    ['y', cutBounds.max.y, -1], ['z', cutBounds.min.z, 1], ['z', cutBounds.max.z, -1]];
  const originalGeometries = new Set();
  for (const mesh of visibleMeshes(root)) {
    const old = mesh.geometry;
    if (mesh.isInstancedMesh || Object.keys(old.morphAttributes).length) continue;
    old.computeBoundingBox();
    if (!old.boundingBox.clone().applyMatrix4(mesh.matrixWorld).intersectsBox(cutBounds)) continue;
    const positions = old.getAttribute('position'), index = old.index;
    const attributes = Object.entries(old.attributes).map(([name, attr]) => ({ name, attr, values: [] }));
    const groups = old.groups.length ? old.groups : [{ start: 0, count: index?.count ?? positions.count, materialIndex: 0 }];
    const next = new BufferGeometry();
    let written = 0, changed = false;
    for (const group of groups) {
      const start = written;
      for (let offset = group.start; offset + 2 < group.start + group.count; offset += 3) {
        const indices = [0, 1, 2].map(i => index ? index.getX(offset + i) : offset + i);
        const triangle = indices.map((vertex, axis) => ({
          point: new Vector3().fromBufferAttribute(positions, vertex).applyMatrix4(mesh.matrixWorld),
          weights: [+(axis === 0), +(axis === 1), +(axis === 2)],
        }));
        const retained = [];
        let inside = triangle;
        for (const [axis, threshold, sign] of planes) {
          inside = splitPolygon(inside, axis, threshold, sign, retained);
          if (inside.length < 3) break;
        }
        if (inside.length >= 3) changed = true;
        const polygons = inside.length >= 3 ? retained : [triangle];
        for (const polygon of polygons) {
          for (let i = 1; i + 1 < polygon.length; i++) {
            const face = [polygon[0], polygon[i], polygon[i + 1]];
            const a = face[1].point.clone().sub(face[0].point);
            if (a.cross(face[2].point.clone().sub(face[0].point)).lengthSq() < 1e-13) continue;
            for (const vertex of face) {
              for (const { attr, values } of attributes) {
                for (let channel = 0; channel < attr.itemSize; channel++) {
                  values.push(vertex.weights.reduce((value, weight, v) => value + weight * attr.getComponent(indices[v], channel), 0));
                }
              }
            }
            written += 3;
          }
        }
      }
      if (old.groups.length && written > start) next.addGroup(start, written - start, group.materialIndex);
    }
    if (changed) {
      for (const { name, attr, values } of attributes) next.setAttribute(name, new Float32BufferAttribute(values, attr.itemSize));
      next.computeBoundingBox();
      next.computeBoundingSphere();
      mesh.geometry = next;
      originalGeometries.add(old);
    }
  }
  return originalGeometries;
}

function fallbackQueries(meshes, floorMeshes, floorY) {
  // Affordance queries cast many short rays through the same static furniture.
  const proxies = new Map(meshes.map(mesh => {
    if (mesh.isInstancedMesh) return [mesh, mesh];
    const proxy = colliderProxy(mesh);
    proxy.matrixWorld.copy(mesh.matrixWorld);
    proxy.userData.sourceMesh = mesh;
    return [mesh, proxy];
  }));
  const obstacles = [...proxies.values()];
  const ground = floorMeshes.map(mesh => proxies.get(mesh) ?? mesh);
  const ray = new Raycaster();
  const direction = new Vector3();
  const target = new Vector3();
  function hits(start, end, candidates, ignored) {
    ray.firstHitOnly = true;
    ray.ray.origin.copy(start);
    direction.copy(end).sub(start);
    ray.far = direction.length();
    if (ray.far < 1e-6) return false;
    ray.ray.direction.copy(direction.normalize());
    return ray.intersectObjects(candidates, false).some(({ object }) => {
      for (let node = object.userData.sourceMesh ?? object; node; node = node.parent) if (node === ignored) return false;
      return true;
    });
  }
  function raycastGround(x, z, fromY = floorY + 1.8) {
    ray.firstHitOnly = false;
    ray.ray.origin.set(x, fromY, z);
    ray.ray.direction.set(0, -1, 0);
    ray.far = Math.max(.2, fromY - floorY + .25);
    const hit = ray.intersectObjects(ground, false).find(item => Math.abs(item.point.y - floorY) < .25);
    return hit?.point.y ?? null;
  }
  function isVolumeClear(position, half, ignored) {
    for (const axis of ['x', 'z']) {
      const cross = axis === 'x' ? 'z' : 'x';
      for (const fraction of [-.7, 0, .7]) {
        for (const y of [-.75, 0, .75]) {
          const from = target.copy(position);
          from.y += y * half.y;
          from[cross] += fraction * half[cross];
          from[axis] -= half[axis];
          const end = from.clone();
          end[axis] += half[axis] * 2;
          if (hits(from, end, obstacles, ignored) || hits(end, from, obstacles, ignored)) return false;
        }
      }
    }
    return true;
  }
  return {
    raycastGround, isVolumeClear,
    checkLineOfSight(from, to, ignored) {
      return !hits(from, to, obstacles, ignored);
    },
    hasBodyClearance(position, radius, height) {
      if (raycastGround(position.x, position.z) == null) return false;
      return isVolumeClear({ ...position, y: position.y + .14 + height * .5 }, { x: radius, y: height * .5 - .14, z: radius });
    },
  };
}

function prepareRoom(group, model, slot, profile, moduleId) {
  const width = slot.width || 8, depth = slot.depth || 8, height = slot.height || 4.5;
  const entryWidth = Math.min(slot.entryWidth || 1.35, width * .75);
  const entryHeight = Math.min(slot.entryHeight || 2.18, height * .96);
  let entryX = 0;
  const fitted = new Group();
  group.add(fitted);
  fitted.add(model);
  fitted.updateWorldMatrix(true, true);
  const raw = new Box3().setFromObject(fitted, true);
  if (raw.isEmpty()) throw new Error('Room GLB has no visible geometry');
  const originalGeometries = new Set();
  if (profile === 'mercer_shop') {
    openModuleDoors(moduleId, model);
    // The authored envelope ends at the facade plane. Awnings and patios
    // deliberately project beyond it and must not shrink the storefront.
    const envelope = SHOP_ENVELOPES[moduleId] ?? storefronts.slots.find(entry => entry.moduleId === moduleId)?.dimensions;
    if (envelope && (!slot.native || moduleId !== slot.moduleId)) {
      fitted.scale.set(width / envelope.width, height / envelope.height, depth / envelope.depth);
    } else if (!slot.native) {
      const size = raw.getSize(new Vector3());
      fitted.scale.setScalar(Math.min(1, width / size.x, depth / Math.max(.01, -raw.min.z)));
    }
    // Lift non-native walk-in shops by 2.2cm above generated lot pavement (Y=0)
    // so authored hardwood/tile floors never Z-fight with street concrete.
    if (!slot.native) fitted.position.y = 0.022;
    // Keep authored glazing crisp, single-sided, and depth-write-free.
    model.traverse(node => {
      if (!node.isMesh) return;
      for (const material of [].concat(node.material || [])) {
        if (material && /glass/i.test(material.name || '')) {
          material.transparent = true;
          material.depthWrite = false;
          material.side = FrontSide;
        }
      }
    });
    // The convenience store has an off-center authored opening in its storefront.
    if (moduleId === 'mod_convenience_store') entryX = -1.3 * fitted.scale.x;
  } else {
    const size = raw.getSize(new Vector3());
    if (size.x <= 0 || size.y <= 0 || size.z <= 0) throw new Error('Baked room needs three-dimensional geometry');
    const floor = detectFloor(fitted);
    const scale = Math.min(Math.max(1, 2.4 / size.y), width / size.x, depth / size.z, height / size.y);
    fitted.scale.setScalar(scale);
    const floorY = Number.isFinite(floor.floorY) ? floor.floorY : raw.min.y;
    fitted.position.set(-(raw.min.x + raw.max.x) * .5 * scale, -floorY * scale, -raw.max.z * scale);
    keepBakedLighting(model);
    group.updateWorldMatrix(true, true);
    for (const geometry of openBakedEntry(group, entryWidth, entryHeight)) originalGeometries.add(geometry);
  }
  group.position.set(slot.position.x, slot.position.y ?? 0, slot.position.z);
  group.rotation.y = slot.yaw ?? 0;
  group.updateWorldMatrix(true, true);
  const at = (x, y, z) => {
    const world = group.localToWorld(new Vector3(x, y, z));
    return { x: world.x, y: world.y, z: world.z };
  };
  const bounds = new Box3().setFromPoints([
    new Vector3(-width / 2, 0, -depth), new Vector3(width / 2, height, 0),
    new Vector3(width / 2, 0, -depth), new Vector3(-width / 2, height, 0),
  ].map(point => group.localToWorld(point)));
  return {
    originalGeometries, bounds,
    entry: { position: at(entryX, 0, 0), outside: at(entryX, 0, .8), inside: at(entryX, 0, -1), width: entryWidth, height: entryHeight },
  };
}

export function createRoomSlotAdapter({ root, roomSlots, loader, queries, onChange, blueprint } = {}) {
  const slots = new Map((roomSlots ?? []).map(slot => [slot.id, slot]));
  const rooms = new Map();
  const pending = new Map();
  const gltf = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const detector = createAffordanceDetector();
  let disposed = false;

  function release(record) {
    record.root.removeFromParent();
    if (record.finish) disposeModelAssets(record.finish);
    if (record.overview) disposeModelAssets(record.overview);
    record.detail?.traverse(node => node.geometry?.dispose());
    for (const source of record.scenes) source.removeFromParent();
    const liveGeometries = new Set();
    for (const scene of record.scenes) scene.traverse(node => { if (node.geometry) liveGeometries.add(node.geometry); });
    for (const geometry of record.originalGeometries) if (!liveGeometries.has(geometry)) geometry.dispose();
    disposeModelAssets(record.scenes);
  }

  function prepareOverview(record) {
    if (record.overview) return;
    record.finish ??= dressShop(record, blueprint);
    record.overview = createRoomOverview(record.root);
  }

  function detach(slotId) {
    pending.delete(slotId);
    const record = rooms.get(slotId);
    if (!record) return false;
    rooms.delete(slotId);
    release(record);
    if (record.slot.fallback) record.slot.fallback.visible = record.fallbackVisible;
    onChange?.(slotId, null);
    return true;
  }

  return {
    async attach(slotId, source, profile) {
      if (disposed) return null;
      const slot = slots.get(slotId);
      if (!slot) throw new Error(`Unknown room slot: ${slotId}`);
      source ??= slot.url;
      profile ??= slot.profile ?? 'baked_room';
      if (!['mercer_shop', 'baked_room'].includes(profile)) throw new Error(`Unknown room profile: ${profile}`);
      const request = Symbol(slotId);
      pending.set(slotId, request);
      let record;
      try {
        const bytes = await readGlb(source, profile);
        if (pending.get(slotId) !== request) return null;
        const loaded = await gltf.parseAsync(bytes, '');
        const group = new Group();
        group.name = slotId;
        record = { slot, root: group, originalGeometries: new Set(), scenes: loaded.scenes?.length ? loaded.scenes : [loaded.scene] };
        if (pending.get(slotId) !== request) {
          release(record);
          return null;
        }
        const moduleId = (typeof source === 'string' ? source.match(MERCER_SHOP)?.[1] : undefined) ?? slot.moduleId;
        Object.assign(record, prepareRoom(group, loaded.scene, slot, profile, moduleId));
        record.model = loaded.scene;
        record.profile = profile;
        record.moduleId = moduleId;
        record.source = source;
        if (profile === 'mercer_shop') {
          loaded.scene.traverse(node => { if (CLOSED_LEAF.test(node.name)) node.userData.ciwNavigationExcluded = true; });
        }
        const previous = rooms.get(slotId);
        record.fallbackVisible = previous ? previous.fallbackVisible : slot.fallback?.visible;
        root?.add(group);
        group.updateWorldMatrix(true, true);
        record.snapshot = scanWorld(group, { zones: new Map([[slotId, { root: group, name: slotId }]]) });
        for (const object of record.snapshot.objects) {
          if (object.category === 'unknown_object' && /bench|booth|seat|stool|chair|sofa/i.test(object.sourceNodeName)) object.category = 'seat';
        }
        record.floorMeshes = record.snapshot.ground;
        record.collisionMeshes = visibleMeshes(group);
        const roomQueries = queries?.(record) ?? fallbackQueries(record.collisionMeshes, record.floorMeshes, record.entry.position.y);
        record.affordances = detector.detectAll(record.snapshot.objects, roomQueries, record.snapshot.nodes);
        rooms.set(slotId, record);
        if (slot.fallback) slot.fallback.visible = false;
        if (previous) release(previous);
      } catch (error) {
        if (record) release(record);
        if (pending.get(slotId) !== request) return null;
        throw error;
      } finally {
        if (pending.get(slotId) === request) pending.delete(slotId);
      }
      onChange?.(slotId, record);
      return record;
    },
    // Temporarily draw the same atlas that will be used at this distance in play.
    // Restore the original hierarchy before the walking and seat scans run.
    drawPreview(draw) {
      const swapped = [];
      try {
        for (const record of rooms.values()) {
          if (record.profile !== 'mercer_shop' || !record.moduleId || !record.model.visible) continue;
          prepareOverview(record);
          if (!record.overview) continue;
          swapped.push(record);
          record.model.visible = false;
          record.root.add(record.overview);
        }
        draw();
      } finally {
        for (const record of swapped) {
          record.overview.removeFromParent();
          record.model.visible = true;
        }
      }
    },
    updateDetail(camera) {
      for (const record of rooms.values()) {
        if (record.profile !== 'mercer_shop' || !record.moduleId) continue;
        const far = camera.position.distanceTo(record.root.position) > Math.max(10, record.slot.depth + 1);
        prepareOverview(record);
        if (record.overview) {
          if (!record.overview.parent) {
            if (record.finish) record.root.add(record.finish);
            record.root.add(record.overview);
          }
          record.overview.visible = far;
          if (record.finish) record.finish.visible = camera.position.distanceToSquared(record.root.position) < 28 ** 2;
          if (!far && !record.detail) {
            record.detail = createRoomDetail(record.root, record.model);
            record.root.add(record.detail);
          }
          if (record.detail) record.detail.visible = !far;
          record.model.visible = false;
        }
      }
    },
    detach,
    get: slotId => rooms.get(slotId),
    values: () => [...rooms.values()],
    dispose() {
      if (disposed) return;
      disposed = true;
      pending.clear();
      for (const record of rooms.values()) {
        release(record);
        if (record.slot.fallback) record.slot.fallback.visible = record.fallbackVisible;
      }
      rooms.clear();
    },
  };
}
