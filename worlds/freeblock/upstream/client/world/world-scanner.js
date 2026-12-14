import { detectFloor } from './floor-detector.js';
import { isSkyDome, meshWorldBounds } from './geometry.js';
import { Box3, Vector3 } from 'three';

// Self-contained host action spec sanitizer (keeps L2 world-scanner.js free of upward imports to npc/).
const actionKeyPattern = /^[A-Za-z][\w.-]{0,39}$/;
const blockedActionKeys = new Set(['constructor', 'prototype', '__proto__']);
const validActionKey = value => typeof value === 'string' && actionKeyPattern.test(value) && !blockedActionKeys.has(value);
const plainRecord = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const primitiveValue = value => typeof value === 'boolean' || Number.isFinite(value) || (typeof value === 'string' && value.length <= 160);
const clippedText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function normalizeHostActionSpec(value) {
  if (!validActionKey(value?.action) || !clippedText(value.label, 80) || !clippedText(value.description, 240)) {
    throw new TypeError('宿主动作需要有效的 action、label 和 description');
  }
  const paramsSchema = value.paramsSchema ?? {};
  if (!plainRecord(paramsSchema) || Object.keys(paramsSchema).length > 12) throw new TypeError('无效的宿主动作参数 Schema');
  const schema = Object.fromEntries(
    Object.entries(paramsSchema).map(([name, param]) => {
      if (
        !validActionKey(name) ||
        !['string', 'number', 'boolean'].includes(param?.type) ||
        (param.enum !== undefined &&
          (!Array.isArray(param.enum) ||
            !param.enum.length ||
            param.enum.length > 16 ||
            !param.enum.every(item => typeof item !== 'boolean' && typeof item === param.type && primitiveValue(item))))
      ) {
        throw new TypeError('无效的宿主动作参数 Schema');
      }
      return [
        name,
        {
          type: param.type,
          ...(param.enum && { enum: [...param.enum] }),
          ...(param.required === true && { required: true }),
          ...(clippedText(param.description, 120) && { description: clippedText(param.description, 120) }),
        },
      ];
    }),
  );
  const currentState = plainRecord(value.currentState)
    ? Object.fromEntries(
        Object.entries(value.currentState)
          .filter(([key, entry]) => validActionKey(key) && primitiveValue(entry))
          .slice(0, 16),
      )
    : {};
  return {
    action: value.action,
    label: clippedText(value.label, 80),
    description: clippedText(value.description, 240),
    requiresApproach: value.requiresApproach !== false,
    currentState,
    paramsSchema: schema,
  };
}

const generic = /^(mesh|cube|box|object|group|poly|node|default)[_ .-]?\d*$/i;
const structural = /(?:^|[ _.-])(wall|floor|ceiling|skybox)(?:$|[ _.-]|\d)/i;
const categories = [
  ['bookshelf', /bookshelf|bookcase|书架|书柜/i, '书架', 'bookcase'],
  ['chair', /chair|stool|椅/i, '椅子', 'seat'],
  ['lamp', /lamp|灯/i, '灯', '台灯'],
  ['desk', /desk|书桌/i, '书桌'], ['table', /table|桌/i, '桌子'],
  ['door', /door|gate|门/i, '门'], ['window', /window|窗/i, '窗'],
  ['clock', /clock|钟/i, '钟'],
  ['cabinet', /cabinet|柜/i, '柜子'], ['sofa', /sofa|couch|沙发/i, '沙发'], ['bed', /\bbed\b|床/i, '床'],
];

export function boxData(box) {
  return { min: { ...box.min }, max: { ...box.max },
    center: { ...box.getCenter(new Vector3()) }, size: { ...box.getSize(new Vector3()) } };
}

