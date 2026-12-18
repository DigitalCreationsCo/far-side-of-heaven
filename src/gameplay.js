import { advance, EYE_HEIGHT_METERS } from './atlas.js';
import { normalisedFromMeters, metersFromNormalised, distancesToCellSeams } from './boundaries.js';
import { cellCameraFrame } from './transitions.js';

// A foot may still be supported by the lip of a step before its centre crosses.
export function footprintTop(physics, pose, scale, feet, reach) {
  let highest = -Infinity;
  for (let n = 0; n < 9; n++) {
    const angle = n * Math.PI / 4;
    const radius = n === 8 ? 0 : .30 * scale;
    const x = pose.x + radius * Math.cos(angle), z = pose.z + radius * Math.sin(angle);
    const top = physics.supportAt
      ? physics.supportAt(x, z, feet, reach)
      : physics.floorAt(x, z, feet + reach * scale, (reach + .02) * scale);
    if (Number.isFinite(top) && top <= feet + reach * scale) highest = Math.max(highest, top);
  }
  return highest;
}

// Gameplay belongs to the occupied cell, independent of how often its scene is drawn.
export function createGameplay(atlas, host, placement, plotAt) {
  let active;
  function lookup({ i, j }) {
    const manifest = atlas.worldAt(i, j);
    const world = host.worlds.get(manifest.id);
    return { manifest, world, instance: world?.status === 'ready' ? world.instance : null };
  }

  function tick(player, dt, input) {
    const { i, j } = player.position;
    const { instance } = lookup(player.position);
    const gameplay = instance?.gameplay;
    if (active && (active.i !== i || active.j !== j || active.gameplay !== gameplay)) {
      active.gameplay.leave?.({ i: active.i, j: active.j });
      active = null;
    }
    if (!gameplay) return;
    const context = { i, j, player, dt, input };
    if (!active) {
      active = { i, j, gameplay };
      gameplay.enter?.(context);
    }
    gameplay.update?.(context);
  }

  function local(position, source = position) {
    const { manifest, world, instance } = lookup(position);
    if (!instance?.physics) return null;
    const { i, j, u, v } = position;
    const frame = cellCameraFrame(manifest, world, metersFromNormalised(u, v, manifest.plot), 0,
      { placementHeight: placement.height(source, i, j) });
    return { ...frame, instance };
  }

  const stride = 0.1;
  // A rejected trial must never pin a neighbor or change the occupied cell.
  const preview = {
    project: (point, i, j) => placement.project(point, i, j, { pin: false }),
    enter() {},
  };
  function move(player, dx, dz) {
    let p = player.position;
    const plot = plotAt(p.i, p.j);
    const { x, z } = metersFromNormalised(p.u, p.v, plot);
    const distance = Math.hypot(dx, dz);
    const current = lookup(p);
    if (current.manifest.boundary?.requiresPhysics && !current.instance) return p;
    if (!current.instance?.physics && Math.min(...Object.values(distancesToCellSeams(plot, x, z))) > distance)
      return advance(p, dx, dz, plotAt, placement);

    const steps = Math.ceil(distance / stride);
    if (!steps) return p;
    function attempt(a, b) {
      const next = advance(p, a, b, plotAt, preview);
      const { manifest, instance } = lookup(next);
      if (manifest.boundary?.requiresPhysics && !instance) return false;
      if (instance?.physics) {
        const { pose, unitsPerMeter: scale, datum } = local(next, p);
        let y = Number.isFinite(player.elevation) ? datum + player.elevation * scale : undefined;
        const physics = instance.physics;
        const ground = physics.supportAt
          ? physics.supportAt(pose.x, pose.z, y, .01)
          : instance.groundAt?.(pose.x, pose.z, next.i, next.j);
        y ??= ground;
        const blocked = height => physics.blocks({ x: pose.x, y: height, z: pose.z },
          .28 * scale, 1.8 * scale);
        const baseline = Math.max(y, Number.isFinite(ground) ? ground : y);
        if (baseline - y > (player.grounded ? EYE_HEIGHT_METERS - 1e-5 : physics.curbStepClearance) * scale)
          return false;
        if (blocked(baseline)) {
          if (!player.grounded || !(physics.supportAt || physics.floorAt)) return false;
          // The capsule reaches a riser before its centre does. Probe around its leading
          // edge, then require room for the full body at the landing height.
          const landing = footprintTop(physics, pose, scale, y, EYE_HEIGHT_METERS - 1e-5);
          if (landing <= y || blocked(landing)) return false;
          const amount = (landing - y) / scale;
          if (rise(p, player.elevation, amount) < amount) return false;
          player.elevation += amount;
        } else if (player.grounded && baseline > y) {
          player.elevation += (baseline - y) / scale;
        }
      }
      p = next.i === p.i && next.j === p.j ? next : advance(p, a, b, plotAt, placement);
      return true;
    }
    const a = dx / steps, b = dz / steps;
    for (let k = 0; k < steps; k++) {
      if (!attempt(a, b) && a && b) {
        attempt(a, 0);
        attempt(0, b);
      }
    }
    return p;
  }

  function rise(position, elevation, amount) {
    const frame = local(position);
    if (!frame) return amount;
    const { pose, datum, unitsPerMeter: scale, instance } = frame;
    let allowed = 0;
    while (allowed < amount) {
      const next = Math.min(amount, allowed + stride);
      const y = datum + (elevation + next) * scale;
      if (instance.physics.blocks({ x: pose.x, y, z: pose.z }, .28 * scale, 1.8 * scale)) break;
      allowed = next;
    }
    return allowed;
  }
  // A saved point or authored plot centre can lie inside the generated architecture.
  // Search in plot metres, without moving the plot or its portals.
  function spawn(player) {
    const p = player.position;
    const plot = plotAt(p.i, p.j);
    const frame = local(p);
    if (!frame?.instance.physics.supportAt) return;
    const { physics } = frame.instance;
    const { x, z } = metersFromNormalised(p.u, p.v, plot);
    let fallback;
    for (let ring = 0; ring <= 40; ring++) {
      const count = Math.max(1, ring * 6);
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count;
        const point = normalisedFromMeters(x + .5 * ring * Math.cos(angle), z + .5 * ring * Math.sin(angle), plot);
        if (Math.abs(point.u) > 1 || Math.abs(point.v) > 1) continue;
        const { pose, datum, unitsPerMeter: scale } = local({ ...p, ...point }, p);
        const y = player.localHeight ?? physics.supportAt(pose.x, pose.z) + player.lift * scale;
        if (physics.blocks({ x: pose.x, y, z: pose.z }, .28 * scale, 1.8 * scale)) continue;
        const heading = (player.heading ?? 0) + pose.heading;
        // Keep the lens clear of decorative facades outside the solid wall.
        if (ring && [-1, 0, 1].some(side => physics.blocks({
          x: pose.x + scale * (side * Math.cos(heading) - 2 * Math.sin(heading)), y,
          z: pose.z - scale * (side * Math.sin(heading) + 2 * Math.cos(heading)),
        }, .28 * scale, 1.8 * scale))) {
          fallback ??= point;
          continue;
        }
        player.position = { ...p, ...point };
        player.elevation = (y - datum) / scale;
        player.flying = player.lift > 0;
        player.grounded = !player.flying;
        return;
      }
    }
    if (fallback) player.position = { ...p, ...fallback };
  }
  return { tick, move, rise, spawn };
}
