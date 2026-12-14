import { zoneBounds } from './world-zones.js';

const line = (ctx, x1, y1, x2, y2) => {
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
};

const labels = {
  mod_corner_cafe: ['Cafe', '咖啡'],
  mod_ramen_shop: ['Ramen', '拉面'],
  mod_retro_arcade: ['Arcade', '街机'],
  mod_laundromat: ['Wash', '洗衣'],
  mod_barber_shop: ['Barber', '理发'],
  mod_antique_shop: ['Antique', '古董'],
  mod_convenience_store: ['Store', '便利'],
  mod_bank_lobby: ['Bank', '银行'],
  mod_afterglow_bar: ['Bar', '酒吧'],
};
// All extents are in canvas CSS pixels, independent of display density.
function placeLabel(point, metrics, mid, radius, occupied) {
  const half = (metrics?.width ?? point.label.length * 6) / 2 + 1;
  const ascent = (metrics?.actualBoundingBoxAscent ?? 8) + 1;
  const descent = (metrics?.actualBoundingBoxDescent ?? 2) + 1;
  const side = half + 5;
  const offsets = [
    [0, -7], [0, 14], [side, 3], [-side, 3], [0, -16], [0, 22],
    [side, -7], [-side, -7], [side, 15], [-side, 15],
  ];
  let best;
  let leastOverlap = Infinity;
  function tryPosition(dx, dy) {
    const x = point.x + dx, y = point.y + dy;
    const box = { left: x - half, right: x + half, top: y - ascent, bottom: y + descent };
    const farX = Math.abs(x - mid) + half;
    const farY = Math.max(Math.abs(box.top - mid), Math.abs(box.bottom - mid));
    if (Math.hypot(farX, farY) >= radius) return false;
    let overlap = 0;
    for (const other of occupied) {
      const w = Math.min(box.right, other.right) - Math.max(box.left, other.left);
      const h = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
      if (w > 0 && h > 0) overlap += w * h;
    }
    if (overlap < leastOverlap) {
      best = { x, y, box };
      leastOverlap = overlap;
    }
    return overlap === 0;
  }

  // On the compact radar, a gap can lie between the usual label anchors.
  if (!offsets.some(([dx, dy]) => tryPosition(dx, dy))) {
    for (let span = 3; span <= radius && leastOverlap > 0; span += 3) {
      for (let step = -span; step <= span; step += 3) {
        if (tryPosition(step, 4 - span) || tryPosition(step, 4 + span) ||
            tryPosition(-span, 4 + step) || tryPosition(span, 4 + step)) break;
      }
    }
  }
  if (best) occupied.push(best.box);
  return best ?? point;
}