function idFor(path) {
  let hash = 2166136261;
  for (let i = 0; i < path.length; i++) hash = Math.imul(hash ^ path.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

// For unlabelled scenes, split only on long interior walls. A doorway cut
// into an otherwise continuous wall is part of that wall's room boundary.
function inferZones(floors, walls, objects) {
  const enclosure = new Box3();
  for (const floor of floors) enclosure.union(meshWorldBounds(floor));
  if (enclosure.isEmpty()) return [];
  const regions = [enclosure];
  for (const [axis, along] of [['x', 'z'], ['z', 'x']]) {
    const dividers = new Map();
    for (const wall of walls) {
      if (wall.max[axis] - wall.min[axis] >= .35) continue;
      const center = Math.round((wall.min[axis] + wall.max[axis]) * 5) / 10;
      if (!dividers.has(center)) dividers.set(center, []);
      dividers.get(center).push(wall);
    }
    for (const [coordinate, pieces] of dividers) {
      for (const region of [...regions]) {
        if (regions.length >= 8 || coordinate < region.min[axis] + 1.5 || coordinate > region.max[axis] - 1.5) continue;
        const spans = pieces.map(wall => [Math.max(wall.min[along], region.min[along]), Math.min(wall.max[along], region.max[along])])
          .filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
        if (!spans.length) continue;
        let last = spans[0][0], covered = 0;
        for (const [start, end] of spans) {
          covered += Math.max(0, end - Math.max(start, last));
          last = Math.max(last, end);
        }
        if (covered < .65 * (region.max[along] - region.min[along])) continue;
        const split = region.clone();
        region.max[axis] = split.min[axis] = coordinate;
        regions.push(split);
      }
    }
  }
  if (regions.length === 1) return [];
  const zones = regions.map((region, index) => ({
    id: 'zone-inferred-' + (index + 1), name: '区域 ' + (index + 1), aabb: boxData(region),
  }));
  for (const object of objects) {
    const cell = regions.findIndex(region => ['x', 'z'].every(axis =>
      object.aabb.center[axis] >= region.min[axis] && object.aabb.center[axis] <= region.max[axis]));
    if (cell >= 0) object.zoneId = zones[cell].id;
  }
  return zones;
}

function landmarkOf(node) {
  const value = node.userData.ciwLandmark;
  return typeof value?.name === 'string' && value.name.trim() ? value : undefined;
}

// The host supplies points in world metres, optionally with a Three.js Y rotation.
export function landmarkApproaches(landmark, id, center) {
  if (!Array.isArray(landmark?.approachPoints)) return [];
  return landmark.approachPoints.filter(p => p && [p.x, p.y, p.z].every(Number.isFinite) &&
    (p.yaw === undefined || Number.isFinite(p.yaw))).map(({ x, y, z, yaw }, index) => ({
    id: id + '-host-' + index, position: { x, y, z },
    lookAt: yaw === undefined ? { ...center } : { x: x + Math.sin(yaw), y, z: z + Math.cos(yaw) },
    ...(yaw !== undefined && { yaw }), distanceToTarget: Math.hypot(x - center.x, y - center.y, z - center.z),
    hasLineOfSight: false, score: -index,
  }));
}

export function scanWorld(scene, { ground, zones = new Map(), excludedZones = new Set(), interactions, layers, discoveryStart, viewpoint } = {}) {
  scene.updateMatrixWorld(true);
  const infos = new Map(), zoneList = [], objects = [], nodes = new Map(), walls = [], materials = [];
  if (layers) layers.updateMatrices();
  const authoredGround = ground ? [ground].flat() : undefined;
  const floor = layers ? detectFloor(layers.meshes, undefined, discoveryStart, viewpoint, authoredGround)
    : detectFloor(scene, excludedZones, discoveryStart, viewpoint, authoredGround);
  const explicit = new Map([...zones].map(([id, zone]) => [zone.root, { id, ...zone }]));
  const floors = new Set(floor.navigationGround);
  const roofs = new Set(floor.roofs);
  function authoredParent(node) {
    for (let parent = node; parent && parent !== scene; parent = parent.parent) {
      if (landmarkOf(parent) || interactions?.declares(parent) || parent.userData.ciwColliderProp === true) return true;
    }
    return false;
  }
  function measure(node) {
    if (excludedZones.has(node) || layers?.claims(node) || !node.visible || node.userData.ciwNavigationExcluded || node.userData.ciwCharacterLayer || node.isLight || node.isCamera || /Helper$/.test(node.type)) return null;
    const box = new Box3();
    let count = 0, structure = false;
    if (node.isMesh && (floors.has(node) || !isSkyDome(node)) && (!layers || layers.included.has(node) || authoredParent(node)) &&
        [].concat(node.material).some(material => material?.visible)) meshWorldBounds(node, box);
    if (!box.isEmpty()) {
      const { x, y, z } = box.getSize(new Vector3());
      const name = node.name.replace(/([a-z])([A-Z])/g, '$1 $2');
      materials.push([node.name, ...[].concat(node.material).map(material =>
        [material?.type, material?.color?.getHexString(), material?.map?.name ||
          material?.map?.image?.src?.split('?')[0]?.slice(-64), material?.map?.image?.width, material?.map?.image?.height])]);
      const wall = y > 2.2 && Math.min(x, z) < .35 && Math.max(x, z) > 2.5 &&
        !/door|gate|window|shelf|clock/i.test(name);
      if (wall) walls.push(box.clone());
      structure = floors.has(node) || roofs.has(node) || structural.test(name) || (Math.max(x, z) > 8 && y < .25) ||
        wall;
      count = 1;
    }
    for (const child of node.children) {
      const info = measure(child);
      if (!info) continue;
      box.union(info.box); count += info.count; structure ||= info.structure;
    }
    if (!count && (landmarkOf(node) || explicit.has(node))) {
      box.expandByPoint(node.getWorldPosition(new Vector3()));
      count = 1;
    }
    if (count) infos.set(node, { box, count, structure });
    return infos.get(node);
  }
  measure(scene);
  const nodeActions = node => (Array.isArray(node.userData.ciwActions) ? node.userData.ciwActions : [])
    .slice(0, 12).filter(item => typeof item?.execute === 'function');
  const declared = node => interactions ? interactions.declares(node) : nodeActions(node).length;
  const nested = new Set();
  for (const node of infos.keys()) if (declared(node) || landmarkOf(node) || explicit.has(node)) {
    for (let parent = node.parent; parent; parent = parent.parent) nested.add(parent);
  }
  function visit(node, path, zoneId) {
    const info = infos.get(node);
    if (!info || excludedZones.has(node)) return;
    const region = explicit.get(node);
    const isRoom = !node.isMesh && /room|study|lobby|kitchen|hall|卧室|书房|客厅/i.test(node.name);
    if (region || isRoom) {
      zoneId = region?.id ?? 'zone-' + idFor(path);
      zoneList.push({ id: zoneId, name: region?.name || node.name || zoneId, aabb: boxData(info.box) });
    }
    const aabb = boxData(info.box);
    const size = Math.max(...Object.values(aabb.size));
    const id = 'obj-' + idFor(path);
    const landmark = landmarkOf(node);
    const specs = interactions?.entries(node, id) ?? new Map(
      nodeActions(node).map(item => [item.action, item]));
    if (node !== scene && objects.length < 2000 && (landmark || specs.size ||
        !region && !isRoom && !nested.has(node) && (!layers || authoredParent(node)) && !info.structure && size >= .25 && size <= 4 &&
        (node.isMesh || info.count > 1))) {
      const name = node.name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
      const match = categories.find(([, pattern]) => pattern.test(name));
      const unknown = !match && (!name || generic.test(name));
      const hostActionSpecs = [...specs.values()].map(normalizeHostActionSpec);
      const aliases = landmark ? (Array.isArray(landmark.aliases) ? landmark.aliases.filter(alias => typeof alias === 'string' && alias.trim()) : [])
        : [node.name, ...(match?.slice(2) || [])].filter(Boolean);
      objects.push({ id, zoneId, aabb, name: landmark?.name.trim() || match?.[2] || (unknown ? '未识别物件' : name),
        aliases: [...new Set(aliases)],
        category: landmark ? (typeof landmark.category === 'string' && landmark.category.trim() || 'landmark') : match?.[0] || 'unknown_object',
        description: typeof landmark?.description === 'string' ? landmark.description : '', sourceNodeUuid: node.uuid, sourceNodeName: node.name,
        approachPoints: landmarkApproaches(landmark, id, aabb.center), affordances: { isObstacle: landmark?.isObstacle !== false, hostActions: hostActionSpecs.map(spec => spec.action),
          ...(hostActionSpecs.length && { hostActionSpecs }) },
        dynamicState: { visible: true, removed: false, updatedAt: 0 }, provenance: landmark ? 'host_landmark' : 'auto_geometry' });
      nodes.set(id, node);
      if (layers) layers.included.add(node);
      if (nested.has(node)) node.children.forEach((child, index) => {
        if (nested.has(child) || declared(child) || landmarkOf(child) || explicit.has(child)) visit(child, path + '/' + index + ':' + child.name, zoneId);
      });
      return;
    }
    node.children.forEach((child, index) => visit(child, path + '/' + index + ':' + child.name, zoneId));
  }
  visit(scene, '', 'zone_default');
  if (!zoneList.length) zoneList.push(...inferZones(floors, walls, objects));
  if (objects.some(item => item.zoneId === 'zone_default') || !zoneList.length) zoneList.push({ id: 'zone_default', name: '主场景' });
  return { objects, zones: zoneList, nodes, ground: [...floors], floor, materials };
}

export async function sceneFingerprint(objects, zones = [], materials = []) {
  const data = objects.map(({ id, sourceNodeName, aabb }) => [id, sourceNodeName,
    ...[aabb.min, aabb.max].flatMap(point => Object.values(point).map(value => Math.round(value * 100)))]);
  const bytes = new TextEncoder().encode(JSON.stringify([data, zones, materials]));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function disambiguateNames(objects) {
  const counts = new Map();
  for (const object of objects) counts.set(object.name, (counts.get(object.name) || 0) + 1);
  const ordered = [...objects].sort((a, b) => a.aabb.center.x - b.aabb.center.x || a.aabb.center.z - b.aabb.center.z);
  const indexes = new Map();
  for (const object of ordered) {
    if (counts.get(object.name) < 2) continue;
    const name = object.name, index = (indexes.get(name) || 0) + 1;
    indexes.set(name, index);
    object.aliases = [...new Set([name, ...object.aliases])];
    object.name = name + '（' + index + '）';
  }
}
