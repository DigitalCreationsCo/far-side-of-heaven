import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three';
const supported = new Set(['trigger_alarm', 'show_toast', 'play_sfx', 'switch_weather', 'mark_goal']);
const point = value => value?.position ?? value;
const finitePoint = value => Number.isFinite(value?.x) && Number.isFinite(value?.z);

export function zoneBounds(zone) {
  const bounds = zone.bounds ?? zone;
  if (['minX', 'maxX', 'minZ', 'maxZ'].every(key => Number.isFinite(bounds[key]))) return bounds;
  const { x = 0, z = 0 } = point(zone);
  const radius = zone.radius ?? 2;
  return { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius };
}

export function roomContains(room, position) {
  const slot = room.slot ?? room;
  const origin = room.entry?.position ?? slot.position ?? slot;
  if (!finitePoint(origin) || !finitePoint(position)) return false;
  const x = position.x - origin.x;
  const z = position.z - origin.z;
  const base = origin.y ?? 0;
  if (Number.isFinite(position.y) && (position.y < base - .23 || position.y > base + (slot.height ?? 4))) return false;
  const yaw = slot.yaw ?? 0;
  const side = x * Math.cos(yaw) - z * Math.sin(yaw);
  const depth = x * Math.sin(yaw) + z * Math.cos(yaw);
  // The native convenience store entrance is offset from its lot center.
  const center = slot.position ?? origin;
  const slide = (center.x - origin.x) * Math.cos(yaw) - (center.z - origin.z) * Math.sin(yaw);
  return Math.abs(side - slide) <= (slot.width ?? 8) / 2 && depth < -.1 && depth >= -(slot.depth ?? 8);
}

function inside(bounds, position) {
  return finitePoint(position) && position.x >= bounds.minX && position.x <= bounds.maxX &&
    position.z >= bounds.minZ && position.z <= bounds.maxZ;
}

function crosses(bounds, a, b) {
  if (!finitePoint(a) || !finitePoint(b)) return false;
  let enter = 0, exit = 1;
  for (const [axis, min, max] of [['x', bounds.minX, bounds.maxX], ['z', bounds.minZ, bounds.maxZ]]) {
    const change = b[axis] - a[axis];
    if (!change) {
      if (a[axis] < min || a[axis] > max) return false;
      continue;
    }
    const start = (min - a[axis]) / change;
    const end = (max - a[axis]) / change;
    enter = Math.max(enter, Math.min(start, end));
    exit = Math.min(exit, Math.max(start, end));
  }
  return enter <= exit;
}

export function createWorldZones({ zones = [], root, onAction } = {}) {
  const regions = zones.map(zone => ({
    source: zone,
    bounds: zoneBounds(zone),
    nextAt: 0,
    occupied: false,
  }));
  let outline;
  if (regions.length && root) {
    const vertices = [];
    for (const { bounds: { minX, maxX, minZ, maxZ } } of regions) {
      const corners = [[minX,minZ],[maxX,minZ],[maxX,maxZ],[minX,maxZ]];
      corners.forEach(([x,z], i) => vertices.push(x,0.12,z,corners[(i+1)%4][0],0.12,corners[(i+1)%4][1]));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
    outline = new LineSegments(geometry,new LineBasicMaterial({color:0xff9254}));
    root.add(outline);
  }
  const previous = new Map();
  const log = [];
  let now = 0, disposed = false;

  function dispatch(event) {
    log.push(event);
    if (log.length > 40) log.shift();
    onAction?.(event);
  }

  return {
    step(dt, { player, vehicle } = {}) {
      if (disposed || !Number.isFinite(dt) || dt < 0) return;
      now += dt;
      const actors = new Map([['player', point(player)], ['vehicle', point(vehicle)]]);
      for (const region of regions) {
        const { source, bounds } = region;
        const occupants = [...actors].filter(([, at]) => inside(bounds, at));
        const crossing = [...actors].find(([name, at]) => crosses(bounds, previous.get(name), at));
        const actor = !region.occupied && (occupants[0] ?? crossing);
        region.occupied = occupants.length > 0;
        if (!actor || now < region.nextAt) continue;
        region.nextAt = now + (source.cooldown ?? 3);
        const [actorId, position] = actor;
        for (const raw of source.actions ?? (source.action ? [source.action] : [])) {
          const { type, action = type, ...fields } = typeof raw === 'string' ? { type: raw } : raw;
          if (!supported.has(action)) continue;
          dispatch({ ...fields, type: action, action, zoneId: source.id, label: source.label,
            actor: actorId, position: { x: position.x, y: position.y ?? 0, z: position.z }, time: now });
        }
      }
      previous.clear();
      for (const [name, at] of actors) if (finitePoint(at)) previous.set(name, { x: at.x, z: at.z });
    },
    getLog: () => log.map(item => ({ ...item, position: { ...item.position } })),
    pulse(at, type = 'show_toast') {
      if (!disposed && finitePoint(at)) dispatch({ type, action: type, position: { x: at.x, y: at.y ?? 0, z: at.z }, time: now });
    },
    dispose() {
      disposed = true;
      outline?.removeFromParent();
      outline?.geometry.dispose();
      outline?.material.dispose();
      previous.clear();
    },
  };
}