export function createRadarMinimap(canvas) {
  const ctx = canvas?.getContext?.('2d');
  let world = {},
    time = 0,
    stats = { rendered: false },
    disposed = false;
  const pulses = [];

  return {
    setWorld(next) {
      world = next;
      pulses.length = 0;
    },
    pulse(position, type = 'event') {
      if (!Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return;
      pulses.push({ position: { ...position }, type, born: time });
      if (pulses.length > 8) pulses.shift();
    },
    render(dt, { position, target, yaw = 0, traffic = [], npcs = [], lang = 'en' } = {}) {
      if (!ctx || disposed || !Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return;
      time += Math.max(0, dt || 0);
      const size = canvas.clientWidth || 168;
      const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
      const pixels = Math.round(size * ratio);
      if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const mid = size / 2;
      const radius = mid - 3;
      const { roadGraph = {}, roomSlots = [], zones = [], walkBounds = {} } = world;
      const cx = (walkBounds.maxX + walkBounds.minX) / 2 || 0,
        cz = (walkBounds.maxZ + walkBounds.minZ) / 2 || 0;
      const diagonal = Math.hypot(walkBounds.maxX - walkBounds.minX, walkBounds.maxZ - walkBounds.minZ) || 64;
      const scale = ((radius - 16) * 2) / diagonal;
      const project = (p) => ({ x: mid + (p.x - cx) * scale, y: mid + (p.z - cz) * scale });
      const nodes = new Map((roadGraph.nodes ?? []).map((node) => [node.id, project(node)]));
      const vehicles = traffic.cars ?? traffic;
      const visible = (p) => Math.hypot(p.x - mid, p.y - mid) <= radius;
      const occupied = [{ left: mid - 5, right: mid + 5, top: 6, bottom: 18 }];
      function reserveMarker(p, r) {
        occupied.push({ left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r });
      }
      function dot(p, r, color, reserve = true) {
        if (!visible(p)) return false;
        if (reserve) reserveMarker(p, r);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        return true;
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(mid, mid, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#111d23';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#28414a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mid, mid, radius * 0.54, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      for (const { from, to } of roadGraph.edges ?? []) {
        const a = nodes.get(from),
          b = nodes.get(to);
        if (a && b) line(ctx, a.x, a.y, b.x, b.y);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(4, scale * 8.4);
      ctx.strokeStyle = '#31464d';
      ctx.stroke();
      ctx.lineWidth = Math.max(1, scale * 0.65);
      ctx.strokeStyle = '#527076';
      ctx.stroke();

      ctx.setLineDash([3, 2]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#efa16e';
      ctx.fillStyle = 'rgba(232,120,63,0.18)';
      for (const zone of zones) {
        const bounds = zoneBounds(zone);
        const min = project({ x: bounds.minX, z: bounds.minZ });
        const max = project({ x: bounds.maxX, z: bounds.maxZ });
        ctx.fillRect(min.x, min.y, max.x - min.x, max.y - min.y);
        ctx.strokeRect(min.x, min.y, max.x - min.x, max.y - min.y);
      }
      ctx.setLineDash([]);

      const roomPoints = roomSlots.map((room, i) => {
        const slot = room.slot ?? room;
        const p = project(room.entry?.position ?? slot.position ?? slot);
        const canSee = dot(p, 4.2, /bank/.test(slot.id) ? '#f0bd72' : '#78bcb6');
        if (canSee && target === slot.id) {
          ctx.strokeStyle = '#ffd267';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x,p.y,7.5+1.25*Math.sin(time*5),0,Math.PI*2);
          ctx.stroke();
          reserveMarker(p,9);
        }
        if (canSee) dot(p, 1.5, '#14242a', false);
        const label = labels[room.moduleId]?.[lang === 'zh' ? 1 : 0] ?? '#' + (i + 1);
        return { id: slot.id, moduleId: room.moduleId, label, ...p, visible: canSee };
      });
      let trafficCount = 0;
      for (const car of vehicles) {
        if (dot(project(car.position ?? car), 2.25, car.jam ? '#ffa36e' : '#8da4a4')) trafficCount++;
      }
      const npcPoints = npcs.map((npc) => {
        const p = project(npc.position ?? npc);
        const reacting = npc.state === 'react_to_horn_or_alarm';
        const canSee = dot(p, 3.2, reacting ? '#ff9d67' : npc.inShop ? '#e4bcfb' : '#bfe7a7');
        return { id: npc.id, state: npc.state, ...p, visible: canSee };
      });

      while (pulses.length && time - pulses[0].born > 1.25) pulses.shift();
      for (const event of pulses) {
        const p = project(event.position);
        const age = (time - event.born) / 1.25;
        ctx.globalAlpha = (1 - age) * 0.8;
        ctx.strokeStyle = /alarm/.test(event.type) ? '#ff875d' : '#9dd9d2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 + age * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      const player = project(position);
      reserveMarker(player, 9);
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(-yaw);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius * 0.86, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
      ctx.closePath();
      ctx.fillStyle = 'rgba(154,222,204,0.12)';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(5.2, 6);
      ctx.lineTo(0, 3.6);
      ctx.lineTo(-5.2, 6);
      ctx.closePath();
      ctx.fillStyle = '#f8f6e8';
      ctx.fill();
      ctx.restore();

      ctx.font = '600 10px system-ui';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#14242a';
      ctx.fillStyle = '#f4f3eb';
      for (const room of roomPoints) {
        const at = placeLabel(room, ctx.measureText?.(room.label), mid, radius, occupied);
        ctx.strokeText?.(room.label, at.x, at.y);
        ctx.fillText(room.label, at.x, at.y);
      }
      ctx.restore();

      ctx.strokeStyle = '#8db8b6';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mid, mid, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#b5ccca';
      ctx.font = '600 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('N', mid, 16);

      stats = {
        rendered: true,
        width: pixels,
        height: pixels,
        roads: (roadGraph.edges ?? []).length,
        player: { x: position.x, z: position.z, yaw },
        target, rooms: roomPoints,
        npcs: npcPoints,
        roomCount: roomPoints.length,
        npcCount: npcPoints.length,
        trafficCount,
        zoneCount: zones.length,
        pulseCount: pulses.length,
      };
    },
    getStats: () => structuredClone(stats),
    dispose() {
      if (disposed) return;
      disposed = true;
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      pulses.length = 0;
    },
  };
}
